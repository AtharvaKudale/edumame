# EduMame for Android

The Flutter app for students, parents and teachers. It uses the same Supabase project as the website, and the same
Row-Level Security decides what each person sees. Office work stays on the website. iOS comes later from the same code.

## Run it

1. Copy `config/example.json` to `config/live.json` and fill it in. Use the publishable key, never the service-role key.
2. `flutter run --dart-define-from-file=config/live.json`

For the local stack, make `config/local.json` with the address `http://10.0.2.2:28321`, which is this computer as seen
from the emulator. Only debug builds accept an address without HTTPS.

## Check it

- `flutter analyze` and `flutter test`
- On an emulator, against a freshly reset local stack:
  `flutter test integration_test --dart-define-from-file=config/local.json --dart-define=SEED_PASSWORD=<seed password>`

The device test takes the Monday class of the seed, so on other days it checks the empty list instead.

## Build it

`flutter build apk --release --dart-define-from-file=config/live.json`

Until the owner creates an upload key, release builds are signed with the debug key of the computer. They install on a
phone for testing, but Google Play does not accept them.
