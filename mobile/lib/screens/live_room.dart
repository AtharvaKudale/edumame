import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:livekit_client/livekit_client.dart' show Participant, VideoTrackRenderer;
import 'package:material_ui/material_ui.dart';

import '../core/format.dart';
import '../ui/common.dart';
import '../ui/watermark.dart';
import 'live_call.dart';

const _screen = MethodChannel('edumame/screen');

/// The classroom inside the app. Teachers can teach from the phone, but the whiteboard and
/// screen sharing need the website.
class LiveRoomScreen extends ConsumerStatefulWidget {
  const LiveRoomScreen(this.id, {super.key});
  final String id;

  @override
  ConsumerState<LiveRoomScreen> createState() => _LiveRoomScreenState();
}

class _LiveRoomScreenState extends ConsumerState<LiveRoomScreen> {
  late final LiveCall _call = LiveCall(widget.id);
  bool _isWide = false;

  @override
  void initState() {
    super.initState();
    _call
      ..onNotice = _show
      ..addListener(() {
        if (!_call.isIn && _isWide) _setWide(false);
      });
    unawaited(_screen.invokeMethod('keepOn', true).catchError((_) {}));
  }

  @override
  void dispose() {
    unawaited(_screen.invokeMethod('keepOn', false).catchError((_) {}));
    if (_isWide) _restore();
    _call.dispose();
    super.dispose();
  }

  void _show(String text) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(text)));
  }

  static void _restore() {
    unawaited(SystemChrome.setPreferredOrientations(const []));
    unawaited(SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge));
  }

  void _setWide(bool isWide) {
    if (isWide) {
      unawaited(
        SystemChrome.setPreferredOrientations(const [
          DeviceOrientation.landscapeLeft,
          DeviceOrientation.landscapeRight,
        ]),
      );
      unawaited(SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky));
    } else {
      _restore();
    }
    if (mounted) setState(() => _isWide = isWide);
  }

  Future<void> _askToLeave() async {
    if (await confirm(context, 'Leave the class?', 'You can join again until it ends.', 'Leave')) {
      await _call.leave();
    }
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: _call,
    builder: (context, _) => PopScope(
      canPop: !_call.isIn,
      onPopInvokedWithResult: (didPop, _) {
        if (didPop) return;
        if (_isWide) {
          _setWide(false);
        } else {
          _askToLeave();
        }
      },
      child: _isWide && _call.isIn
          ? Scaffold(
              backgroundColor: Colors.black,
              body: _Stage(_call, isWide: true, onWide: () => _setWide(false)),
            )
          : Scaffold(
              appBar: AppBar(title: const Text('Classroom')),
              body: SafeArea(
                child: _call.isIn
                    ? _Classroom(_call, onWide: () => _setWide(true), onLeave: _askToLeave)
                    : _Door(_call),
              ),
            ),
    ),
  );
}

class _Door extends StatelessWidget {
  const _Door(this.call);
  final LiveCall call;

  @override
  Widget build(BuildContext context) => ListView(
    padding: const EdgeInsets.all(24),
    children: [
      if (call.ending != null) ...[
        Text(call.ending!, style: Theme.of(context).textTheme.titleMedium),
        const SizedBox(height: 16),
      ],
      const Text(
        'You see and hear the teacher. As a student, raise your hand to speak. Your camera and '
        'microphone stay off until the teacher lets you speak and you turn them on.',
      ),
      const SizedBox(height: 12),
      Text(
        'EduMame keeps the time you are in the class and whether the app is in front, for your '
        'attendance. The chat, your questions and your answers are kept too.',
        style: Theme.of(context).textTheme.bodySmall,
      ),
      const SizedBox(height: 24),
      BusyButton(
        label: call.ending == null ? 'Enter classroom' : 'Join again',
        onPressed: () => runAction(context, call.join),
      ),
    ],
  );
}

class _Stage extends StatelessWidget {
  const _Stage(this.call, {required this.isWide, required this.onWide});
  final LiveCall call;
  final bool isWide;
  final VoidCallback onWide;

