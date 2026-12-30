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
        (label: 'Learning', icon: Icons.menu_book_outlined, body: const LearningBody()),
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
    ListTile link(String label, IconData icon, String path) => ListTile(
      leading: Icon(icon),
      title: Text(label),
      trailing: const Icon(Icons.chevron_right),
      onTap: () => context.push(path),
    );
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
      children: [
        Section(
          children: [
            if (portal == Portal.student) ...[
              link('Saved videos', Icons.download_outlined, '/saved-videos'),
              link('Exams', Icons.quiz_outlined, '/exams'),
              link('Results', Icons.emoji_events_outlined, '/results'),
              link('Attendance', Icons.how_to_reg_outlined, '/attendance'),
              link('Fees and receipts', Icons.receipt_long_outlined, '/fees'),
            ],
            if (portal == Portal.parent) ...[
              link('Timetable', Icons.calendar_view_week, '/timetable'),
              link('Assignments', Icons.assignment_outlined, '/assignments'),
              link('Exams', Icons.quiz_outlined, '/exams'),
            ],
            if (portal == Portal.teacher)
              link('Learning content', Icons.menu_book_outlined, '/learning'),
            if (portal != Portal.office) ...[
              link('Live classes', Icons.video_camera_front_outlined, '/live-classes'),
              if (portal != Portal.parent)
                link('Doubts and discussions', Icons.forum_outlined, '/discussions'),
              if (portal != Portal.teacher) ...[
                link('Study planner', Icons.checklist, '/planner'),
                link('ID card', Icons.badge_outlined, '/id-cards'),
              ],
              link('Leave', Icons.event_busy_outlined, '/leave'),
              link('Leaderboard and badges', Icons.leaderboard_outlined, '/leaderboard'),
              link('Current affairs', Icons.newspaper_outlined, '/current-affairs'),
              link('Calendar', Icons.event_outlined, '/calendar'),
              link('Announcements', Icons.campaign_outlined, '/announcements'),
            ],
            link('Helpdesk', Icons.support_agent, '/helpdesk'),
            ListTile(
              leading: const Icon(Icons.open_in_browser),
              title: const Text('Open the website'),
              subtitle: portal == Portal.student || portal == Portal.parent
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
