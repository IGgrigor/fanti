import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useSettings } from '../settings';
import { RulesContent } from '../ui/RulesContent';
import { colors } from '../ui/theme';

/** Shown once, on first launch. The rules stay available in Settings. */
export default function Welcome() {
  const { settings, update } = useSettings();
  const start = () => {
    update({ rulesSeen: true });
    router.replace('/');
  };
  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Welcome to Fanti</Text>
        <Text style={styles.subtitle}>Here is how the game works. You can read this again any time in Settings.</Text>
        <RulesContent target={settings.target} />
      </ScrollView>
      <Text style={styles.privacy}>
        Fanti works offline and collects no personal data.{' '}
        <Text style={styles.link} onPress={() => router.push('/privacy')} accessibilityRole="link">
          Privacy Policy
        </Text>
      </Text>
      <Pressable
        onPress={start}
        accessibilityRole="button"
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <Text style={styles.buttonText}>{"Let's play"}</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.felt },
  content: { padding: 24 },
  title: { color: colors.gold, fontSize: 30, fontWeight: '900', marginBottom: 8 },
  subtitle: { color: colors.textDim, fontSize: 15, lineHeight: 21, marginBottom: 20 },
  privacy: { color: colors.textDim, fontSize: 13, textAlign: 'center', marginTop: 10, marginHorizontal: 24 },
  link: { color: colors.gold, fontWeight: '700', textDecorationLine: 'underline' },
  button: {
    backgroundColor: colors.button,
    marginHorizontal: 24,
    marginVertical: 12,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  pressed: { opacity: 0.8 },
  buttonText: { color: colors.buttonText, fontSize: 18, fontWeight: '800' },
});
