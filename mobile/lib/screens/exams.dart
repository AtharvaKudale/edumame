import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/format.dart';
import '../core/session.dart';
import '../ui/common.dart';

final _examsProvider = FutureProvider.autoDispose<List<Json>>((ref) async {
  await requireSession(ref);
  return db
      .from('exams')
      .select('id, title, status, opens_at, closes_at, results_published_at')
      .order('opens_at', ascending: false)
      .limit(100);
});

/// What the student can do with an exam now.
String examState(Json exam, DateTime now) {
  if (exam['status'] == 'cancelled') return 'cancelled';
  if (exam['results_published_at'] != null) return 'results_published';
  if (now.isBefore(DateTime.parse(exam['opens_at']))) return 'coming';
  return now.isBefore(DateTime.parse(exam['closes_at'])) ? 'open' : 'closed';
}

String examTime(Json exam, DateTime now, String timeZone) => switch (examState(exam, now)) {
  'coming' => 'Opens ${formatDateTime(exam['opens_at'], timeZone)}',
  'open' => 'Open until ${formatDateTime(exam['closes_at'], timeZone)}',
  'cancelled' => 'Was planned for ${formatDateTime(exam['opens_at'], timeZone)}',
  _ => 'Closed ${formatDateTime(exam['closes_at'], timeZone)}',
};

class ExamsScreen extends ConsumerWidget {
  const ExamsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final timeZone = ref.watch(activeSessionProvider).timeZone;
    return Scaffold(
      appBar: AppBar(title: const Text('Exams')),
      body: AsyncList(
        provider: _examsProvider,
        refresh: _examsProvider.future,
        builder: (context, rows) => [
          if (rows.isEmpty) const EmptyNotice('No exams yet.'),
          for (final row in rows)
            Section(
              children: [
                ListTile(
                  title: Text(row['title']),
                  subtitle: Text(examTime(row, DateTime.now(), timeZone)),
                  trailing: StatusChip(examState(row, DateTime.now())),
                  onTap: () => context.push('/exams/${row['id']}'),
                ),
              ],
            ),
        ],
      ),
    );
  }
}

final examProvider = FutureProvider.autoDispose.family<({Json exam, List<Json> attempts}), String>((
  ref,
  id,
) async {
  await requireSession(ref);
  final (exam, attempts) = await (
    db
        .from('exams')
        .select(
          'id, title, instructions, status, opens_at, closes_at, duration_minutes, max_attempts, '
          'results_published_at, is_on_paper, subjects(name)',
        )
        .eq('id', id)
        .single(),
    db
        .from('exam_attempts')
        .select('id, attempt_no, status, submitted_at, expires_at')
        .eq('exam_id', id)
        .order('attempt_no', ascending: true),
  ).wait;
  return (exam: exam, attempts: attempts);
});

class ExamScreen extends ConsumerWidget {
  const ExamScreen(this.id, {super.key});
  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final timeZone = ref.watch(activeSessionProvider).timeZone;
    final isStudent = ref.watch(portalProvider) == Portal.student;
    return Scaffold(
      appBar: AppBar(title: const Text('Exam')),
      body: AsyncList(
        provider: examProvider(id),
        refresh: examProvider(id).future,
        builder: (context, data) {
          final exam = data.exam;
          final now = DateTime.now();
          final state = examState(exam, now);
          final running = data.attempts.any(
            (row) =>
                row['status'] == 'in_progress' && now.isBefore(DateTime.parse(row['expires_at'])),
          );
          final canStart =
              isStudent &&
              exam['is_on_paper'] != true &&
              state == 'open' &&
              (running || data.attempts.length < exam['max_attempts']);
          return [
            Section(
              title: exam['title'],
              padded: true,
              children: [
                if ((exam['instructions'] as String?)?.isNotEmpty ?? false) ...[
                  Text(exam['instructions']),
                  const SizedBox(height: 12),
                ],
                LabelValue('Subject', exam['subjects']?['name'] ?? '–'),
                LabelValue('Opens', formatDateTime(exam['opens_at'], timeZone)),
                LabelValue('Closes', formatDateTime(exam['closes_at'], timeZone)),
                LabelValue('Time', formatCount(exam['duration_minutes'], 'minute')),
                LabelValue('Written', exam['is_on_paper'] == true ? 'On paper' : 'In the app'),
                if (isStudent && exam['is_on_paper'] != true)
                  LabelValue('Attempts', '${data.attempts.length} of ${exam['max_attempts']} used'),
                LabelValue('Status', humanize(state)),
              ],
            ),
            if (canStart)
              BusyButton(
                label: running ? 'Continue' : 'Start exam',
                onPressed: () async {
                  if (!running &&
                      !await confirm(
                        context,
                        'Start the exam?',
                        'The time of ${formatCount(exam['duration_minutes'], 'minute')} starts now and does not stop when you leave the app.',
                        'Start',
                      )) {
                    return;
                  }
                  if (!context.mounted) return;
                  late final String attempt;
                  final isStarted = await runAction(
                    context,
                    () async =>
                        attempt = await db.rpc('start_exam_attempt', params: {'p_exam_id': id}),
                  );
                  if (!isStarted || !context.mounted) return;
                  await context.push('/exams/$id/write/$attempt');
                  ref
                    ..invalidate(examProvider(id))
                    ..invalidate(_examsProvider);
                },
              ),
            const SizedBox(height: 16),
            // A parent or teacher would see the attempts of several students under this title.
            if (isStudent && data.attempts.isNotEmpty)
              Section(
                title: 'Your attempts',
                children: [
                  for (final row in data.attempts)
                    ListTile(
                      title: Text('Attempt ${row['attempt_no']}'),
                      subtitle: Text(
                        row['submitted_at'] == null
                            ? 'In progress'
                            : 'Handed in ${formatDateTime(row['submitted_at'], timeZone)}',
                      ),
                      trailing: state == 'results_published'
                          ? const Icon(Icons.chevron_right)
                          : null,
                      onTap: state == 'results_published'
                          ? () => context.push('/results/${row['id']}')
                          : null,
                    ),
                ],
              ),
          ];
        },
      ),
    );
  }
}
