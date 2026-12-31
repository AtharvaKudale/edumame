"use client";

import {
  HandIcon,
  MicIcon,
  MicOffIcon,
  MonitorUpIcon,
  PenLineIcon,
  PhoneOffIcon,
  VideoIcon,
  VideoOffIcon,
} from "lucide-react";
import type * as LiveKit from "livekit-client";
import type {
  LocalParticipant,
  Participant,
  RemoteParticipant,
  Room,
  RoomEvent,
  Track,
} from "livekit-client";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { ActionButton } from "@/components/forms/action-button";
import { Section } from "@/components/shared/details";
import { VideoStage } from "@/components/shared/video-stage";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { controlStudent, finishLiveClass } from "@/features/live-classes/actions";
import { BOARD_TOPIC, useBoard } from "@/features/live-classes/board";
import { PollPanel, QuestionPanel } from "@/features/live-classes/engagement";
import { canRecord, startRecording, type Recording } from "@/features/live-classes/recorder";
import { SCREEN_SENDING, screenSize } from "@/features/live-classes/screen";
import type { Drawing } from "@/features/live-classes/drawing";
import {
  addStudentInk,
  DrawOver,
  INK_TOPIC,
  readInk,
  Whiteboard,
  WHITEBOARD_TRACK,
} from "@/features/live-classes/whiteboard";
import { describeDatabaseError } from "@/lib/errors";
import { uploadVideo } from "@/features/videos/upload";
import { createClient } from "@/lib/supabase/client";

type Kit = typeof LiveKit;
type Picture = {
  key: string;
  track: Track;
  label: string;
  isScreen: boolean;
  isBoard: boolean;
  isMirrored: boolean;
};
type Person = {
  identity: string;
  name: string;
  isHost: boolean;
  isLocal: boolean;
  isSpeaking: boolean;
  hasMicrophone: boolean;
  canSpeak: boolean;
};
type View = {
  people: Person[];
  pictures: Picture[];
  voices: { key: string; track: Track }[];
  me: Record<"microphone" | "camera" | "screen" | "canSpeak", boolean>;
  isReconnecting: boolean;
  isWeak: boolean;
  isSoundBlocked: boolean;
};
type Message = { id: number; name: string; text: string };

const MAX_MESSAGE = 500;
const RECORDED = "This class is being recorded.";
const isHostOf = (person: Participant) => person.attributes.role === "host";

/** A plain copy of the room for the page, taken after each event. */
function look(room: Room, kit: Kit): View {
  const { Source } = kit.Track;
  const me = room.localParticipant;
  const people: (LocalParticipant | RemoteParticipant)[] = [
    me,
    ...room.remoteParticipants.values(),
  ];
  const pictures: Picture[] = [];
  const voices: View["voices"] = [];
  for (const person of people) {
    for (const publication of person.trackPublications.values()) {
      const { track, source } = publication;
      if (!track || publication.isMuted) continue;
      const key = `${person.identity}/${publication.trackSid}`;
      if (track.kind === kit.Track.Kind.Audio) {
        if (person !== me) voices.push({ key, track });
      } else {
        const isScreen = source === Source.ScreenShare;
        const isBoard = isScreen && publication.trackName === WHITEBOARD_TRACK;
        // The teacher writes on the board itself and does not need its picture.
        if (isBoard && person === me) continue;
        const name = person.name || "Student";
        pictures.push({
          key,
          track,
          isScreen,
          isBoard,
          isMirrored: person === me && !isScreen,
          label: isBoard ? `Whiteboard of ${name}` : isScreen ? `Screen of ${name}` : name,
        });
      }
    }
  }
  return {
    // A shared screen is the main picture.
    pictures: pictures.sort((a, b) => Number(b.isScreen) - Number(a.isScreen)),
    voices,
    people: people
      .map((person) => ({
        identity: person.identity,
        name: person.name || "Student",
        isHost: isHostOf(person),
        isLocal: person === me,
        isSpeaking: person.isSpeaking,
        hasMicrophone: person.isMicrophoneEnabled,
        canSpeak: Boolean(person.permissions?.canPublish),
      }))
      .sort((a, b) => Number(b.isHost) - Number(a.isHost) || a.name.localeCompare(b.name)),
    me: {
      microphone: me.isMicrophoneEnabled,
      camera: me.isCameraEnabled,
      screen: pictures.some(({ isScreen, key }) => isScreen && key.startsWith(`${me.identity}/`)),
      canSpeak: Boolean(me.permissions?.canPublish),
    },
    isReconnecting: room.state !== kit.ConnectionState.Connected,
    isWeak: room.localParticipant.connectionQuality === kit.ConnectionQuality.Poor,
    isSoundBlocked: !room.canPlaybackAudio,
  };
}

