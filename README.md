<p align="center">
  <img src="assets/logo.png" alt="Fanti" width="220">
</p>

<p align="center"><b>Make 11. Take the table.</b></p>

Fanti is a traditional card game for iOS and Android. Play against the computer one on
one, or two against two with a computer partner. The game runs fully offline and
collects no personal data.

## How the game works

- A full 52-card deck. Each player gets 4 cards and 4 cards are dealt face up on the
  table. When all hands are empty, everyone gets 4 more until the deck runs out.
- On your turn you play one card, and you may capture with it:
  - **King** takes a King, **Queen** takes a Queen.
  - **Jack** takes every card on the table except Kings and Queens (other Jacks included).
  - **Any other card** takes table cards that add up to **11** together with it
    (Ace = 1), for example 4 + 4 + 3, 2 + 9 or A + 4 + 6.
- Capturing is optional. A card that captures nothing stays on the table.
- Cards left on the table at the end of the hand go to whoever made the last capture.
- **Scoring per hand** (5 points in all): most cards 2, most clubs 1, 10♦ 1, 2♣ 1.
  A tie for most cards gives nobody those 2 points.
- The first side to reach the target score (11 to 21, chosen on the home screen)
  wins. If both sides reach it in the same hand, the higher score wins; an exact tie
  plays another hand.

## Features

- **1 vs 1** against the computer, or **2 vs 2** with a computer partner sitting opposite
  you. Play goes clockwise, partners share their captured cards, and the dealer rotates
  every hand.
- **Three computer levels:**
  - **Easy** grabs whatever it can and puts down random cards.
  - **Normal** watches what it leaves on the table and saves its Jacks for a good moment.
  - **Hard** also counts every card played. In the last round of a hand it works out
    who holds what and plans for the last capture, most cards and most clubs.
- Animations for dealing, captures and leftover cards, so you can follow every move.
- The rules are shown on first launch and are always available in Settings.
- The privacy policy is in the app and as a web page.

## Tech

- [Expo](https://expo.dev) SDK 58, React Native 0.88, TypeScript
- [Expo Router](https://docs.expo.dev/router/introduction/) for screens
- AsyncStorage for the few settings saved on the device
- Jest for tests

## Getting started

Requires Node.js.

```bash
npm install
npx expo start
```

Then open the app on a phone with a development build or Expo Go, or press `w` to run it
in the browser.

## Checks

```bash
npm run typecheck   # TypeScript
npm run lint        # ESLint
npm test            # game rules, scoring and computer player tests
```

## Building the apps

The apps are built with [EAS](https://docs.expo.dev/eas/), Expo's cloud build service.
You need a free Expo account; the script asks you to log in. It runs the checks above
before every build.

| Command | Result |
|---|---|
| `npm run build:android` | Android `.apk` to install directly on phones |
| `npm run build:ios` | iPhone build for registered devices (paid Apple Developer account) |
| `npm run build:all` | both test builds |
| `npm run build:store:android` | Android App Bundle (`.aab`) for Google Play, optionally uploaded to internal testing as a draft |
| `npm run build:store:ios` | App Store build, optionally uploaded to TestFlight |
| `npm run build:store:all` | both store builds |

Run `./scripts/build-apps.sh` with no option to see every option, including
`android --local`, which builds the APK on your own machine instead of in the cloud.

## Project structure

```
src/
  app/            screens (Expo Router): home, welcome, game, settings, rules, privacy
  game/           game logic, with no UI code
    cards.ts      deck, card helpers, seeded random
    rules.ts      capture rules (11, Jack, King, Queen)
    engine.ts     dealing, turns, scoring, game flow
    ai.ts         computer players (Easy, Normal, Hard)
    __tests__/    tests
  ui/             components: table, cards, animations, dialogs
  settings.tsx    saved settings (target score, level, rules seen)
assets/           app icons and logo (brand/ holds the SVG sources)
scripts/          build script
site/             privacy policy web page (one self-contained HTML file)
```

## Privacy policy

The app's privacy policy lives in two places: `src/ui/PrivacyPolicyContent.tsx` (in the
app) and `site/privacy-policy.html` (to host on the web, for example with GitHub Pages).
Keep the two in step when changing it.

## License

Copyright (c) 2026 Grigor Igitbashyan. All rights reserved. This is proprietary software:
no part of it may be used, copied, modified or distributed without written permission.
See [LICENSE](LICENSE).
