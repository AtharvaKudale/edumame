import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/answer_queue.dart';
import '../core/errors.dart';
import '../core/files.dart';
import '../core/format.dart';
import '../core/session.dart';
import '../ui/common.dart';
import '../ui/question_image.dart';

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
  final _files = <String>{};
  String? _uploading;
  // Counts from the server's clock, so a wrong clock on the phone does no harm.
  final _elapsed = Stopwatch();
  int _total = 0;
  int _remaining = 0;
  Timer? _timer;
  int _nextTry = 0;
  bool _isSubmitting = false;
  final _scroll = ScrollController();
  late final AppLifecycleListener _lifecycle;

  /// A section with its own time that is not the last one. The next one opens by itself.
  bool get _hasNextSection {
    final section = _paper?['section'];
    return section != null && section['number'] < section['sections'];
  }

  late AnswerQueue _queue = _newQueue();

  AnswerQueue _newQueue() => AnswerQueue(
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
    _scroll.dispose();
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
        final isNew = _paper == null || _paper!['section']?['id'] != paper['section']?['id'];
        if (isNew) {
          _readAnswers(paper);
          _paper = paper;
        }
        _total = DateTime.parse(_hasNextSection ? paper['section']['ends_at'] : paper['expires_at'])
            .difference(DateTime.parse(paper['server_time']))
            .inSeconds;
        _remaining = _total < 0 ? 0 : _total;
        _elapsed
          ..reset()
          ..start();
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
    if (_paper != null) {
      // Answers of the section before are final now, also those that came too late.
      _queue.dispose();
      _queue = _newQueue();
      final old = [..._texts.values];
      WidgetsBinding.instance.addPostFrameCallback((_) {
        for (final controller in old) {
          controller.dispose();
        }
      });
      _answers.clear();
      _texts.clear();
      _saves.clear();
      _files.clear();
      _nextTry = 0;
      if (_scroll.hasClients) _scroll.jumpTo(0);
    }
    for (final question in rowsOf(paper['questions'])) {
      final id = question['exam_question_id'] as String;
      final text = question['answer_text'] as String? ?? '';
      _answers[id] = (
        selected: ((question['selected_option_ids'] as List?) ?? const []).cast<String>(),
        text: text,
      );
      _texts[id] = TextEditingController(text: text);
      if (question['has_file'] == true) _files.add(id);
    }
  }

  void _tick() {
    final left = _total - _elapsed.elapsed.inSeconds;
    setState(() => _remaining = left < 0 ? 0 : left);
    if (left > 0 || _isSubmitting) return;
    if (!_hasNextSection) {
      _submit();
    } else if (left <= _nextTry) {
      // The last answers of the section first, then the next section.
      _nextTry = left - 2;
      _queue.flush().then((_) => _load());
    }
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
      if (!mounted) return;
      // A question such as "Hand in?" can be open when the time ends. It goes first.
      final own = ModalRoute.of(context);
      Navigator.of(context).popUntil((route) => route == own || route.isFirst);
      context.pop();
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

  int get _answered => _answers.entries
      .where(
        (entry) =>
            entry.value.selected.isNotEmpty ||
            entry.value.text.trim().isNotEmpty ||
            _files.contains(entry.key),
      )
      .length;

  /// A photo or PDF of an answer on paper. Null takes it away again.
  Future<void> _attach(String question, Future<PickedFile?> Function()? pick) async {
    if (_uploading != null) return;
    setState(() => _uploading = question);
    final session = ref.read(activeSessionProvider);
    await runAction(context, () async {
      final file = await pick?.call();
      if (pick != null && file == null) return;
      final path = file == null
          ? null
          : await uploadPicked('exam-answers', '${session.instituteId}/${widget.attemptId}', file);
      await db.rpc(
        'attach_exam_file',
        params: {
          'p_attempt_id': widget.attemptId,
          'p_exam_question_id': question,
          'p_path': path,
          'p_type': file?.type,
        },
      );
      if (mounted) setState(() => path == null ? _files.remove(question) : _files.add(question));
    });
    if (mounted) setState(() => _uploading = null);
  }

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
    final section = paper['section'] as Json?;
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
          // Both stay in view, however far the student scrolls.
          title: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                formatRemaining(_remaining),
                semanticsLabel:
                    '${_hasNextSection ? 'Section time left' : 'Time left'} ${formatRemaining(_remaining)}',
                style: _remaining <= 300
                    ? TextStyle(color: Theme.of(context).colorScheme.error)
                    : null,
              ),
              Text(
                '$_answered of ${questions.length} answered',
                style: Theme.of(context).textTheme.bodySmall,
              ),
            ],
          ),
          actions: [
            if (!_hasNextSection)
              Padding(
                padding: const EdgeInsets.only(right: 12),
                child: FilledButton(
                  key: const Key('submit'),
                  onPressed: _isSubmitting || _uploading != null ? null : _askSubmit,
                  child: const Text('Hand in'),
                ),
              ),
          ],
        ),
        body: ListView(
          controller: _scroll,
          padding: const EdgeInsets.all(16),
          children: [
            Text(paper['title'], style: Theme.of(context).textTheme.titleLarge),
            if ((paper['instructions'] as String?)?.isNotEmpty ?? false)
              Padding(padding: const EdgeInsets.only(top: 8), child: Text(paper['instructions'])),
            if (section != null) ...[
              const SizedBox(height: 16),
              Text(
                'Section ${section['number']} of ${section['sections']}: ${section['title']}',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              Text(
                !_hasNextSection
                    ? 'This is the last section.'
                    : _remaining == 0
                    ? 'The time for this section is over. The next one opens now.'
                    : 'The next section opens by itself when this time is over. You cannot come back.',
              ),
            ],
            const SizedBox(height: 16),
            for (final (index, question) in questions.indexed) ...[
              if (section == null &&
                  question['section_title'] != null &&
                  (index == 0 ||
                      question['section_title'] != questions[index - 1]['section_title']))
                Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: Text(
                    question['section_title'],
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                ),
              _question(index + 1, question),
            ],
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
        if (question['image_question_id'] != null)
          QuestionImage(question['image_question_id'], number: number),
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
        if (rowsOf(question['options']).isEmpty) ...[
          TextField(
            controller: _texts[id],
            enabled: !isDisabled,
            minLines: question['kind'] == 'long' ? 6 : 2,
            maxLines: 12,
            maxLength: 20000,
            decoration: const InputDecoration(labelText: 'Your answer', alignLabelWithHint: true),
            onChanged: (text) => _change(id, (selected: const [], text: text), isTyping: true),
          ),
          if (_uploading == id)
            const LinearProgressIndicator(semanticsLabel: 'Uploading')
          else if (_files.contains(id))
            Row(
              children: [
                const Icon(Icons.check, size: 18),
                const SizedBox(width: 8),
                const Expanded(child: Text('Photo or PDF added')),
                TextButton(
                  onPressed: isDisabled ? null : () => _attach(id, null),
                  child: const Text('Remove'),
                ),
              ],
            )
          else
            const Text('Or add your handwritten answer:'),
          Wrap(
            spacing: 8,
            children: [
              TextButton.icon(
                icon: const Icon(Icons.photo_camera_outlined),
                label: const Text('Take a photo'),
                onPressed: isDisabled || _uploading != null ? null : () => _attach(id, takePhoto),
              ),
              TextButton.icon(
                icon: const Icon(Icons.attach_file),
                label: const Text('Choose a file'),
                onPressed: isDisabled || _uploading != null
                    ? null
                    : () => _attach(id, choosePhotoOrPdf),
              ),
            ],
          ),
        ],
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
