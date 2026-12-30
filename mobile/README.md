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
- On an emulator, against the local stack:
  `flutter test integration_test/app_test.dart --dart-define-from-file=config/local.json --dart-define=SEED_PASSWORD=<seed password>`

The device test signs in as every role. It first prepares its own records through the API (`sample_data.dart`): a lesson with
a video, an assignment, two exams, an invoice with a payment, a notice, an event and a timetable. Never point it at the
hosted project.

`integration_test/video_test.dart` covers lesson videos, saved videos and live classes. It also needs the website
(`npm run start -- --port 3100` with the settings from `playwright.config.ts`), `npm run video:start` and
`node tests/e2e/fake-video-host.mjs`. Let the emulator reach them with `adb reverse tcp:7880 tcp:7880`, the same for 7881
and 3199, and `adb shell pm grant com.edumame.app android.permission.CAMERA` (and `RECORD_AUDIO`) after installing.

A computer with 16 GB of memory cannot build, run the emulator and run the local stack at full size together. The limits in
`android/gradle.properties` keep the build small. Start the emulator with `-memory 2048`.

## Build it

`flutter build apk --release --dart-define-from-file=config/live.json`

Add `--target-platform android-arm64,android-arm` to leave out the emulator's processor and get a smaller file.

Until the owner creates an upload key, release builds are signed with the debug key of the computer. They install on a
phone for testing, but Google Play does not accept them. An app signed with another key cannot replace them, so testers
must remove this one first.

## Protection of videos

Release builds block screenshots and screen recordings. Debug builds allow them, for tests. The name and email of the viewer
move over each video. Saved videos are encrypted, see D31 in `docs/DECISIONS.md`.

## What stays on the website

In live classes: screen sharing, the whiteboard and recording. Admissions, billing, users, reports, marking exam papers, video notes and
bookmarks, mentoring, certificates, payslips, staff leave, and creating lessons, assignments, exams, live classes and news. Receipts open on the
website. YouTube and Vimeo lessons open in their own app. Notifications appear inside the app, not as push messages.
