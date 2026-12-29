import 'package:edumame/core/format.dart';
import 'package:edumame/core/session.dart';
import 'package:edumame/main.dart';
import 'package:edumame/ui/common.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:supabase_flutter/supabase_flutter.dart' hide Session;
import 'package:qr_flutter/qr_flutter.dart';
import 'package:video_player/video_player.dart';

import 'sample_data.dart';

// Runs on a device against the local Supabase stack with its synthetic seed.
// See mobile/README.md.
const _url = String.fromEnvironment('SUPABASE_URL');
const _key = String.fromEnvironment('SUPABASE_PUBLISHABLE_KEY');

extension on WidgetTester {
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
    await scrollUntilVisible(
      find.text(text),
      250,
      scrollable: find.byType(Scrollable).hitTestable().first,
    );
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

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  final tag = DateTime.now().millisecondsSinceEpoch.toRadixString(36);

  setUpAll(() async {
    await loadFormats();
    await Supabase.initialize(url: _url, publishableKey: _key);
    await prepare(tag);
  });

  testWidgets('a wrong password is refused', (tester) async {
    await db.auth.signOut();
    await tester.pumpWidget(const ProviderScope(child: EduMameApp()));
    await tester.waitFor(find.byKey(const Key('email')));
    await tester.enterText(find.byKey(const Key('email')), 'student1@example.test');
    await tester.enterText(find.byKey(const Key('password')), 'wrong-password-1');
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.waitFor(find.text('The email or password is not correct.'));
  });

  testWidgets('a student learns, hands in work and writes an exam', (tester) async {
    await tester.startAs('student1');

    await tester.tapText('Learning');
    await tester.tapRow('Module $tag');
    await tester.tapText('Lesson $tag');
    await tester.waitFor(find.text('Read this first.'));
    await tester.waitFor(find.byType(VideoPlayer));
    await tester.tapOn(find.byKey(const Key('play')));
    final player = tester.widget<VideoPlayer>(find.byType(VideoPlayer)).controller;
    await tester.pump(const Duration(milliseconds: 500));
    expect(player.value.hasError, isFalse);
    expect(player.value.duration, greaterThan(Duration.zero));
    await tester.tapText('Mark as done');
    await tester.waitFor(find.text('Mark as not done'));
    await tester.goBack();
    await tester.waitFor(find.text('Done'));
    await tester.goBack();

    await tester.tapOn(find.text('Assignments').last);
    await tester.tapRow('Worksheet $tag');
    await tester.waitFor(find.byKey(const Key('answer')));
    await tester.enterText(find.byKey(const Key('answer')), 'x = 4');
    await tester.tapOn(find.widgetWithText(FilledButton, 'Hand in'));
    await tester.waitFor(find.text('Version 1'));
    await tester.goBack();

    await tester.openMore('Exams');
    await tester.tapRow('Exam $tag');
    await tester.tapOn(find.widgetWithText(FilledButton, 'Start exam'));
    await tester.tapOn(find.widgetWithText(FilledButton, 'Start'));
    await tester.waitFor(find.bySemanticsLabel('Picture for question 1'));
    await tester.tapText('Four');
    await tester.waitFor(find.text('Saved'));
    await tester.waitFor(find.text('Take a photo'));
    await tester.enterText(find.byType(TextField), 'Seven');
    await tester.waitFor(find.text('2 of 2 answered'));

    // Leaving keeps the answers, and the student can go on.
    await tester.goBack();
    await tester.tapOn(find.widgetWithText(FilledButton, 'Leave'));
    await tester.tapOn(find.widgetWithText(FilledButton, 'Continue'));
    await tester.waitFor(find.text('2 of 2 answered'));
    await tester.waitFor(find.text('Seven'));
    await tester.tapOn(find.byKey(const Key('submit')));
    await tester.tapOn(find.widgetWithText(FilledButton, 'Hand in').last);
    await tester.waitFor(find.textContaining('1 of 1 used', findRichText: true));
    await tester.waitFor(find.textContaining('Handed in'));

    final stored = await db
        .from('exam_attempts')
        .select('status, exams!inner(title)')
        .eq('exams.title', 'Exam $tag');
    expect(stored.single['status'], isNot('in_progress'));
  });

