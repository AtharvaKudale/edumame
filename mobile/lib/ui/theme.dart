import 'package:material_ui/material_ui.dart';

/// The colors of the website, so that both feel like one product.
abstract final class Sky {
  static const s950 = Color(0xFF04202E);
  static const s800 = Color(0xFF0A3C55);
  static const s700 = Color(0xFF0F5E83);
  static const s600 = Color(0xFF1786B4);
  static const s400 = Color(0xFF4FB3DA);
  static const s200 = Color(0xFF98D5EE);
  static const s50 = Color(0xFFE1F2FA);
  static const page = Color(0xFFF5F9FC);
}

/// Colors that Material has no name for.
class StateColors extends ThemeExtension<StateColors> {
  const StateColors({
    required this.good,
    required this.onGood,
    required this.waiting,
    required this.onWaiting,
  });

  static const light = StateColors(
    good: Color(0xFFDCFCE7),
    onGood: Color(0xFF166534),
    waiting: Color(0xFFFEF3C7),
    onWaiting: Color(0xFF78350F),
  );
  static const dark = StateColors(
    good: Color(0xFF14532D),
    onGood: Color(0xFFDCFCE7),
    waiting: Color(0xFF78350F),
    onWaiting: Color(0xFFFEF3C7),
  );

  final Color good, onGood, waiting, onWaiting;

  @override
  StateColors copyWith() => this;
  @override
  StateColors lerp(StateColors? other, double t) => t < 0.5 ? this : other ?? this;
}

ThemeData appTheme(Brightness brightness) {
  final isDark = brightness == Brightness.dark;
  final base = ColorScheme.fromSeed(seedColor: Sky.s700, brightness: brightness);
  final colors = isDark
      ? base.copyWith(
          primary: Sky.s400,
          onPrimary: Sky.s950,
          primaryContainer: Sky.s700,
          onPrimaryContainer: Sky.s50,
          secondaryContainer: Sky.s700,
          onSecondaryContainer: Sky.s50,
          surface: Sky.s950,
          onSurface: Sky.s50,
          onSurfaceVariant: const Color(0xFFB6D3E0),
          surfaceContainerLowest: Sky.s950,
          surfaceContainerLow: Sky.s800,
          surfaceContainer: Sky.s800,
          surfaceContainerHigh: Sky.s800,
          surfaceContainerHighest: const Color(0xFF124B69),
          outline: const Color(0xFF7FA9BC),
          outlineVariant: const Color(0xFF1B5A79),
        )
      : base.copyWith(
          primary: Sky.s700,
          onPrimary: Colors.white,
          primaryContainer: Sky.s50,
          onPrimaryContainer: Sky.s800,
          secondaryContainer: Sky.s50,
          onSecondaryContainer: Sky.s800,
          surface: Sky.page,
          onSurface: Sky.s950,
          onSurfaceVariant: const Color(0xFF475569),
          surfaceContainerLowest: Colors.white,
          surfaceContainerLow: Colors.white,
          surfaceContainer: Colors.white,
          surfaceContainerHigh: Colors.white,
          surfaceContainerHighest: const Color(0xFFEAF2F7),
          outline: const Color(0xFF64748B),
          outlineVariant: const Color(0xFFD5E3EB),
          error: const Color(0xFFDC2626),
          onError: Colors.white,
          errorContainer: const Color(0xFFFEE2E2),
          onErrorContainer: const Color(0xFF991B1B),
        );
  const control = RoundedRectangleBorder(borderRadius: BorderRadius.all(Radius.circular(8)));
  const size = Size(64, 48);
  return ThemeData(
    colorScheme: colors,
    extensions: [isDark ? StateColors.dark : StateColors.light],
    appBarTheme: AppBarTheme(
      backgroundColor: colors.surfaceContainer,
      surfaceTintColor: Colors.transparent,
      shape: Border(bottom: BorderSide(color: colors.outlineVariant)),
    ),
    cardTheme: CardThemeData(
      elevation: 0,
      color: colors.surfaceContainer,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: BorderSide(color: colors.outlineVariant),
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(shape: control, minimumSize: size),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(shape: control, minimumSize: size),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: colors.surfaceContainer,
      border: const OutlineInputBorder(borderRadius: BorderRadius.all(Radius.circular(8))),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: colors.surfaceContainer,
      labelTextStyle: WidgetStateProperty.resolveWith(
        (states) => TextStyle(
          fontSize: 11,
          letterSpacing: 0,
          fontWeight: states.contains(WidgetState.selected) ? FontWeight.w600 : FontWeight.w500,
          color: states.contains(WidgetState.selected) ? colors.primary : colors.onSurfaceVariant,
        ),
      ),
    ),
    // Amounts, marks and percentages at the end of a row are what people look for.
    listTileTheme: ListTileThemeData(
      iconColor: isDark ? Sky.s400 : Sky.s600,
      leadingAndTrailingTextStyle: TextStyle(
        fontSize: 15,
        fontWeight: FontWeight.w600,
        color: colors.onSurface,
      ),
    ),
  );
}
