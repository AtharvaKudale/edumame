import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../core/files.dart';
import '../core/format.dart';
import '../core/session.dart';
import '../ui/common.dart';

const _categories = {
  'national': 'National',
  'international': 'International',
  'economy': 'Economy',
  'science': 'Science and technology',
  'sports': 'Sports',
  'awards': 'Awards and people',
  'other': 'Other',
};

final _affairsProvider = FutureProvider.autoDispose<List<Json>>((ref) async {
  await requireSession(ref);
  return db
      .from('current_affairs')
      .select('id, title, body, category, happened_on, source_url')
      .order('happened_on', ascending: false)
      .limit(100);
});

class CurrentAffairsScreen extends StatelessWidget {
  const CurrentAffairsScreen({super.key});

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Current affairs')),
    body: AsyncList(
      provider: _affairsProvider,
      refresh: _affairsProvider.future,
      builder: (context, rows) => [
        if (rows.isEmpty) const EmptyNotice('Nothing here yet.'),
        for (final row in rows)
          Section(
            title: row['title'],
            padded: true,
            children: [
              Text(
                '${_categories[row['category']] ?? ''}, ${formatDate(row['happened_on'])}',
                style: Theme.of(context).textTheme.bodySmall,
              ),
              const SizedBox(height: 8),
              Text(row['body']),
              if (row['source_url'] != null)
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton(
                    onPressed: () => runAction(context, () => openLink(row['source_url'])),
                    child: const Text('Read the source'),
                  ),
                ),
            ],
          ),
      ],
    ),
  );
}
