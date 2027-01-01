import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'core/format.dart';
import 'router.dart';
import 'ui/theme.dart';

// From --dart-define-from-file. Both values are public, because Row-Level
// Security guards every table. The service-role key never belongs here.
const _url = String.fromEnvironment('SUPABASE_URL');
const _key = String.fromEnvironment('SUPABASE_PUBLISHABLE_KEY');

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  if (_url.isEmpty || _key.isEmpty) {
    throw StateError('Run with --dart-define-from-file=config/<name>.json');
  }
  await loadFormats();
  await Supabase.initialize(url: _url, publishableKey: _key);
  runApp(ProviderScope(retry: (_, _) => null, child: const EduMameApp()));
}

class EduMameApp extends ConsumerWidget {
  const EduMameApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) => MaterialApp.router(
    title: 'EduMame',
    theme: appTheme(Brightness.light),
    darkTheme: appTheme(Brightness.dark),
    routerConfig: ref.watch(routerProvider),
  );
}
