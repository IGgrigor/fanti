import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DEFAULT_LEVEL, Level, Move, chooseMove } from '../game/ai';
import { Card, JACK, cardLabel } from '../game/cards';
import { GameState, LastMove, Mode, newGame, nextHand } from '../game/engine';
import { findCaptures, isValidCapture } from '../game/rules';
import { Flight, FlyingCards } from './FlyingCards';
import {
  ANIM,
  AnimRefs,
  DealItem,
  RESULT_DELAY_MS,
  ViewHandle,
  animateMove,
  centerOf,
  dealFlights,
  dealOrder,
  flightKey,
  playSpotOf,
  tableCardSize,
} from './moveAnimation';
import { PlayingCard } from './PlayingCard';
import { LeaveGameModal } from './LeaveGameModal';
import { ResultModal } from './ResultModal';
import { colors } from './theme';

export function teamNames(mode: Mode): [string, string] {
  return mode === '1v1' ? ['You', 'Computer'] : ['Your team', 'Opponents'];
}

const clubCount = (cards: Card[]) => cards.filter((c) => c.suit === 'C').length;

/** A computer move being shown on the table before it is applied. */
interface Reveal {
  move: Move;
  card: Card;
  captured: Card[];
  /** Key of the flight showing the played card on the table. */
  flightKey: string;
}

interface Props {
  mode: Mode;
  target: number;
  /** Level of the opposing computer players. A 2 vs 2 partner always plays at Normal. */
  level: Level;
  onExit: () => void;
}

