import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import 'core/files.dart';
import 'core/session.dart';
import 'screens/assignments.dart';
import 'screens/attendance.dart';
import 'screens/current_affairs.dart';
import 'screens/discussions.dart';
import 'screens/exam_runner.dart';
import 'screens/exams.dart';
import 'screens/fees.dart';
import 'screens/helpdesk.dart';
import 'screens/how_it_works.dart';
import 'screens/id_card.dart';
import 'screens/learning.dart';
import 'screens/leave.dart';
import 'screens/live_classes.dart';
import 'screens/live_room.dart';
import 'screens/login.dart';
import 'screens/notices.dart';
import 'screens/planner.dart';
import 'screens/progress.dart';
import 'screens/results.dart';
import 'screens/saved_videos.dart';
import 'screens/shell.dart';
import 'screens/take_attendance.dart';
import 'screens/timetable.dart';
import 'ui/common.dart';

const _webUrl = String.fromEnvironment('WEB_URL');

/// Addresses match the website, so links in notifications work in both.
/// The database decides what each person sees. Routes only guard the sign-in.
final routerProvider = Provider<GoRouter>((ref) {
  final signedIn = ValueNotifier(ref.read(userIdProvider) != null);
  ref.listen(userIdProvider, (_, user) => signedIn.value = user != null);
  ref.onDispose(signedIn.dispose);

  GoRoute page(String path, Widget Function(GoRouterState state) build) =>
      GoRoute(path: path, builder: (_, state) => build(state));
  String id(GoRouterState state) => state.pathParameters['id']!;

  final router = GoRouter(
    refreshListenable: signedIn,
    redirect: (_, state) {
      final isLogin = state.matchedLocation == '/login';
      if (!signedIn.value) return isLogin ? null : '/login';
      return isLogin ? '/' : null;
    },
    errorBuilder: (context, state) => Scaffold(
      appBar: AppBar(),
      body: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text('This page is only on the website.'),
            const SizedBox(height: 12),
            FilledButton(
              onPressed: () => runAction(context, () => openLink('$_webUrl${state.uri.path}')),
              child: const Text('Open the website'),
            ),
          ],
        ),
      ),
    ),
    routes: [
      GoRoute(
        path: '/login',
        // Without an animation, so that nothing of the last person stays on screen.
        pageBuilder: (_, _) => const NoTransitionPage(child: LoginScreen()),
      ),
      page('/', (_) => const ShellScreen()),
      page('/how-it-works', (_) => const HowItWorksScreen()),
      page('/timetable', (_) => const TimetableScreen()),
      page('/calendar', (_) => const CalendarScreen()),
      page('/attendance', (_) => const AttendanceScreen()),
      page('/attendance/take', (state) => TakeAttendanceScreen(AttendanceClass.parse(state.uri))),
      page('/fees', (_) => const FeesScreen()),
      page('/fees/:id', (state) => InvoiceScreen(id(state))),
      page('/results', (_) => const ResultsScreen()),
      page('/results/:id', (state) => MarkedPaperScreen(id(state))),
      page('/learning', (_) => const LearningScreen()),
      page('/learning/lessons/:id', (state) => LessonScreen(id(state))),
      page('/learning/:id', (state) => ModuleScreen(id(state))),
      page('/assignments', (_) => const AssignmentsScreen()),
      page('/assignments/:id', (state) => AssignmentScreen(id(state))),
      page('/exams', (_) => const ExamsScreen()),
      page('/exams/:id', (state) => ExamScreen(id(state))),
      page(
        '/exams/:id/write/:attempt',
        (state) => ExamRunnerScreen(attemptId: state.pathParameters['attempt']!),
      ),
      page('/results/student/:id', (state) => StudentProgressScreen(id(state))),
      page('/live-classes', (_) => const LiveClassesScreen()),
      page('/live-classes/:id', (state) => LiveClassScreen(id(state))),
      page('/live-classes/:id/room', (state) => LiveRoomScreen(id(state))),
      page('/saved-videos', (_) => const SavedVideosScreen()),
      page('/saved-videos/:id', (state) => SavedVideoScreen(id(state))),
      page('/leaderboard', (_) => const LeaderboardScreen()),
      page('/current-affairs', (_) => const CurrentAffairsScreen()),
      page('/planner', (_) => const PlannerScreen()),
      page('/leave', (_) => const LeaveScreen()),
      page('/id-cards', (_) => const IdCardScreen()),
      page('/helpdesk', (_) => const HelpdeskScreen()),
      page('/helpdesk/:id', (state) => TicketScreen(id(state))),
      page('/discussions', (_) => const DiscussionsScreen()),
      page('/discussions/:id', (state) => TopicScreen(id(state))),
      page('/announcements', (_) => const AnnouncementsScreen()),
      page('/notifications', (_) => const NotificationsScreen()),
    ],
  );
  ref.onDispose(router.dispose);
  return router;
});
