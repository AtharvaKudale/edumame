import 'package:material_ui/material_ui.dart';

import '../core/format.dart';
import '../core/session.dart';
import 'common.dart';

/// Practice questions of a lesson, with the right answers after each try.
class LessonQuiz extends StatefulWidget {
  const LessonQuiz({super.key, required this.lessonId, required this.questions});
  final String lessonId;
  final List<Json> questions;

  @override
  State<LessonQuiz> createState() => _LessonQuizState();
}

class _LessonQuizState extends State<LessonQuiz> {
  final Map<String, Set<int>> _answers = {};
  Map<String, Json>? _checked;

  Future<void> _check() async {
    await runAction(context, () async {
      final rows = rowsOf(
        await db.rpc(
          'check_lesson_quiz',
          params: {
            'p_lesson_id': widget.lessonId,
            'p_answers': {
              for (final MapEntry(:key, :value) in _answers.entries) key: value.toList()..sort(),
            },
          },
        ),
      );
      if (mounted) setState(() => _checked = {for (final row in rows) row['question_id']: row});
    });
  }

  void _choose(Json question, int number) => setState(() {
    final chosen = _answers.putIfAbsent(question['id'], () => {});
    if (question['is_multiple'] == true) {
      if (!chosen.remove(number)) chosen.add(number);
    } else {
      chosen
        ..clear()
        ..add(number);
    }
    if (chosen.isEmpty) _answers.remove(question['id']);
  });

  @override
  Widget build(BuildContext context) {
    final checked = _checked;
    final right = checked?.values.where((row) => row['is_correct'] == true).length;
    return Section(
      title: 'Practice',
      padded: true,
      children: [
        for (final (index, question) in widget.questions.indexed) ...[
          Text('${index + 1}. ${question['prompt']}'),
          if (question['is_multiple'] == true)
            Text('Choose every correct option.', style: Theme.of(context).textTheme.bodySmall),
          for (final (place, option) in (question['options'] as List).cast<String>().indexed)
            _option(question, place + 1, option, checked?[question['id']]),
          if (checked?[question['id']] case final Json result)
            Text(
              '${result['is_correct'] == true ? 'Right.' : 'Not right.'} '
              '${result['explanation'] ?? ''}',
              style: const TextStyle(fontWeight: FontWeight.w600),
            ),
          const SizedBox(height: 16),
        ],
        if (checked == null)
          BusyButton(label: 'Check my answers', onPressed: _answers.isEmpty ? null : _check)
        else ...[
          Text('You got $right of ${widget.questions.length} right.'),
          const SizedBox(height: 8),
          OutlinedButton(
            onPressed: () => setState(() {
              _answers.clear();
              _checked = null;
            }),
            child: const Text('Try again'),
          ),
        ],
      ],
    );
  }

  Widget _option(Json question, int number, String option, Json? result) {
    final isChosen = _answers[question['id']]?.contains(number) ?? false;
    final isRight = (result?['correct'] as List?)?.contains(number) ?? false;
    final isMultiple = question['is_multiple'] == true;
    return Semantics(
      checked: isChosen,
      inMutuallyExclusiveGroup: !isMultiple,
      child: ListTile(
        contentPadding: EdgeInsets.zero,
        dense: true,
        leading: Icon(
          isMultiple
              ? (isChosen ? Icons.check_box : Icons.check_box_outline_blank)
              : (isChosen ? Icons.radio_button_checked : Icons.radio_button_off),
        ),
        title: Text(option),
        subtitle: isRight ? const Text('Correct answer') : null,
        onTap: _checked == null ? () => _choose(question, number) : null,
      ),
    );
  }
}
