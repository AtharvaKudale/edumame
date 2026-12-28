import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/files.dart';
import '../core/format.dart';
import '../core/session.dart';
import '../ui/common.dart';

const _webUrl = String.fromEnvironment('WEB_URL');

final _invoicesProvider = FutureProvider.autoDispose<List<Json>>((ref) async {
  await requireSession(ref);
  return db.from('invoice_balances').select('*').order('invoice_no', ascending: false).limit(100);
});

class FeesScreen extends StatelessWidget {
  const FeesScreen({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Fees')),
    body: const FeesBody(),
  );
}

class FeesBody extends StatelessWidget {
  const FeesBody({super.key});

  @override
  Widget build(BuildContext context) => AsyncList(
    provider: _invoicesProvider,
    refresh: _invoicesProvider.future,
    builder: (context, rows) => [
      if (rows.isEmpty) const EmptyNotice('No invoices.'),
      for (final row in rows)
        Section(
          children: [
            ListTile(
              title: Text(row['student_name']),
              subtitle: Text(
                [
                  row['invoice_no'],
                  if (row['next_due_on'] != null) 'Next due ${formatDate(row['next_due_on'])}',
                ].join('\n'),
              ),
              trailing: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Text(
                    formatMoney(row['balance'], row['currency']),
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                  const SizedBox(height: 4),
                  StatusChip(row['state'] ?? 'open'),
                ],
              ),
              onTap: () => context.push('/fees/${row['invoice_id']}'),
            ),
          ],
        ),
    ],
  );
}

final _invoiceProvider = FutureProvider.autoDispose
    .family<({Json summary, Json invoice, List<Json> installments}), String>((ref, id) async {
      await requireSession(ref);
      final (summary, invoice, installments) = await (
        db.from('invoice_balances').select('*').eq('invoice_id', id).single(),
        db
            .from('student_invoices')
            .select(
              'cancel_reason, invoice_items(id, name, amount), '
              'payments(id, amount, method, reference_no, paid_on, status, void_reason, receipts(id, receipt_no)), '
              'fee_adjustments(id, kind, amount, status)',
            )
            .eq('id', id)
            .order('created_at', referencedTable: 'payments', ascending: false)
            .single(),
        db
            .from('installment_balances')
            .select('*')
            .eq('invoice_id', id)
            .order('position', ascending: true),
      ).wait;
      return (summary: summary, invoice: invoice, installments: installments);
    });

class InvoiceScreen extends StatelessWidget {
  const InvoiceScreen(this.id, {super.key});
  final String id;

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Invoice')),
    body: AsyncList(
      provider: _invoiceProvider(id),
      refresh: _invoiceProvider(id).future,
      builder: (context, data) {
        final summary = data.summary;
        String money(num? value) => formatMoney(value, summary['currency']);
        final payments = rowsOf(data.invoice['payments']);
        final discounts = rowsOf(data.invoice['fee_adjustments'])
            .where((row) => row['status'] == 'approved');
        return [
          Section(
            title: summary['invoice_no'],
            padded: true,
            children: [
              LabelValue('Student', '${summary['student_name']} (${summary['admission_no']})'),
              for (final item in rowsOf(data.invoice['invoice_items']))
                LabelValue(item['name'], money(item['amount'])),
              const Divider(),
              LabelValue('Total', money(summary['total_amount'])),
              for (final row in discounts)
                LabelValue(humanize(row['kind']), '− ${money(row['amount'])}'),
              LabelValue('Paid', money(summary['paid'])),
              LabelValue('To pay', money(summary['balance']), isStrong: true),
              if (data.invoice['cancel_reason'] != null)
                LabelValue('Cancelled', data.invoice['cancel_reason']),
            ],
          ),
          Section(
            title: 'Installments',
            children: [
              for (final row in data.installments)
                ListTile(
                  title: Text(formatDate(row['due_on'])),
                  subtitle: Text(
                    (row['outstanding'] ?? 0) == 0
                        ? money(row['amount'])
                        : '${money(row['outstanding'])} of ${money(row['amount'])} to pay',
                  ),
                  trailing: StatusChip(
                    row['is_overdue'] == true
                        ? 'overdue'
                        : (row['outstanding'] ?? 0) == 0
                        ? 'paid'
                        : 'pending',
                  ),
                ),
            ],
          ),
          Section(
            title: 'Payments',
            children: [
              if (payments.isEmpty) const EmptyNotice('No payments yet.'),
              for (final row in payments) _payment(context, row, money),
            ],
          ),
        ];
      },
    ),
  );

  Widget _payment(BuildContext context, Json row, String Function(num?) money) {
    // One receipt for each payment, which the API returns as an object.
    final receipt = row['receipts'] is List ? rowsOf(row['receipts']).firstOrNull : row['receipts'];
    return ListTile(
      title: Text(money(row['amount'])),
      subtitle: Text(
        [
          '${formatDate(row['paid_on'])}, ${row['method'] == 'upi' ? 'UPI' : humanize(row['method'])}',
          if (receipt != null) 'Receipt ${receipt['receipt_no']}',
          if (row['void_reason'] != null) 'Void: ${row['void_reason']}',
        ].join('\n'),
      ),
      trailing: receipt == null
          ? null
          : IconButton(
              tooltip: 'Open receipt on the website',
              icon: const Icon(Icons.open_in_new),
              onPressed: () =>
                  runAction(context, () => openLink('$_webUrl/print/receipt/${receipt['id']}')),
            ),
    );
  }
}
