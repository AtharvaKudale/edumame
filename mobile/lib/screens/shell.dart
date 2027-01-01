import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/downloads.dart';
import '../core/errors.dart';
import '../core/files.dart';
import '../core/session.dart';
import '../ui/common.dart';
import 'assignments.dart';
import 'attendance.dart';
import 'fees.dart';
import 'home.dart';
import 'learning.dart';
import 'notices.dart';
import 'results.dart';
import 'timetable.dart';

const _webUrl = String.fromEnvironment('WEB_URL');

typedef _Tab = ({String label, IconData icon, Widget body});

/// The bottom menu, which depends on what the person uses the app as.
class ShellScreen extends ConsumerStatefulWidget {
  const ShellScreen({super.key});

  @override
  ConsumerState<ShellScreen> createState() => _ShellScreenState();
}

class _ShellScreenState extends ConsumerState<ShellScreen> {
  int _index = 0;
  DateTime _loadedAt = DateTime.now();
  late final AppLifecycleListener _lifecycle;

  @override
  void initState() {
    super.initState();
    _lifecycle = AppLifecycleListener(onResume: _refresh);
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    super.dispose();
  }

  /// A phone keeps the app open for days. Every screen depends on the session,
  /// so this also renews the date of today and all lists.
  void _refresh() {
    final now = DateTime.now();
    if (now.difference(_loadedAt) < const Duration(minutes: 5)) return;
    _loadedAt = now;
    ref.invalidate(sessionProvider);
  }

  List<_Tab> _tabs(Portal portal) => [
    (label: 'Home', icon: Icons.home_outlined, body: HomeBody(portal)),
    ...switch (portal) {
      Portal.student => [
        (label: 'Timetable', icon: Icons.calendar_view_week, body: const TimetableBody()),
        (label: 'Lessons', icon: Icons.menu_book_outlined, body: const LearningBody()),
        (label: 'Assignments', icon: Icons.assignment_outlined, body: const AssignmentsBody()),
      ],
      Portal.parent => [
        (label: 'Attendance', icon: Icons.how_to_reg_outlined, body: const FamilyAttendanceBody()),
        (label: 'Fees', icon: Icons.receipt_long_outlined, body: const FeesBody()),
        (label: 'Results', icon: Icons.emoji_events_outlined, body: const ResultsBody()),
      ],
      Portal.teacher => [
        (label: 'Classes', icon: Icons.how_to_reg_outlined, body: const ClassesBody()),
        (label: 'Timetable', icon: Icons.calendar_view_week, body: const TimetableBody()),
        (label: 'Assignments', icon: Icons.assignment_outlined, body: const AssignmentsBody()),
      ],
      Portal.office => [
        (label: 'Calendar', icon: Icons.event_outlined, body: const CalendarBody()),
        (label: 'Notices', icon: Icons.campaign_outlined, body: const AnnouncementsBody()),
      ],
    },
    (label: 'More', icon: Icons.more_horiz, body: MoreBody(portal)),
  ];

  @override
  Widget build(BuildContext context) {
    ref
      ..listen(portalProvider, (_, _) => setState(() => _index = 0))
      // Online again: EduMame says which saved videos this person may still watch.
      ..listen(sessionProvider, (_, next) {
        if (next.hasValue && !next.isLoading && next.value != null) {
          unawaited(ref.read(downloadsProvider.notifier).check());
        }
      });
    final session = ref.watch(sessionProvider);
    final portal = ref.watch(portalProvider);
    final user = ref.watch(userIdProvider);
    if (user == null) return const Scaffold();
    // While a session loads, the provider still holds the one before it.
    final isLoaded = session.value?.userId == user;
    if (session.hasError && !session.isLoading && !isLoaded) {
      return Scaffold(
        body: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              ErrorNotice(
                message: describeError(session.error!),
                onRetry: () => ref.invalidate(sessionProvider),
              ),
              if (ref.watch(downloadsProvider).value?.saved.isNotEmpty ?? false)
                FilledButton.icon(
                  icon: const Icon(Icons.download_done),
                  label: const Text('Saved videos'),
                  onPressed: () => context.push('/saved-videos'),
                ),
            ],
          ),
        ),
      );
    }
    if (session.isLoading && !isLoaded) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    if (session.value == null || portal == null) return const _NoAccess();

    final tabs = _tabs(portal);
    final index = _index < tabs.length ? _index : 0;
    final unread = ref.watch(unreadProvider).value ?? 0;
    final logo = ref.watch(logoProvider).value;
    return PopScope(
      canPop: index == 0,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) setState(() => _index = 0);
      },
      child: Scaffold(
        appBar: AppBar(
          title: Row(
            children: [
              if (logo != null) ...[
                ClipRRect(
                  borderRadius: BorderRadius.circular(6),
                  child: Image.network(
                    logo,
                    width: 28,
                    height: 28,
                    fit: BoxFit.contain,
                    errorBuilder: (_, _, _) => const SizedBox(),
                  ),
                ),
                const SizedBox(width: 10),
              ],
              Expanded(
                child: Text(
                  index == 0 ? session.value!.instituteName : tabs[index].label,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
            ],
          ),
          actions: [
            IconButton(
              tooltip: unread > 0 ? 'Notifications, $unread unread' : 'Notifications',
              icon: Badge(
                isLabelVisible: unread > 0,
                label: Text('$unread'),
                child: const Icon(Icons.notifications_outlined),
              ),
              onPressed: () => context.push('/notifications'),
            ),
          ],
        ),
        body: tabs[index].body,
        // The longest name, "Assignments", needs 72 dp at normal size. Names grow or
        // shrink to the space of a tab, so that none breaks in the middle.
        bottomNavigationBar: MediaQuery.withClampedTextScaling(
          maxScaleFactor: (MediaQuery.sizeOf(context).width / tabs.length / 72).clamp(0.85, 1.3),
          child: NavigationBar(
            selectedIndex: index,
            onDestinationSelected: (value) => setState(() => _index = value),
            destinations: [
              for (final tab in tabs) NavigationDestination(icon: Icon(tab.icon), label: tab.label),
            ],
          ),
        ),
      ),
    );
  }
}

