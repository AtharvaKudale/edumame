import type { Room, Track } from "livekit-client";

const WIDTH = 1280;
const HEIGHT = 720;
const FRAME_MS = 100;
/** Kept before the first and after the last voice. */
const QUIET_BEFORE = 3;
const QUIET_AFTER = 5;

// Chrome and Edge have these, but the TypeScript library does not know them yet.
type FrameReader = { readable: ReadableStream<VideoFrame> };
type FrameWriter = MediaStreamTrack & { writable: WritableStream<VideoFrame> };
type FrameTools = {
  MediaStreamTrackProcessor?: new (options: { track: MediaStreamTrack }) => FrameReader;
  MediaStreamTrackGenerator?: new (options: { kind: "video" }) => FrameWriter;
};
const tools = () => globalThis as unknown as FrameTools;

/** Recording needs a computer with Chrome or Edge. */
export const canRecord = () =>
  Boolean(tools().MediaStreamTrackProcessor && tools().MediaStreamTrackGenerator);

const fit = (frame: VideoFrame, x: number, y: number, width: number, height: number) => {
  const scale = Math.min(width / frame.displayWidth, height / frame.displayHeight);
  const w = frame.displayWidth * scale;
  const h = frame.displayHeight * scale;
  return [x + (width - w) / 2, y + (height - h) / 2, w, h] as const;
};

/** Leaves the silence at both ends out, in whole seconds. */
export function quietEnds(length: number, firstVoice: number | undefined, lastVoice: number) {
  const duration = Math.max(1, Math.floor(length));
  if (firstVoice === undefined) return { duration };
  const trimStart = Math.max(0, Math.floor(firstVoice - QUIET_BEFORE));
  const trimEnd = Math.min(duration, Math.ceil(lastVoice + QUIET_AFTER));
  return trimEnd > trimStart ? { duration, trimStart, trimEnd } : { duration };
}

type Source = { track: MediaStreamTrack; stop: () => void; frame?: VideoFrame };

/**
 * Records what the class sees in the browser of the teacher: the shared screen with the camera in
 * the corner, and all voices. It is driven by arriving frames and not by timers, because a
 * browser slows timers down while the teacher works in another window.
 */