  @override
  Widget build(BuildContext context) {
    final main = call.pictures.firstOrNull;
    final content = ColoredBox(
      color: Colors.black,
      child: main == null
          ? Center(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Text(
                  call.people.any(isHostOf)
                      ? 'The teacher’s camera is off'
                      : 'The teacher is not here yet',
                  style: const TextStyle(color: Colors.white),
                ),
              ),
            )
          : Semantics(
              image: true,
              label: main.label,
              child: InteractiveViewer(
                maxScale: 4,
                child: VideoTrackRenderer(main.track, key: ValueKey(main.track)),
              ),
            ),
    );
    final stage = Stack(
      children: [
        Positioned.fill(child: Watermarked(child: content)),
        Positioned(
          right: 4,
          bottom: 4,
          child: IconButton(
            tooltip: isWide ? 'Leave full screen' : 'Full screen',
            color: Colors.white,
            style: IconButton.styleFrom(backgroundColor: Colors.black45),
            icon: Icon(isWide ? Icons.fullscreen_exit : Icons.fullscreen),
            onPressed: onWide,
          ),
        ),
      ],
    );
    return isWide ? stage : AspectRatio(aspectRatio: 16 / 9, child: stage);
  }
}

class _Classroom extends StatelessWidget {
  const _Classroom(this.call, {required this.onWide, required this.onLeave});
  final LiveCall call;
  final VoidCallback onWide;
  final Future<void> Function() onLeave;

