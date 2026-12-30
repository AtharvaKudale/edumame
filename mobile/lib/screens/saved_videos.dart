import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/downloads.dart';
import '../ui/common.dart';
import '../ui/video.dart';

/// Works without a connection, so it uses nothing from the server.
class SavedVideosScreen extends ConsumerStatefulWidget {
  const SavedVideosScreen({super.key});

  @override
  ConsumerState<SavedVideosScreen> createState() => _SavedVideosScreenState();
}

class _SavedVideosScreenState extends ConsumerState<SavedVideosScreen> {
  @override
  void initState() {
    super.initState();
    Future.microtask(() => ref.read(downloadsProvider.notifier).check());
  }

  @override
  Widget build(BuildContext context) {
    final now = DateTime.now();
    return Scaffold(
      appBar: AppBar(title: const Text('Saved videos')),
      body: AsyncList(
        provider: downloadsProvider,
        refresh: downloadsProvider.future,
        builder: (context, data) => [
          if (data.saved.isEmpty && data.loading.isEmpty)
            const EmptyNotice('Nothing is saved. Open a lesson video and tap "Save for offline".'),
          for (final video in data.saved)
            Section(
              children: [
                ListTile(
                  leading: const Icon(Icons.play_circle_outline),
                  title: Text(video.title),
                  subtitle: Text(
                    '${(video.bytes / 1024 / 1024).ceil()} MB. ${video.isUsable(now) ? 'Works offline for ${_left(video.expiresAt.difference(now))}' : 'Connect to the internet to unlock it'}',
                  ),
                  trailing: IconButton(
                    tooltip: 'Remove',
                    icon: const Icon(Icons.delete_outline),
                    onPressed: () => runAction(
                      context,
                      () => ref.read(downloadsProvider.notifier).remove(video.id),
                      done: 'Removed from this phone',
                    ),
                  ),
                  onTap: () => context.push('/saved-videos/${video.id}'),
                ),
              ],
            ),
          if (data.saved.isNotEmpty)
            const EmptyNotice(
              'Saved videos play only in this app. EduMame checks your access each time you are online.',
            ),
        ],
      ),
    );
  }

  static String _left(Duration time) => time.inHours >= 48
      ? '${time.inDays} days'
      : time.inHours >= 2
      ? '${time.inHours} hours'
      : 'less than 2 hours';
}

class SavedVideoScreen extends ConsumerStatefulWidget {
  const SavedVideoScreen(this.id, {super.key});
  final String id;

  @override
  ConsumerState<SavedVideoScreen> createState() => _SavedVideoScreenState();
}

class _SavedVideoScreenState extends ConsumerState<SavedVideoScreen> {
  OpenVideo? _open;

  Future<VideoSource> _source() async {
    await _open?.close();
    final open = await ref.read(downloadsProvider.notifier).shelf!.open(widget.id);
    if (!mounted) {
      await open.close();
      throw StateError('Closed');
    }
    _open = open;
    return (
      address: open.address,
      isList: true,
      start: open.video.trimStart,
      end: open.video.trimEnd,
    );
  }

  @override
  void dispose() {
    unawaited(_open?.close());
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final video = ref
        .watch(downloadsProvider)
        .value
        ?.saved
        .where((one) => one.id == widget.id)
        .firstOrNull;
    return Scaffold(
      appBar: AppBar(title: Text(video?.title ?? 'Saved video')),
      body: video == null
          ? const Center(child: EmptyNotice('This video is not on the phone.'))
          : ListView(
              children: [VideoBox(source: _source, mark: video.mark)],
            ),
    );
  }
}
