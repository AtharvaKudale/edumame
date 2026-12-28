import 'dart:math';

import 'package:file_picker/file_picker.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:url_launcher/url_launcher.dart';

import 'session.dart';

/// Matches what the "submissions" bucket accepts.
const submissionTypes = {
  'pdf': 'application/pdf',
  'png': 'image/png',
  'jpg': 'image/jpeg',
  'jpeg': 'image/jpeg',
  'webp': 'image/webp',
  'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};
const maxSubmissionBytes = 10 * 1024 * 1024;

/// Null when the file may be handed in, else the reason why not.
String? checkSubmission(String? extension, int? size) {
  if (!submissionTypes.containsKey(extension?.toLowerCase())) {
    return 'Use a PDF, image or Word file.';
  }
  if ((size ?? 0) > maxSubmissionBytes) return 'Use a file under 10 MB.';
  return null;
}

/// A random (version 4) id. The name keeps personal details out of the path.
String randomId() {
  final random = Random.secure();
  final bytes = List.generate(16, (_) => random.nextInt(256));
  bytes[6] = bytes[6] & 0x0f | 0x40;
  bytes[8] = bytes[8] & 0x3f | 0x80;
  final hex = bytes.map((byte) => byte.toRadixString(16).padLeft(2, '0')).join();
  return [
    hex.substring(0, 8),
    hex.substring(8, 12),
    hex.substring(12, 16),
    hex.substring(16, 20),
    hex.substring(20),
  ].join('-');
}

Future<String> uploadSubmission(PlatformFile file, String folder) async {
  final path = '$folder/${randomId()}';
  await db.storage
      .from('submissions')
      .uploadBinary(
        path,
        await file.readAsBytes(),
        fileOptions: FileOptions(contentType: submissionTypes[file.extension!.toLowerCase()]),
      );
  return path;
}

/// Opens a private file through a link that works for one minute.
Future<void> openFile(String bucket, String path, String name) async {
  final url = await db.storage
      .from(bucket)
      .createSignedUrl(path, 60, download: DownloadBehavior.named(name));
  await openLink(url);
}

Future<void> openLink(String url) async {
  if (!await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication)) {
    throw StateError('No app can open this link');
  }
}
