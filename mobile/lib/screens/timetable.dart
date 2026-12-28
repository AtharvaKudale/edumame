import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../core/format.dart';
import '../core/session.dart';
import '../ui/common.dart';

const _weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

final _timetableProvider = FutureProvider.autoDispose<List<Json>>((ref) async {
  final session = await requireSession(ref);
  final portal = ref.watch(portalProvider);
  return rowsOf(
    await db.rpc(
      'list_timetable',
      params: {
        'p_institute_id': session.instituteId,
        'p_on': session.today,
        'p_mine': portal == Portal.teacher,
      },
    ),
  );
});

class TimetableScreen extends StatelessWidget {
  const TimetableScreen({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Timetable')),
    body: const TimetableBody(),
  );
}

class TimetableBody extends ConsumerWidget {
  const TimetableBody({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final today = DateTime.parse(ref.watch(activeSessionProvider).today).weekday;
    return AsyncList(
      provider: _timetableProvider,
      refresh: _timetableProvider.future,
      builder: (context, rows) => [
        if (rows.isEmpty) const EmptyNotice('No timetable is published yet.'),
        // The week starts with today, which is what people look for.
        for (final day in [for (var i = 0; i < 7; i++) (today - 1 + i) % 7 + 1])
          if (rows.any((row) => row['weekday'] == day))
            Section(
              title: day == today ? '${_weekdays[day - 1]}, today' : _weekdays[day - 1],
              children: [
                for (final row in rows.where((row) => row['weekday'] == day))
                  ListTile(
                    leading: Text('${formatTime(row['starts_at'])}\n${formatTime(row['ends_at'])}'),
                    title: Text(row['subject_name']),
                    subtitle: Text(
                      [
                        row['batch_name'],
                        row['teacher_name'],
                        row['room'],
                      ].whereType<String>().where((part) => part.isNotEmpty).join(' · '),
                    ),
                  ),
              ],
            ),
      ],
    );
  }
}

final _calendarProvider = FutureProvider.autoDispose<List<Json>>((ref) async {
  final session = await requireSession(ref);
  return db
      .from('academic_events')
      .select('id, title, description, kind, starts_on, ends_on')
      .gte('ends_on', session.today)
      .order('starts_on', ascending: true)
      .limit(100);
});

class CalendarScreen extends StatelessWidget {
  const CalendarScreen({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Calendar')),
    body: const CalendarBody(),
  );
}

class CalendarBody extends StatelessWidget {
  const CalendarBody({super.key});

  @override
  Widget build(BuildContext context) => AsyncList(
    provider: _calendarProvider,
    refresh: _calendarProvider.future,
    builder: (context, rows) => [
      if (rows.isEmpty) const EmptyNotice('No coming events.'),
      for (final row in rows)
        Section(
          children: [
            ListTile(
              title: Text(row['title']),
              subtitle: Text(
                [
                  row['starts_on'] == row['ends_on']
                      ? formatDate(row['starts_on'])
                      : '${formatDate(row['starts_on'])} to ${formatDate(row['ends_on'])}',
                  if (row['description'] != null) row['description'],
                ].join('\n'),
              ),
              trailing: StatusChip(row['kind']),
            ),
          ],
        ),
    ],
  );
}
