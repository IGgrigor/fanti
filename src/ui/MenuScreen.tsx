import { Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LEVELS, LEVEL_LABEL, Level } from '../game/ai';
import { MAX_TARGET, MIN_TARGET, Mode } from '../game/engine';
import { colors } from './theme';

interface Props {
  target: number;
  onTargetChange: (target: number) => void;
  level: Level;
  onLevelChange: (level: Level) => void;
  onStart: (mode: Mode) => void;
  onOpenSettings: () => void;
}

export function MenuScreen({ target, onTargetChange, level, onLevelChange, onStart, onOpenSettings }: Props) {
  // Shrink the logo on short screens so both game modes fit without scrolling.
  const { height } = useWindowDimensions();
  const logoHeight = Math.min(LOGO_HEIGHT, Math.round(height * 0.27));
  const step = (delta: number) => onTargetChange(Math.min(MAX_TARGET, Math.max(MIN_TARGET, target + delta)));
  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.topBar}>
        <Pressable
          onPress={onOpenSettings}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Settings"
          style={({ pressed }) => [styles.settingsButton, pressed && styles.pressed]}
        >
          <Text style={styles.settingsIcon}>⚙</Text>
          <Text style={styles.settingsText}>Settings</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <Image
          source={require('../../assets/logo.png')}
          style={[styles.logo, { height: logoHeight, width: logoHeight * LOGO_ASPECT }]}
          resizeMode="contain"
          accessible
          accessibilityRole="header"
          accessibilityLabel="Fanti"
        />
        <Text style={styles.subtitle}>Make 11. Take the table.</Text>

        <View style={styles.targetRow}>
          <Text style={styles.targetLabel}>Play to</Text>
          <StepButton label="−" disabled={target <= MIN_TARGET} onPress={() => step(-1)} />
          <Text style={styles.targetValue} accessibilityLabel={`Play to ${target} points`}>
            {target}
          </Text>
          <StepButton label="+" disabled={target >= MAX_TARGET} onPress={() => step(1)} />
          <Text style={styles.targetLabel}>points</Text>
        </View>

        <View style={styles.levelRow} accessibilityRole="radiogroup" accessibilityLabel="Computer level">
          {LEVELS.map((l) => {
            const selected = l === level;
            return (
              <Pressable
                key={l}
                onPress={() => onLevelChange(l)}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                style={({ pressed }) => [styles.level, selected && styles.levelSelected, pressed && styles.pressed]}
              >
                <Text style={[styles.levelText, selected && styles.levelTextSelected]}>{LEVEL_LABEL[l]}</Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable style={({ pressed }) => [styles.mode, pressed && styles.pressed]} onPress={() => onStart('1v1')}>
          <Text style={styles.modeTitle}>1 vs 1</Text>
          <Text style={styles.modeText}>You against the computer</Text>
        </Pressable>
        <Pressable style={({ pressed }) => [styles.mode, pressed && styles.pressed]} onPress={() => onStart('2v2')}>
          <Text style={styles.modeTitle}>2 vs 2</Text>
          <Text style={styles.modeText}>You and a computer partner against two computer players</Text>
        </Pressable>

      </ScrollView>
    </SafeAreaView>
  );
}

function StepButton({ label, disabled, onPress }: { label: string; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label === '+' ? 'More points' : 'Fewer points'}
      style={({ pressed }) => [styles.step, disabled && styles.stepDisabled, pressed && styles.pressed]}
    >
      <Text style={styles.stepText}>{label}</Text>
    </Pressable>
  );
}

/** The logo art is 600 x 714 px. */
const LOGO_ASPECT = 600 / 714;
const LOGO_HEIGHT = 238;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.felt },
  topBar: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 16, paddingTop: 8 },
  settingsButton: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 8 },
  settingsIcon: { color: colors.text, fontSize: 20 },
  settingsText: { color: colors.text, fontSize: 15, fontWeight: '600' },
  content: { padding: 24, paddingTop: 16 },
  logo: { alignSelf: 'center', marginBottom: 12 },
  subtitle: { color: colors.textDim, textAlign: 'center', marginBottom: 28, fontSize: 15 },
  targetRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, marginBottom: 18 },
  levelRow: {
    flexDirection: 'row',
    alignSelf: 'center',
    backgroundColor: colors.feltDark,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.feltLine,
    padding: 3,
    marginBottom: 24,
  },
  level: { paddingVertical: 8, paddingHorizontal: 18, borderRadius: 19 },
  levelSelected: { backgroundColor: colors.gold },
  levelText: { color: colors.text, fontSize: 15, fontWeight: '600' },
  levelTextSelected: { color: colors.buttonText, fontWeight: '800' },
  targetLabel: { color: colors.text, fontSize: 16 },
  targetValue: { color: colors.gold, fontSize: 28, fontWeight: '800', minWidth: 40, textAlign: 'center' },
  step: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.feltDark,
    borderWidth: 1,
    borderColor: colors.feltLine,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDisabled: { opacity: 0.35 },
  stepText: { color: colors.text, fontSize: 22, fontWeight: '700', lineHeight: 26 },
  mode: {
    backgroundColor: colors.feltDark,
    borderRadius: 16,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.feltLine,
  },
  pressed: { opacity: 0.8 },
  modeTitle: { color: colors.text, fontSize: 22, fontWeight: '800' },
  modeText: { color: colors.textDim, marginTop: 4, fontSize: 14 },
});
