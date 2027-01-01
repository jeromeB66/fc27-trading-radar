# MY COACH — iOS native foundation

This folder starts the native iPhone app track. The existing PWA in `my-coach/` is intentionally preserved.

## Product structure
- Separate personal spaces for Jérôme and Sandy, plus a shared couple area.
- Dashboard with daily goals and a rotating motivational message.
- Health: Apple HealthKit import (permission-based).
- Sport: Jérôme's four-day strength plan; Sandy's walking goal and two weekly swimming sessions.
- Cardio: heart rate, resting heart rate, workout heart-rate samples, and recovery where available.
- Body measurements and weight history with charts.
- Hydration, steps, recipes, and meal planning.

## HealthKit scope
The initial manager requests read access only for steps, heart rate, resting heart rate, active energy, walking/running distance, and workouts. Swimming and strength sessions are represented by HealthKit workouts when the watch/app writes them. Exercise-level sets/reps/load are not guaranteed by Apple Health and must be checked against the watch vendor's export capabilities.

HealthKit requires:
- An iOS app target with the HealthKit capability enabled in Xcode.
- The usage descriptions in Info.plist.
- A physical iPhone, user permission, and Health app data.
- Separate authorization by each user on their own iPhone.

## Important current status
This is source scaffolding, not yet a signed/installable iOS app. No Apple Developer signing, Xcode build, TestFlight distribution, account system, or couple cloud sync has been configured. The existing PWA remains available while the native app is built.
