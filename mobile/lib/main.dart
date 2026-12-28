import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'core/format.dart';
import 'router.dart';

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

  ThemeData _theme(Brightness brightness) {
    final colors = ColorScheme.fromSeed(
      seedColor: const Color(0xFF4F39F6),
      brightness: brightness,
      dynamicSchemeVariant: DynamicSchemeVariant.fidelity,
    );
    return ThemeData(
      colorScheme: colors,
      inputDecorationTheme: const InputDecorationTheme(border: OutlineInputBorder()),
      navigationBarTheme: NavigationBarThemeData(
        labelTextStyle: WidgetStateProperty.resolveWith(
          (states) => TextStyle(
            fontSize: 11,
            letterSpacing: 0,
            fontWeight: FontWeight.w500,
            color: states.contains(WidgetState.selected)
                ? colors.onSurface
                : colors.onSurfaceVariant,
          ),
        ),
      ),
      // Amounts, marks and percentages at the end of a row are what people look for.
      listTileTheme: ListTileThemeData(
        leadingAndTrailingTextStyle: TextStyle(
          fontSize: 15,
          fontWeight: FontWeight.w600,
          color: colors.onSurface,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) => MaterialApp.router(
    title: 'EduMame',
    theme: _theme(Brightness.light),
    darkTheme: _theme(Brightness.dark),
    routerConfig: ref.watch(routerProvider),
  );
}