  testWidgets('a timed section closes and the next one opens by itself', (tester) async {
    await tester.startAs('student1');
    await tester.openMore('Exams');
    await tester.tapRow('Timed exam $tag');
    await tester.tapOn(find.widgetWithText(FilledButton, 'Start exam'));
    await tester.tapOn(find.widgetWithText(FilledButton, 'Start'));
    await tester.waitFor(find.text('Section 1 of 2: Part 1'));
    // Only the last section can be handed in.
    expect(find.byKey(const Key('submit')), findsNothing);
    final isFirstWritten = find.text('Four').evaluate().isEmpty;
    Future<void> answer(bool isWritten) =>
        isWritten ? tester.enterText(find.byType(TextField), 'Seven') : tester.tapText('Four');
    await answer(isFirstWritten);
    await tester.waitFor(find.text('Saved'));
    await tester.waitFor(find.text('Section 2 of 2: Part 2'), seconds: 75);
    await tester.waitFor(find.text('0 of 1 answered'));
    await answer(!isFirstWritten);
    await tester.waitFor(find.text('Saved'));
    await tester.tapOn(find.byKey(const Key('submit')));
    await tester.tapOn(find.widgetWithText(FilledButton, 'Hand in').last);
    await tester.waitFor(find.textContaining('Handed in'));
    final answers = await db
        .from('exam_attempts')
        .select('status, exams!inner(title)')
        .eq('exams.title', 'Timed exam $tag');
    expect(answers.single['status'], isNot('in_progress'));
  });

  testWidgets('a student plans, asks, applies for leave and shows the card', (tester) async {
    await tester.startAs('student1');
    await tester.openMore('Live classes');
    await tester.tapRow('Live $tag');
    await tester.waitFor(find.widgetWithText(FilledButton, 'Join class'));
    await tester.goBack();
    await tester.goBack();

    await tester.openMore('Doubts and discussions');
    await tester.tapText('Ask or discuss');
    await tester.waitFor(find.byKey(const Key('class')));
    await tester.tapOn(find.byKey(const Key('class')));
    await tester.tapOn(find.textContaining('Mathematics').last);
    await tester.write('title', 'Doubt $tag');
    await tester.write('body', 'Why is 1 not prime?');
    await tester.tapText('Send');
    await tester.waitFor(find.text('Why is 1 not prime?'));
    await tester.waitFor(find.byKey(const Key('reply')));
    await tester.goBack();
    await tester.goBack();

    await tester.openMore('Study planner');
    await tester.tapText('Add to plan');
    await tester.write('title', 'Revise $tag');
    await tester.write('minutes', '4');
    await tester.tapText('Save');
    await tester.waitFor(find.text('Enter 5 to 720'));
    await tester.write('minutes', '45');
    await tester.tapText('Save');
    final task = find.text('Revise $tag');
    final list = find.byType(Scrollable).hitTestable().first;
    await tester.waitFor(find.textContaining('(today)', skipOffstage: false));
    await tester.scrollUntilVisible(task, 200, scrollable: list);
    await tester.tapOn(
      find.descendant(
        of: find.ancestor(of: task, matching: find.byType(ListTile)),
        matching: find.byType(Checkbox),
      ),
    );
    await tester.waitFor(find.text('45 minutes, done'));
    await tester.goBack();

    await tester.openMore('ID card');
    await tester.waitFor(find.byType(QrImageView));
    await tester.goBack();

    await tester.openMore('Leave');
    await tester.tapText('Apply for leave');
    await tester.write('reason', 'Family visit $tag');
    await tester.tapOn(find.widgetWithText(FilledButton, 'Send'));
    await tester.waitFor(find.textContaining('Family visit $tag'));
    await tester.goBack();

    await tester.openMore('Leaderboard and badges');
    await tester.waitFor(find.textContaining('(you)'));
    await tester.goBack();

    await tester.openMore('Current affairs');
    await tester.waitFor(find.text('News $tag'));
    await tester.goBack();

    await tester.openMore('Helpdesk');
    await tester.tapText('Ask for help');
    await tester.choose('category', 'Login or app');
    await tester.write('title', 'Ticket $tag');
    await tester.write('body', 'The app is slow.');
    await tester.tapText('Send');
    await tester.waitFor(find.text('The app is slow.'));
    await tester.write('reply', 'It works again.');
    await tester.tapOn(find.widgetWithText(FilledButton, 'Send'));
    await tester.waitFor(
      find.byWidgetPredicate(
        (widget) => widget is SelectableText && widget.data == 'It works again.',
      ),
    );
    await tester.goBack();
    await tester.goBack();

    await tester.openMore('Results');
    await tester.waitFor(find.textContaining('percentile'));
    await tester.tapText('Topics to work on');
    await tester.waitFor(find.text('All topics'));
  });

