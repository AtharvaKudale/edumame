import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/format.dart';
import '../core/session.dart';
import '../ui/common.dart';

final _announcementsProvider = FutureProvider.autoDispose<List<Json>>((ref) async {
  await requireSession(ref);
  return db
      .from('announcements')
      .select('id, title, body, created_at')
      .isFilter('withdrawn_at', null)
      .order('created_at', ascending: false)
      .limit(50);
});

class AnnouncementsScreen extends StatelessWidget {
  const AnnouncementsScreen({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Announcements')),
    body: const AnnouncementsBody(),
  );
}

class AnnouncementsBody extends ConsumerWidget {
  const AnnouncementsBody({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final timeZone = ref.watch(activeSessionProvider).timeZone;
    return AsyncList(
      provider: _announcementsProvider,
      refresh: _announcementsProvider.future,
      builder: (context, rows) => [
        if (rows.isEmpty) const EmptyNotice('No announcements.'),
        for (final row in rows)
          Section(
            title: row['title'],
            padded: true,
            children: [
              Text(row['body']),
              const SizedBox(height: 8),
              Text(
                formatDateTime(row['created_at'], timeZone),
                style: Theme.of(context).textTheme.bodySmall,
              ),
            ],
          ),
      ],
    );
  }
}

final unreadProvider = FutureProvider.autoDispose<int>((ref) async {
  final session = await requireSession(ref);
  return db.from('notifications').count().eq('user_id', session.userId).isFilter('read_at', null);
});

final _notificationsProvider = FutureProvider.autoDispose<List<Json>>((ref) async {
  final session = await requireSession(ref);
  return db
      .from('notifications')
      .select('id, title, body, link, read_at, created_at')
      .eq('user_id', session.userId)
      .order('created_at', ascending: false)
      .limit(100);
});

class NotificationsScreen extends ConsumerWidget {
  const NotificationsScreen({super.key});

  Future<void> _markRead(WidgetRef ref, [String? id]) async {
    final user = ref.read(activeSessionProvider).userId;
    var query = db
        .from('notifications')
        .update({'read_at': DateTime.now().toUtc().toIso8601String()})
        .eq('user_id', user)
        .isFilter('read_at', null);
    if (id != null) query = query.eq('id', id);
    await query;
    ref
      ..invalidate(_notificationsProvider)
      ..invalidate(unreadProvider);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final timeZone = ref.watch(activeSessionProvider).timeZone;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Notifications'),
        actions: [
          IconButton(
            tooltip: 'Mark all as read',
            icon: const Icon(Icons.done_all),
            onPressed: () => runAction(context, () => _markRead(ref), done: 'All marked as read'),
          ),
        ],
      ),
      body: AsyncList(
        provider: _notificationsProvider,
        refresh: _notificationsProvider.future,
        builder: (context, rows) => [
          if (rows.isEmpty) const EmptyNotice('No notifications yet.'),
          for (final row in rows)
            Section(
              children: [
                ListTile(
                  leading: Icon(
                    row['read_at'] == null ? Icons.circle_notifications : Icons.notifications_none,
                    semanticLabel: row['read_at'] == null ? 'Unread' : 'Read',
                  ),
                  title: Text(
                    row['title'],
                    style: row['read_at'] == null
                        ? const TextStyle(fontWeight: FontWeight.w600)
                        : null,
                  ),
                  subtitle: Text(
                    [
                      if (row['body'] != null) row['body'],
                      formatDateTime(row['created_at'], timeZone),
                    ].join('\n'),
                  ),
                  onTap: () async {
                    final link = row['link'] as String?;
                    if (row['read_at'] == null) {
                      await runAction(context, () => _markRead(ref, row['id']));
                    }
                    if (link != null && link.startsWith('/') && context.mounted) context.push(link);
                  },
                ),
              ],
            ),
        ],
      ),
    );
  }
}
