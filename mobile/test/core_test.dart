import 'dart:async';
import 'dart:io';

import 'package:edumame/core/answer_queue.dart';
import 'package:edumame/core/errors.dart';
import 'package:edumame/core/files.dart';
import 'package:edumame/core/format.dart';
import 'package:edumame/core/session.dart';
import 'package:edumame/screens/assignments.dart';
import 'package:edumame/screens/exams.dart';
import 'package:edumame/screens/home.dart';
import 'package:edumame/screens/live_classes.dart';
import 'package:edumame/screens/planner.dart';
import 'package:edumame/screens/progress.dart';
import 'package:edumame/screens/take_attendance.dart';
import 'package:edumame/ui/form_sheet.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:supabase_flutter/supabase_flutter.dart' hide Session;

Answer text(String value) => (selected: const [], text: value);

void main() {
  setUpAll(loadFormats);

  group('formats', () {
    test('an instant is shown in the time zone of the institute', () {
      expect(formatDateTime('2026-12-28T20:00:00+00:00', 'Asia/Kolkata'), '29 Dec 2026, 01:30');
      expect(formatDate('2026-12-28'), '28 Dec 2026');
      expect(formatDate(null), '–');
    });

    test('every zone name that the database accepts works', () {
      const instant = '2026-12-28T20:00:00+00:00';
      // The website offers this old name for India.
      expect(formatDateTime(instant, 'Asia/Calcutta'), '29 Dec 2026, 01:30');
      expect(formatDateTime(instant, 'UTC'), '28 Dec 2026, 20:00');
      expect(formatDateTime(instant, 'No/Such_Zone'), '28 Dec 2026, 20:00');
    });

    test('counts read like a sentence', () {
      expect(formatCount(1, 'lesson'), '1 lesson');
      expect(formatCount(2, 'lesson'), '2 lessons');
      expect(formatCount(null, 'class', 'classes'), '0 classes');
      expect(formatCount(1, 'class', 'classes'), '1 class');
    });

    test('money follows the currency', () {
      expect(formatMoney(149002, 'INR'), '₹1,49,002.00');
    });

    test('late counts as attended and excused does not count', () {
      expect(
        attendancePercentage([
          {'classes': 10, 'present': 6, 'late': 2, 'excused': 1},
        ]),
        88.9,
      );
      expect(attendancePercentage([]), isNull);
      expect(
        attendancePercentage([
          {'classes': 1, 'present': 0, 'late': 0, 'excused': 1},
        ]),
        isNull,
      );
    });

    test('remaining time', () => expect(formatRemaining(3725), '01:02:05'));
  });

  group('session', () {
    Map<String, dynamic> context(List<String> roles) => {
      'user_id': 'u',
      'full_name': '',
      'email': 'a@example.test',
      'memberships': [
        {
          'institute_id': 'i',
          'institute_name': 'Demo',
          'currency': 'INR',
          'time_zone': 'Asia/Kolkata',
          'today': '2026-12-28',
          'logo_path': null,
          'roles': roles,
        },
      ],
    };

    test('no role means no access', () {
      expect(Session.fromContext(context([])), isNull);
      expect(Session.fromContext(null), isNull);
    });

    test('someone with several roles gets each portal once', () {
      final session = Session.fromContext(
        context(['administrator', 'accountant', 'teacher', 'parent']),
      )!;
      expect(session.portals, [Portal.teacher, Portal.parent, Portal.office]);
      expect(session.name, 'a@example.test');
    });

    test('every staff role of the website gets the office part', () {
      for (final role in [
        'administrator',
        'branch_manager',
        'admission_staff',
        'receptionist',
        'accountant',
        'librarian',
      ]) {
        expect(portalsOf([role]), [Portal.office], reason: role);
      }
    });
  });

  group('errors', () {
    test('shows the detail of our own errors only', () {
      expect(
        describeError(
          const PostgrestException(
            message: 'window_closed',
            code: 'P0001',
            details: 'This exam is closed',
          ),
        ),
        'This exam is closed',
      );
      expect(
        describeError(
          const PostgrestException(
            message: 'column x does not exist',
            code: '42703',
            details: 'secret',
          ),
        ),
        'Something went wrong. Try again.',
      );
    });
  });

  test('a lost connection is named, also when several requests fail together', () async {
    Future<int> fail() async => throw const SocketException('unreachable');
    Object? caught;
    try {
      await (fail(), fail()).wait;
    } catch (error) {
      caught = error;
    }
    expect(describeError(caught!), 'No connection. Check the internet and try again.');
  });

  test('requests that run side by side show the message of the one that failed', () async {
    const refused = PostgrestException(message: 'permission denied', code: '42501');
    Future<int> fail() async => throw refused;
    Future<int> work() async => 1;
    Future<Object> thrownBy(Future<Object?> Function() run) async {
      try {
        await run();
      } catch (error) {
        return error;
      }
      return 'nothing was thrown';
    }

    for (final run in <Future<Object?> Function()>[
      () => (work(), fail()).wait,
      () => (work(), work(), fail()).wait,
      () => (work(), work(), work(), fail()).wait,
      () => (work(), work(), work(), work(), fail()).wait,
      () => (work(), work(), work(), work(), work(), fail()).wait,
      () => [work(), fail()].wait,
    ]) {
      final error = await thrownBy(run);
      expect(error, isA<ParallelWaitError>());
      expect(rootCause(error), refused);
      expect(describeError(error), 'You do not have permission to do this.');
    }
  });

  test('a file to hand in has an allowed type and size', () {
    expect(checkSubmission('PDF', 1000), isNull);
    expect(checkSubmission('exe', 1000), isNotNull);
    expect(checkSubmission(null, 1000), isNotNull);
    expect(checkSubmission('pdf', maxSubmissionBytes + 1), isNotNull);
  });

  test('weeks and months count in plain days', () {
    expect(startOfWeek('2026-12-28'), '2026-12-28');
    expect(startOfWeek('2027-01-03'), '2026-12-28');
    expect(addDays('2026-12-31', 1), '2027-01-01');
    expect(recentMonths('2026-02-28', 3), ['2026-02-01', '2026-01-01', '2025-12-01']);
    expect(formatMonth('2026-12-01'), 'December 2026');
  });

  test('a day starts at midnight at the institute', () {
    final start = startOfDay('2026-12-28', 'Asia/Kolkata');
    expect(start, '2026-12-27T18:30:00.000Z');
    expect(dayOf(start, 'Asia/Kolkata'), '2026-12-28');
    expect(dayOf('2026-12-28T18:29:59Z', 'Asia/Kolkata'), '2026-12-28');
    expect(dayOf('2026-12-28T18:30:00Z', 'Asia/Kolkata'), '2026-12-29');
  });

  test('students can join a live class from 10 minutes before until the end', () {
    final row = {
      'status': 'scheduled',
      'starts_at': '2026-12-28T10:00:00Z',
      'ends_at': '2026-12-28T11:00:00Z',
      'recording_url': null,
    };
    String at(String time) => liveClassState(row, DateTime.parse('2026-12-28T${time}Z'));
    expect(at('09:49:59'), 'coming');
    expect(at('09:50:00'), 'open');
    expect(at('10:59:59'), 'open');
    expect(at('11:00:00'), 'over');
    final now = DateTime.utc(2026, 12, 28, 10);
    expect(liveClassState({...row, 'status': 'cancelled'}, now), 'cancelled');
    expect(
      liveClassState({
        ...row,
        'recording_url': 'https://example.test',
      }, now.add(const Duration(hours: 2))),
      'recorded',
    );
  });

  test('a topic is weak below half of the marks, once there are 3 questions', () {
    expect(isWeakTopic({'questions': 3, 'percentage': 49.9}), isTrue);
    expect(isWeakTopic({'questions': 3, 'percentage': 50}), isFalse);
    expect(isWeakTopic({'questions': 2, 'percentage': 0}), isFalse);
  });

  test('a form names what is missing or out of range', () {
    const minutes = Input(
      'm',
      'Minutes',
      kind: InputKind.number,
      isRequired: false,
      min: 5,
      max: 720,
    );
    expect(checkInput(const Input('t', 'Title'), '  '), 'Fill this in');
    expect(checkInput(const Input('t', 'Title'), 'x'), isNull);
    expect(checkInput(minutes, ''), isNull);
    expect(checkInput(minutes, '4'), 'Enter 5 to 720');
    expect(checkInput(minutes, '5.5'), 'Enter 5 to 720');
    expect(checkInput(minutes, '720'), isNull);
  });

  test('random ids are version 4', () {
    final id = randomId();
    expect(
      id,
      matches(RegExp(r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')),
    );
    expect(randomId(), isNot(id));
  });

  test('only the newest version of each work needs marks', () {
    expect(
      countUnmarked([
        {'assignment_id': 'a', 'enrollment_id': 'x', 'assignment_evaluations': []},
        {'assignment_id': 'a', 'enrollment_id': 'x', 'assignment_evaluations': []},
        {
          'assignment_id': 'a',
          'enrollment_id': 'y',
          'assignment_evaluations': [
            {'submission_id': 's'},
          ],
        },
        {'assignment_id': 'a', 'enrollment_id': 'y', 'assignment_evaluations': []},
      ]),
      1,
    );
  });

  test('returned work waits for the student, not for marks', () {
    expect(
      countUnmarked([
        {
          'assignment_id': 'a',
          'enrollment_id': 'x',
          'assignment_evaluations': [],
          'assignment_returns': [
            {'submission_id': 's'},
          ],
        },
      ]),
      0,
    );
  });

  test('a day just after midnight in India', () {
    expect(formatDay('2026-12-28T20:00:00Z', 'Asia/Kolkata'), '29 Dec 2026');
    expect(formatDay(null, 'Asia/Kolkata'), '–');
  });

  test('the planner shows a child only the exams of its batches', () {
    Json exam(List<String> batches) => {
      'exam_batches': [
        for (final batch in batches) {'batch_id': batch},
      ],
    };
    expect(isExamOf(exam(['a', 'b']), ['b']), isTrue);
    expect(isExamOf(exam(['a']), ['b']), isFalse);
    expect(isExamOf(exam([]), ['b']), isTrue);
  });

  test('the state of an exam', () {
    final exam = {
      'status': 'published',
      'opens_at': '2026-12-28T10:00:00Z',
      'closes_at': '2026-12-28T11:00:00Z',
      'results_published_at': null,
    };
    expect(examState(exam, DateTime.utc(2026, 12, 28, 9)), 'coming');
    expect(examState(exam, DateTime.utc(2026, 12, 28, 10)), 'open');
    expect(examState(exam, DateTime.utc(2026, 12, 28, 11)), 'closed');
    expect(
      examState({...exam, 'status': 'cancelled'}, DateTime.utc(2026, 12, 28, 10)),
      'cancelled',
    );
  });

  test('a class survives the trip through its address', () {
    const target = AttendanceClass(batchId: 'b', subjectId: 's', date: '2026-12-28');
    final parsed = AttendanceClass.parse(Uri.parse(target.location));
    expect(
      (parsed.batchId, parsed.subjectId, parsed.date, parsed.entryId),
      ('b', 's', '2026-12-28', null),
    );
  });

  group('answer queue', () {
    test('sends the newest answer last, one request at a time', () async {
      final sent = <String>[];
      final gate = Completer<void>();
      final queue = AnswerQueue(
        send: (_, answer) async {
          sent.add(answer.text);
          if (sent.length == 1) await gate.future;
        },
        isFinal: (_) => false,
        onChange: (_, _) {},
      );
      queue.add('q', text('one'));
      await Future<void>.delayed(const Duration(milliseconds: 10));
      queue.add('q', text('two'));
      await Future<void>.delayed(const Duration(milliseconds: 10));
      expect(sent, ['one'], reason: 'the second waits for the first');
      gate.complete();
      expect(await queue.flush(), isTrue);
      expect(sent, ['one', 'two']);
      queue.dispose();
    });

    test('keeps an answer after a failure and tries again', () async {
      var tries = 0;
      final states = <SaveState>[];
      final queue = AnswerQueue(
        send: (_, _) async {
          if (++tries == 1) throw TimeoutException('offline');
        },
        isFinal: (_) => false,
        onChange: (_, state) => states.add(state),
        retryAfter: const Duration(milliseconds: 20),
      );
      queue.add('q', text('one'));
      expect(await queue.flush(), isFalse);
      expect(queue.isEmpty, isFalse);
      await Future<void>.delayed(const Duration(milliseconds: 60));
      expect(queue.isEmpty, isTrue);
      expect(states, [SaveState.saving, SaveState.failed, SaveState.saving, SaveState.saved]);
      queue.dispose();
    });

    test('stops when the exam is closed', () async {
      var tries = 0;
      final queue = AnswerQueue(
        send: (_, _) async {
          tries++;
          throw const PostgrestException(message: 'window_closed');
        },
        isFinal: isWindowClosed,
        onChange: (_, _) {},
        retryAfter: const Duration(milliseconds: 5),
      );
      queue.add('q', text('late'));
      await queue.flush();
      await Future<void>.delayed(const Duration(milliseconds: 40));
      expect(tries, 1);
      queue.dispose();
    });
  });

  test('an exam says whether its time is the start or the end', () {
    final exam = {
      'status': 'published',
      'opens_at': '2026-12-28T04:00:00Z',
      'closes_at': '2026-12-28T06:00:00Z',
      'results_published_at': null,
    };
    String at(int hour, [Map<String, dynamic> change = const {}]) =>
        examTime({...exam, ...change}, DateTime.utc(2026, 12, 28, hour), 'Asia/Kolkata');
    expect(at(3), 'Opens 28 Dec 2026, 09:30');
    expect(at(5), 'Open until 28 Dec 2026, 11:30');
    expect(at(7), 'Closed 28 Dec 2026, 11:30');
    expect(at(3, {'status': 'cancelled'}), 'Was planned for 28 Dec 2026, 09:30');
  });

  test('work that waits for marks comes first, and the newest version counts', () {
    Map<String, dynamic> student(String id) => {
      'id': id,
      'students': {'full_name': 'Student $id'},
    };
    Map<String, dynamic> work(String id, int version, {bool isMarked = false}) => {
      'enrollment_id': id,
      'attempt_no': version,
      'assignment_evaluations': isMarked ? {'marks': 5} : null,
    };
    final rows = sortedWork(
      [student('d'), student('c'), student('b'), student('a')],
      // Newest first. Student b was marked, and then handed in again.
      [work('b', 2), work('a', 1, isMarked: true), work('b', 1, isMarked: true), work('d', 1)],
    );
    expect(rows.map((row) => row.enrollment['id']), ['b', 'd', 'a', 'c']);
    expect(rows.first.work!['attempt_no'], 2);
    expect(rows.last.work, isNull);
  });
}
