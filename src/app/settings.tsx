import Constants from 'expo-constants';
import { Href, router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors } from '../ui/theme';

const rows: { label: string; href: Href }[] = [
  { label: 'Rules', href: '/rules' },
  { label: 'Privacy Policy', href: '/privacy' },
];

export default function Settings() {
  const version = Constants.expoConfig?.version;
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.group}>
        {rows.map((row, i) => (
          <Pressable
            key={row.label}
            onPress={() => router.push(row.href)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.row, i > 0 && styles.divider, pressed && styles.pressed]}
          >
            <Text style={styles.label}>{row.label}</Text>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        ))}
      </View>
      {version ? <Text style={styles.version}>Fanti {version}</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16 },
  group: {
    backgroundColor: colors.feltDark,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.feltLine,
    overflow: 'hidden',
  },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 16, paddingHorizontal: 16 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.feltLine },
  pressed: { backgroundColor: colors.feltLine },
  label: { flex: 1, color: colors.text, fontSize: 17 },
  chevron: { color: colors.textDim, fontSize: 24, lineHeight: 24 },
  version: { color: colors.textDim, fontSize: 13, textAlign: 'center', marginTop: 24 },
});
