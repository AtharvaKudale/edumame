import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/files.dart';
import '../core/format.dart';
import '../core/session.dart';
import '../ui/common.dart';
import '../ui/video.dart';

const _columns =
    'id, title, batch_id, subject_id, starts_at, ends_at, status, recording_url, '
    'batches(name, courses(name)), subjects(name), '
    'hosted_videos(id, title, recorded_at, uploaded_at)';

final _classesProvider = FutureProvider.autoDispose<List<Json>>((ref) async {
  await requireSession(ref);
  final now = DateTime.now().toUtc().toIso8601String();
  final (coming, past) = await (
    db
        .from('live_classes')
        .select(_columns)
        .gt('ends_at', now)
        .order('starts_at', ascending: true)
        .limit(50),
    db
        .from('live_classes')
        .select(_columns)
        .lte('ends_at', now)
        .order('starts_at', ascending: false)
        .limit(50),
  ).wait;
  return [...coming, ...past];
});

List<Json> _recordings(Json row) =>
    rowsOf(row['hosted_videos']).where((video) => video['uploaded_at'] != null).toList();

/// Students get in from 10 minutes before the start. The server decides again.
String liveClassState(Json row, DateTime now) {
  if (row['status'] == 'cancelled') return 'cancelled';
  if (!now.isBefore(DateTime.parse(row['ends_at']))) {
    final hasRecording = row['recording_url'] != null || _recordings(row).isNotEmpty;
    return hasRecording ? 'recorded' : 'over';
  }
  final opens = DateTime.parse(row['starts_at']).subtract(const Duration(minutes: 10));
  return now.isBefore(opens) ? 'coming' : 'open';
}

class LiveClassesScreen extends ConsumerWidget {
  const LiveClassesScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final timeZone = ref.watch(activeSessionProvider).timeZone;
    return Scaffold(
      appBar: AppBar(title: const Text('Live classes')),
      body: AsyncList(
        provider: _classesProvider,
        refresh: _classesProvider.future,
        builder: (context, rows) => [
          if (rows.isEmpty) const EmptyNotice('No live classes yet.'),
          for (final row in rows)
            Section(
              children: [
                ListTile(
                  title: Text(row['title']),
                  subtitle: Text(
                    '${row['subjects']?['name'] ?? ''}\n${formatDateTime(row['starts_at'], timeZone)}',
                  ),
                  trailing: StatusChip(liveClassState(row, DateTime.now())),
                  onTap: () => context.push('/live-classes/${row['id']}'),
                ),
              ],
            ),
        ],
      ),
    );
  }
}

final _classProvider = FutureProvider.autoDispose.family<Json, String>((ref, id) async {
  await requireSession(ref);
  return db.from('live_classes').select(_columns).eq('id', id).single();
});

class LiveClassScreen extends ConsumerWidget {
  const LiveClassScreen(this.id, {super.key});
  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final timeZone = ref.watch(activeSessionProvider).timeZone;
    final portal = ref.watch(portalProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Live class')),
      body: AsyncList(
        provider: _classProvider(id),
        refresh: _classProvider(id).future,
        builder: (context, row) {
          final state = liveClassState(row, DateTime.now());
          final isRunning = state == 'open' || state == 'coming';
          return [
            Section(
              title: row['title'],
              padded: true,
              children: [
                LabelValue(
                  'Batch',
                  '${row['batches']?['courses']?['name'] ?? ''} ${row['batches']?['name'] ?? ''}',
                ),
                LabelValue('Subject', row['subjects']?['name'] ?? '–'),
                LabelValue('Starts', formatDateTime(row['starts_at'], timeZone)),
                LabelValue('Ends', formatDateTime(row['ends_at'], timeZone)),
                LabelValue('Status', humanize(state)),
              ],
            ),
            if (isRunning && (portal == Portal.student || portal == Portal.teacher)) ...[
              BusyButton(
                label: portal == Portal.teacher ? 'Start class' : 'Join class',
                onPressed: portal == Portal.student && state == 'coming'
                    ? null
                    : () => context.push('/live-classes/$id/room'),
              ),
              if (portal == Portal.student)
                const EmptyNotice('You can join from 10 minutes before the start.')
              else
                const EmptyNotice(
                  'Use a computer and the website to share your screen, draw on the whiteboard or record.',
                ),
            ],
            for (final video in _recordings(row))
              Section(
                title: 'Recording',
                children: [
                  HostedVideo(
                    id: video['id'],
                    title: video['title'],
                    classId: id,
                    recordedAt: video['recorded_at'],
                  ),
                ],
              ),
            if (row['recording_url'] != null)
              FilledButton.icon(
                icon: const Icon(Icons.play_circle_outline),
                label: const Text('Watch the recording'),
                onPressed: () => runAction(context, () => openLink(row['recording_url'])),
              ),
          ];
        },
      ),
    );
  }
}
