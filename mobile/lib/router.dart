import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import 'core/session.dart';
import 'screens/assignments.dart';
import 'screens/attendance.dart';
import 'screens/exam_runner.dart';
import 'screens/exams.dart';
import 'screens/fees.dart';
import 'screens/learning.dart';
import 'screens/login.dart';
import 'screens/notices.dart';
import 'screens/results.dart';
import 'screens/shell.dart';
import 'screens/take_attendance.dart';
import 'screens/timetable.dart';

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
    errorBuilder: (_, _) => Scaffold(
      appBar: AppBar(),
      body: const Center(child: Text('This page is only on the website.')),
    ),
    routes: [
      GoRoute(
        path: '/login',
        // Without an animation, so that nothing of the last person stays on screen.
        pageBuilder: (_, _) => const NoTransitionPage(child: LoginScreen()),
      ),
      page('/', (_) => const ShellScreen()),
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
      page('/announcements', (_) => const AnnouncementsScreen()),
      page('/notifications', (_) => const NotificationsScreen()),
    ],
  );
  ref.onDispose(router.dispose);
  return router;
});