class _NoAccess extends StatelessWidget {
  const _NoAccess();

  @override
  Widget build(BuildContext context) => Scaffold(
    body: Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Padding(
            padding: EdgeInsets.all(24),
            child: Text(
              'Your account has no access to an institute. Ask your institute for help.',
              textAlign: TextAlign.center,
            ),
          ),
          FilledButton(
            onPressed: () => runAction(context, () => db.auth.signOut()),
            child: const Text('Sign out'),
          ),
        ],
      ),
    ),
  );
}

class MoreBody extends ConsumerWidget {
  const MoreBody(this.portal, {super.key});
  final Portal portal;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(activeSessionProvider);
    ListTile link(String label, String about, IconData icon, String path) => ListTile(
      leading: Icon(icon),
      title: Text(label),
      subtitle: Text(about),
      trailing: const Icon(Icons.chevron_right),
      onTap: () => context.push(path),
    );
    final isStudent = portal == Portal.student, isParent = portal == Portal.parent;
    final isTeacher = portal == Portal.teacher, isOffice = portal == Portal.office;
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
      children: [
        Section(
          children: [
            link('How it works', 'The steps of each task', Icons.help_outline, '/how-it-works'),
          ],
        ),
        if (!isOffice)
          Section(
            title: 'Learning and exams',
            children: [
              if (isTeacher)
                link('Lessons', 'Videos and files', Icons.menu_book_outlined, '/learning'),
              if (isParent)
                link('Assignments', 'Work that is due', Icons.assignment_outlined, '/assignments'),
              if (!isTeacher) link('Exams', 'Coming and open exams', Icons.quiz_outlined, '/exams'),
              if (isStudent) link('Results', 'Your marks', Icons.emoji_events_outlined, '/results'),
              link(
                'Live classes',
                'Classes over video',
                Icons.video_camera_front_outlined,
                '/live-classes',
              ),
              if (isStudent)
                link(
                  'Saved videos',
                  'Watch without internet',
                  Icons.download_outlined,
                  '/saved-videos',
                ),
              if (!isParent)
                link('Doubts', 'Questions and answers', Icons.forum_outlined, '/discussions'),
              if (!isTeacher)
                link('Study planner', 'A plan for each week', Icons.checklist, '/planner'),
              link(
                'Leaderboard and badges',
                'Points of each month',
                Icons.leaderboard_outlined,
                '/leaderboard',
              ),
              link(
                'Current affairs',
                'Short news for exams',
                Icons.newspaper_outlined,
                '/current-affairs',
              ),
            ],
          ),
        if (!isOffice)
          Section(
            title: isTeacher ? 'Classes' : 'Class and fees',
            children: [
              if (isParent)
                link('Timetable', 'The classes of a week', Icons.calendar_view_week, '/timetable'),
              if (isStudent) ...[
                link(
                  'Attendance',
                  'When you were in class',
                  Icons.how_to_reg_outlined,
                  '/attendance',
                ),
                link(
                  'Fees and receipts',
                  'What is paid and due',
                  Icons.receipt_long_outlined,
                  '/fees',
                ),
              ],
              link('Leave', 'Days off from class', Icons.event_busy_outlined, '/leave'),
              if (!isTeacher) link('ID card', 'With a QR code', Icons.badge_outlined, '/id-cards'),
            ],
          ),
        Section(
          title: 'News and help',
          children: [
            if (!isOffice) ...[
              link('Calendar', 'Holidays and events', Icons.event_outlined, '/calendar'),
              link(
                'Announcements',
                'News from the institute',
                Icons.campaign_outlined,
                '/announcements',
              ),
            ],
            link('Helpdesk', 'Ask the office for help', Icons.support_agent, '/helpdesk'),
            ListTile(
              leading: const Icon(Icons.open_in_browser),
              title: const Text('Open the website'),
              subtitle: isStudent || isParent
                  ? null
                  : const Text('For office work, creating content and exams'),
              onTap: () => runAction(context, () => openLink(_webUrl)),
            ),
          ],
        ),
        if (session.portals.length > 1)
          Section(
            title: 'Use the app as',
            children: [
              for (final option in session.portals)
                ListTile(
                  title: Text(option.label),
                  trailing: option == portal
                      ? const Icon(Icons.check, semanticLabel: 'Selected')
                      : null,
                  onTap: () => ref.read(portalProvider.notifier).choose(option),
                ),
            ],
          ),
        Section(
          title: 'Account',
          children: [
            ListTile(title: Text(session.name), subtitle: Text(session.email ?? '')),
            ListTile(
              leading: const Icon(Icons.logout),
              title: const Text('Sign out'),
              onTap: () async {
                if (await confirm(
                      context,
                      'Sign out?',
                      'You need your password to sign in again. Saved videos are removed from this phone.',
                      'Sign out',
                    ) &&
                    context.mounted) {
                  await runAction(context, () async {
                    await ref.read(downloadsProvider.notifier).removeAll();
                    await db.auth.signOut();
                  });
                }
              },
            ),
          ],
        ),
      ],
    );
  }
}
