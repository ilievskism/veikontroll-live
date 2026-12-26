#!/usr/bin/env bash
# Tilpasser iOS-prosjektet som Capacitor lager: navn, posisjonstillatelse, ikon, oppstartsbilde,
# skjermen slukker ikke mens appen er åpen, og opplesning virker også når lydløs-bryteren er på.
set -euo pipefail
cd ios/App
PL=App/Info.plist
pb(){ /usr/libexec/PlistBuddy -c "$1" "$PL" 2>/dev/null || true; }
pb "Delete :CFBundleDisplayName"; pb "Add :CFBundleDisplayName string Veikontroll"
pb "Delete :NSLocationWhenInUseUsageDescription"; pb "Add :NSLocationWhenInUseUsageDescription string Veikontroll bruker posisjonen din for å vise politi, vegmeldinger og kamera nær deg, og for å varsle om farer foran deg i kjøremodus, også når skjermen er låst."
pb "Delete :NSLocationAlwaysAndWhenInUseUsageDescription"; pb "Add :NSLocationAlwaysAndWhenInUseUsageDescription string Veikontroll bruker posisjonen din i kjøremodus for å varsle om farer foran deg, også når skjermen er låst. Posisjonen blir bare på telefonen."
# Bakgrunnsvarsler (plugin veikontroll-bakgrunn): GPS og opplesning fortsetter med låst skjerm i kjøremodus.
pb "Delete :UIBackgroundModes"; pb "Add :UIBackgroundModes array"
pb "Add :UIBackgroundModes:0 string location"; pb "Add :UIBackgroundModes:1 string audio"
pb "Delete :ITSAppUsesNonExemptEncryption"; pb "Add :ITSAppUsesNonExemptEncryption bool false"
pb "Delete :UIStatusBarStyle"; pb "Add :UIStatusBarStyle string UIStatusBarStyleLightContent"
pb "Delete :UIViewControllerBasedStatusBarAppearance"; pb "Add :UIViewControllerBasedStatusBarAppearance bool false"
ICON=$(find App/Assets.xcassets/AppIcon.appiconset -name '*.png' | head -1)
if [ -n "$ICON" ]; then cp ../../icon-1024.png "$ICON"; echo "Ikon: $ICON"; else echo "::warning::Fant ikke AppIcon-filen"; fi
for f in $(find App/Assets.xcassets/Splash.imageset -name '*.png' 2>/dev/null); do cp ../../splash.png "$f"; done
AD=App/AppDelegate.swift
if ! grep -q "isIdleTimerDisabled" "$AD"; then
  sed -i '' 's|import UIKit|import UIKit\
import AVFoundation|' "$AD"
  sed -i '' 's|// Override point for customization after application launch.|UIApplication.shared.isIdleTimerDisabled = true\
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio, options: [.mixWithOthers, .duckOthers])|' "$AD"
fi
grep -q "isIdleTimerDisabled" "$AD" && echo "AppDelegate tilpasset" || echo "::warning::Klarte ikke å tilpasse AppDelegate"
/usr/libexec/PlistBuddy -c "Print :UIBackgroundModes" "$PL" | grep -q location && echo "Bakgrunnsposisjon på" || { echo "::error::UIBackgroundModes mangler location"; exit 1; }
grep -q "BakgrunnsvarselPlugin" App/capacitor.config.json && echo "Plugin funnet: BakgrunnsvarselPlugin" || { echo "::error::Capacitor fant ikke BakgrunnsvarselPlugin (packageClassList)"; exit 1; }
