import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/answer_queue.dart';
import '../core/errors.dart';
import '../core/format.dart';
import '../core/session.dart';
import '../ui/common.dart';

/// The countdown is a help for the student. The database enforces the deadline.
class ExamRunnerScreen extends ConsumerStatefulWidget {
  const ExamRunnerScreen({super.key, required this.attemptId});
  final String attemptId;

  @override
  ConsumerState<ExamRunnerScreen> createState() => _ExamRunnerScreenState();
}

class _ExamRunnerScreenState extends ConsumerState<ExamRunnerScreen> {
  Json? _paper;
  Object? _error;
  final _answers = <String, Answer>{};
  final _texts = <String, TextEditingController>{};
  final _saves = <String, SaveState>{};
  // Counts from the server's clock, so a wrong clock on the phone does no harm.
  final _elapsed = Stopwatch();
  int _total = 0;
  int _remaining = 0;
  Timer? _timer;
  bool _isSubmitting = false;
  late final AppLifecycleListener _lifecycle;

  late final _queue = AnswerQueue(
    send: (question, answer) => db
        .rpc(
          'save_exam_answer',
          params: {
            'p_attempt_id': widget.attemptId,
            'p_exam_question_id': question,
            'p_selected_option_ids': answer.selected,
            'p_answer_text': answer.text.isEmpty ? null : answer.text,
          },
        )
        .timeout(const Duration(seconds: 20)),
    isFinal: isWindowClosed,
    onChange: (question, state) {
      if (mounted) setState(() => _saves[question] = state);
    },
  );

