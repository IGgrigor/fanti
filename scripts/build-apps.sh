#!/usr/bin/env bash
# Builds Fanti with Expo's cloud build service (EAS).
#
# Test builds, installed straight on phones:
#   ./scripts/build-apps.sh android          Android .apk for any Android phone
#   ./scripts/build-apps.sh ios              iPhone build for registered iPhones (paid Apple account)
#   ./scripts/build-apps.sh all              both
#   ./scripts/build-apps.sh android --local  Android .apk built on this Mac instead of in the cloud
#
# Store builds, for Google Play and the App Store (optionally uploaded for you):
#   ./scripts/build-apps.sh store-android    Android App Bundle (.aab) -> Google Play internal testing, as a draft
#   ./scripts/build-apps.sh store-ios        App Store build (.ipa) -> TestFlight
#   ./scripts/build-apps.sh store-all        both
#
# Needs a free Expo account (https://expo.dev/signup); the script asks you to log in.
# The free plan includes a limited number of cloud builds, so don't run it for every small change.
set -euo pipefail

cd "$(dirname "$0")/.."

EAS="npx --yes eas-cli@latest"
TARGET="${1:-}"
LOCAL="${2:-}"

usage() {
  sed -n '2,16p' "$0" | sed 's/^# \{0,1\}//'
  exit 1
}

ask() { # ask "Question?" -> returns 0 for yes
  local answer
  read -r -p "$1 [y/N] " answer
  [[ "$answer" =~ ^[Yy] ]]
}

case "$TARGET" in
  android | ios | all | store-android | store-ios | store-all) ;;
  *) usage ;;
esac
if [[ -n "$LOCAL" && "$LOCAL" != "--local" ]]; then usage; fi
if [[ "$LOCAL" == "--local" && "$TARGET" != "android" ]]; then
  echo "--local is only set up for the Android test build: iPhone builds need Xcode, which this Mac does not have."
  exit 1
fi

echo "==> Checking the project before building (typecheck, lint, tests)"
npm run --silent typecheck
npm run --silent lint
npm test --silent

echo "==> Checking your Expo login"
if ! $EAS whoami >/dev/null 2>&1; then
  echo "You are not logged in to Expo. Create a free account at https://expo.dev/signup if you have none."
  $EAS login
fi
echo "Logged in as $($EAS whoami)"

# The first build also asks for the app's id (for example com.yourname.fanti). It is permanent
# once the app is in the App Store or Google Play, so choose it with care.

# ---------------------------------------------------------------- test builds

build_android() {
  if [[ "$LOCAL" == "--local" ]]; then
    if [[ -z "${ANDROID_HOME:-}" && -d "$HOME/Library/Android/sdk" ]]; then
      export ANDROID_HOME="$HOME/Library/Android/sdk"
    fi
    if [[ -z "${ANDROID_HOME:-}" ]]; then
      echo "Android SDK not found. Install Android Studio, or build in the cloud without --local."
      exit 1
    fi
    mkdir -p builds
    local out="builds/fanti-$(date +%Y%m%d-%H%M).apk"
    echo "==> Building the Android .apk on this Mac (the first build downloads a lot and takes a while)"
    $EAS build --platform android --profile preview --local --output "$out"
    echo "Done: $out"
    echo "Install it by copying it to the phone and opening it, or over USB: adb install \"$out\""
  else
    echo "==> Building the Android .apk in the cloud"
    $EAS build --platform android --profile preview
    echo "Open the link or QR code above on the Android phone to install."
  fi
}

build_ios() {
  cat <<'NOTE'
==> iPhone test build
Installing on a real iPhone needs a paid Apple Developer account ($99/year), and every
iPhone must be registered before the build is made (EAS shows a link/QR code to do that).
A newly registered iPhone can take up to a day or two before Apple accepts it.
NOTE
  if ! ask "Do you have a paid Apple Developer account and want to continue?"; then
    echo "Skipping the iPhone build."
    return
  fi
  if ask "Register an iPhone now (needed once per phone)?"; then
    $EAS device:create
    echo "Open the link above on the iPhone and finish the steps, then come back here."
    read -r -p "Press Enter when the iPhone is registered... "
  fi
  $EAS build --platform ios --profile preview
  echo "Open the link or QR code above on a registered iPhone to install."
}

# ---------------------------------------------------------------- store builds

store_android() {
  cat <<'NOTE'
==> Google Play build (.aab)
Each store build gets a new build number automatically.
To upload it for you, EAS needs:
  - a Google Play developer account ($25 once) with the app already created in the Play Console
  - a Google service account key, which EAS asks for on the first upload
    (how to make one: https://docs.expo.dev/submit/android/)
The upload goes to the internal testing track as a draft: nothing is published until you
roll it out yourself in the Play Console.
NOTE
  local submit=()
  if ask "Upload to Google Play when the build is done?"; then
    submit=(--auto-submit)
  else
    echo "Building only. Download the .aab from the build page and upload it in the Play Console yourself."
  fi
  $EAS build --platform android --profile production ${submit[@]+"${submit[@]}"}
}

store_ios() {
  cat <<'NOTE'
==> App Store build (.ipa)
Needs a paid Apple Developer account ($99/year). Each store build gets a new build number
automatically. EAS asks you to sign in with your Apple ID and sets up signing for you.
The upload goes to TestFlight (Apple's testing area), and EAS creates the app in
App Store Connect if it doesn't exist yet. Sending it for App Store review is a separate
step you do yourself in App Store Connect.
NOTE
  if ! ask "Do you have a paid Apple Developer account and want to continue?"; then
    echo "Skipping the App Store build."
    return
  fi
  local submit=()
  if ask "Upload to TestFlight when the build is done?"; then
    submit=(--auto-submit)
  else
    echo "Building only. You can upload it later with: npx eas-cli@latest submit --platform ios --latest"
  fi
  $EAS build --platform ios --profile production ${submit[@]+"${submit[@]}"}
}

case "$TARGET" in
  android) build_android ;;
  ios) build_ios ;;
  all)
    build_android
    build_ios
    ;;
  store-android) store_android ;;
  store-ios) store_ios ;;
  store-all)
    store_android
    store_ios
    ;;
esac

echo "==> Finished. Builds, downloads and upload status are also listed at https://expo.dev under your account."
