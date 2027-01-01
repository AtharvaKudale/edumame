import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:livekit_client/livekit_client.dart';
import 'package:material_ui/material_ui.dart'
    show AppLifecycleState, ChangeNotifier, WidgetsBinding;

import '../core/errors.dart';
import '../core/format.dart';
import '../core/session.dart';
import '../core/web_api.dart';

typedef ChatLine = ({String name, String text});
typedef Picture = ({VideoTrack track, String label, bool isScreen, bool isMine});

bool isHostOf(Participant person) => person.attributes['role'] == 'host';

/// One visit to a classroom: the video room, and the polls, questions, hands and chat
/// around it. The database holds the second part. A message through the video server
/// only says that it changed.
class LiveCall extends ChangeNotifier {
  LiveCall(this.classId);
  final String classId;

  Room? _room;
  EventsListener<RoomEvent>? _events;
  Timer? _pulse, _waiting, _telling;
  DateTime _lastRead = DateTime(2000);
  int _reads = 0;
  bool _isClosed = false;

  bool isHost = false;
  Json? board;

  /// When the time for the open quiz ends, on the clock of this phone.
  DateTime? quizEnds;
  List<ChatLine> chat = [];

  /// Why the visit ended. Null before it and during it.
  String? ending;

  /// Shown once at the bottom of the screen.
  void Function(String text)? onNotice;

  Room? get room => _room;
  bool get isIn => _room != null;
  LocalParticipant? get me => _room?.localParticipant;
  bool get canSpeak => isHost || (me?.permissions.canPublish ?? false);
  bool get isReconnecting => _room?.connectionState == ConnectionState.reconnecting;

  List<Participant> get people =>
      [?me, ...?_room?.remoteParticipants.values]
        ..sort((a, b) => (isHostOf(b) ? 1 : 0) - (isHostOf(a) ? 1 : 0));

  /// Every picture, with a shared screen or whiteboard first.
  List<Picture> get pictures {
    final all = <Picture>[];
    for (final person in people) {
      for (final publication in person.videoTrackPublications) {
        final track = publication.track;
        if (track is! VideoTrack || publication.muted) continue;
        final isScreen = publication.source == TrackSource.screenShareVideo;
        final name = person.name.isEmpty ? 'Student' : person.name;
        all.add((
          track: track,
          label: !isScreen
              ? name
              : publication.name == 'whiteboard'
              ? 'Whiteboard of $name'
              : 'Screen of $name',
          isScreen: isScreen,
          isMine: person == me,
        ));
      }
    }
    return [...all.where((one) => one.isScreen), ...all.where((one) => !one.isScreen)];
  }

  List<Json> get hands => rowsOf(board?['hands']);
  bool get isHandUp => hands.any((hand) => hand['identity'] == me?.identity);

  void _tell() {
    if (!_isClosed) notifyListeners();
  }

  /// In a big class many things happen at once. Four pictures of it a second are enough.
  void _tellSoon() => _telling ??= Timer(const Duration(milliseconds: 250), () {
    _telling = null;
    _tell();
  });

  Future<void> join() async {
    ending = null;
    final pass = await askWebsite('/api/live-classes/$classId', {'what': 'enter'});
    final room = Room(
      roomOptions: const RoomOptions(
        adaptiveStream: true,
        dynacast: true,
        defaultCameraCaptureOptions: CameraCaptureOptions(params: VideoParametersPresets.h720_169),
      ),
    );
    final events = room.createListener();
    events
      ..on<DataReceivedEvent>(_onData)
      ..on<ParticipantPermissionsUpdatedEvent>((event) {
        if (event.participant != room.localParticipant || isHost) return;
        if (event.permissions.canPublish == event.oldPermissions.canPublish) return;
        onNotice?.call(
          event.permissions.canPublish
              ? 'You can speak now. Turn your microphone on.'
              : 'You are listening again.',
        );
      })
      ..on<RoomDisconnectedEvent>((event) => _onEnd(event.reason));
    try {
      await room.connect(
        pass['url'],
        pass['token'],
        // Over a single connection livekit_client 2.16.0 shows one picture in three seconds:
        // https://github.com/livekit/client-sdk-flutter/issues/1385
        connectOptions: const ConnectOptions(singlePeerConnection: false),
      );
    } catch (_) {
      await events.dispose();
      await room.dispose();
      throw const UserError('The video server does not answer. Try again in a minute.');
    }
    if (_isClosed) {
      await events.dispose();
      await room.disconnect();
      await room.dispose();
      return;
    }
    isHost = pass['isHost'] == true;
    _room = room;
    _events = events;
    room.addListener(_tellSoon);
    _pulse = Timer.periodic(const Duration(seconds: 20), (_) => _read(isPulse: true));
    _tell();
    try {
      final earlier = rowsOf(await db.rpc('live_class_chat', params: {'p_id': classId}));
      // The visit can end while this loads.
      if (_room != room) return;
      chat = [
        for (final row in earlier)
          (name: row['is_mine'] == true ? 'You' : row['author_name'], text: row['body']),
        ...chat,
      ];
    } catch (_) {
      // The class goes on without the earlier messages.
    }
    await _read(isPulse: true);
    if (isHost) {
      // Each one on its own, so a teacher who allows only one of them can still teach.
      for (final turnOn in [
        () => me?.setMicrophoneEnabled(true),
        () => me?.setCameraEnabled(true),
      ]) {
        try {
          await turnOn();
        } catch (_) {}
      }
    }
    _tell();
  }

