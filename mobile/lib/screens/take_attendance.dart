import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/errors.dart';
import '../core/format.dart';
import '../core/session.dart';
import '../ui/common.dart';
import 'attendance.dart';

class AttendanceClass {
  const AttendanceClass({
    required this.batchId,
    required this.subjectId,
    required this.date,
    this.entryId,
  });

  factory AttendanceClass.parse(Uri uri) => AttendanceClass(
    batchId: uri.queryParameters['batch'] ?? '',
    subjectId: uri.queryParameters['subject'] ?? '',
    date: uri.queryParameters['date'] ?? '',
    entryId: uri.queryParameters['entry'],
  );

  final String batchId, subjectId, date;
  final String? entryId;

  String get location => Uri(
    path: '/attendance/take',
    queryParameters: {'batch': batchId, 'subject': subjectId, 'date': date, 'entry': ?entryId},
  ).toString();
}

const _statuses = ['present', 'absent', 'late', 'excused'];

typedef _Student = ({String id, String name, String number});

class TakeAttendanceScreen extends ConsumerStatefulWidget {
  const TakeAttendanceScreen(this.target, {super.key});
  final AttendanceClass target;

  @override
  ConsumerState<TakeAttendanceScreen> createState() => _TakeAttendanceScreenState();
}

class _TakeAttendanceScreenState extends ConsumerState<TakeAttendanceScreen> {
  List<_Student>? _students;
  String _title = 'Attendance';
  bool _isSubmitted = false;
  Object? _error;
  final Map<String, String> _status = {};
  final Map<String, String?> _remarks = {};
  final _reason = TextEditingController();

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final target = widget.target;
    try {
      final session = db
          .from('attendance_sessions')
          .select('id, status, attendance_records(enrollment_id, status, remarks)')
          .eq('batch_id', target.batchId)
          .eq('subject_id', target.subjectId)
          .eq('held_on', target.date);
      final (batch, subject, taken, enrollments, leave) = await (
        db.from('batches').select('name, courses(name)').eq('id', target.batchId).single(),
        db.from('subjects').select('name').eq('id', target.subjectId).single(),
        (target.entryId == null
                ? session.isFilter('timetable_entry_id', null)
                : session.eq('timetable_entry_id', target.entryId!))
            .maybeSingle(),
        // The students of that day, also those who left the batch since.
        rpcOr('attendance_students', {'p_batch_id': target.batchId, 'p_on': target.date}, () async {
          final rows = await db
              .from('enrollments')
              .select('id, student_id, students(full_name, admission_no)')
              .eq('batch_id', target.batchId)
              .lte('enrolled_on', target.date)
              .or('ended_on.is.null,ended_on.gte.${target.date}');
          return [
            for (final row in rows)
              {'enrollment_id': row['id'], 'student_id': row['student_id'], ...?row['students']},
          ];
        }).then(rowsOf),
        db
            .from('leave_requests')
            .select('student_id')
            .eq('status', 'approved')
            .lte('starts_on', target.date)
            .gte('ends_on', target.date),
      ).wait;
      if (!mounted) return;
      setState(() {
        _error = null;
        _title = '${batch['courses']?['name'] ?? ''} ${batch['name']}: ${subject['name']}';
        _isSubmitted = taken?['status'] == 'submitted';
        for (final row in rowsOf(taken?['attendance_records'])) {
          _status[row['enrollment_id']] = row['status'];
          _remarks[row['enrollment_id']] = row['remarks'];
        }
        // As on the website: approved leave is preselected, and the teacher can change it.
        final away = {for (final row in leave) row['student_id']};
        for (final row in enrollments) {
          if (away.contains(row['student_id'])) {
            _status.putIfAbsent(row['enrollment_id'], () => 'excused');
          }
        }
        _students = [
          for (final row in enrollments)
            (
              id: row['enrollment_id'] as String,
              name: (row['full_name'] ?? '') as String,
              number: (row['admission_no'] ?? '') as String,
            ),
        ]..sort((a, b) => a.name.compareTo(b.name));
      });
    } catch (error) {
      if (mounted) setState(() => _error = error);
    }
  }

  Future<void> _save() async {
    final students = _students!;
    final target = widget.target;
    if (_isSubmitted && _reason.text.trim().isEmpty) {
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text('Write a reason for the correction.')));
      return;
    }
    final isSaved = await runAction(
      context,
      () => db.rpc(
        'save_attendance',
        params: {
          'p_batch_id': target.batchId,
          'p_subject_id': target.subjectId,
          'p_held_on': target.date,
          'p_records': [
            for (final student in students)
              {
                'enrollment_id': student.id,
                'status': _status[student.id],
                'remarks': _remarks[student.id],
              },
          ],
          'p_entry_id': target.entryId,
          'p_submit': true,
          if (_isSubmitted) 'p_reason': _reason.text.trim(),
        },
      ),
      done: 'Attendance submitted',
    );
    if (isSaved && mounted) {
      ref.invalidate(classesProvider);
      context.pop();
    }
  }

  @override
  Widget build(BuildContext context) {
    final students = _students;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Attendance'),
        actions: [
          if (students != null && students.isNotEmpty)
            TextButton(
              onPressed: () => setState(() {
                for (final student in students) {
                  _status.putIfAbsent(student.id, () => 'present');
                }
              }),
              child: const Text('Rest present'),
            ),
        ],
      ),
      body: _error != null
          ? ErrorNotice(message: describeError(_error!), onRetry: _load)
          : students == null
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                Text(_title, style: Theme.of(context).textTheme.titleLarge),
                Text(formatDate(widget.target.date)),
                const SizedBox(height: 12),
                if (students.isEmpty) const EmptyNotice('No students in this batch on this day.'),
                for (final student in students)
                  Section(
                    title: '${student.name} (${student.number})',
                    padded: true,
                    children: [
                      Wrap(
                        spacing: 6,
                        runSpacing: 6,
                        children: [
                          for (final status in _statuses)
                            ChoiceChip(
                              key: Key('${student.number}-$status'),
                              visualDensity: VisualDensity.compact,
                              labelPadding: const EdgeInsets.symmetric(horizontal: 4),
                              label: Text(humanize(status)),
                              selected: _status[student.id] == status,
                              onSelected: (_) => setState(() => _status[student.id] = status),
                            ),
                        ],
                      ),
                    ],
                  ),
                if (_isSubmitted)
                  TextField(
                    controller: _reason,
                    maxLength: 500,
                    decoration: const InputDecoration(labelText: 'Reason for the correction'),
                  ),
              ],
            ),
      bottomNavigationBar: students == null || students.isEmpty
          ? null
          : SafeArea(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: BusyButton(
                  label: _isSubmitted ? 'Save correction' : 'Submit attendance',
                  onPressed: students.every((student) => _status.containsKey(student.id))
                      ? _save
                      : null,
                ),
              ),
            ),
    );
  }
}
