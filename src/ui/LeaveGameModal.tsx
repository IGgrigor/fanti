import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from './theme';

interface Props {
  visible: boolean;
  names: [string, string];
  scores: [number, number];
  onStay: () => void;
  onLeave: () => void;
}

/** Asks before leaving a game in progress, in the same style as the hand result. */
export function LeaveGameModal({ visible, names, scores, onStay, onLeave }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onStay}>
      <Pressable style={styles.backdrop} onPress={onStay} accessibilityLabel="Keep playing">
        {/* Taps inside the box must not reach the backdrop. */}
        <Pressable style={styles.box} onPress={() => {}} accessible={false}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>?</Text>
          </View>
          <Text style={styles.title} accessibilityRole="header">
            Leave this game?
          </Text>
          <View style={styles.score}>
            <Text style={[styles.scoreName, { color: colors.us }]}>{names[0]}</Text>
            <Text style={[styles.scoreValue, { color: colors.us }]}>{scores[0]}</Text>
            <Text style={styles.scoreDash}>:</Text>
            <Text style={[styles.scoreValue, { color: colors.them }]}>{scores[1]}</Text>
            <Text style={[styles.scoreName, { color: colors.them }]}>{names[1]}</Text>
          </View>
          <Text style={styles.message}>{"This game won't be saved."}</Text>
          <View style={styles.buttons}>
            <Pressable
              onPress={onLeave}
              accessibilityRole="button"
              style={({ pressed }) => [styles.button, styles.leave, pressed && styles.pressed]}
            >
              <Text style={[styles.buttonText, styles.leaveText]}>Leave</Text>
            </Pressable>
            <Pressable
              onPress={onStay}
              accessibilityRole="button"
              style={({ pressed }) => [styles.button, styles.stay, pressed && styles.pressed]}
            >
              <Text style={styles.buttonText}>Keep playing</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 28 },
  box: {
    backgroundColor: colors.feltDark,
    borderRadius: 20,
    paddingTop: 34,
    paddingHorizontal: 20,
    paddingBottom: 20,
    borderWidth: 1,
    borderColor: colors.feltLine,
    alignItems: 'center',
    marginTop: 28,
  },
  badge: {
    position: 'absolute',
    top: -28,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.gold,
    borderWidth: 4,
    borderColor: colors.feltDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: colors.feltDark, fontSize: 28, fontWeight: '900', lineHeight: 32 },
  title: { color: colors.text, fontSize: 22, fontWeight: '800', textAlign: 'center' },
  score: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: colors.felt,
  },
  scoreName: { fontSize: 15, fontWeight: '700' },
  scoreValue: { fontSize: 22, fontWeight: '900' },
  scoreDash: { color: colors.textDim, fontSize: 20, fontWeight: '700' },
  message: { color: colors.textDim, fontSize: 15, textAlign: 'center', marginTop: 12 },
  buttons: { flexDirection: 'row', gap: 12, marginTop: 20, alignSelf: 'stretch' },
  button: { flex: 1, paddingVertical: 12, borderRadius: 22, alignItems: 'center' },
  stay: { backgroundColor: colors.button },
  leave: { borderWidth: 1, borderColor: colors.them },
  pressed: { opacity: 0.8 },
  buttonText: { color: colors.buttonText, fontWeight: '800', fontSize: 16 },
  leaveText: { color: colors.them, fontWeight: '700' },
});
