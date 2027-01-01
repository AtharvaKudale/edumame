import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/format.dart';
import '../core/session.dart';
import '../ui/common.dart';
import '../ui/form_sheet.dart';
import '../ui/posts.dart';

const _categories = {
  'fees': 'Fees',
  'admission': 'Admission',
  'classes': 'Classes and timetable',
  'exams': 'Exams and results',
  'login': 'Login or app',
  'other': 'Something else',
};

final _ticketsProvider = FutureProvider.autoDispose<List<Json>>((ref) async {
  await requireSession(ref);
  return db
      .from('help_tickets')
      .select('id, ticket_no, category, title, status, author_name, last_reply_at')
      .order('last_reply_at', ascending: false)
      .limit(100);
});

class HelpdeskScreen extends ConsumerWidget {
  const HelpdeskScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(activeSessionProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Helpdesk')),
      floatingActionButton: FloatingActionButton.extended(
        icon: const Icon(Icons.add),
        label: const Text('Ask for help'),
        onPressed: () async {
          String? ticket;
          final isSent = await showFormSheet(
            context,
            title: 'Ask for help',
            submitLabel: 'Send',
            inputs: const [
              Input('category', 'About', kind: InputKind.choice, options: _categories),
              Input('title', 'Title'),
              Input('body', 'Text', kind: InputKind.multiline, maxLength: 5000),
            ],
            onSubmit: (values) async => ticket = await db.rpc(
              'open_ticket',
              params: {
                'p_institute_id': session.instituteId,
                'p_category': values['category'],
                'p_title': values['title'],
                'p_body': values['body'],
              },
            ),
          );
          if (!isSent) return;
          ref.invalidate(_ticketsProvider);
          if (context.mounted) context.push('/helpdesk/$ticket');
        },
      ),
      body: AsyncList(
        provider: _ticketsProvider,
        refresh: _ticketsProvider.future,
        builder: (context, rows) => [
          if (rows.isEmpty)
            const EmptyNotice('No tickets. Only you and the office can read what you ask.'),
          for (final row in rows)
            Section(
              children: [
                ListTile(
                  title: Text(row['title']),
                  subtitle: Text(
                    '${row['ticket_no']}, ${_categories[row['category']] ?? ''}\n'
                    '${row['author_name']}, ${formatDateTime(row['last_reply_at'], session.timeZone)}',
                  ),
                  trailing: StatusChip(row['status']),
                  onTap: () => context.push('/helpdesk/${row['id']}'),
                ),
              ],
            ),
          const SizedBox(height: 72),
        ],
      ),
    );
  }
}

final _ticketProvider = FutureProvider.autoDispose
    .family<({Json ticket, List<Json> replies}), String>((ref, id) async {
      await requireSession(ref);
      final (ticket, replies) = await (
        db.from('help_tickets').select('*').eq('id', id).single(),
        db
            .from('help_replies')
            .select('id, body, author_name, is_office, is_internal, created_at')
            .eq('ticket_id', id)
            // The newest, when there are very many. They are shown from old to new.
            .order('created_at', ascending: false)
            .limit(500),
      ).wait;
      return (ticket: ticket, replies: replies.reversed.toList());
    });

class TicketScreen extends ConsumerWidget {
  const TicketScreen(this.id, {super.key});
  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(activeSessionProvider).userId;
    void reload() => ref
      ..invalidate(_ticketProvider(id))
      ..invalidate(_ticketsProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Ticket')),
      body: AsyncList(
        provider: _ticketProvider(id),
        refresh: _ticketProvider(id).future,
        builder: (context, data) {
          final ticket = data.ticket;
          final isAuthor = ticket['author_id'] == user;
          final isSolved = ticket['status'] == 'solved';
          return [
            Section(
              title: ticket['title'],
              padded: true,
              children: [
                LabelValue('Number', ticket['ticket_no']),
                LabelValue('About', _categories[ticket['category']] ?? '–'),
                LabelValue('Answered by', ticket['assigned_name'] ?? 'Nobody yet'),
                LabelValue('Status', humanize(ticket['status'])),
              ],
            ),
            PostCard(ticket),
            for (final reply in data.replies)
              PostCard(
                reply,
                badge: reply['is_internal'] == true
                    ? 'office_only'
                    : reply['is_office'] == true
                    ? 'office'
                    : null,
              ),
            ReplyBox(
              hint: isSolved && isAuthor ? 'Your reply opens the ticket again.' : null,
              onSend: (body, _) async {
                await db.rpc(
                  'reply_to_ticket',
                  params: {'p_ticket_id': id, 'p_body': body, 'p_is_internal': false},
                );
                reload();
              },
            ),
            if (isAuthor && !isSolved)
              OutlinedButton(
                onPressed: () async {
                  await runAction(
                    context,
                    () => db.rpc('solve_own_ticket', params: {'p_ticket_id': id}),
                    done: 'Ticket solved',
                  );
                  reload();
                },
                child: const Text('My problem is solved'),
              ),
          ];
        },
      ),
    );
  }
}
