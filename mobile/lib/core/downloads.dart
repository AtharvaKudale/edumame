import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:isolate';
import 'dart:math';
import 'dart:typed_data';

import 'package:cryptography/cryptography.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import 'package:path_provider/path_provider.dart';

import 'errors.dart';
import 'format.dart';
import 'session.dart';
import 'web_api.dart';

/// A saved video plays this long without asking EduMame whether it still may.
const offlineFor = Duration(days: 7);
const _maxHeight = 480;

/// The largest size up to 480p, which keeps a class of an hour at a few hundred megabytes.
/// Returns the address of its own playlist.
Uri pickSize(String playlist, Uri from) {
  final lines = const LineSplitter().convert(playlist);
  final sizes = <({int height, String address})>[
    for (var i = 0; i < lines.length - 1; i++)
      if (lines[i].startsWith('#EXT-X-STREAM-INF:'))
        (
          height: int.parse(RegExp(r'RESOLUTION=\d+x(\d+)').firstMatch(lines[i])?.group(1) ?? '0'),
          address: lines[i + 1].trim(),
        ),
  ]..sort((a, b) => a.height - b.height);
  if (sizes.isEmpty) return from;
  final fitting = sizes.where((size) => size.height <= _maxHeight);
  return from.resolve((fitting.lastOrNull ?? sizes.first).address);
}

/// The addresses of all pieces, and the playlist with a number in the place of each.
({String playlist, List<Uri> pieces}) splitPlaylist(String playlist, Uri from) {
  final pieces = <Uri>[];
  String number(String address) {
    pieces.add(from.resolve(address));
    return '${pieces.length - 1}';
  }

  final lines = [
    for (final line in const LineSplitter().convert(playlist))
      if (line.startsWith('#EXT-X-KEY'))
        throw const UserError('This video cannot be saved.')
      else if (line.startsWith('#EXT-X-MAP'))
        line.replaceFirstMapped(RegExp('URI="([^"]+)"'), (match) => 'URI="${number(match[1]!)}"')
      else if (line.startsWith('#') || line.trim().isEmpty)
        line
      else
        number(line.trim()),
  ];
  if (pieces.isEmpty) throw const UserError('This video cannot be saved.');
  return (playlist: lines.join('\n'), pieces: pieces);
}

/// AES-256-GCM. The label is part of the seal, so that a file works only in its own place.
Future<Uint8List> seal(List<int> bytes, List<int> key, String label) => Isolate.run(() async {
  final box = await AesGcm.with256bits().encrypt(
    bytes,
    secretKey: SecretKey(key),
    aad: utf8.encode(label),
  );
  return box.concatenation();
});

Future<Uint8List> unseal(Uint8List bytes, List<int> key, String label) => Isolate.run(() async {
  final cipher = AesGcm.with256bits();
  final box = SecretBox.fromConcatenation(
    bytes,
    nonceLength: cipher.nonceLength,
    macLength: cipher.macAlgorithm.macLength,
  );
  final clear = await cipher.decrypt(box, secretKey: SecretKey(key), aad: utf8.encode(label));
  return Uint8List.fromList(clear);
});

class SavedVideo {
  SavedVideo({
    required this.id,
    required this.title,
    required this.mark,
    required this.playlist,
    required this.bytes,
    required this.trimStart,
    required this.trimEnd,
    required this.checkedAt,
    required this.seenAt,
  });

  factory SavedVideo.fromJson(Json json) => SavedVideo(
    id: json['id'],
    title: json['title'],
    mark: json['mark'],
    playlist: json['playlist'],
    bytes: json['bytes'],
    trimStart: json['trim_start'],
    trimEnd: json['trim_end'],
    checkedAt: DateTime.parse(json['checked_at']),
    seenAt: DateTime.parse(json['seen_at']),
  );

  final String id, title, playlist;

  /// Name and address of the viewer, for the time without a connection.
  final String? mark;
  final int bytes, trimStart;
  final int? trimEnd;

  /// When EduMame last said that this person may watch it.
  final DateTime checkedAt;

  /// The latest time that the app has seen, so that turning the clock back does not help.
  final DateTime seenAt;

  DateTime get expiresAt => checkedAt.add(offlineFor);
  bool isUsable(DateTime now) =>
      now.isBefore(expiresAt) && now.isAfter(seenAt.subtract(const Duration(minutes: 10)));

  SavedVideo seen(DateTime now, {bool isChecked = false}) => SavedVideo(
    id: id,
    title: title,
    mark: mark,
    playlist: playlist,
    bytes: bytes,
    trimStart: trimStart,
    trimEnd: trimEnd,
    checkedAt: isChecked ? now : checkedAt,
    seenAt: isChecked || now.isAfter(seenAt) ? now : seenAt,
  );

