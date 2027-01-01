import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/files.dart';
import '../core/format.dart';
import '../core/session.dart';
import '../ui/common.dart';
import '../ui/form_sheet.dart';
import '../ui/posts.dart';

/// Batch and subject pairs in which the person may write, as "batch|subject".
final _writableProvider = FutureProvider.autoDispose<Map<String, String>>((ref) async {
  await requireSession(ref);
  if (ref.watch(portalProvider) != Portal.student) {
    return {
      for (final row in rowsOf(await db.rpc('list_my_classes')))
        '${row['batch_id']}|${row['subject_id']}': '${row['batch_name']}: ${row['subject_name']}',
    };
  }
  final rows = await db
      .from('enrollments')
      .select('batches(id, name, courses(name, course_subjects(subjects(id, name))))')
      .eq('status', 'active');
  return {
    for (final row in rows)
      for (final link in rowsOf(row['batches']?['courses']?['course_subjects']))
        if (link['subjects'] != null)
          '${row['batches']['id']}|${link['subjects']['id']}':
              '${row['batches']['courses']['name']} ${row['batches']['name']}: ${link['subjects']['name']}',
  };
});

final _topicsProvider = FutureProvider.autoDispose<List<Json>>((ref) async {
  await requireSession(ref);
  return db
      .from('discussion_topics')
      .select(
        'id, title, kind, status, author_name, hidden_at, last_reply_at, subjects(name), '
        'discussion_replies(count)',
      )
      .order('last_reply_at', ascending: false)
      .limit(100);
});

Future<String?> _upload(Session session, PickedFile? file) async => file == null
    ? null
    : uploadPicked('discussions', '${session.instituteId}/${session.userId}', file);

class DiscussionsScreen extends ConsumerWidget {
  const DiscussionsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(activeSessionProvider);
    final isStudent = ref.watch(portalProvider) == Portal.student;
    final classes = ref.watch(_writableProvider).value ?? const {};
    return Scaffold(
      appBar: AppBar(title: const Text('Doubts and discussions')),
      floatingActionButton: classes.isEmpty
          ? null
          : FloatingActionButton.extended(
              icon: const Icon(Icons.add),
              label: Text(isStudent ? 'Ask or discuss' : 'Start discussion'),
              onPressed: () async {
                String? topic;
                final isSent = await showFormSheet(
                  context,
                  title: isStudent ? 'Ask a doubt or start a discussion' : 'Start a discussion',
                  submitLabel: 'Send',
                  inputs: [
                    if (isStudent)
                      const Input(
                        'kind',
                        'Type',
                        kind: InputKind.choice,
                        initial: 'doubt',
                        options: {
                          'doubt': 'Doubt, for my teachers',
                          'discussion': 'Discussion, for my batch',
                        },
                      ),
                    Input('class', 'Batch and subject', kind: InputKind.choice, options: classes),
                    const Input('title', 'Title'),
                    const Input('body', 'Text', kind: InputKind.multiline, maxLength: 5000),
                    const Input('file', 'Photo or PDF', kind: InputKind.file, isRequired: false),
                  ],
                  onSubmit: (values) async {
                    final [batch, subject] = values['class']!.split('|');
                    topic = await db.rpc(
                      'start_topic',
                      params: {
                        'p_batch_id': batch,
                        'p_subject_id': subject,
                        'p_kind': values['kind'] ?? 'discussion',
                        'p_title': values['title'],
                        'p_body': values['body'],
                        'p_storage_path': await _upload(session, values.file),
                      },
                    );
                  },
                );
                if (!isSent) return;
                ref.invalidate(_topicsProvider);
                if (context.mounted) context.push('/discussions/$topic');
              },
            ),
      body: AsyncList(
        provider: _topicsProvider,
        refresh: _topicsProvider.future,
        builder: (context, rows) => [
          if (rows.isEmpty) const EmptyNotice('Nothing here yet.'),
          for (final row in rows)
            Section(
              children: [
                ListTile(
                  title: Text(row['title']),
                  subtitle: Text(
                    '${humanize(row['kind'])} from ${row['author_name']}, ${row['subjects']?['name'] ?? ''}\n'
                    '${formatCount(rowsOf(row['discussion_replies']).firstOrNull?['count'], 'reply', 'replies')}, '
                    '${formatDateTime(row['last_reply_at'], session.timeZone)}',
                  ),
                  trailing: StatusChip(row['hidden_at'] == null ? row['status'] : 'hidden'),
                  onTap: () => context.push('/discussions/${row['id']}'),
                ),
              ],
            ),
          const SizedBox(height: 72),
        ],
      ),
    );
  }
}

final _topicProvider = FutureProvider.autoDispose
    .family<({Json topic, List<Json> replies}), String>((ref, id) async {
      await requireSession(ref);
      final (topic, replies) = await (
        db.from('discussion_topics').select('*, subjects(name)').eq('id', id).single(),
        db
            .from('discussion_replies')
            .select('id, body, storage_path, author_name, is_staff_author, hidden_at, created_at')
            .eq('topic_id', id)
            // The newest, when there are very many. They are shown from old to new.
            .order('created_at', ascending: false)
            .limit(500),
      ).wait;
      return (topic: topic, replies: replies.reversed.toList());
    });

class TopicScreen extends ConsumerWidget {
  const TopicScreen(this.id, {super.key});
  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(activeSessionProvider);
    final classes = ref.watch(_writableProvider).value ?? const {};
    final isTeacher = ref.watch(portalProvider) == Portal.teacher;
    void reload() => ref
      ..invalidate(_topicProvider(id))
      ..invalidate(_topicsProvider);
    String? badge(Json post) => post['hidden_at'] != null
        ? 'hidden'
        : post['is_staff_author'] == true
        ? 'teacher'
        : null;
    return Scaffold(
      appBar: AppBar(title: Text(ref.watch(_topicProvider(id)).value?.topic['title'] ?? 'Topic')),
      body: AsyncList(
        provider: _topicProvider(id),
        refresh: _topicProvider(id).future,
        builder: (context, data) {
          final topic = data.topic;
          final isSolved = topic['status'] == 'solved';
          final canWrite = classes.containsKey('${topic['batch_id']}|${topic['subject_id']}');
          return [
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Text(
                '${humanize(topic['kind'])}, ${topic['subjects']?['name'] ?? ''}, '
                '${humanize(topic['status']).toLowerCase()}',
              ),
            ),
            PostCard(topic, bucket: 'discussions', badge: badge(topic)),
            for (final reply in data.replies)
              PostCard(reply, bucket: 'discussions', badge: badge(reply)),
            if (canWrite) ...[
              ReplyBox(
                canAttach: true,
                onSend: (body, file) async {
                  await db.rpc(
                    'reply_to_topic',
                    params: {
                      'p_topic_id': id,
                      'p_body': body,
                      'p_storage_path': await _upload(session, file),
                    },
                  );
                  reload();
                },
              ),
              if (isTeacher || topic['author_id'] == session.userId)
                OutlinedButton(
                  onPressed: () async {
                    await runAction(
                      context,
                      () => db.rpc(
                        'set_topic_solved',
                        params: {'p_topic_id': id, 'p_is_solved': !isSolved},
                      ),
                      done: isSolved ? 'Opened again' : 'Marked as solved',
                    );
                    reload();
                  },
                  child: Text(isSolved ? 'Open again' : 'Mark as solved'),
                ),
            ],
          ];
        },
      ),
    );
  }
}
