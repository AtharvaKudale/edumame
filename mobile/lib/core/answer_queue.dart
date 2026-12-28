import 'dart:async';

typedef Answer = ({List<String> selected, String text});

enum SaveState { saving, saved, failed }

/// Sends exam answers one after another for each question, and tries again
/// after a failure. An answer leaves the queue only when it is stored.
class AnswerQueue {
  AnswerQueue({
    required this.send,
    required this.isFinal,
    required this.onChange,
    this.retryAfter = const Duration(seconds: 5),
  });

  final Future<void> Function(String question, Answer answer) send;

  /// True when an error means that no answer is taken any more.
  final bool Function(Object error) isFinal;
  final void Function(String question, SaveState state) onChange;
  final Duration retryAfter;

  final _pending = <String, Answer>{};
  final _timers = <String, Timer>{};
  final _running = <String, Future<void>>{};
  bool _isDisposed = false;

  bool get isEmpty => _pending.isEmpty;

  void add(String question, Answer answer, {Duration delay = Duration.zero}) {
    _pending[question] = answer;
    _schedule(question, delay);
  }

  void _schedule(String question, Duration delay) {
    if (_isDisposed) return;
    _timers[question]?.cancel();
    _timers[question] = Timer(delay, () => _flush(question));
  }

  /// One request at a time for a question, so an older answer cannot arrive last.
  Future<void> _flush(String question) =>
      // The callback must return nothing. Returning the removed future would make it wait for itself.
      _running[question] ??= _sendAll(question).whenComplete(() {
        _running.remove(question);
      });

  Future<void> _sendAll(String question) async {
    while (!_isDisposed && _pending[question] != null) {
      final answer = _pending[question]!;
      onChange(question, SaveState.saving);
      try {
        await send(question, answer);
      } catch (error) {
        if (_isDisposed) return;
        onChange(question, SaveState.failed);
        if (!isFinal(error)) _schedule(question, retryAfter);
        return;
      }
      if (_isDisposed) return;
      if (identical(_pending[question], answer)) _pending.remove(question);
      onChange(question, SaveState.saved);
    }
  }

  /// Sends everything now. Returns true when all answers are stored.
  Future<bool> flush() async {
    for (final timer in _timers.values) {
      timer.cancel();
    }
    await Future.wait([
      for (final question in [..._pending.keys]) _flush(question),
    ]);
    return isEmpty;
  }

  void dispose() {
    _isDisposed = true;
    for (final timer in _timers.values) {
      timer.cancel();
    }
  }
}