  testWidgets('a teacher answers a doubt and decides about leave', (tester) async {
    await tester.startAs('teacher');
    await tester.openMore('Doubts and discussions');
    await tester.tapRow('Doubt $tag');
    await tester.write('reply', 'It has one divisor.');
    await tester.tapOn(find.widgetWithText(FilledButton, 'Send'));
    await tester.waitFor(
      find.byWidgetPredicate(
        (widget) => widget is SelectableText && widget.data == 'It has one divisor.',
      ),
    );
    await tester.waitFor(find.widgetWithText(StatusChip, 'Teacher'));
    await tester.goBack();
    await tester.goBack();

    await tester.openMore('Leave');
    final own = find.ancestor(
      of: find.textContaining('Family visit $tag'),
      matching: find.byType(Section),
    );
    await tester.waitFor(own);
    await tester.tapOn(find.descendant(of: own, matching: find.text('Reject')));
    await tester.write('note', 'Exam on that day');
    await tester.tapOn(find.widgetWithText(FilledButton, 'Reject'));
    await tester.waitFor(find.textContaining('Answer: Exam on that day'));
  });

  testWidgets('a student sees a marked paper, fees and notices', (tester) async {
    await tester.startAs('student1');
    await tester.openMore('Results');
    await tester.tapRow('Closed exam $tag');
    await tester.waitFor(find.text('Four (correct) (your answer)'));
    // The pictures push the second question below the screen.
    for (final text in ['Your answer: Nine', 'Feedback: Nine is 3 x 3.']) {
      await tester.scrollUntilVisible(
        find.text(text),
        200,
        scrollable: find.byType(Scrollable).hitTestable().first,
      );
    }
    await tester.goBack();
    await tester.goBack();

    await tester.openMore('Fees and receipts');
    await tester.waitFor(find.byType(ListTile));
    await tester.tapOn(find.byType(ListTile).first);
    await tester.waitFor(find.text('Tuition $tag'));
    await tester.waitFor(find.text('₹549.75'));
    await tester.goBack();
    await tester.goBack();

    await tester.openMore('Calendar');
    await tester.waitFor(find.text('Sports day $tag'));
    await tester.goBack();

    await tester.tapOn(find.byIcon(Icons.notifications_outlined));
    await tester.tapRow('Notice $tag');
    await tester.waitFor(find.text('School closes early on Friday.'));
  });

