import 'package:material_ui/material_ui.dart';

import 'common.dart';
import 'theme.dart';

/// Something that waits for the person, with what to do about it.
typedef ToDo = ({String title, String note, VoidCallback onTap, bool isLate});

/// An item for a count, or nothing when there is nothing to do.
List<ToDo> countedToDo(
  int count,
  String one,
  String many, {
  required String note,
  required VoidCallback onTap,
  bool isLate = false,
}) => [
  if (count > 0)
    (title: '$count ${count == 1 ? one : many}', note: note, onTap: onTap, isLate: isLate),
];

/// The first thing on every home screen. Late things come first.
class ToDoSection extends StatelessWidget {
  const ToDoSection(this.items, {super.key});
  final List<ToDo> items;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final states = theme.extension<StateColors>()!;
    return Section(
      title: 'To do now',
      children: [
        if (items.isEmpty)
          ListTile(
            leading: Icon(Icons.check_circle_outline, color: states.onGood),
            title: const Text('All done. Nothing waits for you.'),
          ),
        for (final item in [
          ...items.where((item) => item.isLate),
          ...items.where((item) => !item.isLate),
        ])
          ListTile(
            leading: Icon(
              item.isLate ? Icons.warning_amber_rounded : Icons.schedule,
              color: item.isLate ? theme.colorScheme.error : null,
            ),
            title: Text(item.title),
            subtitle: Text(item.isLate ? 'Late: ${item.note}' : item.note),
            trailing: const Icon(Icons.chevron_right),
            onTap: item.onTap,
          ),
      ],
    );
  }
}
