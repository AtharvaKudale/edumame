import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/format.dart';
import '../core/session.dart';
import '../ui/common.dart';
import 'take_attendance.dart';

/// Teachers take attendance here. Students and parents read theirs.
class AttendanceScreen extends ConsumerWidget {
  const AttendanceScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) => Scaffold(
    appBar: AppBar(title: const Text('Attendance')),
    body: ref.watch(portalProvider) == Portal.teacher
        ? const ClassesBody()
        : const FamilyAttendanceBody(),
  );
}

typedef _FamilyAttendance = ({
  List<Json> enrollments,
  List<Json> totals,
  List<Json> exceptions,
  Map<String, String> subjects,
});

final _familyAttendanceProvider = FutureProvider.autoDispose<_FamilyAttendance>((ref) async {
  await requireSession(ref);
  final (enrollments, totals, exceptions, subjects) = await (
    db
        .from('enrollments')
        .select('id, status, students!inner(full_name), batches(name, courses(name))')
        .order('enrolled_on', ascending: false),
    db.from('attendance_totals').select('*'),
    db
        .from('attendance_records')
        .select(
          'id, enrollment_id, status, remarks, attendance_sessions!inner(held_on, subject_id)',
        )
        .neq('status', 'present')
        .order('created_at', ascending: false)
        .limit(50),
    ref.watch(subjectNamesProvider.future),
  ).wait;
  return (enrollments: enrollments, totals: totals, exceptions: exceptions, subjects: subjects);
});

class FamilyAttendanceBody extends StatelessWidget {
  const FamilyAttendanceBody({super.key});

  @override
  Widget build(BuildContext context) => AsyncList(
    provider: _familyAttendanceProvider,
    refresh: _familyAttendanceProvider.future,
    builder: (context, data) => [
      if (data.enrollments.isEmpty) const EmptyNotice('No enrollments.'),
      for (final enrollment in data.enrollments) ..._enrollment(data, enrollment),
    ],
  );

  List<Widget> _enrollment(_FamilyAttendance data, Json enrollment) {
    bool isOwn(Json row) => row['enrollment_id'] == enrollment['id'];
    final totals = data.totals.where(isOwn).toList();
    final exceptions = data.exceptions.where(isOwn).toList();
    final batch = enrollment['batches'];
    return [
      Section(
        title:
            '${enrollment['students']['full_name']}, ${batch?['courses']?['name'] ?? ''} ${batch?['name'] ?? ''}',
        children: [
          ListTile(
            title: const Text('Total'),
            trailing: Text(
              formatPercentage(attendancePercentage(totals)),
              style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w600),
            ),
          ),
          for (final row in totals)
            ListTile(
              title: Text(data.subjects[row['subject_id']] ?? '–'),
              subtitle: Text(
                '${formatCount(row['classes'], 'class', 'classes')}: ${row['present']} present, ${row['late']} late, '
                '${row['absent']} absent, ${row['excused']} excused',
              ),
              trailing: Text(formatPercentage(attendancePercentage([row]))),
            ),
        ],
      ),
      if (exceptions.isNotEmpty)
        Section(
          title: 'Absent, late or excused',
          children: [
            for (final row in exceptions)
              ListTile(
                title: Text(formatDate(row['attendance_sessions']['held_on'])),
                subtitle: Text(
                  [
                    data.subjects[row['attendance_sessions']['subject_id']] ?? '–',
                    if (row['remarks'] != null) row['remarks'],
                  ].join('\n'),
                ),
                trailing: StatusChip(row['status']),
              ),
          ],
        ),
    ];
  }
}

final _dateProvider = NotifierProvider.autoDispose<_ClassDate, String>(_ClassDate.new);

class _ClassDate extends Notifier<String> {
  @override
  // Only a new day replaces the date that the teacher chose.
  String build() => ref.watch(activeSessionProvider.select((session) => session.today));
  void choose(String date) => state = date;
}

final classesProvider = FutureProvider.autoDispose<List<Json>>((ref) async {
  final session = await requireSession(ref);
  return rowsOf(
    await db.rpc(
      'list_attendance_classes',
      params: {'p_institute_id': session.instituteId, 'p_on': ref.watch(_dateProvider)},
    ),
  );
});

/// The teacher's classes on a day, from the published timetable.
class ClassesBody extends ConsumerWidget {
  const ClassesBody({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final date = ref.watch(_dateProvider);
    final today = DateTime.parse(ref.watch(activeSessionProvider).today);
    return AsyncList(
      provider: classesProvider,
      refresh: classesProvider.future,
      builder: (context, rows) => [
        Align(
          alignment: Alignment.centerLeft,
          child: OutlinedButton.icon(
            icon: const Icon(Icons.event_outlined),
            label: Text(formatDate(date)),
            onPressed: () async {
              final chosen = await showDatePicker(
                context: context,
                initialDate: DateTime.parse(date),
                firstDate: DateTime(today.year - 1),
                lastDate: today,
              );
              if (chosen != null) ref.read(_dateProvider.notifier).choose(isoDate(chosen));
            },
          ),
        ),
        const SizedBox(height: 16),
        if (rows.isEmpty) const EmptyNotice('No classes on this day.'),
        for (final row in rows)
          Section(
            children: [
              ListTile(
                title: Text('${row['batch_name']}: ${row['subject_name']}'),
                subtitle: Text('${formatTime(row['starts_at'])} to ${formatTime(row['ends_at'])}'),
                trailing: row['session_status'] == null
                    ? const Icon(Icons.chevron_right)
                    : StatusChip(row['session_status']),
                onTap: () => context.push(
                  AttendanceClass(
                    batchId: row['batch_id'],
                    subjectId: row['subject_id'],
                    date: date,
                    entryId: row['entry_id'],
                  ).location,
                ),
              ),
            ],
          ),
      ],
    );
  }
}