  testWidgets('a teacher marks work and takes attendance', (tester) async {
    await tester.startAs('teacher');
    await tester.tapOn(find.text('Assignments').last);
    await tester.tapRow('Worksheet $tag');
    await tester.tapText('To mark');
    await tester.waitFor(find.text('x = 4'));
    await tester.enterText(find.byKey(const Key('marks')), '11');
    await tester.tapText('Save marks');
    await tester.waitFor(find.text('Enter marks from 0 to 10'));
    await tester.enterText(find.byKey(const Key('marks')), '9');
    await tester.tapText('Save marks');
    await tester.waitFor(find.text('9 of 10'));
    await tester.goBack();

    await tester.tapText('Classes');
    Finder chip(String status) => find.descendant(
      of: find.ancestor(of: find.textContaining('Aarav Demo'), matching: find.byType(Section)),
      matching: find.widgetWithText(ChoiceChip, status),
    );
    await tester.tapOn(find.textContaining('Mathematics'));
    await tester.waitFor(find.byType(ChoiceChip));
    // A second run on the same day finds the attendance of the first one.
    if (find.text('Submit attendance').evaluate().isNotEmpty) {
      await tester.tapOn(chip('Present'));
      await tester.tapText('Rest present');
      await tester.tapText('Submit attendance');
      await tester.waitFor(find.text('Submitted'));
      await tester.tapOn(find.textContaining('Mathematics'));
    }
    // A student who joined after the first run has no status yet.
    await tester.waitFor(find.byType(ChoiceChip));
    await tester.tapText('Rest present');
    await tester.tapOn(chip('Late'));
    await tester.tapText('Save correction');
    await tester.waitFor(find.text('Write a reason for the correction.'));
    await tester.enterText(find.byType(TextField), 'Came late');
    await tester.tapText('Save correction');
    await tester.waitFor(find.text('Submitted'));
  });

  testWidgets('a parent sees the child, and nothing of the exam', (tester) async {
    await tester.startAs('parent1');
    await tester.waitFor(find.text('Fees to pay'));
    expect(find.text('Assignments'), findsNothing);
    await tester.tapOn(find.text('Attendance').last);
    await tester.waitFor(find.text('Total'));
    await tester.waitFor(find.widgetWithText(StatusChip, 'Late'));
    await tester.tapOn(find.text('Fees').last);
    await tester.waitFor(find.text('Partly paid'));
    await tester.tapOn(find.byType(ListTile).first);
    await tester.waitFor(find.text('Tuition $tag'));
    await tester.waitFor(find.textContaining('Receipt '));
    await tester.goBack();
    await tester.tapOn(find.text('Results').last);
    await tester.waitFor(find.text('Closed exam $tag'));
    await tester.waitFor(find.text('2.5 of 4'));
    await tester.openMore('Study planner');
    await tester.waitFor(find.textContaining('(today)', skipOffstage: false));
    expect(find.text('Add to plan'), findsNothing);
    await tester.goBack();
    await tester.openMore('Live classes');
    await tester.tapRow('Live $tag');
    await tester.waitFor(find.text('Subject'));
    expect(find.text('Join class'), findsNothing);
    expect(await db.from('discussion_topics').select('id').eq('title', 'Doubt $tag'), isEmpty);
    expect(await db.from('help_tickets').select('id').eq('title', 'Ticket $tag'), isEmpty);
    await tester.goBack();
    await tester.goBack();

    // A parent learns that work was handed in, but not the work or its marks.
    await tester.openMore('Assignments');
    await tester.tapRow('Worksheet $tag');
    await tester.waitFor(find.widgetWithText(StatusChip, 'Submitted'));
    expect(find.text('9 of 10'), findsNothing);
    expect(find.text('Hand in'), findsNothing);
    await tester.goBack();
    await tester.goBack();
    await tester.openMore('Exams');
    await tester.tapRow('Exam $tag');
    await tester.waitFor(find.text('Time'));
    expect(find.text('Start exam'), findsNothing);
    // The menu is not the protection. The database refuses as well.
    expect(
      await db
          .from('exam_attempts')
          .select('id, exams!inner(title)')
          .eq('exams.title', 'Exam $tag'),
      isEmpty,
    );
  });

  testWidgets('a receptionist can use the app', (tester) async {
    await tester.startAs('reception');
    await tester.openMore('Helpdesk');
    await tester.tapRow('Ticket $tag');
    await tester.waitFor(find.text('The app is slow.'));
  });

  testWidgets('office staff get notices and signing out ends the session', (tester) async {
    await tester.startAs('accountant');
    await tester.waitFor(find.textContaining('on the website'));
    await tester.tapText('Notices');
    await tester.waitFor(find.text('Notice $tag'));
    await tester.openMore('Sign out');
    await tester.tapOn(find.widgetWithText(FilledButton, 'Sign out'));
    await tester.waitFor(find.byKey(const Key('email')));
    expect(db.auth.currentSession, isNull);
  });
}
