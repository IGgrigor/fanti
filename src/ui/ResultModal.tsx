import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { GameState, Team } from '../game/engine';
import { colors } from './theme';

interface Props {
  visible: boolean;
  state: GameState;
  names: [string, string];
  onNext: () => void;
  onRestart: () => void;
  onExit: () => void;
}

export function ResultModal({ visible, state, names, onNext, onRestart, onExit }: Props) {
  const r = state.handResult;
  if (!r) return null;
  const gameOver = state.phase === 'gameOver';
  const owner = (t: Team | null, team: Team) => (t === team ? '1' : '–');
  const mark = (a: number, b: number) => (a > b ? ' ✓' : '');

  const rows: [string, string, string][] = [
    [`Most cards (2)`, `${r.cards[0]}${mark(r.cards[0], r.cards[1])}`, `${r.cards[1]}${mark(r.cards[1], r.cards[0])}`],
    [`Most clubs (1)`, `${r.clubs[0]}${mark(r.clubs[0], r.clubs[1])}`, `${r.clubs[1]}${mark(r.clubs[1], r.clubs[0])}`],
    ['10♦ (1)', owner(r.tenOfDiamonds, 0), owner(r.tenOfDiamonds, 1)],
    ['2♣ (1)', owner(r.twoOfClubs, 0), owner(r.twoOfClubs, 1)],
  ];

  const leftoverNote =
    r.leftoverTo !== null && r.leftoverCount > 0
      ? `${names[r.leftoverTo]} made the last capture and ${['You', 'Opponents'].includes(names[r.leftoverTo]) ? 'collect' : 'collects'} ${r.leftoverCount} card${r.leftoverCount === 1 ? '' : 's'} left on the table.`
      : null;

  const title = gameOver
    ? state.winner === 0
      ? names[0] === 'You'
        ? 'You win! 🎉'
        : 'Your team wins! 🎉'
      : `${names[1]} ${names[1] === 'Computer' ? 'wins' : 'win'}`
    : `Hand ${state.handNumber} result`;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onExit}>
      <View style={styles.backdrop}>
        <View style={styles.box}>
          <Text style={styles.title}>{title}</Text>

          <View style={styles.row}>
            <Text style={[styles.cell, styles.label]} />
            <Text style={[styles.cell, styles.head, { color: colors.us }]}>{names[0]}</Text>
            <Text style={[styles.cell, styles.head, { color: colors.them }]}>{names[1]}</Text>
          </View>
          {rows.map(([label, a, b]) => (
            <View key={label} style={styles.row}>
              <Text style={[styles.cell, styles.label]}>{label}</Text>
              <Text style={styles.cell}>{a}</Text>
              <Text style={styles.cell}>{b}</Text>
            </View>
          ))}
          <View style={[styles.row, styles.divider]}>
            <Text style={[styles.cell, styles.label, styles.bold]}>Points this hand</Text>
            <Text style={[styles.cell, styles.bold]}>+{r.points[0]}</Text>
            <Text style={[styles.cell, styles.bold]}>+{r.points[1]}</Text>
          </View>
          <View style={styles.row}>
            <Text style={[styles.cell, styles.label, styles.bold]}>Total</Text>
            <Text style={[styles.cell, styles.total, { color: colors.us }]}>{state.scores[0]}</Text>
            <Text style={[styles.cell, styles.total, { color: colors.them }]}>{state.scores[1]}</Text>
          </View>

          {leftoverNote && <Text style={styles.note}>{leftoverNote}</Text>}
          {r.cards[0] === r.cards[1] && <Text style={styles.note}>Cards tied — nobody gets the 2 points.</Text>}

          <View style={styles.buttons}>
            {gameOver ? (
              <>
                <Button label="Play again" onPress={onRestart} primary />
                <Button label="Menu" onPress={onExit} />
              </>
            ) : (
              <Button label="Next hand" onPress={onNext} primary />
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

function Button({ label, onPress, primary }: { label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.button, !primary && styles.secondary, pressed && { opacity: 0.8 }]}
    >
      <Text style={[styles.buttonText, !primary && { color: colors.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 20 },
  box: { backgroundColor: colors.feltDark, borderRadius: 18, padding: 18, borderWidth: 1, borderColor: colors.feltLine },
  title: { color: colors.text, fontSize: 22, fontWeight: '800', textAlign: 'center', marginBottom: 14 },
  row: { flexDirection: 'row', paddingVertical: 5 },
  divider: { borderTopWidth: 1, borderTopColor: colors.feltLine, marginTop: 6, paddingTop: 10 },
  cell: { flex: 1, color: colors.text, textAlign: 'center', fontSize: 15 },
  label: { flex: 1.6, textAlign: 'left', color: colors.textDim },
  head: { fontWeight: '700' },
  bold: { fontWeight: '700', color: colors.text },
  total: { fontWeight: '800', fontSize: 20 },
  note: { color: colors.textDim, fontSize: 13, marginTop: 10, textAlign: 'center' },
  buttons: { flexDirection: 'row', justifyContent: 'center', gap: 12, marginTop: 18 },
  button: { backgroundColor: colors.button, paddingVertical: 11, paddingHorizontal: 24, borderRadius: 22 },
  secondary: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.textDim },
  buttonText: { color: colors.buttonText, fontWeight: '700', fontSize: 15 },
});
