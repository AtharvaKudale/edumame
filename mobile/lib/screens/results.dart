import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/format.dart';
import '../core/session.dart';
import '../ui/common.dart';

final _resultsProvider =
    FutureProvider.autoDispose<({List<Json> rows, Map<String, String> subjects})>((ref) async {
      await requireSession(ref);
      final (rows, subjects) = await (
        db
            .from('exam_results')
            .select(
              'id, attempt_id, total_marks, max_marks, is_passed, published_at, '
              'exams!inner(title, subject_id), enrollments!inner(students!inner(full_name))',
            )
            .order('published_at', ascending: false)
            .limit(100),
        ref.watch(subjectNamesProvider.future),
      ).wait;
      return (rows: rows, subjects: subjects);
    });

class ResultsScreen extends StatelessWidget {
  const ResultsScreen({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Results')),
    body: const ResultsBody(),
  );
}

class ResultsBody extends ConsumerWidget {
  const ResultsBody({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // Only the student may open the marked paper.
    final isStudent = ref.watch(portalProvider) == Portal.student;
    return AsyncList(
      provider: _resultsProvider,
      refresh: _resultsProvider.future,
      builder: (context, data) => [
        if (data.rows.isEmpty) const EmptyNotice('No published results yet.'),
        for (final row in data.rows)
          Section(
            children: [
              ListTile(
                title: Text(row['exams']['title']),
                subtitle: Text(
                  [
                    data.subjects[row['exams']['subject_id']] ?? '',
                    if (!isStudent) row['enrollments']['students']['full_name'],
                    formatDate(row['published_at']),
                  ].join('\n'),
                ),
                trailing: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    Text(
                      '${formatNumber(row['total_marks'])} of ${formatNumber(row['max_marks'])}',
                      style: const TextStyle(fontWeight: FontWeight.w600),
                    ),
                    const SizedBox(height: 4),
                    if (row['is_passed'] != null)
                      StatusChip(row['is_passed'] ? 'passed' : 'failed'),
                  ],
                ),
                onTap: isStudent ? () => context.push('/results/${row['attempt_id']}') : null,
              ),
            ],
          ),
      ],
    );
  }
}

final _reviewProvider = FutureProvider.autoDispose.family<List<Json>, String>((ref, id) async {
  await requireSession(ref);
  return rowsOf(await db.rpc('get_attempt_review', params: {'p_attempt_id': id}));
});

class MarkedPaperScreen extends StatelessWidget {
  const MarkedPaperScreen(this.attemptId, {super.key});
  final String attemptId;

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Marked paper')),
    body: AsyncList(
      provider: _reviewProvider(attemptId),
      refresh: _reviewProvider(attemptId).future,
      builder: (context, items) => [
        for (final (index, item) in items.indexed)
          Section(
            title:
                'Question ${index + 1}: ${formatNumber(item['marks'] ?? 0)} of ${formatNumber(item['max_marks'])}',
            padded: true,
            children: [
              Text(item['prompt'], style: const TextStyle(fontWeight: FontWeight.w500)),
              const SizedBox(height: 8),
              for (final option in rowsOf(item['options']))
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 4),
                  child: Row(
                    children: [
                      Icon(option['is_correct'] == true ? Icons.check : Icons.remove, size: 18),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          [
                            option['body'],
                            if (option['is_correct'] == true) '(correct)',
                            if (option['is_selected'] == true) '(your answer)',
                          ].join(' '),
                        ),
                      ),
                    ],
                  ),
                ),
              if (rowsOf(item['options']).isEmpty)
                Text('Your answer: ${item['answer_text'] ?? 'No answer'}'),
              for (final (label, key) in const [
                ('Model answer', 'model_answer'),
                ('Explanation', 'explanation'),
                ('Feedback', 'feedback'),
              ])
                if (item[key] != null)
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Text('$label: ${item[key]}'),
                  ),
            ],
          ),
      ],
    ),
  );
}
