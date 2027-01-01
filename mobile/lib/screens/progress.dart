import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../core/format.dart';
import '../core/session.dart';
import '../ui/common.dart';

const _badges = {
  'top_three': 'Top three',
  'full_marks': 'Full marks',
  'attendance': 'Always there',
  'on_time': 'On time',
};

final _batchesProvider = FutureProvider.autoDispose<Map<String, String>>((ref) async {
  await requireSession(ref);
  final rows = await db
      .from('batches')
      .select('id, name, courses(name)')
      .eq('status', 'active')
      .order('name', ascending: true);
  return {for (final row in rows) row['id']: '${row['courses']?['name'] ?? ''} ${row['name']}'};
});

final _boardProvider = FutureProvider.autoDispose
    .family<List<Json>, ({String batch, String month})>((ref, key) async {
      await requireSession(ref);
      return rowsOf(
        await db.rpc('leaderboard', params: {'p_batch_id': key.batch, 'p_month': key.month}),
      );
    });

final _badgesProvider = FutureProvider.autoDispose<List<Json>>((ref) async {
  await requireSession(ref);
  return db
      .from('student_badges')
      .select('id, kind, detail, earned_at, students(full_name)')
      .order('earned_at', ascending: false)
      .limit(50);
});

class LeaderboardScreen extends ConsumerStatefulWidget {
  const LeaderboardScreen({super.key});

  @override
  ConsumerState<LeaderboardScreen> createState() => _LeaderboardScreenState();
}

class _LeaderboardScreenState extends ConsumerState<LeaderboardScreen> {
  String? _batch, _month;

  @override
  Widget build(BuildContext context) {
    final months = recentMonths(ref.watch(activeSessionProvider).today);
    final month = _month ?? months.first;
    return Scaffold(
      appBar: AppBar(title: const Text('Leaderboard and badges')),
      body: AsyncList(
        provider: _batchesProvider,
        refresh: _batchesProvider.future,
        builder: (context, batches) {
          final batch = batches.containsKey(_batch) ? _batch : batches.keys.firstOrNull;
          return [
            if (batches.length > 1) ...[
              DropdownButtonFormField<String>(
                isExpanded: true,
                initialValue: batch,
                decoration: const InputDecoration(labelText: 'Batch'),
                items: [
                  for (final MapEntry(:key, :value) in batches.entries)
                    DropdownMenuItem(value: key, child: Text(value)),
                ],
                onChanged: (value) => setState(() => _batch = value),
              ),
              const SizedBox(height: 12),
            ],
            DropdownButtonFormField<String>(
              isExpanded: true,
              initialValue: month,
              decoration: const InputDecoration(labelText: 'Month'),
              items: [
                for (final value in months)
                  DropdownMenuItem(value: value, child: Text(formatMonth(value))),
              ],
              onChanged: (value) => setState(() => _month = value),
            ),
            const SizedBox(height: 16),
            if (batch != null) _Board((batch: batch, month: month)),
            Text(
              'Points out of 100: exams 60, attendance 20 and work handed in on time 20.',
              style: Theme.of(context).textTheme.bodySmall,
            ),
            const SizedBox(height: 16),
            const _Badges(),
          ];
        },
      ),
    );
  }
}

class _Board extends ConsumerWidget {
  const _Board(this.selected);
  final ({String batch, String month}) selected;

  @override
  Widget build(BuildContext context, WidgetRef ref) => AsyncPart(
    provider: _boardProvider(selected),
    onRetry: () => ref.invalidate(_boardProvider(selected)),
    builder: (rows) => Section(
      title: 'Points',
      children: [
        if (rows.isEmpty) const EmptyNotice('No points for this month.'),
        for (final row in rows)
          ListTile(
            leading: Text('${row['place']}'),
            title: Text(
              row['is_own'] == true ? '${row['student_name']} (you)' : row['student_name'],
              style: row['is_own'] == true ? const TextStyle(fontWeight: FontWeight.w700) : null,
            ),
            subtitle: row['exams'] == null && row['attendance'] == null && row['on_time'] == null
                ? null
                : Text(
                    'Exams ${formatPercentage(row['exams'])}, '
                    'attendance ${formatPercentage(row['attendance'])}, '
                    'on time ${formatPercentage(row['on_time'])}',
                  ),
            trailing: Text(formatNumber(row['points'])),
          ),
      ],
    ),
  );
}

class _Badges extends ConsumerWidget {
  const _Badges();

  @override
  Widget build(BuildContext context, WidgetRef ref) => AsyncPart(
    provider: _badgesProvider,
    onRetry: () => ref.invalidate(_badgesProvider),
    builder: (rows) => Section(
      title: 'Badges',
      children: [
        if (rows.isEmpty) const EmptyNotice('No badges yet.'),
        for (final row in rows)
          ListTile(
            leading: const Icon(Icons.workspace_premium_outlined),
            title: Text(_badges[row['kind']] ?? humanize(row['kind'])),
            subtitle: Text(
              '${row['students']?['full_name'] ?? ''}: ${row['detail']}\n${formatDay(row['earned_at'], ref.watch(activeSessionProvider).timeZone)}',
            ),
          ),
      ],
    ),
  );
}

/// The same rule as on the website: below half of the marks in at least 3 questions.
bool isWeakTopic(Json topic) => topic['questions'] >= 3 && topic['percentage'] < 50;

final _topicsProvider = FutureProvider.autoDispose.family<List<Json>, String>((ref, id) async {
  await requireSession(ref);
  return rowsOf(await db.rpc('student_topics', params: {'p_student_id': id}));
});

class StudentProgressScreen extends StatelessWidget {
  const StudentProgressScreen(this.studentId, {super.key});
  final String studentId;

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Progress by topic')),
    body: AsyncList(
      provider: _topicsProvider(studentId),
      refresh: _topicsProvider(studentId).future,
      builder: (context, topics) {
        final weak = topics.where(isWeakTopic).toList();
        Widget tile(Json row) => ListTile(
          title: Text(row['topic']),
          subtitle: Text('${row['subject_name']}, ${formatCount(row['questions'], 'question')}'),
          trailing: Text(formatPercentage(row['percentage'])),
        );
        return [
          Section(
            title: 'Topics to work on',
            children: [
              if (weak.isEmpty)
                const EmptyNotice(
                  'No weak topic. A topic is weak below 50% of the marks in at least 3 questions.',
                ),
              for (final row in weak) tile(row),
            ],
          ),
          if (topics.isNotEmpty)
            Section(title: 'All topics', children: [for (final row in topics) tile(row)]),
        ];
      },
    ),
  );
}
