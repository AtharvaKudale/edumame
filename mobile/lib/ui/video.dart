import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:video_player/video_player.dart';

import '../core/downloads.dart';
import '../core/errors.dart';
import '../core/format.dart';
import '../core/session.dart';
import '../core/web_api.dart';
import 'common.dart';
import 'watermark.dart';

/// What a player needs. The end is where the teacher cut the video.
typedef VideoSource = ({Uri address, bool isList, int start, int? end});

/// Thrown by a source whose video is not ready yet, so that the player asks again.
class NotReadyYet implements Exception {
  const NotReadyYet();
}

/// Plays a video with the moving name of the viewer over it.
class VideoBox extends StatefulWidget {
  const VideoBox({super.key, required this.source, required this.mark, this.onTime});
  final Future<VideoSource> Function() source;
  final String? mark;
  final void Function(int seconds)? onTime;

  @override
  State<VideoBox> createState() => _VideoBoxState();
}

class _VideoBoxState extends State<VideoBox> {
  VideoPlayerController? _controller;
  Timer? _again;
  int? _end;
  String? _problem;
  bool _isPreparing = false;

  @override
  void initState() {
    super.initState();
    _open();
  }

  Future<void> _open([Duration? at]) async {
    setState(() {
      _problem = null;
      _isPreparing = false;
    });
    try {
      final source = await widget.source();
      final controller = VideoPlayerController.networkUrl(
        source.address,
        formatHint: source.isList ? VideoFormat.hls : null,
      );
      try {
        await controller.initialize();
        final start = at ?? Duration(seconds: source.start);
        if (start > Duration.zero) await controller.seekTo(start);
      } catch (_) {
        await controller.dispose();
        rethrow;
      }
      if (!mounted) {
        await controller.dispose();
        return;
      }
      _end = source.end;
      controller.addListener(_onChange);
      setState(() => _controller = controller);
    } on NotReadyYet {
      if (!mounted) return;
      setState(() => _isPreparing = true);
      _again = Timer(const Duration(seconds: 15), _open);
    } catch (error) {
      if (!mounted) return;
      setState(
        () => _problem = error is UserError ? error.message : 'The video could not be loaded.',
      );
    }
  }

  void _onChange() {
    final controller = _controller;
    if (controller == null) return;
    final value = controller.value;
    widget.onTime?.call(value.position.inSeconds);
    final end = _end;
    // Whoever moves past the end on purpose still sees what is there.
    if (end != null &&
        value.isPlaying &&
        value.position.inSeconds >= end &&
        value.position.inSeconds < end + 1) {
      controller.pause();
    }
    if (value.hasError) {
      // The link expired during a long break, or the connection was gone.
      final at = value.position;
      setState(() {
        _controller = null;
        _problem = 'The video stopped. Check the connection.';
        _retryAt = at;
      });
      controller
        ..removeListener(_onChange)
        ..dispose();
    }
  }

  Duration? _retryAt;

  @override
  void dispose() {
    _again?.cancel();
    _controller?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final controller = _controller;
    if (_problem != null) {
      return ErrorNotice(message: _problem!, onRetry: () => _open(_retryAt));
    }
    if (_isPreparing) {
      return const Padding(
        padding: EdgeInsets.all(16),
        child: Text('The video is being prepared. This takes a few minutes.'),
      );
    }
    if (controller == null) {
      return const AspectRatio(
        aspectRatio: 16 / 9,
        child: Center(child: CircularProgressIndicator()),
      );
    }
    return Column(
      children: [
        _Picture(controller, widget.mark),
        _Controls(
          controller,
          trailing: IconButton(
            tooltip: 'Full screen',
            icon: const Icon(Icons.fullscreen),
            onPressed: () => Navigator.of(
              context,
              rootNavigator: true,
            ).push(MaterialPageRoute<void>(builder: (_) => _FullScreen(controller, widget.mark))),
          ),
        ),
      ],
    );
  }
}

class _Picture extends StatelessWidget {
  const _Picture(this.controller, this.mark);
  final VideoPlayerController controller;
  final String? mark;

  @override
  Widget build(BuildContext context) => AspectRatio(
    aspectRatio: controller.value.aspectRatio,
    child: MovingText(mark, child: VideoPlayer(controller)),
  );
}

class _Controls extends StatelessWidget {
  const _Controls(this.controller, {required this.trailing});
  final VideoPlayerController controller;
  final Widget trailing;

  @override
  Widget build(BuildContext context) => ValueListenableBuilder(
    valueListenable: controller,
    builder: (context, value, _) => Row(
      children: [
        IconButton(
          key: const Key('play'),
          tooltip: value.isPlaying ? 'Pause' : 'Play',
          icon: Icon(value.isPlaying ? Icons.pause : Icons.play_arrow),
          onPressed: value.isPlaying ? controller.pause : controller.play,
        ),
        Expanded(child: VideoProgressIndicator(controller, allowScrubbing: true)),
        Padding(
          padding: const EdgeInsets.only(left: 12),
          child: Text(
            '${formatRemaining(value.position.inSeconds)} / ${formatRemaining(value.duration.inSeconds)}',
            style: Theme.of(context).textTheme.bodySmall,
          ),
        ),
        trailing,
      ],
    ),
  );
}

class _FullScreen extends StatefulWidget {
  const _FullScreen(this.controller, this.mark);
  final VideoPlayerController controller;
  final String? mark;

