import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { Card } from '../game/cards';
import { CardSize, CARD_SIZES, PlayingCard } from './PlayingCard';

export interface Point {
  x: number;
  y: number;
}

/** A card copy that moves across the screen, drawn above everything else. */
export interface Flight {
  key: string;
  card: Card;
  size: CardSize;
  /** Centre points, in the overlay's coordinates. */
  from: Point;
  to: Point;
  delay: number;
  duration: number;
  /**
   * collect: shrink and fade into a pile, then disappear.
   * show:    grow slightly and stay (a computer's card shown on the table) until removed.
   * deal:    face-down card from the deck to its place, then disappear (the real card appears).
   */
  kind: 'collect' | 'show' | 'deal';
  /** Orange outline while the card is shown as "just played". */
  targeted?: boolean;
}

function FlyingCard({ flight, onDone }: { flight: Flight; onDone: (flight: Flight) => void }) {
  const [progress] = useState(() => new Animated.Value(0));
  const { w, h } = CARD_SIZES[flight.size];

  useEffect(() => {
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: flight.duration,
      delay: flight.delay,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start(({ finished }) => {
      if (finished && flight.kind !== 'show') onDone(flight);
    });
    return () => anim.stop();
    // A flight never changes once created; it is keyed by `flight.key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [flight.from.x - w / 2, flight.to.x - w / 2] });
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [flight.from.y - h / 2, flight.to.y - h / 2] });
  const scale =
    flight.kind === 'collect'
      ? progress.interpolate({ inputRange: [0, 0.2, 1], outputRange: [1, 1.08, 0.55] })
      : flight.kind === 'deal'
        ? progress.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] })
        : progress.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1.1] });
  const opacity =
    flight.kind === 'collect' ? progress.interpolate({ inputRange: [0, 0.75, 1], outputRange: [1, 1, 0] }) : 1;

  return (
    <Animated.View style={[styles.flying, { opacity, transform: [{ translateX }, { translateY }, { scale }] }]}>
      <PlayingCard card={flight.card} size={flight.size} targeted={flight.targeted} faceDown={flight.kind === 'deal'} />
    </Animated.View>
  );
}

export function FlyingCards({ flights, onDone }: { flights: Flight[]; onDone: (flight: Flight) => void }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {flights.map((f) => (
        <FlyingCard key={f.key} flight={f} onDone={onDone} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flying: { position: 'absolute', left: 0, top: 0 },
});
