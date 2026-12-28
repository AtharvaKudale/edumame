import 'dart:convert';

import 'package:edumame/core/format.dart';
import 'package:edumame/core/session.dart';
import 'package:supabase_flutter/supabase_flutter.dart' hide Session;

import 'sample_video.dart';

const password = String.fromEnvironment('SEED_PASSWORD');

Future<void> signIn(String name) =>
    db.auth.signInWithPassword(email: '$name@example.test', password: password);

/// What the institute prepares on the website, made through the same API and
/// under the same rules. Every title ends with [tag].
Future<void> prepare(String tag) async {
  await signIn('teacher');
  final session = Session.fromContext(await db.rpc('get_my_context'))!;
  // The class of student1 in the seed.
  final own = rowsOf(await db.rpc('list_my_classes'))
      .firstWhere((row) => (row['batch_name'] as String).startsWith('Science'));
  final batch = own['batch_id'] as String;
  final subject = {'subject_id': own['subject_id']};

  Json owned(Json values) => {'institute_id': session.instituteId, ...values};
  Future<String> insert(String table, Json values) async =>
      (await db.from(table).insert(owned(values)).select('id').single())['id'];

  // A module with a lesson and a video.
  final module = await insert('learning_modules', {
    ...subject,
    'course_id': own['course_id'],
    'title': 'Module $tag',
    'position': 1,
  });
  await db.from('module_batches').insert(owned({'module_id': module, 'batch_id': batch}));
  final lesson = await insert('lessons', {
    'module_id': module,
    'title': 'Lesson $tag',
    'body': 'Read this first.',
    'position': 1,
    'status': 'published',
  });
  final path = '${session.instituteId}/$lesson/video-$tag';
  await db.storage
      .from('learning')
      .uploadBinary(
        path,
        base64Decode(sampleVideo),
        fileOptions: const FileOptions(contentType: 'video/webm'),
      );
  await insert('learning_resources', {
    'lesson_id': lesson,
    'kind': 'file',
    'title': 'Recording',
    'storage_path': path,
    'mime_type': 'video/webm',
  });

  await insert('assignments', {
    ...subject,
    'batch_id': batch,
    'title': 'Worksheet $tag',
    'due_at': '2099-01-01T00:00:00Z',
    'max_marks': 10,
    'published_at': DateTime.now().toUtc().toIso8601String(),
  });

  // Two exams with the same questions. One stays open. The other closes soon,
  // because results can only be published after an exam has closed.
  final bank = await insert('question_banks', {...subject, 'name': 'Bank $tag'});
  for (final (kind, prompt, options) in [
    (
      'single',
      'What is 2 + 2?',
      [
        {'body': 'Three', 'is_correct': false},
        {'body': 'Four', 'is_correct': true},
      ],
    ),
    ('short', 'Name a prime number.', <Json>[]),
  ]) {
    await db.rpc(
      'save_question',
      params: {
        'p_bank_id': bank,
        'p_question_id': null,
        'p_kind': kind,
        'p_prompt': prompt,
        'p_topic': null,
        'p_marks': 2,
        'p_options': options,
        'p_model_answer': null,
        'p_explanation': null,
      },
    );
  }
  final questions = await db.from('questions').select('id').eq('bank_id', bank);
  Future<String> makeExam(String title, DateTime closesAt) async {
    final exam = await insert('exams', {
      ...subject,
      'title': title,
      'opens_at': '2026-01-01T00:00:00Z',
      'closes_at': closesAt.toUtc().toIso8601String(),
      'duration_minutes': 30,
      'max_attempts': 1,
      'pass_marks': 1,
    });
    await db.from('exam_batches').insert(owned({'exam_id': exam, 'batch_id': batch}));
    for (final question in questions) {
      await db
          .from('exam_questions')
          .insert(
            owned({
              'exam_id': exam,
              'question_id': question['id'],
              'marks': 2,
              'negative_marks': 0,
              'position': null,
            }),
          );
    }
    await db.rpc('publish_exam', params: {'p_exam_id': exam});
    return exam;
  }

  await makeExam('Exam $tag', DateTime.utc(2099));
  final closesAt = DateTime.now().add(const Duration(seconds: 6));
  final closed = await makeExam('Closed exam $tag', closesAt);
  await signIn('student1');
  final attempt = await db.rpc('start_exam_attempt', params: {'p_exam_id': closed});
  final paper = await db.rpc('get_attempt_paper', params: {'p_attempt_id': attempt}) as Json;
  for (final question in rowsOf(paper['questions'])) {
    final right = rowsOf(question['options']).where((option) => option['body'] == 'Four');
    await db.rpc(
      'save_exam_answer',
      params: {
        'p_attempt_id': attempt,
        'p_exam_question_id': question['exam_question_id'],
        'p_selected_option_ids': [for (final option in right) option['id']],
        'p_answer_text': right.isEmpty ? 'Nine' : null,
      },
    );
  }
  await db.rpc('submit_exam_attempt', params: {'p_attempt_id': attempt});

  final (batchRow, enrollment) = await (
    db.from('batches').select('course_id, academic_year_id').eq('id', batch).single(),
    db.from('enrollments').select('id').eq('batch_id', batch).eq('status', 'active').single(),
  ).wait;

  // The office: notices, the calendar and today's class.
  await signIn('admin');
  await db.rpc(
    'publish_announcement',
    params: {
      'p_institute_id': session.instituteId,
      'p_title': 'Notice $tag',
      'p_body': 'School closes early on Friday.',
      'p_roles': <String>[],
      'p_batch_ids': <String>[],
      'p_expires_on': null,
    },
  );
  await insert('academic_events', {
    'title': 'Sports day $tag',
    'kind': 'event',
    'starts_on': '2098-01-05',
    'ends_on': '2098-01-06',
    'published_at': DateTime.now().toUtc().toIso8601String(),
  });
  final classes = await db.rpc(
    'list_attendance_classes',
    params: {'p_institute_id': session.instituteId, 'p_on': session.today},
  );
  if (rowsOf(classes).isEmpty) {
    final staff = await db
        .from('staff_profiles')
        .select('id')
        .eq('user_id', session.userId)
        .single();
    final timetable = await insert('timetables', {
      'batch_id': batch,
      'effective_from': session.today,
    });
    for (var weekday = 1; weekday <= 7; weekday++) {
      await insert('timetable_entries', {
        ...subject,
        'timetable_id': timetable,
        'weekday': weekday,
        'starts_at': '09:00',
        'ends_at': '10:00',
        'staff_id': staff['id'],
      });
    }
    await db.rpc('publish_timetable', params: {'p_timetable_id': timetable});
  }

  // The accountant: an invoice of 1,000 with one part paid.
  await signIn('accountant');
  final fees = await insert('fee_structures', {
    'name': 'Fees $tag',
    'course_id': batchRow['course_id'],
    'academic_year_id': batchRow['academic_year_id'],
  });
  for (final (name, amount) in const [('Tuition', 900.5), ('Lab', 99.5)]) {
    await insert('fee_structure_items', {
      'fee_structure_id': fees,
      'name': '$name $tag',
      'amount': amount,
    });
  }
  for (final (dueOn, amount) in const [('2026-01-05', 400), ('2098-01-05', 600)]) {
    await insert('fee_structure_terms', {
      'fee_structure_id': fees,
      'due_on': dueOn,
      'amount': amount,
    });
  }
  await db.rpc(
    'set_fee_structure_status',
    params: {'p_fee_structure_id': fees, 'p_status': 'active'},
  );
  final invoice = await db.rpc(
    'issue_invoice',
    params: {'p_enrollment_id': enrollment['id'], 'p_fee_structure_id': fees},
  );
  final micros = DateTime.now().microsecondsSinceEpoch.toRadixString(16).padLeft(12, '0');
  await db.rpc(
    'record_payment',
    params: {
      'p_invoice_id': invoice,
      'p_amount': 450.25,
      'p_method': 'upi',
      'p_reference_no': 'UTR$tag',
      'p_paid_on': session.today,
      'p_idempotency_key': '00000000-0000-4000-8000-${micros.substring(micros.length - 12)}',
    },
  );

  // The teacher marks the closed exam and publishes the results.
  await signIn('teacher');
  final answers = await db.from('exam_answers').select('id, answer_text').eq('attempt_id', attempt);
  final written = answers.firstWhere((row) => row['answer_text'] != null);
  await db.rpc(
    'evaluate_answer',
    params: {'p_answer_id': written['id'], 'p_marks': 0.5, 'p_feedback': 'Nine is 3 x 3.'},
  );
  final wait = closesAt.difference(DateTime.now()) + const Duration(seconds: 1);
  if (!wait.isNegative) await Future<void>.delayed(wait);
  await db.rpc('publish_results', params: {'p_exam_id': closed});
}
