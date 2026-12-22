import { router, useLocalSearchParams } from 'expo-router';

import { Mode } from '../game/engine';
import { useSettings } from '../settings';
import { GameScreen } from '../ui/GameScreen';

export default function Game() {
  const params = useLocalSearchParams<{ mode?: string }>();
  const mode: Mode = params.mode === '2v2' ? '2v2' : '1v1';
  const { settings } = useSettings();
  return (
    <GameScreen
      mode={mode}
      target={settings.target}
      level={settings.level}
      onExit={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  );
}
