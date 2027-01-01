import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/format.dart';
import '../core/session.dart';
import '../ui/common.dart';
import 'exams.dart';

class HomeBody extends StatelessWidget {
  const HomeBody(this.portal, {super.key});
  final Portal portal;

  @override
  Widget build(BuildContext context) => switch (portal) {
    Portal.teacher => const _TeacherHome(),
    Portal.office => const _OfficeHome(),
    _ => _FamilyHome(isStudent: portal == Portal.student),
  };
}

class _Greeting extends ConsumerWidget {
  const _Greeting();

  @override
  Widget build(BuildContext context, WidgetRef ref) => Padding(
    padding: const EdgeInsets.only(bottom: 16),
    child: Text(
      'Welcome, ${ref.watch(activeSessionProvider).name}',
      style: Theme.of(context).textTheme.headlineSmall,
    ),
  );
}

typedef _FamilyData = ({
  List<Json> students,
  List<Json> totals,
  List<Json> invoices,
  List<Json> results,
  List<Json> assignments,
  List<Json> exams,
});

final _familyProvider = FutureProvider.autoDispose<_FamilyData>((ref) async {
  await requireSession(ref);
  final now = DateTime.now().toUtc().toIso8601String();
  final (students, totals, invoices, results, assignments, exams) = await (
    db
        .from('students')
        .select('id, full_name, enrollments(id, batch_id, status)')
        .order('full_name', ascending: true),
    db.from('attendance_totals').select('enrollment_id, classes, present, late, excused'),
    db.from('invoice_balances').select('student_id, balance, overdue'),
    db
        .from('exam_results')
        .select('enrollment_id, total_marks, max_marks, exams(title)')
        .order('published_at', ascending: false)
        .limit(50),
    db
        .from('assignments')
        .select('id, title, due_at, batch_id, assignment_submissions(enrollment_id)')
        .gt('due_at', now)
        .order('due_at', ascending: true)
        .limit(20),
    db
        .from('exams')
        .select('id, title, status, opens_at, closes_at, results_published_at')
        .eq('status', 'published')
        .gt('closes_at', now)
        .order('opens_at', ascending: true)
        .limit(5),
  ).wait;
  return (
    students: students,
    totals: totals,
    invoices: invoices,
    results: results,
    assignments: assignments,
    exams: exams,
  );
});

class _FamilyHome extends ConsumerWidget {
  const _FamilyHome({required this.isStudent});
  final bool isStudent;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(activeSessionProvider);
    return AsyncList(
      provider: _familyProvider,
      refresh: _familyProvider.future,
      builder: (context, data) => [
        const _Greeting(),
        if (data.students.isEmpty)
          const EmptyNotice('No student is linked to your account. Ask the institute to link it.'),
        for (final student in data.students) _student(context, session, data, student),
        if (isStudent && data.exams.isNotEmpty)
          Section(
            title: 'Open and coming exams',
            children: [
              for (final exam in data.exams)
                ListTile(
                  title: Text(exam['title']),
                  subtitle: Text(examTime(exam, DateTime.now(), session.timeZone)),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => context.push('/exams/${exam['id']}'),
                ),
            ],
          ),
      ],
    );
  }

  Widget _student(BuildContext context, Session session, _FamilyData data, Json student) {
    final enrollments = rowsOf(student['enrollments']);
    final active = enrollments.where((row) => row['status'] == 'active').toList();
    final own = {for (final row in enrollments) row['id']};
    final current = {for (final row in active) row['id']};
    final batches = {for (final row in active) row['batch_id']};
    final fees = data.invoices.where((row) => row['student_id'] == student['id']);
    num sum(String key) => fees.fold<num>(0, (total, row) => total + (row[key] ?? 0));
    final latest = data.results.where((row) => own.contains(row['enrollment_id'])).firstOrNull;
    final open = data.assignments.where(
      (row) =>
          batches.contains(row['batch_id']) &&
          !rowsOf(row['assignment_submissions'])
              .any((work) => current.contains(work['enrollment_id'])),
    );
    return Section(
      title: isStudent ? 'Overview' : student['full_name'],
      children: [
        ListTile(
          title: const Text('Attendance'),
          trailing: Text(
            formatPercentage(
              attendancePercentage(
                data.totals.where((row) => current.contains(row['enrollment_id'])),
              ),
            ),
          ),
          onTap: () => context.push('/attendance'),
        ),
        ListTile(
          title: const Text('Fees to pay'),
          subtitle: sum('overdue') > 0
              ? Text(
                  '${formatMoney(sum('overdue'), session.currency)} overdue',
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                )
              : null,
          trailing: Text(formatMoney(sum('balance'), session.currency)),
          onTap: () => context.push('/fees'),
        ),
        ListTile(
          title: const Text('Latest result'),
          subtitle: latest == null ? null : Text(latest['exams']?['title'] ?? ''),
          trailing: Text(
            latest == null
                ? '–'
                : '${formatNumber(latest['total_marks'])} of ${formatNumber(latest['max_marks'])}',
          ),
          onTap: () => context.push('/results'),
        ),
        if (isStudent)
          for (final row in open)
            ListTile(
              leading: const Icon(Icons.assignment_outlined),
              title: Text(row['title']),
              subtitle: Text('Due ${formatDateTime(row['due_at'], session.timeZone)}'),
              onTap: () => context.push('/assignments/${row['id']}'),
            ),
      ],
    );
  }
}