  void _onEnd(DisconnectReason? reason) {
    ending = switch (reason) {
      DisconnectReason.roomDeleted => 'The class is over.',
      DisconnectReason.participantRemoved => 'The teacher removed you from this class.',
      DisconnectReason.duplicateIdentity =>
        'You joined this class in another window or on another device.',
      DisconnectReason.clientInitiated => 'You left the class.',
      _ => 'The connection was lost.',
    };
    unawaited(_cleanUp());
    _tell();
  }

  Future<void> _cleanUp() async {
    final room = _room;
    _room = null;
    _pulse?.cancel();
    _waiting?.cancel();
    _waiting = null;
    board = null;
    chat = [];
    _telling?.cancel();
    _telling = null;
    room?.removeListener(_tellSoon);
    await _events?.dispose();
    await room?.dispose();
  }

  void _onData(DataReceivedEvent event) {
    if (event.topic == 'board') return isHost ? refresh() : refreshWithClass();
    if (event.topic != 'chat') return;
    final text = utf8.decode(event.data, allowMalformed: true).trim();
    if (text.isEmpty) return;
    final name = event.participant?.name ?? '';
    _addLine(name.isEmpty ? 'Class' : name, text.length > 500 ? text.substring(0, 500) : text);
  }

  void _addLine(String name, String text) {
    chat = [...chat.skip(chat.length > 199 ? 1 : 0), (name: name, text: text)];
    _tell();
  }

  Future<void> _read({required bool isPulse}) async {
    final number = ++_reads;
    _lastRead = DateTime.now();
    try {
      final next = await db.rpc(
        isPulse ? 'live_class_pulse' : 'live_class_board',
        params: {
          'p_id': classId,
          if (isPulse)
            'p_is_active': WidgetsBinding.instance.lifecycleState == AppLifecycleState.resumed,
        },
      );
      // An older answer that arrives late must not replace a newer one.
      if (number != _reads || !isIn) return;
      board = next;
      final left = (next['poll'] as Json?)?['seconds_left'] as num?;
      quizEnds = left == null ? null : DateTime.now().add(Duration(seconds: left.toInt()));
      _tell();
    } catch (_) {
      // The next pulse tries again.
    }
  }

  /// At most one read each second, so that forty votes do not cause forty reads.
  void refresh() => _readWithin(0);

  /// After something that the whole class hears of at the same moment. Each phone waits a random
  /// time, because 200 reads at once make a small database slow for seconds.
  void refreshWithClass() => _readWithin(min(3000, (_room?.remoteParticipants.length ?? 0) * 15));

  void _readWithin(int spread) {
    if (_waiting != null || !isIn) return;
    final pause =
        _lastRead.add(const Duration(seconds: 1)).difference(DateTime.now()) +
        Duration(milliseconds: spread == 0 ? 0 : Random().nextInt(spread));
    _waiting = Timer(pause.isNegative ? Duration.zero : pause, () {
      _waiting = null;
      _read(isPulse: false);
    });
  }

  /// Tells the others that the board changed: everyone, or only the teacher.
  void announce({bool onlyHosts = false}) {
    refresh();
    final hosts = [
      for (final person in people)
        if (isHostOf(person)) person.identity,
    ];
    if (onlyHosts && hosts.isEmpty) return;
    unawaited(
      me
          ?.publishData(
            utf8.encode('changed'),
            reliable: true,
            topic: 'board',
            destinationIdentities: onlyHosts ? hosts : null,
          )
          .catchError((_) {}),
    );
  }

  /// Runs a database function, then lets the others know.
  Future<void> change(String function, Json params, {bool onlyHosts = false}) async {
    try {
      await db.rpc(function, params: params);
    } finally {
      announce(onlyHosts: onlyHosts);
    }
  }

  Future<void> say(String text) async {
    await db.rpc('send_live_message', params: {'p_id': classId, 'p_body': text});
    _addLine('You', text);
    await me?.publishData(utf8.encode(text), reliable: true, topic: 'chat');
  }

  /// What the teacher does with a student: speak, listen, remove or readmit.
  Future<void> control(String student, String what) async {
    await askWebsite('/api/live-classes/$classId', {'what': what, 'student': student});
    announce();
  }

  Future<void> endForAll() => askWebsite('/api/live-classes/$classId', {'what': 'end'});
  Future<void> leave() async => _room?.disconnect();

  Future<void> toggleMicrophone() => _turn('microphone', () async {
    await me?.setMicrophoneEnabled(!(me?.isMicrophoneEnabled() ?? false));
  });
  Future<void> toggleCamera() => _turn('camera', () async {
    await me?.setCameraEnabled(!(me?.isCameraEnabled() ?? false));
  });

  Future<void> turnCameraAround() async {
    final track = me?.getTrackPublicationBySource(TrackSource.camera)?.track;
    if (track is! LocalVideoTrack) return;
    final options = track.currentOptions;
    if (options is! CameraCaptureOptions) return;
    await track.setCameraPosition(
      options.cameraPosition == CameraPosition.front ? CameraPosition.back : CameraPosition.front,
    );
  }

  Future<void> _turn(String what, Future<void> Function() action) async {
    try {
      await action();
    } catch (_) {
      throw UserError('Allow the $what for EduMame in the settings of your phone.');
    }
    _tell();
  }

  @override
  void dispose() {
    _isClosed = true;
    final room = _room;
    unawaited(() async {
      await room?.disconnect();
      if (_room != null) await _cleanUp();
    }());
    super.dispose();
  }
}