  @override
  Widget build(BuildContext context) {
    final others = call.pictures.skip(1).toList();
    final open = rowsOf(call.board?['questions']).where((row) => row['is_answered'] != true).length;
    return DefaultTabController(
      length: 4,
      child: Column(
        children: [
          if (call.isReconnecting)
            const Padding(
              padding: EdgeInsets.all(8),
              child: Text('The connection is weak. Connecting again.'),
            ),
          _Stage(call, isWide: false, onWide: onWide),
          if (others.isNotEmpty)
            SizedBox(
              height: 84,
              child: ListView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.all(6),
                children: [
                  for (final picture in others)
                    Padding(
                      padding: const EdgeInsets.only(right: 6),
                      child: Semantics(
                        image: true,
                        label: picture.label,
                        child: ClipRRect(
                          borderRadius: BorderRadius.circular(8),
                          child: AspectRatio(
                            aspectRatio: 16 / 9,
                            child: ColoredBox(
                              color: Colors.black,
                              child: VideoTrackRenderer(
                                picture.track,
                                key: ValueKey(picture.track),
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
          _Controls(call, onLeave: onLeave),
          TabBar(
            tabs: [
              const Tab(text: 'Poll'),
              Tab(text: open == 0 ? 'Questions' : 'Questions $open'),
              const Tab(text: 'Chat'),
              Tab(
                text: call.isHost && call.hands.isNotEmpty
                    ? 'Hands ${call.hands.length}'
                    : 'People',
              ),
            ],
            labelPadding: const EdgeInsets.symmetric(horizontal: 4),
          ),
          Expanded(
            child: TabBarView(
              children: [_PollTab(call), _QuestionTab(call), _ChatTab(call), _PeopleTab(call)],
            ),
          ),
        ],
      ),
    );
  }
}

class _Controls extends StatelessWidget {
  const _Controls(this.call, {required this.onLeave});
  final LiveCall call;
  final Future<void> Function() onLeave;

  @override
  Widget build(BuildContext context) {
    final microphone = call.me?.isMicrophoneEnabled() ?? false;
    final camera = call.me?.isCameraEnabled() ?? false;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        spacing: 8,
        children: [
          if (call.canSpeak) ...[
            IconButton.filledTonal(
              tooltip: microphone ? 'Microphone off' : 'Microphone on',
              isSelected: microphone,
              icon: Icon(microphone ? Icons.mic : Icons.mic_off),
              onPressed: () => runAction(context, call.toggleMicrophone),
            ),
            IconButton.filledTonal(
              tooltip: camera ? 'Camera off' : 'Camera on',
              isSelected: camera,
              icon: Icon(camera ? Icons.videocam : Icons.videocam_off),
              onPressed: () => runAction(context, call.toggleCamera),
            ),
            if (camera)
              IconButton.filledTonal(
                tooltip: 'Turn the camera around',
                icon: const Icon(Icons.cameraswitch_outlined),
                onPressed: () => runAction(context, call.turnCameraAround),
              ),
          ],
          if (!call.isHost && !call.canSpeak)
            FilledButton.tonalIcon(
              icon: const Icon(Icons.back_hand_outlined),
              label: Text(call.isHandUp ? 'Lower hand' : 'Raise hand'),
              onPressed: () => runAction(
                context,
                () => call.change('raise_live_hand', {
                  'p_id': call.classId,
                  'p_is_up': !call.isHandUp,
                }, onlyHosts: true),
              ),
            ),
          OutlinedButton(onPressed: onLeave, child: const Text('Leave')),
          if (call.isHost)
            OutlinedButton(
              onPressed: () async {
                final isSure = await confirm(
                  context,
                  'End the class for everyone?',
                  'Nobody can join again after that.',
                  'End class',
                );
                if (isSure && context.mounted) await runAction(context, call.endForAll);
              },
              child: const Text('End class'),
            ),
        ],
      ),
    );
  }
}

class _PollTab extends StatelessWidget {
  const _PollTab(this.call);
  final LiveCall call;

  @override
  Widget build(BuildContext context) {
    final poll = call.board?['poll'] as Json?;
    final leaders = rowsOf(call.board?['leaders']);
    final counts = (poll?['counts'] as List?)?.cast<num>();
    final total = counts?.fold<num>(0, (sum, count) => sum + count) ?? 0;
    final isOpen = poll?['is_open'] == true;
    final isQuiz = poll?['kind'] == 'quiz';
    final mine = poll?['my_choice'] as int?;
    final canVote = !call.isHost && isOpen && (!isQuiz || mine == null);
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        if (poll == null) const EmptyNotice('Polls and quizzes appear here.'),
        if (poll != null) ...[
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Text(poll['question'], style: Theme.of(context).textTheme.titleMedium),
              ),
              if (isOpen && call.quizEnds != null)
                _Countdown(call.quizEnds!, key: ValueKey(poll['id']), onEnd: call.refreshWithClass)
              else if (!isOpen)
                const Text('Closed'),
            ],
          ),
          const SizedBox(height: 8),
          for (final (index, option) in (poll['options'] as List).cast<String>().indexed)
            Card.outlined(
              clipBehavior: Clip.antiAlias,
              child: ListTile(
                selected: mine == index + 1,
                title: Text(option),
                subtitle: mine == index + 1 || poll['correct'] == index + 1
                    ? Text(
                        [
                          if (mine == index + 1) 'Your answer',
                          if (poll['correct'] == index + 1) 'Correct',
                        ].join(', '),
                      )
                    : null,
                trailing: counts == null
                    ? null
                    : Text(
                        '${counts[index]} (${total == 0 ? 0 : (counts[index] / total * 100).round()}%)',
                      ),
                onTap: canVote
                    ? () => runAction(
                        context,
                        () => call.change('vote_live_poll', {
                          'p_poll_id': poll['id'],
                          'p_choice': index + 1,
                        }, onlyHosts: true),
                      )
                    : null,
              ),
            ),
          Text(
            [
              '${poll['answers']} answered',
              if (!call.isHost && isOpen && isQuiz && mine != null)
                'The right answer shows when the time is up',
              if (poll['my_points'] != null) 'You earned ${poll['my_points']} points',
            ].join('. '),
          ),
          if (call.isHost && isOpen)
            TextButton(
              onPressed: () => runAction(
                context,
                () => call.change('close_live_poll', {'p_poll_id': poll['id']}),
              ),
              child: const Text('Close now'),
            ),
          const SizedBox(height: 16),
        ],
        if (leaders.isNotEmpty)
          Section(
            title: 'Leaderboard',
            children: [
              for (final row in leaders)
                ListTile(
                  dense: true,
                  selected: row['is_me'] == true,
                  title: Text(
                    '${row['place']}. ${row['name']}${row['is_me'] == true ? ' (you)' : ''}',
                  ),
                  trailing: Text('${row['points']}'),
                ),
            ],
          ),
        if (call.isHost) _NewPoll(call),
      ],
    );
  }
}

class _Countdown extends StatefulWidget {
  const _Countdown(this.ends, {super.key, required this.onEnd});
  final DateTime ends;
  final VoidCallback onEnd;

  @override
  State<_Countdown> createState() => _CountdownState();
}

class _CountdownState extends State<_Countdown> {
  late final Timer _timer;
  bool _hasEnded = false;

  int get _left => (widget.ends.difference(DateTime.now()).inMilliseconds / 1000).ceil();

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(milliseconds: 250), (_) {
      setState(() {});
      if (_left > 0) {
        _hasEnded = false;
      } else if (!_hasEnded) {
        _hasEnded = true;
        widget.onEnd();
      }
    });
  }

  @override
  void dispose() {
    _timer.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Text('${_left < 0 ? 0 : _left} s');
}