  Json toJson() => {
    'id': id,
    'title': title,
    'mark': mark,
    'playlist': playlist,
    'bytes': bytes,
    'trim_start': trimStart,
    'trim_end': trimEnd,
    'checked_at': checkedAt.toUtc().toIso8601String(),
    'seen_at': seenAt.toUtc().toIso8601String(),
  };
}

/// Videos kept on this phone for one person. The files are encrypted, and the key of each
/// lies in the key store of Android, so they open in this app only.
class VideoShelf {
  VideoShelf(this.userId);
  final String userId;
  static const _keys = FlutterSecureStorage();

  static Future<Directory> _root() async =>
      Directory('${(await getApplicationSupportDirectory()).path}/videos');
  Future<Directory> _mine() async => Directory('${(await _root()).path}/$userId');
  Future<Directory> _folder(String id) async => Directory('${(await _mine()).path}/$id');
  String _keyName(String id) => 'video/$userId/$id';

  Future<List<int>?> _key(String id) async {
    final text = await _keys.read(key: _keyName(id));
    return text == null ? null : base64Decode(text);
  }

  Future<void> _write(SavedVideo video, List<int> key) async {
    final folder = await _folder(video.id);
    final file = File('${folder.path}/info.new');
    await file.writeAsBytes(
      await seal(utf8.encode(jsonEncode(video.toJson())), key, '${video.id}/info'),
      flush: true,
    );
    await file.rename('${folder.path}/info');
  }

  Future<SavedVideo?> _read(String id) async {
    try {
      final key = await _key(id);
      if (key == null) return null;
      final bytes = await File('${(await _folder(id)).path}/info').readAsBytes();
      return SavedVideo.fromJson(jsonDecode(utf8.decode(await unseal(bytes, key, '$id/info'))));
    } catch (_) {
      return null;
    }
  }

  /// All complete videos. What cannot be opened, such as half a download, is deleted.
  Future<List<SavedVideo>> list({Set<String> loading = const {}}) async {
    final folder = await _mine();
    if (!await folder.exists()) return [];
    final videos = <SavedVideo>[];
    await for (final entry in folder.list()) {
      final id = entry.uri.pathSegments.lastWhere((part) => part.isNotEmpty);
      if (loading.contains(id)) continue;
      final video = await _read(id);
      video == null ? await remove(id) : videos.add(video);
    }
    return videos..sort((a, b) => a.title.compareTo(b.title));
  }

  Future<void> remove(String id) async {
    await _keys.delete(key: _keyName(id));
    final folder = await _folder(id);
    if (await folder.exists()) await folder.delete(recursive: true);
  }

  Future<void> removeAll() async {
    for (final video in await list()) {
      await remove(video.id);
    }
  }

  /// Asks for every video whether this person may still watch it. Without a connection
  /// nothing changes, and the time without a check runs on.
  Future<void> check() async {
    for (final video in await list()) {
      try {
        await askWebsite('/api/videos/${video.id}');
        await _write(video.seen(DateTime.now(), isChecked: true), (await _key(video.id))!);
      } on WebsiteError catch (error) {
        if (error.status == 404) await remove(video.id);
      } catch (_) {
        return;
      }
    }
  }

  Future<void> save(
    String id,
    String title,
    String? mark,
    void Function(double share) onProgress,
  ) async {
    final info = await askWebsite('/api/videos/$id');
    if (info['url'] == null) throw const UserError('The video is still being prepared.');
    final client = http.Client();
    Future<http.Response> get(Uri address) async {
      for (var attempt = 1; ; attempt++) {
        try {
          final response = await client.get(address).timeout(const Duration(seconds: 60));
          if (response.statusCode == 200) return response;
          throw const UserError('The video could not be loaded. Try again.');
        } catch (_) {
          if (attempt == 4) rethrow;
          await Future<void>.delayed(Duration(seconds: 2 * attempt));
        }
      }
    }

    try {
      final top = Uri.parse(info['url']);
      final address = pickSize((await get(top)).body, top);
      final (:playlist, :pieces) = splitPlaylist((await get(address)).body, address);
      final random = Random.secure();
      final key = List.generate(32, (_) => random.nextInt(256));
      final folder = await _folder(id);
      await folder.create(recursive: true);
      await _keys.write(key: _keyName(id), value: base64Encode(key));
      var bytes = 0;
      for (final (index, piece) in pieces.indexed) {
        final sealed = await seal((await get(piece)).bodyBytes, key, '$id/$index');
        await File('${folder.path}/$index').writeAsBytes(sealed);
        bytes += sealed.length;
        onProgress((index + 1) / pieces.length);
      }
      final now = DateTime.now();
      await _write(
        SavedVideo(
          id: id,
          title: title,
          mark: mark,
          playlist: playlist,
          bytes: bytes,
          trimStart: info['trimStart'],
          trimEnd: info['trimEnd'],
          checkedAt: now,
          seenAt: now,
        ),
        key,
      );
    } catch (_) {
      await remove(id);
      rethrow;
    } finally {
      client.close();
    }
  }

