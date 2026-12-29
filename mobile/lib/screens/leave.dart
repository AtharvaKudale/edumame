import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../core/errors.dart';
import '../core/format.dart';
import '../core/session.dart';
import '../ui/common.dart';
import '../ui/form_sheet.dart';

final _leaveProvider =
    FutureProvider.autoDispose<({List<Json> rows, Map<String, String> students})>((ref) async {
      await requireSession(ref);
      final isTeacher = ref.watch(portalProvider) == Portal.teacher;
      final (rows, students) = await (
        db
            .from('leave_requests')
            .select('id, starts_on, ends_on, reason, status, decision_note, students(full_name)')
            .order('starts_on', ascending: false)
            .limit(100),
        isTeacher
            ? Future.value(const <Json>[])
            : db
                  .from('students')
                  .select('id, full_name')
                  .eq('status', 'active')
                  .order('full_name', ascending: true)
                  .then((rows) => rows),
      ).wait;
      return (
        rows: rows,
        students: {for (final row in students) row['id'] as String: row['full_name'] as String},
      );
    });

/// Families apply, and teachers decide. The database checks both again.
class LeaveScreen extends ConsumerWidget {
  const LeaveScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final today = ref.watch(activeSessionProvider).today;
    final isTeacher = ref.watch(portalProvider) == Portal.teacher;
    final students = ref.watch(_leaveProvider).value?.students ?? const {};
    void reload() => ref.invalidate(_leaveProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Leave')),
      floatingActionButton: students.isEmpty
          ? null
          : FloatingActionButton.extended(
              icon: const Icon(Icons.add),
              label: const Text('Apply for leave'),
              onPressed: () async {
                if (await _apply(context, students, today)) reload();
              },
            ),
      body: AsyncList(
        provider: _leaveProvider,
        refresh: _leaveProvider.future,
        builder: (context, data) => [
          if (data.rows.isEmpty) const EmptyNotice('No leave applications.'),
          for (final row in data.rows)
            Section(
              children: [
                ListTile(
                  title: Text(row['students']?['full_name'] ?? ''),
                  subtitle: Text(
                    [
                      '${formatDate(row['starts_on'])} to ${formatDate(row['ends_on'])}',
                      row['reason'],
                      if (row['decision_note'] != null) 'Answer: ${row['decision_note']}',
                    ].join('\n'),
                  ),
                  trailing: StatusChip(row['status']),
                ),
                if (isTeacher && row['status'] == 'pending')
                  OverflowBar(
                    alignment: MainAxisAlignment.end,
                    spacing: 8,
                    children: [
                      TextButton(
                        onPressed: () async {
                          final isDone = await showFormSheet(
                            context,
                            title: 'Reject the application',
                            submitLabel: 'Reject',
                            inputs: const [
                              Input('note', 'Reason', kind: InputKind.multiline, maxLength: 500),
                            ],
                            onSubmit: (values) => _decide(row['id'], 'rejected', values['note']),
                          );
                          if (isDone) reload();
                        },
                        child: const Text('Reject'),
                      ),
                      Padding(
                        padding: const EdgeInsets.only(right: 16),
                        child: BusyButton(
                          label: 'Approve',
                          onPressed: () async {
                            await runAction(
                              context,
                              () => _decide(row['id'], 'approved', null),
                              done: 'Leave approved',
                            );
                            reload();
                          },
                        ),
                      ),
                    ],
                  ),
                if (!isTeacher &&
                    data.students.isNotEmpty &&
                    (row['status'] == 'pending' ||
                        (row['status'] == 'approved' &&
                            (row['starts_on'] as String).compareTo(today) > 0)))
                  Align(
                    alignment: Alignment.centerRight,
                    child: TextButton(
                      onPressed: () async {
                        if (!await confirm(
                              context,
                              'Cancel this application?',
                              'You can send a new one for the same days.',
                              'Cancel application',
                            ) ||
                            !context.mounted) {
                          return;
                        }
                        await runAction(
                          context,
                          () => db.rpc('cancel_leave', params: {'p_leave_id': row['id']}),
                          done: 'Application cancelled',
                        );
                        reload();
                      },
                      child: const Text('Cancel application'),
                    ),
                  ),
              ],
            ),
          const SizedBox(height: 72),
        ],
      ),
    );
  }

  Future<void> _decide(String id, String decision, String? note) =>
      db.rpc('decide_leave', params: {'p_leave_id': id, 'p_decision': decision, 'p_note': note});

  Future<bool> _apply(BuildContext context, Map<String, String> students, String today) =>
      showFormSheet(
        context,
        title: 'Apply for leave',
        submitLabel: 'Send',
        inputs: [
          if (students.length > 1)
            Input('student_id', 'Student', kind: InputKind.choice, options: students),
          Input('starts_on', 'First day', kind: InputKind.date, initial: today),
          Input('ends_on', 'Last day', kind: InputKind.date, initial: today),
          const Input('reason', 'Reason', kind: InputKind.multiline, maxLength: 500),
        ],
        onSubmit: (values) async {
          if (values['ends_on']!.compareTo(values['starts_on']!) < 0) {
            throw const UserError('The last day must not be before the first day.');
          }
          await db.rpc(
            'request_leave',
            params: {
              'p_student_id': values['student_id'] ?? students.keys.first,
              'p_starts_on': values['starts_on'],
              'p_ends_on': values['ends_on'],
              'p_reason': values['reason'],
            },
          );
        },
      );
}
