import 'dart:async';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

const _messages = {
  'not_permitted': 'You do not have permission to do this.',
  'not_found': 'The record does not exist, or you do not have access to it.',
  'invalid_state': 'This step is not available right now.',
  'duplicate': 'This record already exists.',
  'invalid_input': 'Check the values and try again.',
  'window_closed': 'The time window for this has closed.',
  'limit_exceeded': 'This is over the limit.',
  '42501': 'You do not have permission to do this.',
  'invalid_credentials': 'The email or password is not correct.',
  'over_request_rate_limit': 'Too many tries. Wait a few minutes.',
  'over_email_send_rate_limit': 'Too many emails. Wait a few minutes.',
};

/// A problem that the app itself finds, with a text for the user.
class UserError implements Exception {
  const UserError(this.message);
  final String message;
}

/// Requests that run side by side fail together in a wrapper. This is the first
/// real error in it, so that people see the same message as for one request.
Object rootCause(Object error) {
  if (error is! ParallelWaitError) return error;
  final errors = switch (error.errors) {
    (final AsyncError? a, final AsyncError? b) => [a, b],
    (final AsyncError? a, final AsyncError? b, final AsyncError? c) => [a, b, c],
    (final AsyncError? a, final AsyncError? b, final AsyncError? c, final AsyncError? d) => [
      a,
      b,
      c,
      d,
    ],
    (
      final AsyncError? a,
      final AsyncError? b,
      final AsyncError? c,
      final AsyncError? d,
      final AsyncError? e,
    ) =>
      [a, b, c, d, e],
    (
      final AsyncError? a,
      final AsyncError? b,
      final AsyncError? c,
      final AsyncError? d,
      final AsyncError? e,
      final AsyncError? f,
    ) =>
      [a, b, c, d, e, f],
    final List<AsyncError?> list => list,
    _ => const <AsyncError?>[],
  };
  return errors.nonNulls.firstOrNull?.error ?? error;
}

/// Text for the user. Database functions raise a known code with a detail that
/// is written for users. Anything else gets a general message.
String describeError(Object thrown) {
  final error = rootCause(thrown);
  if (error is UserError) return error.message;
  if (error is PostgrestException) {
    final details = error.details;
    if (error.code == 'P0001' && _messages.containsKey(error.message)) {
      return details is String && details.isNotEmpty ? details : _messages[error.message]!;
    }
    final known = _messages[error.code];
    // The text can hold data, so it is only for the developer's own log.
    if (known == null && kDebugMode) debugPrint('Database error ${error.code}: ${error.message}');
    return known ?? 'Something went wrong. Try again.';
  }
  if (isOffline(error)) return 'No connection. Check the internet and try again.';
  if (error is AuthException) {
    return _messages[error.code] ?? 'Could not sign in. Try again.';
  }
  debugPrint('Unexpected error: ${error.runtimeType}');
  return 'Something went wrong. Try again.';
}

bool isOffline(Object error) =>
    error is SocketException ||
    error is TimeoutException ||
    error is AuthRetryableFetchException ||
    error.toString().contains('SocketException') ||
    error.toString().contains('ClientException');

/// True when an exam no longer takes answers, so that trying again is useless.
bool isWindowClosed(Object error) =>
    error is PostgrestException && const {'window_closed', 'not_found'}.contains(error.message);