/// The option that starts with * is the right one, as in the exam editor of the website.
({List<String> options, int? correct})? readPollOptions(String text) {
  final lines = [
    for (final line in text.split('\n'))
      if (line.trim().isNotEmpty) line.trim(),
  ];
  final right = [
    for (final (index, line) in lines.indexed)
      if (line.startsWith('*')) index + 1,
  ];
  if (lines.length < 2 || lines.length > 6 || right.length > 1) return null;
  final options = [
    for (final line in lines) line.startsWith('*') ? line.substring(1).trim() : line,
  ];
  if (options.any((option) => option.isEmpty)) return null;
  return (options: options, correct: right.firstOrNull);
}

class _NewPoll extends StatefulWidget {
  const _NewPoll(this.call);
  final LiveCall call;

  @override
  State<_NewPoll> createState() => _NewPollState();
}

class _NewPollState extends State<_NewPoll> {
  final _question = TextEditingController(), _options = TextEditingController();
  int _seconds = 30;
  String? _error;

  @override
  void dispose() {
    _question.dispose();
    _options.dispose();
    super.dispose();
  }

  Future<void> _start() async {
    final parsed = readPollOptions(_options.text);
    if (parsed == null || _question.text.trim().isEmpty) {
      return setState(
        () => _error = 'Write a question and 2 to 6 options, with * before at most one of them.',
      );
    }
    setState(() => _error = null);
    final isStarted = await runAction(
      context,
      () => widget.call.change('open_live_poll', {
        'p_id': widget.call.classId,
        'p_question': _question.text.trim(),
        'p_options': parsed.options,
        'p_correct': parsed.correct,
        'p_seconds': _seconds,
      }),
    );
    if (!isStarted || !mounted) return;
    _question.clear();
    _options.clear();
  }

  @override
  Widget build(BuildContext context) => Section(
    title: 'New poll or quiz',
    padded: true,
    children: [
      TextField(
        controller: _question,
        maxLength: 500,
        decoration: const InputDecoration(labelText: 'Question'),
      ),
      TextField(
        controller: _options,
        minLines: 3,
        maxLines: 6,
        decoration: InputDecoration(
          labelText: 'Options, one on each line',
          helperText: 'Start the correct one with * to make it a quiz.',
          errorText: _error,
          errorMaxLines: 3,
          alignLabelWithHint: true,
        ),
      ),
      const SizedBox(height: 12),
      DropdownButtonFormField<int>(
        initialValue: _seconds,
        decoration: const InputDecoration(labelText: 'Time for a quiz'),
        items: [
          for (final seconds in const [15, 30, 60, 120])
            DropdownMenuItem(value: seconds, child: Text('$seconds seconds')),
        ],
        onChanged: (value) => _seconds = value ?? 30,
      ),
      const SizedBox(height: 12),
      BusyButton(label: 'Start', onPressed: _start),
    ],
  );
}

/// A text field with a button, for the chat and the questions.
class _Writer extends StatefulWidget {
  const _Writer({super.key, required this.label, required this.button, required this.onSend});
  final String label, button;
  final Future<void> Function(String text) onSend;

  @override
  State<_Writer> createState() => _WriterState();
}

class _WriterState extends State<_Writer> {
  final _text = TextEditingController();
  bool _isBusy = false;

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final text = _text.text.trim();
    if (text.isEmpty || _isBusy) return;
    setState(() => _isBusy = true);
    final isSent = await runAction(context, () => widget.onSend(text));
    if (!mounted) return;
    if (isSent) _text.clear();
    setState(() => _isBusy = false);
  }

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
    child: Row(
      spacing: 8,
      children: [
        Expanded(
          child: TextField(
            controller: _text,
            inputFormatters: [LengthLimitingTextInputFormatter(500)],
            textInputAction: TextInputAction.send,
            onSubmitted: (_) => _send(),
            decoration: InputDecoration(labelText: widget.label, isDense: true),
          ),
        ),
        FilledButton(onPressed: _isBusy ? null : _send, child: Text(widget.button)),
      ],
    ),
  );
}

class _QuestionTab extends StatelessWidget {
  const _QuestionTab(this.call);
  final LiveCall call;

