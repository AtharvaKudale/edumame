import 'package:edumame/core/session.dart';
import 'package:edumame/main.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import 'sample_data.dart';

/// Uses the app like a person: waits, scrolls, and taps what can be seen.
extension Person on WidgetTester {
  /// Waits for something from the server. pumpAndSettle cannot see requests.
  Future<void> waitFor(Finder finder, {int seconds = 20}) async {
    for (var i = 0; i < seconds * 10; i++) {
      await pump(const Duration(milliseconds: 100));
      if (finder.evaluate().isNotEmpty) return;
    }
    final texts = widgetList<Text>(find.byType(Text)).map((text) => text.data).join(' | ');
    fail('Not found: $finder. On screen: $texts');
  }

  /// Taps once the widget stands still and nothing covers it, like a person would.
  /// The name must not be press: WidgetTester has a press, which keeps the finger down.
  Future<void> tapOn(Finder finder) async {
    await waitFor(finder);
    await ensureVisible(finder.first);
    Rect? last;
    for (var i = 0; i < 50; i++) {
      await pump(const Duration(milliseconds: 100));
      final target = finder.hitTestable();
      final rect = target.evaluate().isEmpty ? null : getRect(target.first);
      // The keyboard can slide over it after the first scroll.
      if (rect == null && i % 10 == 9) await ensureVisible(finder.first);
      if (rect != null && rect == last) break;
      last = rect;
    }
    await tap(finder.hitTestable().first);
    await pump(const Duration(milliseconds: 300));
  }

  Future<void> tapText(String text) => tapOn(find.text(text));

  /// A long list builds only the rows near the screen, so this scrolls down to the row.
  Future<void> tapRow(String text) async {
    await waitFor(find.byType(ListTile));
    final list = find.byType(Scrollable).hitTestable().first;
    await scrollUntilVisible(find.text(text), 250, scrollable: list);
    await tapText(text);
  }

  /// The menu under More is longer than the screen.
  Future<void> openMore(String text) async {
    await tapText('More');
    // The list keeps its place, and the row can be above it.
    final list = find.byType(Scrollable).hitTestable().first;
    state<ScrollableState>(list).position.jumpTo(0);
    await pump(const Duration(milliseconds: 100));
    await scrollUntilVisible(find.text(text), 250, scrollable: list);
    await tapText(text);
  }

  Future<void> choose(String field, String option) async {
    await tapOn(find.byKey(Key(field)));
    await tapOn(find.text(option).last);
  }

  Future<void> write(String field, String text) async {
    await waitFor(find.byKey(Key(field)));
    await ensureVisible(find.byKey(Key(field)));
    await enterText(find.byKey(Key(field)), text);
    await pump(const Duration(milliseconds: 100));
  }

  Future<void> goBack() async {
    await binding.handlePopRoute();
    await pump(const Duration(milliseconds: 600));
  }

  Future<void> startAs(String name) async {
    await db.auth.signOut();
    await pumpWidget(
      ProviderScope(key: UniqueKey(), retry: (_, _) => null, child: const EduMameApp()),
    );
    await waitFor(find.byKey(const Key('email')));
    await enterText(find.byKey(const Key('email')), '$name@example.test');
    await enterText(find.byKey(const Key('password')), password);
    await testTextInput.receiveAction(TextInputAction.done);
    await waitFor(find.textContaining('Welcome, '));
  }
}
