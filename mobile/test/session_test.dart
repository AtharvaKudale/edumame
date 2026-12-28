import 'package:edumame/core/session.dart';
import 'package:edumame/ui/common.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:supabase_flutter/supabase_flutter.dart' hide Session;

Session session({String user = 'u', String today = '2026-12-28', Set<String>? roles}) => Session(
  userId: user,
  name: user,
  email: null,
  roles: roles ?? {'teacher', 'parent'},
  instituteId: 'i',
  instituteName: 'Demo',
  logoPath: null,
  currency: 'INR',
  timeZone: 'Asia/Kolkata',
  today: today,
);

void main() {
  late Session? current;
  late ProviderContainer container;

  setUp(() {
    current = session();
    container = ProviderContainer(
      retry: (_, _) => null,
      overrides: [sessionProvider.overrideWith((ref) async => current)],
    );
    addTearDown(container.dispose);
  });

  Future<void> load(Session? next) async {
    current = next;
    container.invalidate(sessionProvider);
    await container.read(sessionProvider.future);
  }

  test('a new day reaches the screens when the session is loaded again', () async {
    await container.read(sessionProvider.future);
    container.listen(activeSessionProvider, (_, _) {});
    expect(container.read(activeSessionProvider).today, '2026-12-28');
    await load(session(today: '2026-12-29'));
    expect(container.read(activeSessionProvider).today, '2026-12-29');
  });

  test('a screen that fades out after signing out still has its session', () async {
    await container.read(sessionProvider.future);
    container.listen(activeSessionProvider, (_, _) {});
    await load(null);
    expect(container.read(activeSessionProvider).userId, 'u');
    expect(container.read(portalProvider), isNull);
    await load(session(user: 'next'));
    expect(container.read(activeSessionProvider).userId, 'next');
  });

  test('a list on that screen shows no error after signing out', () async {
    final names = FutureProvider<String>((ref) async => (await requireSession(ref)).name);
    container.listen(names, (_, _) {});
    expect(await container.read(names.future), 'u');
    await load(null);
    await pumpEventQueue();
    expect(container.read(names).hasError, isFalse);
    expect(container.read(names).value, 'u');
    await load(session(user: 'next'));
    expect(await container.read(names.future), 'next');
  });

  test('the chosen portal stays until someone else signs in or the role ends', () async {
    await container.read(sessionProvider.future);
    container.listen(portalProvider, (_, _) {});
    expect(container.read(portalProvider), Portal.teacher);
    container.read(portalProvider.notifier).choose(Portal.parent);
    await load(session(today: '2026-12-29'));
    expect(container.read(portalProvider), Portal.parent);
    await load(session(roles: {'teacher'}));
    expect(container.read(portalProvider), Portal.teacher);
    await load(session());
    container.read(portalProvider.notifier).choose(Portal.parent);
    await load(session(user: 'next'));
    expect(container.read(portalProvider), Portal.teacher);
  });

  testWidgets('a failed reload keeps the screen and what was typed', (tester) async {
    var isOnline = true;
    final provider = FutureProvider.autoDispose<String>((ref) async {
      if (!isOnline) throw const PostgrestException(message: 'x', code: '42501');
      return 'Loaded';
    });
    await tester.pumpWidget(
      ProviderScope(
        retry: (_, _) => null,
        child: MaterialApp(
          home: Scaffold(
            body: AsyncList(
              provider: provider,
              refresh: provider.future,
              builder: (_, text) => [Text(text), const TextField()],
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'my answer');

    isOnline = false;
    await tester.fling(find.text('Loaded'), const Offset(0, 400), 1000);
    await tester.pumpAndSettle();
    expect(find.text('my answer'), findsOneWidget);
    expect(find.text('Not up to date. You do not have permission to do this.'), findsOneWidget);

    isOnline = true;
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Not up to date'), findsNothing);
    expect(find.text('my answer'), findsOneWidget);
  });
}
