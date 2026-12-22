import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Card, SUIT_SYMBOL, Suit, isRed, isSpecial, rankLabel } from '../game/cards';
import { colors } from './theme';

const SUIT_NAME: Record<Suit, string> = { C: 'clubs', D: 'diamonds', H: 'hearts', S: 'spades' };

export type CardSize = 'sm' | 'md' | 'lg';

export const CARD_SIZES: Record<CardSize, { w: number; h: number; corner: number; center: number }> = {
  sm: { w: 34, h: 48, corner: 11, center: 16 },
  md: { w: 54, h: 76, corner: 14, center: 26 },
  lg: { w: 66, h: 94, corner: 17, center: 32 },
};

interface Props {
  card?: Card;
  faceDown?: boolean;
  size?: CardSize;
  selected?: boolean;
  hinted?: boolean;
  /** Orange outline: a card an opponent is playing or about to capture. */
  targeted?: boolean;
  dimmed?: boolean;
  onPress?: () => void;
}

/**
 * Placeholder card drawn with plain views and text, so real artwork can replace it
 * later without touching game logic.
 */
export function PlayingCard({ card, faceDown, size = 'md', selected, hinted, targeted, dimmed, onPress }: Props) {
  const s = CARD_SIZES[size];
  const frame = [
    styles.card,
    { width: s.w, height: s.h, borderRadius: s.w * 0.12 },
    selected && styles.selected,
    !selected && hinted && styles.hinted,
    targeted && styles.targeted,
    dimmed && styles.dimmed,
  ];

  const body =
    faceDown || !card ? (
      <View style={[frame, styles.back]}>
        <View style={[styles.backInner, { borderRadius: s.w * 0.08 }]} />
      </View>
    ) : (
      <View style={frame}>
        <Text style={[styles.corner, { fontSize: s.corner, color: isRed(card) ? colors.red : colors.black }]}>
          {rankLabel(card.rank)}
          {size !== 'sm' ? `\n${SUIT_SYMBOL[card.suit]}` : SUIT_SYMBOL[card.suit]}
        </Text>
        {size !== 'sm' && (
          <Text style={[styles.center, { fontSize: s.center, color: isRed(card) ? colors.red : colors.black }]}>
            {card.rank > 10 ? rankLabel(card.rank) : SUIT_SYMBOL[card.suit]}
          </Text>
        )}
        {isSpecial(card) && size !== 'sm' && <Text style={styles.star}>★</Text>}
      </View>
    );

  if (!onPress) return body;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={card && !faceDown ? `${rankLabel(card.rank)} of ${SUIT_NAME[card.suit]}` : 'card'}
      style={({ pressed }) => [pressed && { opacity: 0.8 }]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.cardFace,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 3,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  corner: {
    position: 'absolute',
    top: 2,
    left: 4,
    fontWeight: '700',
    lineHeight: undefined,
    textAlign: 'center',
  },
  center: {
    fontWeight: '700',
  },
  star: {
    position: 'absolute',
    bottom: 1,
    right: 4,
    color: colors.gold,
    fontSize: 17,
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowRadius: 1,
  },
  selected: {
    borderColor: colors.select,
    borderWidth: 3,
    transform: [{ translateY: -8 }],
  },
  targeted: {
    borderColor: colors.target,
    borderWidth: 3,
    transform: [{ translateY: -6 }],
  },
  hinted: {
    borderColor: colors.hint,
    borderWidth: 2,
  },
  dimmed: {
    opacity: 0.45,
  },
  back: {
    backgroundColor: colors.back,
    borderColor: '#fff',
    padding: 4,
  },
  backInner: {
    flex: 1,
    alignSelf: 'stretch',
    borderWidth: 1.5,
    borderColor: colors.backPattern,
  },
});