  @override
  State<_FullScreen> createState() => _FullScreenState();
}

class _FullScreenState extends State<_FullScreen> {
  @override
  void initState() {
    super.initState();
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
    SystemChrome.setPreferredOrientations([
      DeviceOrientation.landscapeLeft,
      DeviceOrientation.landscapeRight,
    ]);
  }

  @override
  void dispose() {
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
    SystemChrome.setPreferredOrientations([]);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Theme(
    data: ThemeData.dark(),
    child: Scaffold(
      backgroundColor: Colors.black,
      body: SafeArea(
        child: Column(
          children: [
            Expanded(child: Center(child: _Picture(widget.controller, widget.mark))),
            _Controls(
              widget.controller,
              trailing: IconButton(
                tooltip: 'Close full screen',
                icon: const Icon(Icons.fullscreen_exit),
                onPressed: () => Navigator.pop(context),
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

typedef ReplayLine = ({int at, String name, String text});

/// A lesson video or recording from the video host. It plays in the size that fits the connection.
class HostedVideo extends ConsumerStatefulWidget {
  const HostedVideo({
    super.key,
    required this.id,
    required this.title,
    this.classId,
    this.recordedAt,
  });
  final String id, title;

  /// For a recording: the chat of this class plays below it.
  final String? classId, recordedAt;

  @override
  ConsumerState<HostedVideo> createState() => _HostedVideoState();
}

class _HostedVideoState extends ConsumerState<HostedVideo> {
  final _now = ValueNotifier(0);
  List<ReplayLine> _chat = [];

  @override
  void initState() {
    super.initState();
    _loadChat();
  }

  @override
  void dispose() {
    _now.dispose();
    super.dispose();
  }

  Future<void> _loadChat() async {
    if (widget.classId == null || widget.recordedAt == null) return;
    final start = DateTime.parse(widget.recordedAt!);
    try {
      final rows = await db
          .from('live_class_messages')
          .select('author_name, body, created_at')
          .eq('live_class_id', widget.classId!)
          .order('created_at', ascending: true)
          .limit(1000);
      if (!mounted) return;
      setState(() {
        _chat = [
          for (final row in rows)
            (
              at: DateTime.parse(row['created_at']).difference(start).inSeconds,
              name: row['author_name'],
              text: row['body'],
            ),
        ];
      });
    } catch (_) {
      // The recording plays without it.
    }
  }

  Future<VideoSource> _source() async {
    final info = await askWebsite('/api/videos/${widget.id}');
    return switch (info['state']) {
      'ready' => (
        address: Uri.parse(info['url']),
        isList: true,
        start: info['trimStart'] as int,
        end: info['trimEnd'] as int?,
      ),
      'preparing' => throw const NotReadyYet(),
      _ => throw const UserError('The video could not be prepared. Tell your teacher.'),
    };
  }

  @override
  Widget build(BuildContext context) {
    final mark = viewerMark(ref.watch(activeSessionProvider));
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        VideoBox(source: _source, mark: mark, onTime: (seconds) => _now.value = seconds),
        if (_chat.isNotEmpty) ChatReplay(_chat, _now),
        if (ref.watch(portalProvider) == Portal.student)
          SaveVideoTile(widget.id, widget.title, mark),
      ],
    );
  }
}

class ChatReplay extends StatelessWidget {
  const ChatReplay(this.lines, this.now, {super.key});
  final List<ReplayLine> lines;
  final ValueNotifier<int> now;

  @override
  Widget build(BuildContext context) => ValueListenableBuilder(
    valueListenable: now,
    builder: (context, seconds, _) {
      final shown = lines.where((line) => line.at <= seconds).toList();
      return Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Chat', style: Theme.of(context).textTheme.titleSmall),
            if (shown.isEmpty) const Text('Messages appear here while the recording plays.'),
            // The last few, because the phone has little space.
            for (final line in shown.skip(shown.length > 5 ? shown.length - 5 : 0))
              Text('${line.name}: ${line.text}'),
          ],
        ),
      );
    },
  );
}

/// Saves a video for the time without a connection, or removes it.
class SaveVideoTile extends ConsumerWidget {
  const SaveVideoTile(this.id, this.title, this.mark, {super.key});
  final String id, title;
  final String? mark;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final downloads = ref.watch(downloadsProvider).value;
    final share = downloads?.loading[id];
    final isSaved = downloads?.saved.any((video) => video.id == id) ?? false;
    if (share != null) {
      return ListTile(
        leading: SizedBox.square(
          dimension: 24,
          child: CircularProgressIndicator(value: share, strokeWidth: 3),
        ),
        title: Text('Saving on this phone, ${(share * 100).floor()}%'),
        subtitle: const Text('Keep the app open.'),
      );
    }
    final notifier = ref.read(downloadsProvider.notifier);
    return ListTile(
      leading: Icon(isSaved ? Icons.download_done : Icons.download_outlined),
      title: Text(isSaved ? 'Saved on this phone' : 'Save for offline'),
      subtitle: isSaved ? const Text('Tap to remove it') : null,
      onTap: () => isSaved
          ? runAction(context, () => notifier.remove(id), done: 'Removed from this phone')
          : runAction(
              context,
              () => notifier.save(id, title, mark),
              done: 'Saved. Find it under More, Saved videos.',
            ),
    );
  }
}