export function GameScreen({ mode, target, level, onExit }: Props) {
  const [state, setState] = useState<GameState>(() => newGame(mode, target));
  const [selectedCard, setSelectedCard] = useState<string | null>(null);
  const [selectedTable, setSelectedTable] = useState<string[]>([]);
  /** Hand number whose result is ready to show (set after a short delay). */
  const [resultForHand, setResultForHand] = useState<number | null>(null);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [flights, setFlights] = useState<Flight[]>([]);
  /** The "Leave this game?" dialog is open; the computer waits meanwhile. */
  const [leaving, setLeaving] = useState(false);
  /** True while a move is being measured and applied, to block double taps. */
  const [busy, setBusy] = useState(false);
  /** A deal waiting to be animated (its cards are hidden until they land). */
  const [pendingDeal, setPendingDeal] = useState<{ items: DealItem[]; delay: number } | null>(() => ({
    items: dealOrder(state, true),
    delay: ANIM.dealPause,
  }));
  /** Dealt cards still on their way from the deck: laid out but invisible. */
  const [hidden, setHidden] = useState<Set<string>>(() => new Set(dealOrder(state, true).map((d) => d.card.id)));
  const dealing = pendingDeal !== null || hidden.size > 0;

  const rootRef = useRef<ViewHandle>(null);
  const tableRef = useRef<ViewHandle>(null);
  const deckRef = useRef<ViewHandle>(null);
  const seatRefs = useRef<Record<number, ViewHandle | null>>({});
  const tableCardRefs = useRef<Record<string, ViewHandle | null>>({});
  const handCardRefs = useRef<Record<string, ViewHandle | null>>({});
  const registerSeat = useCallback((seat: number, view: ViewHandle | null) => {
    seatRefs.current[seat] = view;
  }, []);
  const refs = useMemo<AnimRefs>(
    () => ({
      root: rootRef,
      table: tableRef,
      deck: deckRef,
      seats: seatRefs,
      tableCards: tableCardRefs,
      handCards: handCardRefs,
    }),
    [],
  );

  const current = state.players[state.turn];
  const humanTurn = state.phase === 'playing' && current.isHuman && !busy && !dealing;
  const names = teamNames(mode);

  /** Show `next` with its freshly dealt cards hidden, and queue the deal animation. */
  const showWithDeal = useCallback((next: GameState, includeTable: boolean, delay: number) => {
    const items = dealOrder(next, includeTable);
    setHidden(new Set(items.map((d) => d.card.id)));
    setPendingDeal({ items, delay });
    setState(next);
  }, []);

  /** Show the state after a move; if the move emptied every hand, the next 4 cards each are dealt. */
  const showAfterMove = useCallback(
    (prev: GameState, next: GameState) => {
      if (next.deck.length < prev.deck.length) showWithDeal(next, false, ANIM.collect + ANIM.dealPause);
      else setState(next);
    },
    [showWithDeal],
  );

  // Deal animation: once the dealt cards' slots are laid out, fly them in from the deck.
  useEffect(() => {
    if (!pendingDeal) return;
    let cancelled = false;
    const frame = requestAnimationFrame(async () => {
      const size = tableCardSize(state.table.length);
      const added = await dealFlights(pendingDeal.items, size, refs, pendingDeal.delay);
      if (cancelled) return;
      // Anything that could not be animated just appears.
      const flying = new Set(added.map((f) => f.card.id));
      setHidden((h) => new Set([...h].filter((id) => flying.has(id))));
      setFlights((fs) => [...fs, ...added]);
      setPendingDeal(null);
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [pendingDeal, state.table.length, refs]);

  const onFlightDone = useCallback((f: Flight) => {
    setFlights((fs) => fs.filter((x) => x.key !== f.key));
    if (f.kind === 'deal') {
      setHidden((h) => {
        if (!h.has(f.card.id)) return h;
        const next = new Set(h);
        next.delete(f.card.id);
        return next;
      });
    }
  }, []);

  // Computer turn, step 1: think, pick a move, and fly the card from its seat onto the table.
  useEffect(() => {
    if (state.phase !== 'playing' || current.isHuman || reveal || busy || dealing || leaving) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const seatLevel = current.team === 0 ? DEFAULT_LEVEL : level;
      const move = chooseMove(state, state.turn, Math.random, seatLevel);
      const card = state.players[state.turn].hand.find((c) => c.id === move.cardId)!;
      const captured = move.captureIds ? state.table.filter((c) => move.captureIds!.includes(c.id)) : [];
      const [from, to] = await Promise.all([
        centerOf(seatRefs.current[state.turn], refs),
        playSpotOf(refs),
      ]);
      if (cancelled) return;
      const key = flightKey(card);
      if (from && to) {
        const size = tableCardSize(state.table.length);
        setFlights((fs) => [
          ...fs,
          { key, card, size, from, to, delay: 0, duration: ANIM.flyIn, kind: 'show', targeted: true },
        ]);
      }
      setReveal({ move, card, captured, flightKey: key });
    }, ANIM.think);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [state, current.isHuman, current.team, level, reveal, busy, dealing, leaving, refs]);

  // Computer turn, step 2: after showing the card and its targets, apply the move.
  useEffect(() => {
    if (!reveal) return;
    let cancelled = false;
    const wait = reveal.captured.length > 0 ? ANIM.revealCapture : ANIM.revealDrop;
    const timer = setTimeout(async () => {
      const shownAt = await playSpotOf(refs);
      const { next, flights: added } = await animateMove(state, reveal.move, shownAt, refs);
      if (cancelled) return;
      setFlights((fs) => [...fs.filter((f) => f.key !== reveal.flightKey), ...added]);
      showAfterMove(state, next);
      setReveal(null);
    }, wait);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [reveal, state, refs, showAfterMove]);

  // Let the last move register before showing the hand result.
  useEffect(() => {
    if (state.phase === 'playing') return;
    const hand = state.handNumber;
    const timer = setTimeout(() => setResultForHand(hand), RESULT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [state.phase, state.handNumber]);
  const showResult = state.phase !== 'playing' && resultForHand === state.handNumber;
  // Keep the old score in the header until the result is shown, so it does not jump mid-animation.
  const pending = state.phase !== 'playing' && !showResult ? state.handResult?.points : undefined;
  const scores = pending ? [state.scores[0] - pending[0], state.scores[1] - pending[1]] : state.scores;

  const hand = state.players[0].hand;
  const played = hand.find((c) => c.id === selectedCard) ?? null;
  const options = useMemo(() => (played ? findCaptures(played, state.table) : []), [played, state.table]);
  const hinted = useMemo(() => new Set(options.flat().map((c) => c.id)), [options]);
  const selectedCards = state.table.filter((c) => selectedTable.includes(c.id));
  const canTake = humanTurn && played !== null && isValidCapture(played, selectedCards, state.table);
  const targeted = useMemo(() => new Set(reveal?.captured.map((c) => c.id) ?? []), [reveal]);

  const resetSelection = () => {
    setSelectedCard(null);
    setSelectedTable([]);
  };

  const selectHandCard = (card: Card) => {
    if (!humanTurn) return;
    if (selectedCard === card.id) {
      resetSelection();
      return;
    }
    setSelectedCard(card.id);
    // If there is exactly one way to capture, pre-select it (the player can still change it).
    const caps = findCaptures(card, state.table);
    setSelectedTable(caps.length === 1 ? caps[0].map((c) => c.id) : []);
  };

  const toggleTableCard = (card: Card) => {
    if (!humanTurn || !played) return;
    if (played.rank === JACK) return; // a Jack always takes everything except Kings and Queens
    setSelectedTable((sel) => (sel.includes(card.id) ? sel.filter((id) => id !== card.id) : [...sel, card.id]));
  };

  const commit = async (capture: boolean) => {
    if (!played || !humanTurn) return;
    setBusy(true);
    const move: Move = { cardId: played.id, captureIds: capture ? selectedTable : null };
    const from = await centerOf(handCardRefs.current[played.id], refs);
    const { next, flights: added } = await animateMove(state, move, from, refs);
    setFlights((fs) => [...fs, ...added]);
    showAfterMove(state, next);
    resetSelection();
    setBusy(false);
  };

  const startNewGame = () => {
    resetSelection();
    setFlights([]);
    setReveal(null);
    showWithDeal(newGame(mode, target), true, ANIM.dealPause);
  };

  const gameOver = state.phase === 'gameOver';
  const confirmExit = useCallback(() => {
    if (gameOver) return onExit();
    setLeaving(true);
  }, [gameOver, onExit]);

  // Android back button: ask first instead of silently dropping the game.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      confirmExit();
      return true;
    });
    return () => sub.remove();
  }, [confirmExit]);

  const size = tableCardSize(state.table.length);
  /** Cards still in the deck pile, counting those mid-deal. */
  const deckShown = state.deck.length + hidden.size;
  const seatProps = { state, registerSeat, hidden, revealing: reveal ? state.turn : null };
  const shownMove: LastMove | null = reveal
    ? { player: state.turn, played: reveal.card, captured: reveal.captured }
    : state.lastMove;

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <View style={styles.fill} ref={rootRef} collapsable={false}>
        {/* Header: scores */}
        <View style={styles.header}>
          <Pressable onPress={confirmExit} hitSlop={10}>
            <Text style={styles.headerLink}>‹ Menu</Text>
          </Pressable>
          <View style={styles.scoreBox}>
            <Text style={[styles.score, { color: colors.us }]}>
              {names[0]} {scores[0]}
            </Text>
            <Text style={styles.scoreSep}> : </Text>
            <Text style={[styles.score, { color: colors.them }]}>
              {scores[1]} {names[1]}
            </Text>
          </View>
          <Text style={styles.headerInfo}>to {state.target}</Text>
        </View>

        {/* Opponent (1v1) or partner (2v2) across the table */}
        <Seat {...seatProps} seat={mode === '1v1' ? 1 : 2} horizontal />

        <View style={styles.middle}>
          {mode === '2v2' && <Seat {...seatProps} seat={1} />}
          <View style={styles.tableArea} ref={tableRef} collapsable={false}>
            <View style={styles.deckRow}>
              <Text style={styles.deckCount}>{deckShown}</Text>
              <View ref={deckRef} collapsable={false} style={deckShown === 0 && styles.deckEmpty}>
                <PlayingCard faceDown size="sm" />
              </View>
            </View>
            <ScrollView contentContainerStyle={styles.table}>
              {state.table.length === 0 && <Text style={styles.empty}>Table is empty</Text>}
              {state.table.map((card) => (
                <View
                  key={card.id}
                  style={[styles.tableCard, hidden.has(card.id) && styles.invisible]}
                  collapsable={false}
                  ref={(v) => {
                    tableCardRefs.current[card.id] = v;
                  }}
                >
                  <PlayingCard
                    card={card}
                    size={size}
                    selected={selectedTable.includes(card.id)}
                    hinted={hinted.has(card.id)}
                    targeted={targeted.has(card.id)}
                    onPress={humanTurn && played ? () => toggleTableCard(card) : undefined}
                  />
                </View>
              ))}
            </ScrollView>
          </View>
          {mode === '2v2' && <Seat {...seatProps} seat={3} />}
        </View>

        <LastMoveBar state={state} move={shownMove} />

        {/* Your hand */}
        <View style={styles.handArea}>
          <View style={styles.hand}>
            {hand.map((card) => (
              <View
                key={card.id}
                style={[styles.handCard, hidden.has(card.id) && styles.invisible]}
                collapsable={false}
                ref={(v) => {
                  handCardRefs.current[card.id] = v;
                }}
              >
                <PlayingCard
                  card={card}
                  size="lg"
                  selected={selectedCard === card.id}
                  dimmed={!humanTurn}
                  onPress={() => selectHandCard(card)}
                />
              </View>
            ))}
          </View>
          <Text style={styles.prompt}>{prompt(state, played, options.length, canTake, reveal !== null, dealing)}</Text>
          <View style={styles.actions}>
            <ActionButton
              variant="take"
              label={canTake ? `Take ${selectedTable.length} card${selectedTable.length === 1 ? '' : 's'}` : 'Take'}
              disabled={!canTake}
              onPress={() => commit(true)}
            />
            <ActionButton
              variant="put"
              label="Put on table"
              disabled={!humanTurn || !played}
              onPress={() => commit(false)}
            />
          </View>
          <View
            collapsable={false}
            ref={(v) => registerSeat(0, v)}
          >
            <Text style={styles.piles}>
              Captured — {names[0]}: {state.piles[0].length} ({clubCount(state.piles[0])}♣) · {names[1]}:{' '}
              {state.piles[1].length} ({clubCount(state.piles[1])}♣)
            </Text>
          </View>
        </View>

        <FlyingCards flights={flights} onDone={onFlightDone} />
      </View>

      <ResultModal
        visible={showResult}
        state={state}
        names={names}
        onNext={() => {
          setFlights([]);
          showWithDeal(nextHand(state), true, ANIM.dealPause);
        }}
        onRestart={startNewGame}
        onExit={onExit}
      />
      <LeaveGameModal
        visible={leaving}
        names={names}
        scores={[scores[0], scores[1]]}
        onStay={() => setLeaving(false)}
        onLeave={onExit}
      />
    </SafeAreaView>
  );
}