function Media({ track, label, className }: { track: Track; label?: string; className?: string }) {
  const element = useRef<HTMLVideoElement & HTMLAudioElement>(null);
  useEffect(() => {
    const node = element.current;
    if (!node) return;
    track.attach(node);
    return () => {
      track.detach(node);
    };
  }, [track]);
  return label ? (
    <video ref={element} aria-label={label} className={className} autoPlay playsInline muted />
  ) : (
    <audio ref={element} autoPlay />
  );
}

type ClassroomProps = {
  id: string;
  title: string;
  isHost: boolean;
  mark: string | undefined;
  /** Recordings go to the video host. Otherwise they download as a file. */
  hasVideoHost: boolean;
};

export function Classroom({ id, title, isHost, mark, hasVideoHost }: ClassroomProps) {
  const router = useRouter();
  const [isJoining, startJoining] = useTransition();
  const [connection, setConnection] = useState<{ room: Room; kit: Kit }>();
  const [view, setView] = useState<View>();
  const [ending, setEnding] = useState<string>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [recording, setRecording] = useState<Recording>();
  const live = useRef<{ room?: Room; recording?: Recording }>({});
  const nextMessage = useRef(0);
  const drawing = useRef<Drawing>(undefined);
  // The board stays in the page once it was open, so its pages are still there after a break.
  const [whiteboard, setWhiteboard] = useState<"unused" | "live" | "away">("unused");
  const keepDrawing = useCallback((next: Drawing | undefined) => {
    drawing.current = next;
  }, []);
  const { board, refresh, announce } = useBoard(id, connection?.room);

  useEffect(() => {
    const current = live.current;
    return () => void current.room?.disconnect();
  }, []);
  useEffect(() => {
    if (!recording) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [recording]);

  const addMessage = (name: string, text: string) =>
    setMessages((all) => [...all.slice(-199), { id: nextMessage.current++, name, text }]);
  const send = (room: Room, text: string, only?: string[]) =>
    room.localParticipant.publishData(new TextEncoder().encode(text), {
      reliable: true,
      topic: "chat",
      destinationIdentities: only,
    });

  const saveRecording = async () => {
    const current = live.current.recording;
    if (!current) return;
    live.current.recording = undefined;
    setRecording(undefined);
    const { file, extension, ...details } = await current.stop();
    if (hasVideoHost) {
      try {
        await uploadVideo(file, { title, target: { liveClassId: id }, ...details });
        return;
      } catch (error) {
        toast.error((error as Error).message, { duration: Infinity });
      }
    }
    // Without a video host, or when the upload failed, the teacher gets the file.
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = `${title.replace(/[^\p{L}\p{N} -]/gu, "") || "Class"}.${extension}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    toast.success("The recording is in your downloads");
  };

  const join = async () => {
    const response = await fetch(`/live-classes/${id}/token`, { method: "POST" }).catch(() => null);
    const pass = await response?.json().catch(() => null);
    if (!response?.ok || !pass?.token) {
      setEnding(pass?.error ?? "You could not join. Check your connection and try again.");
      return;
    }
    const kit = await import("livekit-client");
    const room = new kit.Room({
      adaptiveStream: true,
      dynacast: true,
      videoCaptureDefaults: { resolution: kit.VideoPresets.h720.resolution },
      audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true },
    });
    const { RoomEvent: Event } = kit;
    const update = () => {
      setView(look(room, kit));
      live.current.recording?.sync();
    };
    const changes: RoomEvent[] = [
      Event.ParticipantConnected,
      Event.ParticipantDisconnected,
      Event.TrackSubscribed,
      Event.TrackUnsubscribed,
      Event.TrackMuted,
      Event.TrackUnmuted,
      Event.LocalTrackPublished,
      Event.LocalTrackUnpublished,
      Event.ActiveSpeakersChanged,
      Event.ParticipantPermissionsChanged,
      Event.ConnectionStateChanged,
      Event.ConnectionQualityChanged,
      Event.AudioPlaybackStatusChanged,
    ];
    for (const event of changes) room.on(event, update);
    room.on(Event.ParticipantConnected, (person) => {
      if (live.current.recording) void send(room, RECORDED, [person.identity]);
    });
    room.on(Event.ParticipantPermissionsChanged, (_before, person) => {
      if (person !== room.localParticipant || isHost) return;
      if (person.permissions?.canPublish) {
        toast.success("You can speak now. Turn your microphone on.");
      } else toast.info("You are listening again");
    });
    const receive = (text: string, identity: string, tries = 0) => {
      const person = room.getParticipantByIdentity(identity);
      if (!person) {
        // The server tells who joined every few seconds, so a first message can be here earlier.
        if (tries < 10) setTimeout(() => receive(text, identity, tries + 1), 1000);
        return;
      }
      if (text.trim()) addMessage(person.name || "Student", text);
    };
    room.on(Event.DataReceived, (payload, _person, _kind, topic, _encryption, identity) => {
      if (topic === BOARD_TOPIC) refresh();
      else if (topic === INK_TOPIC) {
        // Only from a student who may speak at this moment.
        const person = identity && room.getParticipantByIdentity(identity);
        const line = readInk(new TextDecoder().decode(payload));
        if (line && person && person.permissions?.canPublish && drawing.current) {
          addStudentInk(drawing.current, line);
        }
      } else if (identity && topic === "chat") {
        receive(new TextDecoder().decode(payload).slice(0, MAX_MESSAGE), identity);
      }
    });
    room.on(Event.Disconnected, (reason) => {
      void saveRecording();
      setConnection(undefined);
      setView(undefined);
      setWhiteboard("unused");
      const { DisconnectReason: Reason } = kit;
      setEnding(
        reason === Reason.ROOM_DELETED
          ? "The class is over."
          : reason === Reason.PARTICIPANT_REMOVED
            ? "The teacher removed you from this class."
            : reason === Reason.DUPLICATE_IDENTITY
              ? "You joined this class in another window or on another device."
              : reason === Reason.CLIENT_INITIATED
                ? "You left the class."
                : "The connection was lost.",
      );
    });
    try {
      await room.connect(pass.url, pass.token);
    } catch {
      setEnding("The video server does not answer. Try again in a minute.");
      return;
    }
    live.current.room = room;
    // What was written before this person came in.
    const { data: earlier } = await createClient().rpc("live_class_chat", { p_id: id });
    setMessages(
      (earlier ?? []).map((row) => ({
        id: nextMessage.current++,
        name: row.is_mine ? "You" : row.author_name,
        text: row.body,
      })),
    );
    setEnding(undefined);
    setConnection({ room, kit });
    update();
    if (isHost) {
      // Each one on its own, so a computer without a camera can still teach with sound.
      for (const turnOn of ["setMicrophoneEnabled", "setCameraEnabled"] as const) {
        await room.localParticipant[turnOn](true).catch(() => undefined);
      }
      update();
    }
  };

  if (!connection || !view) {
    return (
      <Section title={isHost ? "Start the class" : "Join the class"}>
        <div className="space-y-4 text-sm">
          {ending && (
            <Alert>
              <AlertDescription>{ending}</AlertDescription>
            </Alert>
          )}
          <p>
            {isHost
              ? "Your browser asks for the camera and the microphone. You can turn both off in the class."
              : "You see and hear the teacher. Your camera and microphone stay off. Raise your hand to speak."}
          </p>
          {!isHost && (
            <p className="text-muted-foreground">
              EduMame keeps the time you are in the class and whether this page is in front, for
              your attendance. The chat, your questions and your answers are kept too.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button disabled={isJoining} onClick={() => startJoining(join)}>
              {isJoining ? "Connecting" : ending ? "Join again" : "Enter classroom"}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                router.push(`/live-classes/${id}` as Route);
                router.refresh();
              }}
            >
              Back to the class page
            </Button>
          </div>
        </div>
      </Section>
    );
  }

  const { room, kit } = connection;
  const { me, people, pictures, voices } = view;
  const isBoardLive = whiteboard === "live";
  const main = isBoardLive ? undefined : pictures[0];
  const others = isBoardLive ? pictures : pictures.slice(1);
  const shareScreen = async (isOn: boolean) => {
    const me = room.localParticipant;
    if (isOn) return void (await me.setScreenShareEnabled(false));
    const shared = me.getTrackPublication(kit.Track.Source.ScreenShare);
    if (shared?.track) await me.unpublishTrack(shared.track);
    setWhiteboard((now) => (now === "live" ? "away" : now));
    await me.setScreenShareEnabled(
      true,
      {
        // The sound of a tab, but not of the whole computer, which would repeat the voices.
        audio: true,
        systemAudio: "exclude",
        selfBrowserSurface: "exclude",
        surfaceSwitching: "include",
        resolution: screenSize(),
        contentHint: "text",
      },
      SCREEN_SENDING,
    );
  };
  const toggleBoard = async () => {
    if (isBoardLive) return setWhiteboard("away");
    if (me.screen) await room.localParticipant.setScreenShareEnabled(false);
    setWhiteboard("live");
  };
  const toggle = async (what: "Microphone" | "Camera" | "ScreenShare", isOn: boolean) => {
    try {
      if (what === "ScreenShare") await shareScreen(isOn);
      else await room.localParticipant[`set${what}Enabled`](!isOn);
    } catch (error) {
      // Closing the browser's own window for choosing a screen is not a fault.
      if (what === "ScreenShare" && (error as Error).name === "NotAllowedError") return;
      toast.error(
        what === "ScreenShare"
          ? "This device cannot share the screen. Use a computer."
          : `Allow the ${what.toLowerCase()} for this site in your browser, then try again.`,
      );
    }
  };
  const hands = board?.hands ?? [];
  const isHandUp = hands.some((hand) => hand.identity === room.localParticipant.identity);
  const hosts = people.filter((person) => person.isHost).map((person) => person.identity);
  /** Tells the teacher only. Does nothing for the others, who read the board soon anyway. */
  const tellHosts = () => (hosts.length > 0 ? announce(hosts) : refresh());
  const raiseHand = async () => {
    const { error } = await createClient().rpc("raise_live_hand", { p_id: id, p_is_up: !isHandUp });
    if (error) toast.error(describeDatabaseError(error));
    tellHosts();
  };
  const record = () => {
    if (recording) return void saveRecording();
    const { Source } = kit.Track;
    const started = startRecording(room, { screen: Source.ScreenShare, camera: Source.Camera });
    live.current.recording = started;
    setRecording(started);
    void send(room, RECORDED);
    addMessage("You", RECORDED);
  };

  return (
    <div className="grid gap-4 *:min-w-0 xl:grid-cols-[1fr_20rem]">
      <div className="space-y-4">
        {view.isReconnecting && (
          <Alert>
            <AlertDescription>The connection is weak. Connecting again.</AlertDescription>
          </Alert>
        )}
        {view.isWeak && !view.isReconnecting && (
          <Alert>
            <AlertDescription>
              {isHost
                ? "Your internet is weak, so the class may see a picture that stops. Turn your camera off, close other programs that use the internet, or use a cable."
                : "Your internet is weak, so the picture may stop. Move closer to the router or change the network."}
            </AlertDescription>
          </Alert>
        )}
        {view.isSoundBlocked && (
          <Button onClick={() => void room.startAudio()}>Turn the sound on</Button>
        )}
        {isHost && whiteboard !== "unused" && (
          <Whiteboard room={room} kit={kit} isLive={isBoardLive} onReady={keepDrawing} />
        )}
        {!isBoardLive && (
          <VideoStage mark={mark} className="rounded-xl bg-neutral-900 text-white">
            {main?.isBoard && me.canSpeak && !isHost && (
              <DrawOver
                onLine={(text) =>
                  void room.localParticipant
                    .publishData(new TextEncoder().encode(text), {
                      reliable: true,
                      topic: INK_TOPIC,
                      destinationIdentities: hosts,
                    })
                    .catch(() => toast.error("The line was not sent"))
                }
              />
            )}
            {main ? (
              <Media
                key={main.key}
                track={main.track}
                label={main.label}
                className={`aspect-video max-h-[70dvh] w-full object-contain in-[:fullscreen]:aspect-auto in-[:fullscreen]:h-full in-[:fullscreen]:max-h-none ${main.isMirrored ? "-scale-x-100" : ""}`}
              />
            ) : (
              <p className="flex aspect-video max-h-[70dvh] w-full items-center justify-center p-4 text-center text-sm">
                {people.some((person) => person.isHost)
                  ? "The teacher's camera is off"
                  : "The teacher is not here yet"}
              </p>
            )}
          </VideoStage>
        )}
        {others.length > 0 && (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {others.map((picture) => (
              <li
                key={picture.key}
                className="overflow-hidden rounded-lg bg-neutral-900 text-xs text-white"
              >
                <Media
                  track={picture.track}
                  label={picture.label}
                  className={`aspect-video w-full object-contain ${picture.isMirrored ? "-scale-x-100" : ""}`}
                />
                <span className="block truncate px-2 py-1">{picture.label}</span>
              </li>
            ))}
          </ul>
        )}
        {voices.map(({ key, track }) => (
          <Media key={key} track={track} />
        ))}
        <div role="toolbar" aria-label="Class controls" className="flex flex-wrap gap-2">
          {me.canSpeak && (
            <>
              <Button
                variant={me.microphone ? "default" : "outline"}
                aria-pressed={me.microphone}
                onClick={() => void toggle("Microphone", me.microphone)}
              >
                {me.microphone ? <MicIcon aria-hidden /> : <MicOffIcon aria-hidden />} Microphone
              </Button>
              <Button
                variant={me.camera ? "default" : "outline"}
                aria-pressed={me.camera}
                onClick={() => void toggle("Camera", me.camera)}
              >
                {me.camera ? <VideoIcon aria-hidden /> : <VideoOffIcon aria-hidden />} Camera
              </Button>
            </>
          )}
          {isHost && (
            <Button
              variant={me.screen ? "default" : "outline"}
              aria-pressed={me.screen}
              onClick={() => void toggle("ScreenShare", me.screen)}
            >
              <MonitorUpIcon aria-hidden /> Share screen
            </Button>
          )}
          {isHost && (
            <Button
              variant={isBoardLive ? "default" : "outline"}
              aria-pressed={isBoardLive}
              onClick={() => void toggleBoard()}
            >
              <PenLineIcon aria-hidden /> Whiteboard
            </Button>
          )}
          {isHost && canRecord() && (
            <Button
              variant={recording ? "destructive" : "outline"}
              aria-pressed={Boolean(recording)}
              onClick={record}
            >
              {recording ? "Stop recording" : "Record"}
            </Button>
          )}
          {!isHost && !me.canSpeak && (
            <Button
              variant={isHandUp ? "default" : "outline"}
              aria-pressed={isHandUp}
              onClick={() => void raiseHand()}
            >
              <HandIcon aria-hidden /> {isHandUp ? "Lower hand" : "Raise hand"}
            </Button>
          )}
          <Button variant="outline" onClick={() => void room.disconnect()}>
            <PhoneOffIcon aria-hidden /> Leave
          </Button>
          {isHost && (
            <ActionButton
              action={finishLiveClass}
              values={{ id }}
              label="End class"
              size="default"
              confirm={{
                title: "End the class for everyone?",
                description: "Nobody can join again after that.",
              }}
            />
          )}
        </div>
        {board && (
          <PollPanel
            classId={id}
            board={board}
            isHost={isHost}
            onChange={announce}
            onVote={tellHosts}
          />
        )}
      </div>
      <div className="space-y-4">
        {isHost && hands.length > 0 && (
          <Section title={`Hands up: ${hands.length}`}>
            <ol aria-label="Hands up" className="divide-y text-sm">
              {hands.map((hand, index) => (
                <li key={hand.identity} className="flex items-center justify-between gap-2 py-2">
                  <span className="min-w-0 truncate">
                    {index + 1}. {hand.name}
                  </span>
                  <ActionButton
                    action={async (state, data) => {
                      const result = await controlStudent(state, data);
                      announce();
                      return result;
                    }}
                    values={{ id, student: hand.identity, what: "speak" }}
                    label="Let speak"
                  />
                </li>
              ))}
            </ol>
          </Section>
        )}
        {board && <QuestionPanel classId={id} board={board} isHost={isHost} onChange={announce} />}
        <Section title={`People: ${people.length}`}>
          <ul
            className="max-h-72 divide-y overflow-y-auto text-sm"
            tabIndex={0}
            aria-label="People"
          >
            {people.map((person) => (
              <li key={person.identity} className="space-y-2 py-2">
                <span className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate">
                    {person.name}
                    {person.isLocal && " (you)"}
                    {person.isHost && (
                      <span className="text-xs text-muted-foreground"> Teacher</span>
                    )}
                  </span>
                  {hands.some((hand) => hand.identity === person.identity) && (
                    <HandIcon className="size-4 text-amber-600" aria-label="Hand is up" />
                  )}
                  {person.canSpeak &&
                    (person.hasMicrophone ? (
                      <MicIcon
                        className={`size-4 ${person.isSpeaking ? "text-primary" : ""}`}
                        aria-label="Microphone is on"
                      />
                    ) : (
                      <MicOffIcon
                        className="size-4 text-muted-foreground"
                        aria-label="Microphone is off"
                      />
                    ))}
                </span>
                {isHost && !person.isHost && (
                  <span className="flex flex-wrap gap-2">
                    <ActionButton
                      action={async (state, data) => {
                        const result = await controlStudent(state, data);
                        announce();
                        return result;
                      }}
                      values={{
                        id,
                        student: person.identity,
                        what: person.canSpeak ? "listen" : "speak",
                      }}
                      label={person.canSpeak ? "Stop speaking" : "Let speak"}
                    />
                    <ActionButton
                      action={controlStudent}
                      values={{ id, student: person.identity, what: "remove" }}
                      label="Remove"
                      confirm={{
                        title: `Remove ${person.name}?`,
                        description:
                          "The student cannot join again until you allow it on the class page.",
                      }}
                    />
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Section>
        <Section title="Chat">
          <ul
            aria-label="Messages"
            aria-live="polite"
            tabIndex={0}
            className="max-h-72 space-y-2 overflow-y-auto text-sm"
          >
            {messages.length === 0 && (
              <li className="text-muted-foreground">
                Everyone in the class reads the chat. It is kept with the class.
              </li>
            )}
            {messages.map((message) => (
              <li key={message.id} className="break-words">
                <strong>{message.name}:</strong> {message.text}
              </li>
            ))}
          </ul>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const text = String(new FormData(form).get("text") ?? "").trim();
              if (!text) return;
              void (async () => {
                const { error } = await createClient().rpc("send_live_message", {
                  p_id: id,
                  p_body: text,
                });
                if (error) return void toast.error(describeDatabaseError(error));
                addMessage("You", text);
                form.reset();
                await send(room, text);
              })().catch(() => toast.error("The message was not sent"));
            }}
          >
            <Input name="text" aria-label="Message" maxLength={MAX_MESSAGE} autoComplete="off" />
            <Button type="submit">Send</Button>
          </form>
        </Section>
      </div>
    </div>
  );
}
