import { StyleSheet, Text, View } from 'react-native';

import { colors } from './theme';

const rules = (target: number) => [
  'Full 52-card deck. Everyone gets 4 cards and 4 cards are dealt face up on the table. When all hands are empty, 4 more cards are dealt to each player.',
  'On your turn, play one card. King takes a King, Queen takes a Queen. Jack takes every card on the table except Kings and Queens.',
  'Any other card takes table cards that add up to 11 together with it (Ace = 1). For example 4 + 4 + 3, 2 + 9 or A + 4 + 6.',
  "Capturing is optional. If you don't capture, your card stays on the table.",
  'Cards left on the table at the end go to whoever made the last capture.',
  `Scoring per hand: most cards 2, most clubs 1, 10♦ 1, 2♣ 1. First to ${target} points wins.`,
];

const howToPlay = [
  'Tap a card in your hand, then tap the table cards you want to take. Matching table cards are highlighted.',
  'Press Take to capture, or Put on table to play the card without capturing.',
];

const levels = [
  'Easy: grabs whatever it can and puts down random cards.',
  'Normal: watches what it leaves on the table and saves its Jacks for a good moment.',
  'Hard: also counts every card played. In the last round it works out who holds what and plans for the last capture, most cards and most clubs.',
];

/** The game rules, shown on first launch and in Settings. */
export function RulesContent({ target }: { target: number }) {
  return (
    <View>
      <Section title="Rules" items={rules(target)} />
      <Section title="How to play" items={howToPlay} />
      <Section title="Computer levels" items={levels} />
    </View>
  );
}

function Section({ title, items }: { title: string; items: string[] }) {
  return (
    <View style={styles.section}>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      {items.map((item) => (
        <Text key={item} style={styles.item}>
          • {item}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: 20 },
  title: { color: colors.text, fontSize: 18, fontWeight: '700', marginBottom: 8 },
  item: { color: colors.textDim, fontSize: 15, lineHeight: 21, marginBottom: 6 },
});
