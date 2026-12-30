import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/files.dart';
import '../core/format.dart';
import '../core/session.dart';
import '../ui/common.dart';
import '../ui/lesson_quiz.dart';
import '../ui/video.dart';
import '../ui/watermark.dart';

final _modulesProvider =
    FutureProvider.autoDispose<({List<Json> rows, Map<String, String> subjects})>((ref) async {
      await requireSession(ref);
      final (rows, subjects) = await (
        db
            .from('learning_modules')
            .select('id, title, position, subject_id, courses(name), lessons(count)')
            .isFilter('archived_at', null)
            .order('subject_id', ascending: true)
            .order('position', ascending: true)
            .limit(200),
        ref.watch(subjectNamesProvider.future),
      ).wait;
      return (rows: rows, subjects: subjects);
    });

class LearningScreen extends StatelessWidget {
  const LearningScreen({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Learning')),
    body: const LearningBody(),
  );
}

class LearningBody extends StatelessWidget {
  const LearningBody({super.key});

  @override
  Widget build(BuildContext context) => AsyncList(
    provider: _modulesProvider,
    refresh: _modulesProvider.future,
    builder: (context, data) => [
      if (data.rows.isEmpty) const EmptyNotice('Nothing is published yet.'),
      for (final subject in {for (final row in data.rows) row['subject_id'] as String})
        Section(
          title: data.subjects[subject] ?? '–',
          children: [
            for (final row in data.rows.where((row) => row['subject_id'] == subject))
              ListTile(
                title: Text(row['title']),
                subtitle: Text(
                  '${row['courses']?['name'] ?? ''}, '
                  '${formatCount(rowsOf(row['lessons']).firstOrNull?['count'], 'lesson')}',
                ),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => context.push('/learning/${row['id']}'),
              ),
          ],
        ),
    ],
  );
}

final _moduleProvider = FutureProvider.autoDispose.family<Json, String>((ref, id) async {
  await requireSession(ref);
  return db
      .from('learning_modules')
      .select('id, title, lessons(id, title, position, status, learning_progress(enrollment_id))')
      .eq('id', id)
      .order('position', referencedTable: 'lessons', ascending: true)
      .single();
});

class ModuleScreen extends ConsumerWidget {
  const ModuleScreen(this.id, {super.key});
  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final isStudent = ref.watch(portalProvider) == Portal.student;
    return Scaffold(
      appBar: AppBar(title: Text(ref.watch(_moduleProvider(id)).value?['title'] ?? 'Module')),
      body: AsyncList(
        provider: _moduleProvider(id),
        refresh: _moduleProvider(id).future,
        builder: (context, module) {
          final lessons = rowsOf(module['lessons']);
          return [
            if (lessons.isEmpty) const EmptyNotice('No lessons yet.'),
            for (final lesson in lessons)
              Section(
                children: [
                  ListTile(
                    title: Text(lesson['title']),
                    trailing: isStudent && rowsOf(lesson['learning_progress']).isNotEmpty
                        ? const StatusChip('done')
                        : lesson['status'] == 'published'
                        ? const Icon(Icons.chevron_right)
                        : StatusChip(lesson['status']),
                    onTap: () => context.push('/learning/lessons/${lesson['id']}'),
                  ),
                ],
              ),
          ];
        },
      ),
    );
  }
}

final _lessonProvider = FutureProvider.autoDispose.family<Json, String>((ref, id) async {
  await requireSession(ref);
  return db
      .from('lessons')
      .select(
        'id, title, body, module_id, learning_resources(id, kind, title, url, storage_path, mime_type, '
        'hosted_videos(id, live_class_id, recorded_at)), '
        'lesson_questions(id, prompt, options, is_multiple, position), '
        'learning_progress(enrollment_id)',
      )
      .eq('id', id)
      .order('created_at', referencedTable: 'learning_resources', ascending: true)
      .order('position', referencedTable: 'lesson_questions', ascending: true)
      .single();
});

class LessonScreen extends ConsumerWidget {
  const LessonScreen(this.id, {super.key});
  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final isStudent = ref.watch(portalProvider) == Portal.student;
    return Scaffold(
      appBar: AppBar(title: Text(ref.watch(_lessonProvider(id)).value?['title'] ?? 'Lesson')),
      body: AsyncList(
        provider: _lessonProvider(id),
        refresh: _lessonProvider(id).future,
        builder: (context, lesson) {
          final resources = rowsOf(lesson['learning_resources']);
          final questions = rowsOf(lesson['lesson_questions']);
          final isDone = rowsOf(lesson['learning_progress']).isNotEmpty;
          return [
            if ((lesson['body'] as String?)?.isNotEmpty ?? false)
              Section(padded: true, children: [SelectableText(lesson['body'])]),
            for (final resource in resources) _Resource(resource, key: ValueKey(resource['id'])),
            if (isStudent && questions.isNotEmpty) LessonQuiz(lessonId: id, questions: questions),
            if (isStudent)
              BusyButton(
                label: isDone ? 'Mark as not done' : 'Mark as done',
                onPressed: () async {
                  final isSaved = await runAction(
                    context,
                    () => db.rpc(
                      'set_lesson_done',
                      params: {'p_lesson_id': id, 'p_is_done': !isDone},
                    ),
                    done: 'Progress saved',
                  );
                  if (!isSaved) return;
                  ref
                    ..invalidate(_lessonProvider(id))
                    ..invalidate(_moduleProvider(lesson['module_id']));
                },
              ),
          ];
        },
      ),
    );
  }
}

/// Plays an uploaded video here. YouTube and Vimeo open in their own app, and
/// other files in the app that the phone has for them.
class _Resource extends ConsumerWidget {
  const _Resource(this.resource, {super.key});
  final Json resource;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final hosted = resource['hosted_videos'] as Json?;
    final path = resource['storage_path'] as String?;
    final isUploadedVideo = (resource['mime_type'] as String?)?.startsWith('video/') ?? false;
    return Section(
      children: [
        ListTile(
          leading: Icon(switch (resource['kind']) {
            'video' => Icons.play_circle_outline,
            'link' => Icons.link,
            _ => isUploadedVideo ? Icons.movie_outlined : Icons.description_outlined,
          }),
          title: Text(resource['title']),
          trailing: isUploadedVideo || hosted != null ? null : const Icon(Icons.open_in_new),
          onTap: isUploadedVideo || hosted != null
              ? null
              : () => runAction(
                  context,
                  () => path == null
                      ? openLink(resource['url'])
                      : openFile('learning', path, resource['title']),
                ),
        ),
        if (hosted != null)
          HostedVideo(
            id: hosted['id'],
            title: resource['title'],
            classId: hosted['live_class_id'],
            recordedAt: hosted['recorded_at'],
          )
        else if (isUploadedVideo && path != null)
          VideoBox(
            mark: viewerMark(ref.watch(activeSessionProvider)),
            // The player keeps asking for parts of the file while the video runs.
            source: () async => (
              address: Uri.parse(await db.storage.from('learning').createSignedUrl(path, 4 * 3600)),
              isList: false,
              start: 0,
              end: null,
            ),
          ),
      ],
    );
  }
}
