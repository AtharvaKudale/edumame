import 'dart:convert';
import 'dart:io';

import 'package:edumame/core/format.dart';
import 'package:edumame/core/session.dart';
import 'package:edumame/ui/common.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:integration_test/integration_test.dart';
import 'package:livekit_client/livekit_client.dart' show VideoTrackRenderer;
import 'package:material_ui/material_ui.dart';
import 'package:path_provider/path_provider.dart';
import 'package:supabase_flutter/supabase_flutter.dart' hide Session;
import 'package:video_player/video_player.dart';

import 'person.dart';
import 'sample_data.dart';

// Needs the local stack, the website, the video server and tests/e2e/fake-video-host.mjs.
// See mobile/README.md.
const _url = String.fromEnvironment('SUPABASE_URL');
const _key = String.fromEnvironment('SUPABASE_PUBLISHABLE_KEY');

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  final tag = DateTime.now().millisecondsSinceEpoch.toRadixString(36);
  final teacher = SupabaseClient(
    _url,
    _key,
    authOptions: const AuthClientOptions(authFlowType: AuthFlowType.implicit),
  );
  late Json own;
  late String institute;

  setUpAll(() async {
    await loadFormats();
    await Supabase.initialize(url: _url, publishableKey: _key);
    await teacher.auth.signInWithPassword(email: 'teacher@example.test', password: password);
    institute = Session.fromContext(await teacher.rpc('get_my_context'))!.instituteId;
    own = rowsOf(await teacher.rpc('list_my_classes'))
        .firstWhere((row) => (row['batch_name'] as String).startsWith('Science'));
  });

  Future<void> plays(WidgetTester tester) async {
    await tester.waitFor(find.byType(VideoPlayer));
    final player = tester.widget<VideoPlayer>(find.byType(VideoPlayer)).controller;
    final start = player.value.position;
    await tester.tapOn(find.byKey(const Key('play')));
    for (var i = 0; i < 100 && player.value.position <= start; i++) {
      await tester.pump(const Duration(milliseconds: 100));
    }
    expect(player.value.hasError, isFalse);
    expect(player.value.position, greaterThan(start));
    expect(find.byKey(const Key('watermark')), findsOneWidget);
  }

  testWidgets('a student watches a lesson video, saves it, and loses it with the access', (
    tester,
  ) async {
    Future<String> insert(String table, Json values) async => (await teacher
        .from(table)
        .insert({'institute_id': institute, ...values})
        .select('id')
        .single())['id'];
    final module = await insert('learning_modules', {
      'course_id': own['course_id'],
      'subject_id': own['subject_id'],
      'title': 'Films $tag',
      'position': 1,
    });
    await teacher.from('module_batches').insert({
      'institute_id': institute,
      'module_id': module,
      'batch_id': own['batch_id'],
    });
    final lesson = await insert('lessons', {
      'module_id': module,
      'title': 'Film lesson $tag',
      'position': 1,
      'status': 'published',
    });
    final made = await http.post(
      Uri.parse('http://localhost:3199/library/1/videos'),
      headers: {'AccessKey': 'test-library-key', 'Content-Type': 'application/json'},
      body: jsonEncode({'title': 'Film', 'isReady': true}),
    );
    final video = await teacher.rpc(
      'start_hosted_video',
      params: {
        'p_host_id': jsonDecode(made.body)['guid'],
        'p_title': 'Film $tag',
        'p_lesson_id': lesson,
        'p_live_class_id': null,
      },
    );
    await teacher.rpc(
      'finish_hosted_video',
      params: {
        'p_id': video,
        'p_duration': 12,
        'p_trim_start': 2,
        'p_trim_end': 11,
        'p_recorded_at': null,
      },
    );

    await tester.startAs('student1');
    await tester.tapText('Learning');
    await tester.tapRow('Films $tag');
    await tester.tapText('Film lesson $tag');
    await tester.waitFor(find.byType(VideoPlayer));
    final player = tester.widget<VideoPlayer>(find.byType(VideoPlayer)).controller;
    expect(player.value.position, greaterThanOrEqualTo(const Duration(seconds: 2)));
    await plays(tester);

    await tester.tapText('Save for offline');
    await tester.waitFor(find.text('Saved on this phone'), seconds: 40);
    final root = Directory('${(await getApplicationSupportDirectory()).path}/videos');
    final pieces = [
      for (final entry in root.listSync(recursive: true))
        if (entry is File) entry,
    ];
    expect(pieces.length, 4, reason: 'three pieces and what is known about them');
    for (final piece in pieces) {
      final bytes = piece.readAsBytesSync();
      final text = latin1.decode(bytes);
      expect(text.contains('FFmpeg') || text.contains('playlist'), isFalse);
    }

    await tester.goBack();
    await tester.goBack();
    await tester.openMore('Saved videos');
    await tester.tapText('Film $tag');
    await plays(tester);
    await tester.goBack();

    // The teacher takes the video away. The next look removes it from the phone.
    await teacher.rpc('remove_hosted_video', params: {'p_id': video});
    await tester.goBack();
    await tester.tapText('Saved videos');
    await tester.waitFor(find.byType(EmptyNotice));
    await tester.waitFor(find.textContaining('Nothing is saved.'));
    expect(root.listSync(recursive: true).whereType<File>(), isEmpty);
  });

  Future<String> schedule(String title) async => await teacher.rpc(
    'schedule_live_class',
    params: {
      'p_batch_id': own['batch_id'],
      'p_subject_id': own['subject_id'],
      'p_title': title,
      'p_starts_at': DateTime.now().toUtc().toIso8601String(),
      'p_ends_at': DateTime.now().toUtc().add(const Duration(minutes: 50)).toIso8601String(),
    },
  );

  testWidgets('a student takes part in a live class inside the app', (tester) async {
    final id = await schedule('Student live $tag');
    await tester.startAs('student1');
    await tester.openMore('Live classes');
    await tester.tapRow('Student live $tag');
    await tester.tapText('Join class');
    await tester.tapText('Enter classroom');
    await tester.waitFor(find.text('The teacher is not here yet'));
    expect(find.byKey(const Key('watermark')), findsOneWidget);
    expect(find.byTooltip('Microphone on'), findsNothing);

    await tester.tapText('Raise hand');
    await tester.waitFor(find.text('Lower hand'));
    await teacher.rpc(
      'open_live_poll',
      params: {
        'p_id': id,
        'p_question': 'Ready?',
        'p_options': ['Yes', 'No'],
        'p_correct': null,
        'p_seconds': null,
      },
    );
    // No teacher is connected who would tell, so it comes with the next look at the board.
    await tester.waitFor(find.text('Ready?'), seconds: 30);
    await tester.tapText('Yes');
    await tester.pump(const Duration(seconds: 2));
    final board = await teacher.rpc('live_class_board', params: {'p_id': id});
    expect(rowsOf(board['hands']), hasLength(1));
    expect(jsonEncode(board['poll']), contains('Ready?'));

    await tester.tapText('Chat');
    await tester.enterText(find.byType(TextField).hitTestable(), 'Hello $tag');
    await tester.testTextInput.receiveAction(TextInputAction.send);
    await tester.waitFor(find.textContaining('Hello $tag'));
    await tester.tapText('Leave');
    await tester.tapText('Leave');
    await tester.waitFor(find.text('You left the class.'));
    final log = rowsOf(await teacher.rpc('live_class_log', params: {'p_id': id}));
    expect(log.where((row) => row['first_joined_at'] != null), hasLength(1));
  });

  testWidgets('a teacher teaches from the phone', (tester) async {
    await schedule('Teacher live $tag');
    await tester.startAs('teacher');
    await tester.openMore('Live classes');
    await tester.tapRow('Teacher live $tag');
    await tester.tapText('Start class');
    await tester.tapText('Enter classroom');
    await tester.waitFor(find.byType(VideoTrackRenderer), seconds: 40);
    await tester.waitFor(find.byTooltip('Camera off'));
    await tester.tapText('End class');
    await tester.tapOn(find.widgetWithText(FilledButton, 'End class'));
    await tester.waitFor(find.text('The class is over.'));
  });
}
