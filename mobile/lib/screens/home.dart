import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/files.dart';
import '../core/format.dart';
import '../core/session.dart';
import '../ui/common.dart';
import '../ui/to_do.dart';
import 'exams.dart';

const _webUrl = String.fromEnvironment('WEB_URL');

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
  Set<String> handedIn,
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
        .select('id, title, due_at, batch_id')
        .gt('due_at', now)
        .order('due_at', ascending: true)
        .limit(20),
    db
        .from('exams')
        .select(
          'id, title, status, opens_at, closes_at, results_published_at, is_on_paper, '
          'exam_attempts(status)',
        )
        .eq('status', 'published')
        .gt('closes_at', now)
        .order('opens_at', ascending: true)
        .limit(5),
  ).wait;
  // Parents may not read the work itself, only that it was handed in.
  final handedIn = assignments.isEmpty
      ? const <Json>[]
      : rowsOf(
          await db.rpc(
            'list_handed_in',
            params: {
              'p_assignment_ids': [for (final row in assignments) row['id']],
            },
          ),
        );
  return (
    handedIn: {for (final row in handedIn) workKey(row['assignment_id'], row['enrollment_id'])},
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
        if (data.students.isNotEmpty) ToDoSection(_toDo(context, session, data)),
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

  List<ToDo> _toDo(BuildContext context, Session session, _FamilyData data) {
    final now = DateTime.now();
    return [
      if (isStudent)
        for (final exam in data.exams)
          if (examState(exam, now) == 'open' &&
              exam['is_on_paper'] != true &&
              rowsOf(exam['exam_attempts']).every((row) => row['status'] == 'in_progress'))
            (
              title: 'Exam: ${exam['title']}',
              note: examTime(exam, now, session.timeZone),
              onTap: () => context.push('/exams/${exam['id']}'),
              isLate: false,
            ),
      for (final student in data.students) ...[
        for (final row in openWork(student, data.assignments, data.handedIn).take(5))
          (
            title: '${_nameOf(student)}${row['title']}',
            note: 'Due ${formatDateTime(row['due_at'], session.timeZone)}',
            onTap: () => context.push('/assignments/${row['id']}'),
            isLate: false,
          ),
        if (_sum(data, student, 'overdue') > 0)
          (
            title:
                '${_nameOf(student)}${formatMoney(_sum(data, student, 'overdue'), session.currency)} to pay',
            note: 'The date for paying has passed.',
            onTap: () => context.push('/fees'),
            isLate: true,
          ),
      ],
    ];
  }

  String _nameOf(Json student) => isStudent ? '' : '${student['full_name']}: ';

  num _sum(_FamilyData data, Json student, String key) => data.invoices
      .where((row) => row['student_id'] == student['id'])
      .fold<num>(0, (total, row) => total + (row[key] ?? 0));

  Widget _student(BuildContext context, Session session, _FamilyData data, Json student) {
    final enrollments = rowsOf(student['enrollments']);
    final active = enrollments.where((row) => row['status'] == 'active').toList();
    final own = {for (final row in enrollments) row['id']};
    final current = {for (final row in active) row['id']};
    num sum(String key) => _sum(data, student, key);
    final latest = data.results.where((row) => own.contains(row['enrollment_id'])).firstOrNull;
    return Section(
      title: isStudent ? 'How it goes' : student['full_name'],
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
      ],
    );
  }
}

String workKey(String assignmentId, String enrollmentId) => '$assignmentId $enrollmentId';

/// The assignments of the student's batches that are not handed in.
Iterable<Json> openWork(Json student, List<Json> assignments, Set<String> handedIn) {
  final active = rowsOf(student['enrollments']).where((row) => row['status'] == 'active');
  return assignments.where(
    (row) => active.any(
      (enrollment) =>
          enrollment['batch_id'] == row['batch_id'] &&
          !handedIn.contains(workKey(row['id'], enrollment['id'])),
    ),
  );
}