function prompt(
  state: GameState,
  played: Card | null,
  optionCount: number,
  canTake: boolean,
  revealing: boolean,
  dealing: boolean,
): string {
  if (state.phase !== 'playing') return 'Hand over';
  if (dealing) return 'Dealing…';
  const current = state.players[state.turn];
  if (!current.isHuman) return revealing ? `${current.name}'s move` : `${current.name} is thinking…`;
  if (!played) return 'Your turn — tap a card in your hand';
  if (canTake) return 'Tap Take to capture, or pick other table cards';
  if (optionCount === 0) return 'This card captures nothing — put it on the table';
  if (played.rank === JACK) return 'Jack takes everything except Kings and Queens';
  if (played.rank > JACK) return 'Tap the matching card on the table';
  return 'Tap table cards that make 11 with your card';
}

interface SeatProps {
  state: GameState;
  seat: number;
  horizontal?: boolean;
  registerSeat: (seat: number, view: ViewHandle | null) => void;
  /** Cards still flying in from the deck. */
  hidden: Set<string>;
  /** Seat whose played card is currently shown on the table (hide it from the hand). */
  revealing: number | null;
}

function Seat({ state, seat, horizontal, registerSeat, hidden, revealing }: SeatProps) {
  const p = state.players[seat];
  const cards = revealing === seat ? p.hand.slice(1) : p.hand;
  const active = state.phase === 'playing' && state.turn === seat;
  const isPartner = p.team === 0;
  return (
    <View
      style={[styles.seat, horizontal ? styles.seatRow : styles.seatCol, active && styles.seatActive]}
      collapsable={false}
      ref={(v) => registerSeat(seat, v)}
    >
      <Text style={[styles.seatName, { color: isPartner ? colors.us : colors.them }]}>
        {p.name}
        {seat === state.dealer ? ' (D)' : ''}
      </Text>
      <View style={horizontal ? styles.backsRow : styles.backsCol}>
        {cards.map((c, i) => (
          <View
            key={c.id}
            style={[horizontal ? { marginLeft: i ? -14 : 0 } : { marginTop: i ? -30 : 0 }, hidden.has(c.id) && styles.invisible]}
          >
            <PlayingCard faceDown size="sm" />
          </View>
        ))}
      </View>
    </View>
  );
}