export function startRecording(
  room: Room,
  sources: { screen: Track.Source; camera: Track.Source },
) {
  const { MediaStreamTrackProcessor: Reader, MediaStreamTrackGenerator: Writer } = tools();
  if (!Reader || !Writer) throw new Error("This browser cannot record");
  const canvas = new OffscreenCanvas(WIDTH, HEIGHT);
  const context = canvas.getContext("2d", { alpha: false })!;
  const output = new Writer({ kind: "video" });
  const writer = output.writable.getWriter();
  const started = performance.now();
  const pictures: { screen?: Source; camera?: Source } = {};
  let lastDraw = -FRAME_MS;
  const startedAt = new Date();
  let isStopped = false;
  let isSpeaking = false;
  let firstVoice: number | undefined;
  let lastVoice = 0;

  const draw = () => {
    const now = performance.now() - started;
    if (isStopped || now - lastDraw < FRAME_MS) return;
    lastDraw = now;
    context.fillStyle = "#111";
    context.fillRect(0, 0, WIDTH, HEIGHT);
    const screen = pictures.screen?.frame;
    const camera = pictures.camera?.frame;
    if (screen) context.drawImage(screen, ...fit(screen, 0, 0, WIDTH, HEIGHT));
    if (camera) {
      context.drawImage(
        camera,
        ...(screen
          ? fit(camera, WIDTH - 260, HEIGHT - 160, 240, 140)
          : fit(camera, 0, 0, WIDTH, HEIGHT)),
      );
    }
    const frame = new VideoFrame(canvas, { timestamp: Math.round(now * 1000) });
    writer.write(frame).catch(() => frame.close());
  };

  const read = (track: MediaStreamTrack): Source => {
    const copy = track.clone();
    const reader = new Reader({ track: copy }).readable.getReader();
    const source: Source = {
      track,
      stop: () => {
        void reader.cancel();
        copy.stop();
        source.frame?.close();
        source.frame = undefined;
      },
    };
    void (async () => {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return;
        source.frame?.close();
        source.frame = value;
        draw();
      }
    })().catch(() => undefined);
    return source;
  };

  // All voices go into one track. The silent source keeps the sound running while nobody speaks.
  const audio = new AudioContext();
  const mix = audio.createMediaStreamDestination();
  const silence = audio.createConstantSource();
  const mute = audio.createGain();
  mute.gain.value = 0;
  silence.connect(mute).connect(mix);
  silence.start();
  const voices = new Map<MediaStreamTrack, MediaStreamAudioSourceNode>();
  // While the camera and the screen are off, nothing arrives that would draw a picture.
  const idle = setInterval(draw, 1000);

  /** Follows the tracks of the room. Call it after every change. */
  const sync = () => {
    if (isStopped) return;
    const people = [room.localParticipant, ...room.remoteParticipants.values()];
    const wasSpeaking = isSpeaking;
    isSpeaking = people.some((person) => person.isSpeaking);
    if (isSpeaking || wasSpeaking) {
      lastVoice = performance.now() - started;
      firstVoice ??= lastVoice;
    }
    const audible = new Set<MediaStreamTrack>();
    for (const person of people) {
      for (const publication of person.audioTrackPublications.values()) {
        const track = publication.track?.mediaStreamTrack;
        if (track && !publication.isMuted) audible.add(track);
      }
    }
    for (const [track, node] of voices) {
      if (audible.has(track)) continue;
      node.disconnect();
      voices.delete(track);
    }
    for (const track of audible) {
      if (voices.has(track)) continue;
      const node = audio.createMediaStreamSource(new MediaStream([track]));
      node.connect(mix);
      voices.set(track, node);
    }
    for (const kind of ["screen", "camera"] as const) {
      const publication = room.localParticipant.getTrackPublication(sources[kind]);
      const track = publication?.isMuted ? undefined : publication?.track?.mediaStreamTrack;
      if (pictures[kind]?.track === track) continue;
      pictures[kind]?.stop();
      pictures[kind] = track && read(track);
    }
    draw();
  };
  sync();

  const mimeType = [
    "video/mp4;codecs=avc1.4d0028,mp4a.40.2",
    "video/webm;codecs=vp9,opus",
    "video/webm",
  ].find((type) => MediaRecorder.isTypeSupported(type))!;
  const parts: Blob[] = [];
  const recorder = new MediaRecorder(new MediaStream([output, ...mix.stream.getAudioTracks()]), {
    mimeType,
    videoBitsPerSecond: 700_000,
    audioBitsPerSecond: 64_000,
  });
  recorder.ondataavailable = ({ data }) => {
    if (data.size > 0) parts.push(data);
  };
  recorder.start(5000);

  /** Ends the recording and gives the video file. */
  const stop = async () => {
    draw();
    const length = performance.now() - started;
    if (isSpeaking) lastVoice = length;
    await new Promise((resolve) => {
      recorder.onstop = resolve;
      recorder.stop();
    });
    isStopped = true;
    clearInterval(idle);
    pictures.screen?.stop();
    pictures.camera?.stop();
    output.stop();
    await audio.close();
    const isMp4 = mimeType.startsWith("video/mp4");
    return {
      file: new Blob(parts, { type: isMp4 ? "video/mp4" : "video/webm" }),
      extension: isMp4 ? "mp4" : "webm",
      recordedAt: startedAt.toISOString(),
      ...quietEnds(length / 1000, firstVoice && firstVoice / 1000, lastVoice / 1000),
    };
  };
  return { sync, stop };
}
export type Recording = ReturnType<typeof startRecording>;