  /// Opens a saved video for the player of this app. Close it afterwards.
  Future<OpenVideo> open(String id) async {
    final video = await _read(id);
    final key = await _key(id);
    if (video == null || key == null) throw const UserError('The video is not on this phone.');
    final now = DateTime.now();
    if (!video.isUsable(now)) {
      throw const UserError('Connect to the internet once, so that EduMame can check your access.');
    }
    await _write(video.seen(now), key);
    return OpenVideo._start(video, key, await _folder(id));
  }
}

/// Hands the pieces to the player through an address inside the phone. Another app cannot guess
/// the address, and it is gone when the player closes. Nothing is written to the disk in the clear.
class OpenVideo {
  OpenVideo._(this.video, this.address, this._server);
  final SavedVideo video;
  final Uri address;
  final HttpServer _server;

  static Future<OpenVideo> _start(SavedVideo video, List<int> key, Directory folder) async {
    final random = Random.secure();
    final secret = List.generate(
      32,
      (_) => random.nextInt(256).toRadixString(16).padLeft(2, '0'),
    ).join();
    final server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    server.listen((request) async {
      final response = request.response;
      try {
        final parts = request.uri.pathSegments;
        if (parts.length != 2 || parts[0] != secret) {
          response.statusCode = HttpStatus.forbidden;
        } else if (parts[1] == 'index.m3u8') {
          response.headers.contentType = ContentType('application', 'vnd.apple.mpegurl');
          response.write(video.playlist);
        } else {
          final index = int.parse(parts[1]);
          final bytes = await File('${folder.path}/$index').readAsBytes();
          response.headers.contentType = ContentType('video', 'mp2t');
          response.add(await unseal(bytes, key, '${video.id}/$index'));
        }
      } catch (_) {
        response.statusCode = HttpStatus.notFound;
      }
      await response.close().catchError((_) => null);
    });
    return OpenVideo._(
      video,
      Uri.parse('http://127.0.0.1:${server.port}/$secret/index.m3u8'),
      server,
    );
  }

  Future<void> close() => _server.close(force: true);
}

typedef Downloads = ({List<SavedVideo> saved, Map<String, double> loading});

/// The saved videos of the person who is signed in, and downloads that are running.
final downloadsProvider = AsyncNotifierProvider<DownloadsNotifier, Downloads>(
  DownloadsNotifier.new,
);

class DownloadsNotifier extends AsyncNotifier<Downloads> {
  final _loading = <String, double>{};
  String? _user;

  VideoShelf? get shelf {
    final user = ref.read(userIdProvider);
    return user == null ? null : VideoShelf(user);
  }

  @override
  Future<Downloads> build() async {
    final user = ref.watch(userIdProvider);
    if (user != _user) _loading.clear();
    _user = user;
    if (user == null) return (saved: const <SavedVideo>[], loading: const <String, double>{});
    // What is still loading is not complete, and must not be taken for a broken download.
    return (
      saved: await VideoShelf(user).list(loading: _loading.keys.toSet()),
      loading: {..._loading},
    );
  }

  Future<void> _show(VideoShelf from) async {
    final saved = await from.list(loading: _loading.keys.toSet());
    // Another person may have signed in meanwhile.
    if (ref.read(userIdProvider) == from.userId) {
      state = AsyncData((saved: saved, loading: {..._loading}));
    }
  }

  Future<void> check() async {
    final mine = shelf;
    if (mine == null || _loading.isNotEmpty) return;
    await mine.check();
    await _show(mine);
  }

  Future<void> save(String id, String title, String? mark) async {
    final mine = shelf;
    if (mine == null || _loading.containsKey(id)) return;
    _loading[id] = 0;
    await _show(mine);
    try {
      await mine.save(id, title, mark, (share) {
        _loading[id] = share;
        final shown = state.value;
        if (shown != null && ref.read(userIdProvider) == mine.userId) {
          state = AsyncData((saved: shown.saved, loading: {..._loading}));
        }
      });
    } finally {
      _loading.remove(id);
      await _show(mine);
    }
  }

  Future<void> remove(String id) async {
    final mine = shelf;
    if (mine == null) return;
    await mine.remove(id);
    await _show(mine);
  }

  /// Before signing out. Nothing of this person stays on the phone.
  Future<void> removeAll() async => shelf?.removeAll();
}
