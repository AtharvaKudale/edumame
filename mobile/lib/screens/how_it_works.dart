import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/session.dart';
import '../ui/common.dart';

typedef Flow = ({String title, List<(String text, String path)> steps});

/// The steps of each task, in order. The website shows the same under Help.
List<Flow> flowsOf(Portal portal) => switch (portal) {
  Portal.student => const [
    (
      title: 'Your week',
      steps: [
        ('See your classes', '/timetable'),
        ('Open the lessons and videos', '/learning'),
        ('Hand in your work before it is due', '/assignments'),
        ('Ask when something is not clear', '/discussions'),
      ],
    ),
    (
      title: 'An exam',
      steps: [
        ('Open the exam when it starts, answer, and hand in', '/exams'),
        ('See your marks when they are published', '/results'),
      ],
    ),
  ],
  Portal.parent => const [
    (
      title: 'Follow your child',
      steps: [
        ('See if your child was in class', '/attendance'),
        ('See the work that is due', '/assignments'),
        ('See the marks', '/results'),
      ],
    ),
    (
      title: 'Deal with the office',
      steps: [
        ('See what is due, and open receipts', '/fees'),
        ('Ask for a day off for your child', '/leave'),
        ('Ask the office a question', '/helpdesk'),
      ],
    ),
  ],
  Portal.teacher => const [
    (
      title: 'A day of teaching',
      steps: [
        ('See your classes', '/timetable'),
        ('Take attendance in each class', '/attendance'),
        ('Open the lessons', '/learning'),
        ('Mark the work that was handed in', '/assignments'),
      ],
    ),
  ],
  Portal.office => const [
    (
      title: 'In the app',
      steps: [
        ('See holidays and events', '/calendar'),
        ('Read the news of the institute', '/announcements'),
        ('Ask for help, or answer', '/helpdesk'),
      ],
    ),
  ],
};

class HowItWorksScreen extends ConsumerWidget {
  const HowItWorksScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final portal = ref.watch(portalProvider) ?? Portal.office;
    final colors = Theme.of(context).colorScheme;
    return Scaffold(
      appBar: AppBar(title: const Text('How it works')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
        children: [
          const Text('Follow the steps from top to bottom. Each opens its page.'),
          const SizedBox(height: 16),
          for (final flow in flowsOf(portal))
            Section(
              title: flow.title,
              children: [
                for (final (index, (text, path)) in flow.steps.indexed)
                  ListTile(
                    leading: CircleAvatar(
                      radius: 14,
                      backgroundColor: colors.primaryContainer,
                      foregroundColor: colors.onPrimaryContainer,
                      child: Text('${index + 1}', style: const TextStyle(fontSize: 13)),
                    ),
                    title: Text(text),
                    onTap: () => context.push(path),
                  ),
              ],
            ),
          if (portal == Portal.teacher || portal == Portal.office)
            const Text('Creating lessons and exams, and the office work, is on the website.'),
        ],
      ),
    );
  }
}
