import { StyleSheet, Text, View } from 'react-native';

import { colors } from './theme';

/**
 * Who publishes the app and how to reach them. These appear in the policy below.
 * TODO: replace the placeholders before publishing to the App Store or Google Play.
 *
 * The same policy is published on the web as site/privacy-policy.html: change both together.
 */
export const PRIVACY = {
  publisher: '[Publisher name]',
  contactEmail: '[contact email]',
  effectiveDate: 'December 18, 2026',
};

const sections: { title: string; body: string[] }[] = [
  {
    title: 'Summary',
    body: [
      'Fanti is an offline card game. It does not collect, send or share any personal information. There are no accounts, no ads, no analytics and no tracking.',
    ],
  },
  {
    title: 'What is stored on your device',
    body: [
      'The app saves a few game settings on your device: the points needed to win, the computer level, and whether you have already seen the rules. These settings never leave your device and are deleted when you uninstall the app.',
      'Games in progress are not saved.',
    ],
  },
  {
    title: 'What we collect',
    body: [
      'Nothing. The game runs entirely on your device and does not need an internet connection. It does not ask for access to your contacts, photos, camera, microphone or location.',
    ],
  },
  {
    title: 'App stores',
    body: [
      'Apple (App Store) and Google (Google Play) may collect information when you download or use apps, such as download counts or crash reports you agree to share. That is covered by their own privacy policies, not this one.',
    ],
  },
  {
    title: 'Children',
    body: [
      'Fanti is suitable for all ages. Because the app collects no personal information, it collects none from children.',
    ],
  },
  {
    title: 'Changes to this policy',
    body: [
      'If this policy changes, the new version will be included in an app update with a new effective date.',
    ],
  },
  {
    title: 'Contact',
    body: [`Questions about this policy: ${PRIVACY.publisher}, ${PRIVACY.contactEmail}.`],
  },
];

export function PrivacyPolicyContent() {
  return (
    <View>
      <Text style={styles.date}>Effective {PRIVACY.effectiveDate}</Text>
      {sections.map((section) => (
        <View key={section.title} style={styles.section}>
          <Text style={styles.title} accessibilityRole="header">
            {section.title}
          </Text>
          {section.body.map((paragraph) => (
            <Text key={paragraph} style={styles.body}>
              {paragraph}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  date: { color: colors.textDim, fontSize: 13, marginBottom: 16 },
  section: { marginBottom: 18 },
  title: { color: colors.text, fontSize: 17, fontWeight: '700', marginBottom: 6 },
  body: { color: colors.textDim, fontSize: 15, lineHeight: 21, marginBottom: 6 },
});