final _teacherProvider =
    FutureProvider.autoDispose<({int assignments, int papers, int classes, int leaves})>((
      ref,
    ) async {
      final session = await requireSession(ref);
      final (unmarked, papers, classes, leaves) = await (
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
        db.rpc(
          'list_attendance_classes',
          params: {'p_institute_id': session.instituteId, 'p_on': session.today},
        ),
        db.from('leave_requests').count().eq('status', 'pending').gte('ends_on', session.today),
      ).wait;
      return (
        assignments: unmarked as int,
        papers: papers,
        classes: rowsOf(classes).where((row) => row['session_status'] != 'submitted').length,
        leaves: leaves,
      );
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
      ToDoSection([
        ...countedToDo(
          data.classes,
          'class today without attendance',
          'classes today without attendance',
          note: 'Take it during the class.',
          onTap: () => context.push('/attendance'),
        ),
        ...countedToDo(
          data.assignments,
          'assignment to mark',
          'assignments to mark',
          note: 'Open the assignment to mark it.',
          onTap: () => context.push('/assignments'),
        ),
        ...countedToDo(
          data.papers,
          'exam paper to mark',
          'exam papers to mark',
          note: 'Opens the website.',
          onTap: () => runAction(context, () => openLink('$_webUrl/exams')),
        ),
        ...countedToDo(
          data.leaves,
          'student asks for leave',
          'students ask for leave',
          note: 'Approve or reject.',
          onTap: () => context.push('/leave'),
        ),
      ]),
      Section(
        children: [
          ListTile(
            leading: const Icon(Icons.how_to_reg_outlined),
            title: const Text('Take attendance'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => context.push('/attendance'),
          ),
          ListTile(
            leading: const Icon(Icons.help_outline),
            title: const Text('How it works'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => context.push('/how-it-works'),
          ),
        ],
      ),
    ],
  );
}

/// What waits in the office, as on the website. Row-Level Security limits each count.
final _officeProvider = FutureProvider.autoDispose<Map<String, int>>((ref) async {
  final session = await requireSession(ref);
  bool isOne(Set<String> roles) => roles.intersection(session.roles).isNotEmpty;
  const admin = 'administrator';
  final counts = <String, Future<int>>{
    if (isOne({admin, 'admission_staff', 'receptionist'}))
      'followups': db
          .from('enquiry_followups')
          .select('id, enquiries!inner(status)')
          .isFilter('completed_at', null)
          .lte('next_follow_up_on', session.today)
          .not('enquiries.status', 'in', '(admitted,lost)')
          .count()
          .then((result) => result.count),
    if (isOne({admin, 'admission_staff'})) ...{
      // Some columns are closed for everyone, so this names one.
      'joins': db
          .from('join_requests')
          .select('id')
          .eq('status', 'pending')
          .count()
          .then((result) => result.count),
      'applications': db.from('admission_applications').count().inFilter('status', [
        'submitted',
        'under_review',
      ]),
    },
    if (isOne({admin, 'branch_manager'}))
      'leaves': db
          .from('leave_requests')
          .count()
          .eq('status', 'pending')
          .gte('ends_on', session.today),
    if (isOne({admin, 'receptionist'}))
      'tickets': db.from('help_tickets').count().eq('status', 'open'),
    if (isOne({admin, 'branch_manager', 'accountant'}))
      'overdue': db.from('invoice_balances').count().eq('state', 'overdue'),
  };
  final values = await Future.wait(counts.values);
  return Map.fromIterables(counts.keys, values);
});

class _OfficeHome extends ConsumerWidget {
  const _OfficeHome();

  @override
  Widget build(BuildContext context, WidgetRef ref) => AsyncList(
    provider: _officeProvider,
    refresh: _officeProvider.future,
    builder: (context, counts) {
      VoidCallback website(String path) =>
          () => runAction(context, () => openLink('$_webUrl$path'));
      const note = 'Opens the website.';
      return [
        const _Greeting(),
        ToDoSection([
          ...countedToDo(
            counts['followups'] ?? 0,
            'person to call back',
            'people to call back',
            note: note,
            onTap: website('/enquiries?tab=followups'),
          ),
          ...countedToDo(
            counts['joins'] ?? 0,
            'request to join',
            'requests to join',
            note: note,
            onTap: website('/join-requests?status=pending'),
          ),
          ...countedToDo(
            counts['applications'] ?? 0,
            'application to review',
            'applications to review',
            note: note,
            onTap: website('/applications'),
          ),
          ...countedToDo(
            counts['leaves'] ?? 0,
            'student asks for leave',
            'students ask for leave',
            note: note,
            onTap: website('/leave?status=pending'),
          ),
          ...countedToDo(
            counts['tickets'] ?? 0,
            'open help ticket',
            'open help tickets',
            note: 'Open it to answer.',
            onTap: () => context.push('/helpdesk'),
          ),
          ...countedToDo(
            counts['overdue'] ?? 0,
            'overdue invoice',
            'overdue invoices',
            note: note,
            onTap: website('/fees?state=overdue'),
            isLate: true,
          ),
        ]),
        const Section(
          padded: true,
          children: [
            Text(
              'Admissions, fees, users, reports and settings are on the website. '
              'The app shows you what waits, the calendar and notices.',
            ),
          ],
        ),
      ];
    },
  );
}
