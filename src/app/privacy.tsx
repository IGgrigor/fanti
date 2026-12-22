import { ScrollView } from 'react-native';

import { PrivacyPolicyContent } from '../ui/PrivacyPolicyContent';

export default function Privacy() {
  return (
    <ScrollView contentContainerStyle={{ padding: 24 }}>
      <PrivacyPolicyContent />
    </ScrollView>
  );
}
