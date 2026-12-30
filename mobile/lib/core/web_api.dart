import 'dart:convert';

import 'package:http/http.dart' as http;

import 'errors.dart';
import 'format.dart';
import 'session.dart';

const _webUrl = String.fromEnvironment('WEB_URL');

/// An answer of the website that is not a success.
class WebsiteError extends UserError {
  const WebsiteError(super.message, this.status);
  final int status;
}

/// Asks the website for what needs a secret key, such as a pass for the video
/// server. It gets the same access token as the database. Without a body it only reads.
Future<Json> askWebsite(String path, [Json? body]) async {
  var session = db.auth.currentSession;
  if (session != null && session.isExpired) session = (await db.auth.refreshSession()).session;
  final address = Uri.parse('$_webUrl$path');
  final headers = {
    'Authorization': 'Bearer ${session?.accessToken}',
    if (body != null) 'Content-Type': 'application/json',
  };
  final response =
      await (body == null
              ? http.get(address, headers: headers)
              : http.post(address, headers: headers, body: jsonEncode(body)))
          .timeout(const Duration(seconds: 20));
  Json answer;
  try {
    answer = jsonDecode(response.body);
  } on FormatException {
    throw const UserError('The website does not answer. Try again in a minute.');
  }
  if (response.statusCode != 200) {
    throw WebsiteError(
      answer['error'] as String? ?? 'Something went wrong. Try again.',
      response.statusCode,
    );
  }
  return answer;
}
