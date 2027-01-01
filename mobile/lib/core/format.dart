import 'package:intl/date_symbol_data_local.dart';
import 'package:intl/intl.dart';
import 'package:timezone/data/latest_all.dart' as tz_data;
import 'package:timezone/timezone.dart' as tz;

/// A row from the database.
typedef Json = Map<String, dynamic>;

/// Must finish before the first date is shown.
Future<void> loadFormats() async {
  tz_data.initializeTimeZones();
  await initializeDateFormatting('en');
}

/// '2026-12-28' becomes '28 Dec 2026'. A date has no time zone.
String formatDate(String? value) => value == null
    ? '–'
    : DateFormat('d MMM y', 'en').format(DateTime.parse(value.substring(0, 10)));

// The database accepts every zone name, also old ones such as Asia/Calcutta, so
// the app loads the complete list. UTC is better than no screen at all.
tz.Location _zone(String name) => tz.timeZoneDatabase.locations[name] ?? tz.UTC;

/// An instant at the institute, whatever zone the phone is in.
String formatDateTime(String? value, String timeZone) => value == null
    ? '–'
    : DateFormat(
        'd MMM y, HH:mm',
        'en',
      ).format(tz.TZDateTime.from(DateTime.parse(value), _zone(timeZone)));

String formatTime(String value) => value.substring(0, 5);

/// Formatting only. Never calculate with the result.
String formatMoney(num? value, String currency) => NumberFormat.simpleCurrency(
  locale: currency == 'INR' ? 'en_IN' : 'en_GB',
  name: currency,
).format(value ?? 0);

/// Marks without a needless '.0'.
String formatNumber(num? value) => value == null ? '–' : NumberFormat('0.##', 'en').format(value);

/// '1 lesson', '2 lessons'.
String formatCount(num? count, String one, [String? many]) =>
    '${count ?? 0} ${count == 1 ? one : many ?? '${one}s'}';

/// 'under_review' becomes 'Under review'.
String humanize(String value) {
  final words = value.replaceAll('_', ' ');
  return words.isEmpty ? words : words[0].toUpperCase() + words.substring(1);
}

/// '2026-12-01' becomes 'December 2026'.
String formatMonth(String value) => DateFormat('MMMM y', 'en').format(DateTime.parse(value));

/// Plain days such as 2026-12-28. They are counted in UTC, so no clock change moves them.
String addDays(String day, int count) =>
    isoDate(DateTime.parse('${day}T00:00:00Z').add(Duration(days: count)));

/// The Monday of the week that holds the day.
String startOfWeek(String day) => addDays(day, 1 - DateTime.parse('${day}T00:00:00Z').weekday);

/// The day at the institute on which an instant falls.
String dayOf(String instant, String timeZone) =>
    isoDate(tz.TZDateTime.from(DateTime.parse(instant), _zone(timeZone)));

/// The same, in the form that people read.
String formatDay(String? instant, String timeZone) =>
    instant == null ? '–' : formatDate(dayOf(instant, timeZone));

/// The first instant of a day at the institute.
String startOfDay(String day, String timeZone) {
  final date = DateTime.parse(day);
  return tz.TZDateTime(_zone(timeZone), date.year, date.month, date.day).toUtc().toIso8601String();
}

/// The first days of this month and the months before it, newest first.
List<String> recentMonths(String today, [int count = 12]) {
  final date = DateTime.parse(today);
  return [for (var i = 0; i < count; i++) isoDate(DateTime.utc(date.year, date.month - i))];
}

String isoDate(DateTime date) => DateFormat('yyyy-MM-dd', 'en').format(date);

/// Late counts as attended, and excused classes are left out of the total.
double? attendancePercentage(Iterable<Json> totals) {
  num attended = 0, counted = 0;
  for (final row in totals) {
    attended += (row['present'] ?? 0) + (row['late'] ?? 0);
    counted += (row['classes'] ?? 0) - (row['excused'] ?? 0);
  }
  return counted > 0 ? (attended / counted * 1000).round() / 10 : null;
}

String formatPercentage(num? value) => value == null ? '–' : '${formatNumber(value)}%';

String formatRemaining(int seconds) => [
  seconds ~/ 3600,
  seconds ~/ 60 % 60,
  seconds % 60,
].map((part) => part.toString().padLeft(2, '0')).join(':');

List<Json> rowsOf(dynamic value) => (value as List? ?? const []).cast<Json>();
