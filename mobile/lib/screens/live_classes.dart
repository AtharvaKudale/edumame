import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/files.dart';
import '../core/format.dart';
import '../core/session.dart';
import '../ui/common.dart';

const _webUrl = String.fromEnvironment('WEB_URL');

const _columns =
    'id, title, batch_id, subject_id, starts_at, ends_at, status, recording_url, '
    'batches(name, courses(name)), subjects(name)';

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

/// Students get in from 10 minutes before the start. The server decides again.
String liveClassState(Json row, DateTime now) {
  if (row['status'] == 'cancelled') return 'cancelled';
  if (!now.isBefore(DateTime.parse(row['ends_at']))) {
    return row['recording_url'] == null ? 'over' : 'recorded';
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
                    : () => runAction(context, () => openLink('$_webUrl/live-classes/$id/room')),
              ),
              const EmptyNotice(
                'The class opens on the EduMame website in your browser. Sign in there once with the '
                'same email. Students can join from 10 minutes before the start.',
              ),
            ],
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
