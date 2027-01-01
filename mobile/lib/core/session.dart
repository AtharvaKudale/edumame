import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart' hide Session;

import 'format.dart';

SupabaseClient get db => Supabase.instance.client;

/// What a person uses the app as. Someone with several roles can switch.
enum Portal {
  teacher('Teacher'),
  student('Student'),
  parent('Parent'),
  office('Office');

  const Portal(this.label);
  final String label;
}

const _officeRoles = {
  'administrator',
  'branch_manager',
  'admission_staff',
  'receptionist',
  'accountant',
  'librarian',
};

List<Portal> portalsOf(Iterable<String> roles) => [
  if (roles.contains('teacher')) Portal.teacher,
  if (roles.contains('student')) Portal.student,
  if (roles.contains('parent')) Portal.parent,
  if (roles.any(_officeRoles.contains)) Portal.office,
];

class Session {
  Session({
    required this.userId,
    required this.name,
    required this.email,
    required this.roles,
    required this.instituteId,
    required this.instituteName,
    required this.logoPath,
    required this.currency,
    required this.timeZone,
    required this.today,
  });

  final String userId, name, instituteId, instituteName, currency, timeZone;
  final String? email, logoPath;
  final Set<String> roles;

  /// Today's date at the institute, as YYYY-MM-DD.
  final String today;

  List<Portal> get portals => portalsOf(roles);

  /// Null when the account has no active role in an institute.
  static Session? fromContext(Json? context) {
    final membership = rowsOf(context?['memberships'])
        .where((row) => (row['roles'] as List).isNotEmpty)
        .firstOrNull;
    if (context == null || membership == null) return null;
    final name = context['full_name'] as String;
    return Session(
      userId: context['user_id'],
      name: name.isEmpty ? (context['email'] ?? 'Account') : name,
      email: context['email'],
      roles: (membership['roles'] as List).cast<String>().toSet(),
      instituteId: membership['institute_id'],
      instituteName: membership['institute_name'],
      logoPath: membership['logo_path'],
      currency: membership['currency'],
      timeZone: membership['time_zone'],
      today: membership['today'],
    );
  }
}

/// The signed-in user's id. Every other provider depends on it, so nothing of
/// one person stays on screen for the next.
final userIdProvider = NotifierProvider<UserId, String?>(UserId.new);

class UserId extends Notifier<String?> {
  @override
  String? build() {
    final subscription = db.auth.onAuthStateChange.listen(
      (change) => state = change.session?.user.id,
      // A failed refresh without a connection is not a sign-out.
      onError: (_) {},
    );
    ref.onDispose(subscription.cancel);
    return db.auth.currentUser?.id;
  }
}

final sessionProvider = FutureProvider<Session?>((ref) async {
  if (ref.watch(userIdProvider) == null) return null;
  return Session.fromContext(await db.rpc('get_my_context'));
});

/// For screens behind the sign-in. After signing out it waits for the next
/// session, so that a screen that fades out shows no error.
Future<Session> requireSession(Ref ref) async {
  final session = await ref.watch(sessionProvider.future);
  return session ?? await Completer<Session>().future;
}

/// For screens behind the sign-in. Keeps the last session while such a screen
/// fades out after signing out.
final activeSessionProvider = NotifierProvider<ActiveSession, Session>(ActiveSession.new);

class ActiveSession extends Notifier<Session> {
  Session? _last;

  @override
  Session build() {
    final session = ref.watch(sessionProvider).value ?? _last;
    if (session == null) throw StateError('No session');
    return _last = session;
  }
}

final portalProvider = NotifierProvider<ActivePortal, Portal?>(ActivePortal.new);

class ActivePortal extends Notifier<Portal?> {
  ({String user, Portal portal})? _chosen;

  @override
  Portal? build() {
    final session = ref.watch(sessionProvider).value;
    if (session == null) return null;
    final isKept = _chosen?.user == session.userId && session.portals.contains(_chosen?.portal);
    return isKept ? _chosen!.portal : session.portals.firstOrNull;
  }

  void choose(Portal portal) {
    _chosen = (user: ref.read(activeSessionProvider).userId, portal: portal);
    state = portal;
  }
}

/// Calls a function that an older EduMame server does not have yet.
Future<dynamic> rpcOr(String function, Json params, Future<dynamic> Function() older) async {
  try {
    return await db.rpc(function, params: params);
  } on PostgrestException catch (error) {
    if (error.code != 'PGRST202') rethrow;
    return older();
  }
}

/// Subject names, which several screens show beside an id.
final subjectNamesProvider = FutureProvider.autoDispose<Map<String, String>>((ref) async {
  await requireSession(ref);
  final rows = await db.from('subjects').select('id, name');
  return {for (final row in rows) row['id']: row['name']};
});

final logoProvider = FutureProvider<String?>((ref) async {
  final path = (await requireSession(ref)).logoPath;
  if (path == null) return null;
  return db.storage.from('institute-assets').createSignedUrl(path, 3600);
});