  @override
  void initState() {
    super.initState();
    _load();
    // A sleeping phone also stops the stopwatch, so the time is asked again.
    _lifecycle = AppLifecycleListener(onResume: _load, onPause: _queue.flush);
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    _timer?.cancel();
    _queue.dispose();
    for (final controller in _texts.values) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> _load() async {
    if (_isSubmitting) return;
    try {
      final paper =
          await db.rpc('get_attempt_paper', params: {'p_attempt_id': widget.attemptId}) as Json;
      if (!mounted) return;
      setState(() {
        _error = null;
        _total = DateTime.parse(paper['expires_at'])
            .difference(DateTime.parse(paper['server_time']))
            .inSeconds;
        _remaining = _total < 0 ? 0 : _total;
        _elapsed
          ..reset()
          ..start();
        if (_paper == null) _readAnswers(paper);
        _paper ??= paper;
      });
      _timer ??= Timer.periodic(const Duration(seconds: 1), (_) => _tick());
    } catch (error) {
      if (!mounted) return;
      if (isWindowClosed(error)) {
        return _leave('The time for this exam is over. Your saved answers count.');
      }
      // Answers on screen stay there when only the connection is gone.
      if (_paper == null) setState(() => _error = error);
    }
  }

  void _readAnswers(Json paper) {
    for (final question in rowsOf(paper['questions'])) {
      final id = question['exam_question_id'] as String;
      final text = question['answer_text'] as String? ?? '';
      _answers[id] = (
        selected: ((question['selected_option_ids'] as List?) ?? const []).cast<String>(),
        text: text,
      );
      _texts[id] = TextEditingController(text: text);
    }
  }

  void _tick() {
    final left = _total - _elapsed.elapsed.inSeconds;
    setState(() => _remaining = left < 0 ? 0 : left);
    if (left <= 0 && !_isSubmitting) _submit();
  }

  void _change(String question, Answer answer, {required bool isTyping}) {
    setState(() => _answers[question] = answer);
    _queue.add(question, answer, delay: isTyping ? const Duration(seconds: 1) : Duration.zero);
  }

  void _leave(String text) {
    _timer?.cancel();
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(text)));
    setState(() => _isSubmitting = true);
    // After the frame, because PopScope still blocks leaving during this one.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) context.pop();
    });
  }

  Future<void> _submit() async {
    if (_isSubmitting) return;
    setState(() => _isSubmitting = true);
    final isTimeUp = _remaining == 0;
    if (!await _queue.flush() && !isTimeUp) {
      if (!mounted) return;
      setState(() => _isSubmitting = false);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Some answers are not saved. Check your connection and try again.'),
        ),
      );
      return;
    }
    try {
      await db.rpc('submit_exam_attempt', params: {'p_attempt_id': widget.attemptId});
      if (mounted) _leave('Your exam is handed in.');
    } catch (error) {
      if (!mounted) return;
      // The server closes an attempt by itself when its time is over.
      if (isTimeUp || isWindowClosed(error)) {
        return _leave('The time is over. Your saved answers count.');
      }
      setState(() => _isSubmitting = false);
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(describeError(error))));
    }
  }

  int get _answered => _answers.values
      .where((answer) => answer.selected.isNotEmpty || answer.text.trim().isNotEmpty)
      .length;

  Future<void> _askSubmit() async {
    final count = _answers.length;
    if (await confirm(
      context,
      'Hand in your exam?',
      'You answered $_answered of $count questions. You cannot change them afterwards.',
      'Hand in',
    )) {
      await _submit();
    }
  }

  @override
  Widget build(BuildContext context) {
    final paper = _paper;
    if (paper == null) {
      return Scaffold(
        appBar: AppBar(title: const Text('Exam')),
        body: _error == null
            ? const Center(child: CircularProgressIndicator())
            : ErrorNotice(message: describeError(_error!), onRetry: _load),
      );
    }
    final questions = rowsOf(paper['questions']);
    return PopScope(
      canPop: _isSubmitting,
      onPopInvokedWithResult: (didPop, _) async {
        if (didPop) return;
        final leaves = await confirm(
          context,
          'Leave the exam?',
          'The time keeps running. You can continue until it is over.',
          'Leave',
        );
        if (!leaves) return;
        await _queue.flush();
        if (context.mounted) _leave('Your exam is still open.');
      },
      child: Scaffold(
        appBar: AppBar(
          title: Text(
            formatRemaining(_remaining),
            semanticsLabel: 'Time left',
            style: _remaining <= 300 ? TextStyle(color: Theme.of(context).colorScheme.error) : null,
          ),
          actions: [
            Padding(
              padding: const EdgeInsets.only(right: 12),
              child: FilledButton(
                key: const Key('submit'),
                onPressed: _isSubmitting ? null : _askSubmit,
                child: const Text('Hand in'),
              ),
            ),
          ],
        ),
        body: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Text(paper['title'], style: Theme.of(context).textTheme.titleLarge),
            Text('$_answered of ${questions.length} answered'),
            if ((paper['instructions'] as String?)?.isNotEmpty ?? false)
              Padding(padding: const EdgeInsets.only(top: 8), child: Text(paper['instructions'])),
            const SizedBox(height: 16),
            for (final (index, question) in questions.indexed) _question(index + 1, question),
          ],
        ),
      ),
    );
  }

  Widget _question(int number, Json question) {
    final id = question['exam_question_id'] as String;
    final answer = _answers[id]!;
    final isMultiple = question['kind'] == 'multiple';
    final isDisabled = _isSubmitting || _remaining == 0;
    final negative = question['negative_marks'] as num? ?? 0;
    void toggle(String option) => _change(id, (
      selected: !isMultiple
          ? [option]
          : answer.selected.contains(option)
          ? answer.selected.where((selected) => selected != option).toList()
          : [...answer.selected, option],
      text: answer.text,
    ), isTyping: false);
    return Section(
      title: 'Question $number',
      padded: true,
      children: [
        Text(
          '${formatNumber(question['marks'])} marks'
          '${negative > 0 ? ', minus ${formatNumber(negative)} if wrong' : ''}',
        ),
        const SizedBox(height: 8),
        Text(question['prompt'], style: const TextStyle(fontWeight: FontWeight.w500)),
        const SizedBox(height: 8),
        if (isMultiple) const Text('Choose every correct option.'),
        for (final option in rowsOf(question['options']))
          ListTile(
            contentPadding: EdgeInsets.zero,
            enabled: !isDisabled,
            selected: answer.selected.contains(option['id']),
            leading: Icon(switch ((isMultiple, answer.selected.contains(option['id']))) {
              (true, true) => Icons.check_box,
              (true, false) => Icons.check_box_outline_blank,
              (false, true) => Icons.radio_button_checked,
              (false, false) => Icons.radio_button_unchecked,
            }),
            title: Text(option['body']),
            onTap: () => toggle(option['id']),
          ),
        if (rowsOf(question['options']).isEmpty)
          TextField(
            controller: _texts[id],
            enabled: !isDisabled,
            minLines: question['kind'] == 'long' ? 6 : 2,
            maxLines: 12,
            maxLength: 20000,
            decoration: const InputDecoration(labelText: 'Your answer', alignLabelWithHint: true),
            onChanged: (text) => _change(id, (selected: const [], text: text), isTyping: true),
          ),
        const SizedBox(height: 4),
        Semantics(
          liveRegion: true,
          child: Text(
            switch (_saves[id]) {
              SaveState.saving => 'Saving…',
              SaveState.saved => 'Saved',
              SaveState.failed => 'Not saved. Trying again.',
              null => '',
            },
            style: TextStyle(
              fontSize: 12,
              color: _saves[id] == SaveState.failed ? Theme.of(context).colorScheme.error : null,
            ),
          ),
        ),
      ],
    );
  }
}
