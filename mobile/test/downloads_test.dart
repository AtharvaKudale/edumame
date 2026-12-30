import 'dart:convert';
import 'dart:typed_data';

import 'package:edumame/core/downloads.dart';
import 'package:edumame/core/errors.dart';
import 'package:flutter_test/flutter_test.dart';

final _from = Uri.parse(
  'https://cdn.example/bcdn_token=HS256-x&token_path=%2Fv%2F&expires=9/v/playlist.m3u8',
);

SavedVideo video(DateTime checkedAt, {DateTime? seenAt}) => SavedVideo(
  id: 'v',
  title: 'Limits',
  mark: 'A',
  playlist: '#EXTM3U',
  bytes: 1,
  trimStart: 0,
  trimEnd: null,
  checkedAt: checkedAt,
  seenAt: seenAt ?? checkedAt,
);

void main() {
  test('the largest size up to 480p is saved, and the signature stays in the address', () {
    const list =
        '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=9,RESOLUTION=1280x720\n720p/video.m3u8\n'
        '#EXT-X-STREAM-INF:BANDWIDTH=1,RESOLUTION=640x360\n360p/video.m3u8\n'
        '#EXT-X-STREAM-INF:BANDWIDTH=2,RESOLUTION=854x480\n480p/video.m3u8\n';
    expect(
      pickSize(list, _from).toString(),
      'https://cdn.example/bcdn_token=HS256-x&token_path=%2Fv%2F&expires=9/v/480p/video.m3u8',
    );
    expect(
      pickSize('#EXT-X-STREAM-INF:RESOLUTION=1280x720\n720p.m3u8\n', _from).path,
      endsWith('/v/720p.m3u8'),
    );
  });

  test('a playlist keeps its order and loses its addresses', () {
    final (:playlist, :pieces) = splitPlaylist(
      '#EXTM3U\n#EXTINF:4.0,\nvideo0.ts\n#EXTINF:2.5,\nvideo1.ts\n#EXT-X-ENDLIST',
      _from,
    );
    expect(playlist, '#EXTM3U\n#EXTINF:4.0,\n0\n#EXTINF:2.5,\n1\n#EXT-X-ENDLIST');
    expect(pieces.map((piece) => piece.pathSegments.last), ['video0.ts', 'video1.ts']);
    expect(() => splitPlaylist('#EXTM3U', _from), throwsA(isA<UserError>()));
    expect(
      () => splitPlaylist('#EXT-X-KEY:METHOD=AES-128,URI="k"\na.ts', _from),
      throwsA(isA<UserError>()),
    );
  });

  test('a sealed piece opens only with its key and in its place', () async {
    final key = List.generate(32, (index) => index);
    final clear = utf8.encode('a piece of a video');
    final sealed = await seal(clear, key, 'v/0');
    expect(await unseal(sealed, key, 'v/0'), clear);
    await expectLater(unseal(sealed, key, 'v/1'), throwsA(anything));
    await expectLater(unseal(sealed, key.reversed.toList(), 'v/0'), throwsA(anything));
    await expectLater(
      unseal(Uint8List.fromList([...sealed]..last ^= 1), key, 'v/0'),
      throwsA(anything),
    );
  });

  test('a saved video stops after 7 days without a check, also when the clock goes back', () {
    final checked = DateTime(2027, 1, 1, 12);
    final saved = video(checked);
    expect(saved.isUsable(checked.add(const Duration(days: 6, hours: 23))), isTrue);
    expect(saved.isUsable(checked.add(const Duration(days: 7))), isFalse);
    final seen = saved.seen(checked.add(const Duration(days: 5)));
    expect(seen.isUsable(checked.add(const Duration(days: 1))), isFalse);
    expect(seen.expiresAt, saved.expiresAt);
    expect(
      saved.seen(checked.add(const Duration(days: 5)), isChecked: true).expiresAt,
      checked.add(const Duration(days: 12)),
    );
  });

  test('what is stored about a video comes back complete', () {
    final saved = video(DateTime.utc(2027));
    expect(SavedVideo.fromJson(jsonDecode(jsonEncode(saved))).toJson(), saved.toJson());
  });
}
