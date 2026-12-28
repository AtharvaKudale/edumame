"use client";

import {
  HandIcon,
  MicIcon,
  MicOffIcon,
  MonitorUpIcon,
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
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { ActionButton } from "@/components/forms/action-button";
import { Section } from "@/components/shared/details";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { controlStudent, finishLiveClass } from "@/features/live-classes/actions";
import { canRecord, startRecording, type Recording } from "@/features/live-classes/recorder";

type Kit = typeof LiveKit;
type Picture = { key: string; track: Track; label: string; isScreen: boolean; isMirrored: boolean };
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
        const name = person.name || "Student";
        pictures.push({
          key,
          track,
          isScreen,
          isMirrored: person === me && !isScreen,
          label: isScreen ? `Screen of ${name}` : name,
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
      screen: me.isScreenShareEnabled,
      canSpeak: Boolean(me.permissions?.canPublish),
    },
    isReconnecting: room.state !== kit.ConnectionState.Connected,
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

type ClassroomProps = { id: string; title: string; isHost: boolean };

export function Classroom({ id, title, isHost }: ClassroomProps) {
  const router = useRouter();
  const [isJoining, startJoining] = useTransition();
  const [connection, setConnection] = useState<{ room: Room; kit: Kit }>();
  const [view, setView] = useState<View>();
  const [ending, setEnding] = useState<string>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [hands, setHands] = useState<ReadonlySet<string>>(new Set());
  const [isHandUp, setIsHandUp] = useState(false);
  const [recording, setRecording] = useState<Recording>();
  const live = useRef<{ room?: Room; recording?: Recording; isHandUp: boolean }>({
    isHandUp: false,
  });
  const nextMessage = useRef(0);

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
  const send = (room: Room, topic: "chat" | "hand", text: string, only?: string[]) =>
    room.localParticipant.publishData(new TextEncoder().encode(text), {
      reliable: true,
      topic,
      destinationIdentities: only,
    });

  const saveRecording = async () => {
    const current = live.current.recording;
    if (!current) return;
    live.current.recording = undefined;
    setRecording(undefined);
    const { file, extension } = await current.stop();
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
      Event.AudioPlaybackStatusChanged,
    ];
    for (const event of changes) room.on(event, update);
    room.on(Event.ParticipantDisconnected, ({ identity }) =>
      setHands((all) => new Set([...all].filter((one) => one !== identity))),
    );
    // A teacher who comes back does not know which hands are up.
    room.on(Event.ParticipantConnected, (person) => {
      if (live.current.recording) void send(room, "chat", RECORDED, [person.identity]);
      if (isHostOf(person) && live.current.isHandUp) void send(room, "hand", "up");
    });
    room.on(Event.ParticipantPermissionsChanged, (_before, person) => {
      if (person !== room.localParticipant || isHost) return;
      if (person.permissions?.canPublish) {
        live.current.isHandUp = false;
        setIsHandUp(false);
        void send(room, "hand", "down");
        toast.success("You can speak now. Turn your microphone on.");
      } else toast.info("You are listening again");
    });
    const receive = (text: string, identity: string, topic?: string, tries = 0) => {
      const person = room.getParticipantByIdentity(identity);
      if (!person) {
        // The server tells who joined every few seconds, so a first message can be here earlier.
        if (tries < 10) setTimeout(() => receive(text, identity, topic, tries + 1), 1000);
        return;
      }
      if (topic === "chat" && text.trim()) addMessage(person.name || "Student", text);
      if (topic === "hand") {
        setHands((all) => {
          const next = new Set(all);
          if (text === "up") next.add(identity);
          else next.delete(identity);
          return next;
        });
      }
    };
    room.on(Event.DataReceived, (payload, _person, _kind, topic, _encryption, identity) => {
      if (identity) {
        receive(new TextDecoder().decode(payload).slice(0, MAX_MESSAGE), identity, topic);
      }
    });
    room.on(Event.Disconnected, (reason) => {
      void saveRecording();
      setConnection(undefined);
      setView(undefined);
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
  const [main, ...others] = pictures;
  const toggle = async (what: "Microphone" | "Camera" | "ScreenShare", isOn: boolean) => {
    try {
      await room.localParticipant[`set${what}Enabled`](!isOn);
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
  const raiseHand = () => {
    const next = !isHandUp;
    live.current.isHandUp = next;
    setIsHandUp(next);
    void send(room, "hand", next ? "up" : "down");
  };
  const record = () => {
    if (recording) return void saveRecording();
    const { Source } = kit.Track;
    const started = startRecording(room, { screen: Source.ScreenShare, camera: Source.Camera });
    live.current.recording = started;
    setRecording(started);
    void send(room, "chat", RECORDED);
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
        {view.isSoundBlocked && (
          <Button onClick={() => void room.startAudio()}>Turn the sound on</Button>
        )}
        <div className="overflow-hidden rounded-xl bg-neutral-900 text-white">
          {main ? (
            <Media
              key={main.key}
              track={main.track}
              label={main.label}
              className={`aspect-video max-h-[70dvh] w-full object-contain ${main.isMirrored ? "-scale-x-100" : ""}`}
            />
          ) : (
            <p className="flex aspect-video max-h-[70dvh] w-full items-center justify-center p-4 text-center text-sm">
              {people.some((person) => person.isHost)
                ? "The teacher's camera is off"
                : "The teacher is not here yet"}
            </p>
          )}
        </div>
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
              onClick={raiseHand}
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
      </div>
      <div className="space-y-4">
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
                  {hands.has(person.identity) && (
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
                      action={controlStudent}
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
                Everyone in the class reads the chat. It is not stored.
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
              void send(room, "chat", text).then(
                () => {
                  addMessage("You", text);
                  form.reset();
                },
                () => toast.error("The message was not sent"),
              );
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
