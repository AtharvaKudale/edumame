import "server-only";

import { AccessToken, RoomServiceClient, TrackSource } from "livekit-server-sdk";

/** The address and keys of the LiveKit server. Undefined until the institute has one. */
export function getVideoServer() {
  const { LIVEKIT_URL: url, LIVEKIT_API_KEY: key, LIVEKIT_API_SECRET: secret } = process.env;
  return url && key && secret ? { url, key, secret } : undefined;
}
type VideoServer = NonNullable<ReturnType<typeof getVideoServer>>;

const rooms = ({ url, key, secret }: VideoServer) =>
  new RoomServiceClient(url.replace(/^ws/, "http"), key, secret);

type Person = { identity: string; name: string; isHost: boolean };

/**
 * A pass for one room and one person. A student can watch and write, but not send sound or
 * pictures until the teacher allows it. Nobody can change the name or role in the pass.
 */
export function signPass(server: VideoServer, room: string, { identity, name, isHost }: Person) {
  const token = new AccessToken(server.key, server.secret, {
    identity,
    name,
    ttl: "10m",
    attributes: { role: isHost ? "host" : "student" },
  });
  token.addGrant({
    room,
    roomJoin: true,
    canSubscribe: true,
    canPublish: isHost,
    canPublishData: true,
    canUpdateOwnMetadata: false,
  });
  return token.toJwt();
}

export const allowSpeaking = (
  server: VideoServer,
  room: string,
  identity: string,
  isAllowed: boolean,
) =>
  rooms(server).updateParticipant(room, identity, {
    permission: {
      canSubscribe: true,
      canPublish: isAllowed,
      canPublishData: true,
      canPublishSources: isAllowed ? [TrackSource.MICROPHONE, TrackSource.CAMERA] : [],
    },
  });

/** A person who already left, or an empty room, needs nothing. */
const ignoreMissing = (error: unknown) => {
  if ((error as { code?: string }).code !== "not_found") throw error;
};

export const sendOut = (server: VideoServer, room: string, identity: string) =>
  rooms(server).removeParticipant(room, identity).catch(ignoreMissing);

export const closeRoom = (server: VideoServer, room: string) =>
  rooms(server).deleteRoom(room).catch(ignoreMissing);
