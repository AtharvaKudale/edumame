import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/errors.dart';
import '../core/format.dart';
import '../core/session.dart';
import '../ui/common.dart';
import '../ui/form_sheet.dart';

const _weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

final _studentsProvider = FutureProvider.autoDispose<List<Json>>((ref) async {
  await requireSession(ref);
  return db
      .from('students')
      .select('id, full_name, user_id, enrollments(batch_id, status)')
      .order('full_name', ascending: true);
});

typedef _Week = ({List<Json> tasks, List<({String day, String text, String link})> deadlines});

final _weekProvider = FutureProvider.autoDispose.family<_Week, ({String student, String monday})>((
  ref,
  key,
) async {
  final session = await requireSession(ref);
  final students = await ref.watch(_studentsProvider.future);
  final student = students.firstWhere((row) => row['id'] == key.student);
  final batches = [
    for (final row in rowsOf(student['enrollments']))
      if (row['status'] == 'active') row['batch_id'] as String,
  ];
  final from = startOfDay(key.monday, session.timeZone);
  final until = startOfDay(addDays(key.monday, 7), session.timeZone);
  final (tasks, assignments, exams) = await (
    db
        .from('study_tasks')
        .select('id, title, subject_id, planned_on, minutes, done_at')
        .eq('student_id', key.student)
        .gte('planned_on', key.monday)
        .lte('planned_on', addDays(key.monday, 6))
        .order('created_at', ascending: true),
    db
        .from('assignments')
        .select('id, title, due_at')
        .inFilter('batch_id', batches)
        .gte('due_at', from)
        .lt('due_at', until)
        .order('due_at', ascending: true),
    db
        .from('exams')
        .select('id, title, opens_at, exam_batches(batch_id)')
        .eq('status', 'published')
        .gte('opens_at', from)
        .lt('opens_at', until)
        .order('opens_at', ascending: true),
  ).wait;
  return (
    tasks: tasks,
    deadlines: [
      for (final row in assignments)
        (
          day: dayOf(row['due_at'], session.timeZone),
          text: 'Due: ${row['title']}',
          link: '/assignments/${row['id']}',
        ),
      for (final row in exams)
        if (isExamOf(row, batches))
          (
            day: dayOf(row['opens_at'], session.timeZone),
            text: 'Exam: ${row['title']}',
            link: '/exams/${row['id']}',
          ),
    ],
  );
});

/// A parent sees the exams of every child, so each child gets only those of its own batches.
/// An older server does not tell the batches.
bool isExamOf(Json exam, List<String> batches) {
  final own = rowsOf(exam['exam_batches']);
  return own.isEmpty || own.any((row) => batches.contains(row['batch_id']));
}

/// A change that touches no row was not allowed, or the row is gone.
void _expectChanged(List<Json> rows) {
  if (rows.isEmpty) throw const UserError('This entry was not changed. Load the page again.');
}

class PlannerScreen extends ConsumerStatefulWidget {
  const PlannerScreen({super.key});

  @override
  ConsumerState<PlannerScreen> createState() => _PlannerScreenState();
}