function LastMoveBar({ state, move: m }: { state: GameState; move: LastMove | null }) {
  if (!m) return <View style={styles.lastMove} />;
  const who = state.players[m.player].name;
  const you = state.players[m.player].isHuman;
  const r = state.phase !== 'playing' ? state.handResult : null;
  const last = state.lastCapturer !== null ? state.players[state.lastCapturer] : null;
  const leftover =
    r && last && r.leftoverTo !== null && r.leftoverCount > 0
      ? `${r.leftoverCount} card${r.leftoverCount === 1 ? '' : 's'} left on the table go${r.leftoverCount === 1 ? 'es' : ''} to ${last.isHuman ? 'you' : last.name} (last capture)`
      : null;
  return (
    <View style={styles.lastMove}>
      <Text style={styles.lastMoveText}>
        {who} {you ? 'play' : 'plays'} {cardLabel(m.played)}
        {m.captured.length > 0 ? ` and ${you ? 'take' : 'takes'} ${m.captured.map(cardLabel).join(' ')}` : ' to the table'}
      </Text>
      {leftover && <Text style={styles.leftoverText}>{leftover}</Text>}
    </View>
  );
}

/**
 * "take" is solid gold, matching the gold outline on the selected table cards it will take;
 * "put" is an outline button, so the two never look alike.
 */