  @override
  Widget build(BuildContext context) {
    final questions = rowsOf(call.board?['questions']);
    void settle(Json row, String action) => runAction(
      context,
      () => call.change('settle_live_question', {'p_question_id': row['id'], 'p_action': action}),
    );
    return Column(
      children: [
        Expanded(
          child: ListView(
            padding: const EdgeInsets.symmetric(vertical: 8),
            children: [
              if (questions.isEmpty)
                EmptyNotice(
                  call.isHost
                      ? 'Questions of students appear here, the most wanted first.'
                      : 'Ask here, or vote for a question that you have too.',
                ),
              for (final row in questions)
                ListTile(
                  leading: TextButton.icon(
                    icon: Icon(
                      row['is_voted'] == true ? Icons.thumb_up : Icons.thumb_up_outlined,
                      size: 18,
                      semanticLabel: 'Vote',
                    ),
                    label: Text('${row['votes']}'),
                    onPressed: call.isHost || row['is_mine'] == true || row['is_answered'] == true
                        ? null
                        : () => runAction(
                            context,
                            () => call.change('vote_live_question', {
                              'p_question_id': row['id'],
                              'p_is_up': row['is_voted'] != true,
                            }, onlyHosts: true),
                          ),
                  ),
                  title: Text(row['body']),
                  subtitle: Text(
                    '${row['is_mine'] == true ? 'You' : row['name']}'
                    '${row['is_answered'] == true ? ', answered' : ''}',
                  ),
                  trailing: call.isHost
                      ? PopupMenuButton<String>(
                          onSelected: (action) => settle(row, action),
                          itemBuilder: (_) => [
                            row['is_answered'] == true
                                ? const PopupMenuItem(value: 'open', child: Text('Open again'))
                                : const PopupMenuItem(value: 'answered', child: Text('Answered')),
                            const PopupMenuItem(value: 'hide', child: Text('Hide')),
                          ],
                        )
                      : null,
                ),
            ],
          ),
        ),
        if (!call.isHost)
          _Writer(
            key: const Key('ask'),
            label: 'Your question',
            button: 'Ask',
            onSend: (text) =>
                call.change('ask_live_question', {'p_id': call.classId, 'p_body': text}),
          ),
      ],
    );
  }
}

class _ChatTab extends StatelessWidget {
  const _ChatTab(this.call);
  final LiveCall call;

  @override
  Widget build(BuildContext context) => Column(
    children: [
      Expanded(
        child: call.chat.isEmpty
            ? const SingleChildScrollView(
                child: EmptyNotice(
                  'Everyone in the class reads the chat. It is kept with the class.',
                ),
              )
            // Upside down, so that the newest message is always in view.
            : ListView.builder(
                reverse: true,
                padding: const EdgeInsets.all(12),
                itemCount: call.chat.length,
                itemBuilder: (context, index) {
                  final line = call.chat[call.chat.length - 1 - index];
                  return Padding(
                    padding: const EdgeInsets.symmetric(vertical: 3),
                    child: Text.rich(
                      TextSpan(
                        children: [
                          TextSpan(
                            text: '${line.name}: ',
                            style: const TextStyle(fontWeight: FontWeight.w600),
                          ),
                          TextSpan(text: line.text),
                        ],
                      ),
                    ),
                  );
                },
              ),
      ),
      _Writer(key: const Key('chat'), label: 'Message', button: 'Send', onSend: call.say),
    ],
  );
}

class _PeopleTab extends StatelessWidget {
  const _PeopleTab(this.call);
  final LiveCall call;

  @override
  Widget build(BuildContext context) {
    final hands = call.hands;
    int turnOf(Participant person) =>
        hands.indexWhere((hand) => hand['identity'] == person.identity);
    final people = call.people;
    if (call.isHost) {
      // Raised hands first, in the order in which they went up.
      int rank(Participant person) => turnOf(person) < 0 ? hands.length : turnOf(person);
      people.sort((a, b) => rank(a).compareTo(rank(b)));
    }
    return ListView.builder(
      itemCount: people.length,
      itemBuilder: (context, index) {
        final person = people[index];
        return ListTile(
          leading: Icon(
            turnOf(person) >= 0
                ? Icons.back_hand
                : isHostOf(person)
                ? Icons.school_outlined
                : person.isMicrophoneEnabled()
                ? Icons.mic
                : Icons.person_outline,
            semanticLabel: turnOf(person) >= 0 ? 'Hand is up' : null,
          ),
          title: Text(
            '${person.name.isEmpty ? 'Student' : person.name}${person == call.me ? ' (you)' : ''}',
          ),
          subtitle: isHostOf(person) ? const Text('Teacher') : null,
          trailing: !call.isHost || isHostOf(person)
              ? null
              : PopupMenuButton<String>(
                  onSelected: (what) =>
                      runAction(context, () => call.control(person.identity, what)),
                  itemBuilder: (_) => [
                    person.permissions.canPublish
                        ? const PopupMenuItem(value: 'listen', child: Text('Stop speaking'))
                        : const PopupMenuItem(value: 'speak', child: Text('Let speak')),
                    const PopupMenuItem(value: 'remove', child: Text('Remove')),
                  ],
                ),
        );
      },
    );
  }
}