class _PlannerScreenState extends ConsumerState<PlannerScreen> {
  String? _student, _monday;

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(activeSessionProvider);
    final isStudent = ref.watch(portalProvider) == Portal.student;
    final monday = _monday ?? startOfWeek(session.today);
    final students = (ref.watch(_studentsProvider).value ?? const [])
        .where((row) => !isStudent || row['user_id'] == session.userId)
        .toList();
    final student =
        students.where((row) => row['id'] == _student).firstOrNull ?? students.firstOrNull;
    return Scaffold(
      appBar: AppBar(title: const Text('Study planner')),
      floatingActionButton: isStudent && student != null
          ? FloatingActionButton.extended(
              icon: const Icon(Icons.add),
              label: const Text('Add to plan'),
              onPressed: () => _edit(
                (student: student['id'], monday: monday),
                day:
                    session.today.compareTo(monday) >= 0 &&
                        session.today.compareTo(addDays(monday, 6)) <= 0
                    ? session.today
                    : monday,
              ),
            )
          : null,
      body: AsyncList(
        provider: _studentsProvider,
        refresh: _studentsProvider.future,
        builder: (context, _) => [
          if (student == null)
            const EmptyNotice('No student is linked to your account. Ask the institute to link it.')
          else ...[
            if (students.length > 1) ...[
              DropdownButtonFormField<String>(
                isExpanded: true,
                initialValue: student['id'],
                decoration: const InputDecoration(labelText: 'Student'),
                items: [
                  for (final row in students)
                    DropdownMenuItem(value: row['id'] as String, child: Text(row['full_name'])),
                ],
                onChanged: (value) => setState(() => _student = value),
              ),
              const SizedBox(height: 12),
            ],
            Row(
              children: [
                IconButton(
                  tooltip: 'Week before',
                  icon: const Icon(Icons.chevron_left),
                  onPressed: () => setState(() => _monday = addDays(monday, -7)),
                ),
                Expanded(
                  child: Text(
                    '${formatDate(monday)} to ${formatDate(addDays(monday, 6))}',
                    textAlign: TextAlign.center,
                  ),
                ),
                IconButton(
                  tooltip: 'Next week',
                  icon: const Icon(Icons.chevron_right),
                  onPressed: () => setState(() => _monday = addDays(monday, 7)),
                ),
              ],
            ),
            const SizedBox(height: 8),
            _days((student: student['id'], monday: monday), session.today, isStudent),
            // Keeps the last entry clear of the button.
            const SizedBox(height: 72),
          ],
        ],
      ),
    );
  }

  Widget _days(({String student, String monday}) key, String today, bool canWrite) => AsyncPart(
    provider: _weekProvider(key),
    onRetry: () => ref.invalidate(_weekProvider(key)),
    builder: (week) => Column(
      children: [
        for (final (index, name) in _weekdays.indexed)
          _day(key, week, addDays(key.monday, index), name, today, canWrite),
      ],
    ),
  );

  Widget _day(
    ({String student, String monday}) key,
    _Week week,
    String date,
    String name,
    String today,
    bool canWrite,
  ) {
    final subjects = ref.watch(subjectNamesProvider).value ?? const {};
    final due = week.deadlines.where((row) => row.day == date);
    final tasks = week.tasks.where((row) => row['planned_on'] == date);
    return Section(
      title: '$name, ${formatDate(date)}${date == today ? ' (today)' : ''}',
      children: [
        for (final row in due)
          ListTile(
            leading: const Icon(Icons.flag_outlined),
            title: Text(row.text),
            onTap: () => context.push(row.link),
          ),
        for (final row in tasks)
          ListTile(
            leading: Checkbox(
              semanticLabel: 'Done: ${row['title']}',
              value: row['done_at'] != null,
              onChanged: canWrite ? (value) => _setDone(key, row['id'], value == true) : null,
            ),
            title: Text(
              row['title'],
              style: row['done_at'] == null
                  ? null
                  : const TextStyle(decoration: TextDecoration.lineThrough),
            ),
            subtitle: Text(
              [
                ?subjects[row['subject_id']],
                if (row['minutes'] != null) '${row['minutes']} minutes',
                if (row['done_at'] != null) 'done',
              ].join(', '),
            ),
            trailing: canWrite
                ? IconButton(
                    tooltip: 'Remove ${row['title']}',
                    icon: const Icon(Icons.delete_outline),
                    onPressed: () => _remove(key, row),
                  )
                : null,
            onTap: canWrite ? () => _edit(key, day: date, task: row) : null,
          ),
        if (due.isEmpty && tasks.isEmpty) const ListTile(title: Text('Nothing planned')),
      ],
    );
  }

  Future<void> _setDone(({String student, String monday}) key, String id, bool isDone) async {
    await runAction(
      context,
      () async => _expectChanged(
        await db
            .from('study_tasks')
            .update({'done_at': isDone ? DateTime.now().toUtc().toIso8601String() : null})
            .eq('id', id)
            .select('id'),
      ),
      done: isDone ? 'Well done' : 'Open again',
    );
    if (mounted) ref.invalidate(_weekProvider(key));
  }

  Future<void> _remove(({String student, String monday}) key, Json task) async {
    if (!await confirm(context, 'Remove from the plan?', task['title'], 'Remove') || !mounted) {
      return;
    }
    await runAction(
      context,
      () async =>
          _expectChanged(await db.from('study_tasks').delete().eq('id', task['id']).select('id')),
      done: 'Removed from the plan',
    );
    if (mounted) ref.invalidate(_weekProvider(key));
  }

  Future<void> _edit(
    ({String student, String monday}) key, {
    required String day,
    Json? task,
  }) async {
    final institute = ref.read(activeSessionProvider).instituteId;
    final Map<String, String> subjects;
    try {
      subjects = await ref.read(subjectNamesProvider.future);
    } catch (error) {
      if (mounted) await runAction(context, () => throw error);
      return;
    }
    if (!mounted) return;
    final isSaved = await showFormSheet(
      context,
      title: task == null ? 'Add to the plan' : 'Change the plan',
      submitLabel: 'Save',
      inputs: [
        Input('title', 'What to study', initial: task?['title']),
        Input(
          'subject_id',
          'Subject',
          kind: InputKind.choice,
          isRequired: false,
          options: subjects,
          initial: task?['subject_id'],
        ),
        Input('planned_on', 'Day', kind: InputKind.date, initial: day),
        Input(
          'minutes',
          'Minutes',
          kind: InputKind.number,
          isRequired: false,
          min: 5,
          max: 720,
          initial: task?['minutes']?.toString(),
        ),
      ],
      onSubmit: (values) async {
        final row = {
          'title': values['title'],
          'subject_id': values['subject_id'],
          'planned_on': values['planned_on'],
          'minutes': values['minutes'] == null ? null : int.parse(values['minutes']!),
        };
        final table = db.from('study_tasks');
        _expectChanged(
          await (task == null
                  ? table.insert({...row, 'student_id': key.student, 'institute_id': institute})
                  : table.update(row).eq('id', task['id']))
              .select('id'),
        );
      },
    );
    if (isSaved && mounted) ref.invalidate(_weekProvider(key));
  }
}