function ActionButton({
  variant,
  label,
  disabled,
  onPress,
}: {
  variant: 'take' | 'put';
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const take = variant === 'take';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [
        styles.button,
        take ? styles.takeButton : styles.putButton,
        disabled && (take ? styles.takeDisabled : styles.putDisabled),
        pressed && { opacity: 0.8 },
      ]}
    >
      <Text style={[styles.buttonText, take ? styles.takeText : styles.putText, disabled && styles.disabledText]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.felt },
  fill: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: colors.feltDark,
  },
  headerLink: { color: colors.text, fontSize: 16 },
  headerInfo: { color: colors.textDim, fontSize: 12 },
  scoreBox: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, marginHorizontal: 8 },
  score: { fontSize: 17, fontWeight: '700' },
  scoreSep: { color: colors.text, fontSize: 17 },
  seat: { alignItems: 'center', padding: 6, borderRadius: 10, borderWidth: 2, borderColor: 'transparent' },
  seatRow: { alignSelf: 'center', marginTop: 6, minWidth: 140 },
  seatCol: { alignSelf: 'center', width: 64 },
  seatActive: { borderColor: colors.select, backgroundColor: colors.panel },
  seatName: { fontWeight: '700', fontSize: 13, marginBottom: 4 },
  backsRow: { flexDirection: 'row', minHeight: 48 },
  backsCol: { alignItems: 'center', minHeight: 48 },
  middle: { flex: 1, flexDirection: 'row', paddingHorizontal: 4 },
  tableArea: {
    flex: 1,
    margin: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.feltLine,
    backgroundColor: colors.panel,
  },
  deckRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 6,
    paddingTop: 6,
    paddingRight: 8,
  },
  deckCount: { color: colors.textDim, fontSize: 12 },
  deckEmpty: { opacity: 0.15 },
  invisible: { opacity: 0 },
  table: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', padding: 8, paddingTop: 12 },
  tableCard: { margin: 4 },
  empty: { color: colors.textDim, marginTop: 30 },
  lastMove: { minHeight: 26, justifyContent: 'center', paddingHorizontal: 12 },
  lastMoveText: { color: colors.text, textAlign: 'center', fontSize: 14 },
  leftoverText: { color: colors.select, textAlign: 'center', fontSize: 13, marginTop: 2 },
  handArea: { paddingBottom: 6, paddingTop: 4, backgroundColor: colors.feltDark },
  hand: { flexDirection: 'row', justifyContent: 'center', paddingTop: 14, minHeight: 116 },
  handCard: { marginHorizontal: 5 },
  prompt: { color: colors.textDim, textAlign: 'center', fontSize: 13, marginVertical: 4 },
  actions: { flexDirection: 'row', justifyContent: 'center', gap: 12, marginVertical: 4 },
  button: { paddingVertical: 10, paddingHorizontal: 20, borderRadius: 22, borderWidth: 2, minWidth: 140, alignItems: 'center' },
  takeButton: { backgroundColor: colors.button, borderColor: colors.button },
  takeDisabled: { backgroundColor: 'transparent', borderColor: colors.buttonDisabled, borderStyle: 'dashed' },
  putButton: { backgroundColor: 'transparent', borderColor: colors.text },
  putDisabled: { borderColor: colors.buttonDisabled },
  buttonText: { fontWeight: '700', fontSize: 15 },
  takeText: { color: colors.buttonText },
  putText: { color: colors.text },
  disabledText: { color: colors.buttonDisabled },
  piles: { color: colors.textDim, textAlign: 'center', fontSize: 12, marginTop: 2 },
});
