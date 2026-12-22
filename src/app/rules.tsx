import { ScrollView } from 'react-native';

import { useSettings } from '../settings';
import { RulesContent } from '../ui/RulesContent';

export default function Rules() {
  const { settings } = useSettings();
  return (
    <ScrollView contentContainerStyle={{ padding: 24 }}>
      <RulesContent target={settings.target} />
    </ScrollView>
  );
}
