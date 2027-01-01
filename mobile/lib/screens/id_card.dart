import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:qr_flutter/qr_flutter.dart';

import '../core/format.dart';
import '../core/session.dart';
import '../ui/common.dart';
import '../ui/theme.dart';

/// What the scanner on the website expects before the code of a card.
const cardPrefix = 'EDUMAME:';

typedef _Card = ({
  String token,
  String name,
  String number,
  String batch,
  String validUntil,
  String? photo,
});

final _cardsProvider = FutureProvider.autoDispose<List<_Card>>((ref) async {
  final session = await requireSession(ref);
  final rows = await db
      .from('student_cards')
      .select(
        'id, token, valid_until, student_id, '
        'students!inner(full_name, admission_no, student_documents(storage_path, created_at), '
        'enrollments!inner(batch_id, batches(name, courses(name))))',
      )
      .isFilter('revoked_at', null)
      .gte('valid_until', session.today)
      .eq('students.enrollments.status', 'active')
      .eq('students.student_documents.kind', 'photo')
      .isFilter('students.student_documents.archived_at', null)
      .limit(20);
  return Future.wait([
    for (final row in rows)
      () async {
        final student = row['students'] as Json;
        final photos = rowsOf(student['student_documents'])
          ..sort((a, b) => (b['created_at'] as String).compareTo(a['created_at']));
        String? photo;
        if (photos.isNotEmpty) {
          try {
            photo = await db.storage
                .from('student-documents')
                .createSignedUrl(photos.first['storage_path'], 3600);
          } catch (_) {
            // The card works without its photo.
          }
        }
        return (
          token: row['token'] as String,
          name: student['full_name'] as String,
          number: student['admission_no'] as String? ?? '',
          batch: [
            for (final enrollment in rowsOf(student['enrollments']))
              '${enrollment['batches']?['courses']?['name'] ?? ''} ${enrollment['batches']?['name'] ?? ''}',
          ].join(', '),
          validUntil: row['valid_until'] as String,
          photo: photo,
        );
      }(),
  ]);
});

class IdCardScreen extends ConsumerWidget {
  const IdCardScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final institute = ref.watch(activeSessionProvider).instituteName;
    return Scaffold(
      appBar: AppBar(title: const Text('ID card')),
      body: AsyncList(
        provider: _cardsProvider,
        refresh: _cardsProvider.future,
        builder: (context, cards) => [
          if (cards.isEmpty) const EmptyNotice('No ID card yet. The office issues ID cards.'),
          for (final card in cards) _CardView(card, institute),
          if (cards.isNotEmpty)
            const EmptyNotice(
              'Show this card at the institute. If it is lost, tell the office, which can block it.',
            ),
        ],
      ),
    );
  }
}

/// Black on white also in dark mode, so that a scanner can read it.
class _CardView extends StatelessWidget {
  const _CardView(this.card, this.institute);
  final _Card card;
  final String institute;

  @override
  Widget build(BuildContext context) => Card(
    color: Colors.white,
    margin: const EdgeInsets.only(bottom: 16),
    clipBehavior: Clip.antiAlias,
    child: DefaultTextStyle.merge(
      style: const TextStyle(color: Colors.black),
      textAlign: TextAlign.center,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            color: Sky.s700,
            padding: const EdgeInsets.all(12),
            child: Text(
              institute,
              style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600),
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              children: [
                if (card.photo != null)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: Image.network(
                      card.photo!,
                      height: 130,
                      fit: BoxFit.contain,
                      semanticLabel: 'Photo of ${card.name}',
                      errorBuilder: (_, _, _) => const SizedBox(),
                    ),
                  ),
                Text(card.name, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w600)),
                Text(card.number),
                Text(card.batch),
                const SizedBox(height: 12),
                QrImageView(
                  data: '$cardPrefix${card.token}',
                  size: 220,
                  backgroundColor: Colors.white,
                  semanticsLabel: 'QR code',
                ),
                Text('Valid until ${formatDate(card.validUntil)}'),
              ],
            ),
          ),
        ],
      ),
    ),
  );
}
