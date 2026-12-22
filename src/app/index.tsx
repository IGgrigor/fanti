import { Redirect, router } from 'expo-router';
import { View } from 'react-native';

import { useSettings } from '../settings';
import { MenuScreen } from '../ui/MenuScreen';
import { colors } from '../ui/theme';

export default function Home() {
  const { settings, loaded, update } = useSettings();
  if (!loaded) return <View style={{ flex: 1, backgroundColor: colors.felt }} />;
  if (!settings.rulesSeen) return <Redirect href="/welcome" />;
  return (
    <MenuScreen
      target={settings.target}
      onTargetChange={(target) => update({ target })}
      level={settings.level}
      onLevelChange={(level) => update({ level })}
      onStart={(mode) => router.push({ pathname: '/game', params: { mode } })}
      onOpenSettings={() => router.push('/settings')}
    />
  );
}