final _teacherProvider = FutureProvider.autoDispose<({int assignments, int papers})>((ref) async {
  final session = await requireSession(ref);
  final (unmarked, papers) = await (
    rpcOr(
      'count_unmarked_work',
      {'p_institute_id': session.instituteId},
      () async => countUnmarked(
        await db
            .from('assignment_submissions')
            .select(
              'assignment_id, enrollment_id, '
              'assignment_evaluations(submission_id), assignment_returns(submission_id)',
            )
            .order('attempt_no', ascending: false)
            .limit(1000),
      ),
    ),
    db.from('exam_attempts').count().eq('status', 'submitted'),
  ).wait;
  return (assignments: unmarked as int, papers: papers);
});

/// Only the newest version of each student's work needs marks. Returned work waits for
/// the student. Expects the newest first.
int countUnmarked(List<Json> submissions) {
  final seen = <String>{};
  return submissions
      .where((row) => seen.add('${row['assignment_id']}|${row['enrollment_id']}'))
      .where(
        (row) =>
            rowsOf(row['assignment_evaluations']).isEmpty &&
            rowsOf(row['assignment_returns']).isEmpty,
      )
      .length;
}

class _TeacherHome extends ConsumerWidget {
  const _TeacherHome();

  @override
  Widget build(BuildContext context, WidgetRef ref) => AsyncList(
    provider: _teacherProvider,
    refresh: _teacherProvider.future,
    builder: (context, data) => [
      const _Greeting(),
      Section(
        title: 'Waiting for you',
        children: [
          ListTile(
            title: const Text('Assignments to mark'),
            trailing: Text('${data.assignments}'),
            onTap: () => context.push('/assignments'),
          ),
          ListTile(
            title: const Text('Exam papers to mark'),
            subtitle: const Text('Marked on the website'),
            trailing: Text('${data.papers}'),
          ),
        ],
      ),
      Section(
        children: [
          ListTile(
            leading: const Icon(Icons.how_to_reg_outlined),
            title: const Text('Take attendance'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => context.push('/attendance'),
          ),
        ],
      ),
    ],
  );
}

class _OfficeHome extends StatelessWidget {
  const _OfficeHome();

  @override
  Widget build(BuildContext context) => ListView(
    padding: const EdgeInsets.all(16),
    children: const [
      _Greeting(),
      Section(
        padded: true,
        children: [
          Text(
            'Admissions, fees, users, reports and settings are on the website. '
            'The app shows you the calendar, notices and notifications.',
          ),
        ],
      ),
    ],
  );
}
