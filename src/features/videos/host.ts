import "server-only";

import { createHash, createHmac } from "node:crypto";

import { ActionError } from "@/lib/errors";
import { readVideoHost, type VideoHost } from "@/lib/video-host";

const PLAY_SECONDS = 3 * 3600;
const UPLOAD_SECONDS = 24 * 3600;

export const getVideoHost = () => readVideoHost(process.env);
export function needVideoHost() {
  const host = getVideoHost();
  if (!host) throw new ActionError("The video host is not set up yet");
  return host;
}

const now = () => Math.floor(Date.now() / 1000);

async function ask(host: VideoHost, method: string, path: string, body?: object) {
  const response = await fetch(`${host.api}/library/${host.library}/videos${path}`, {
    method,
    headers: {
      AccessKey: host.key,
      Accept: "application/json",
      ...(body && { "Content-Type": "application/json" }),
    },
    body: body && JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    console.error("Video host", method, response.status);
    throw new ActionError("The video host did not accept this. Check its settings.");
  }
  return response.json();
}

/** Opens a place for one video and returns its id. */
export async function openPlace(host: VideoHost, title: string): Promise<string> {
  return (await ask(host, "POST", "", { title })).guid;
}

/** Lets a browser upload this one video without the key of the library. */
export function uploadPass(host: VideoHost, videoId: string) {
  const expires = now() + UPLOAD_SECONDS;
  return {
    endpoint: `${host.api}/tusupload`,
    headers: {
      AuthorizationSignature: createHash("sha256")
        .update(`${host.library}${host.key}${expires}${videoId}`)
        .digest("hex"),
      AuthorizationExpire: String(expires),
      LibraryId: host.library,
      VideoId: videoId,
    },
  };
}

export type HostState = "ready" | "preparing" | "failed";

/** The first size is enough to play. The others follow while the host still works. */
export async function stateOf(host: VideoHost, videoId: string): Promise<HostState> {
  const video = await ask(host, "GET", `/${videoId}`);
  if (video.status === 5 || video.status === 6) return "failed";
  return video.status === 4 || video.availableResolutions ? "ready" : "preparing";
}

export const deleteAtHost = (host: VideoHost, videoId: string) =>
  ask(host, "DELETE", `/${videoId}`);

/**
 * A link to the list of sizes that stops working after three hours. The token is part of the path, so
 * it also covers the pieces of the video, and only of this one.
 */
export function signPlaylist(host: Pick<VideoHost, "cdn" | "tokenKey">, videoId: string) {
  const expires = now() + PLAY_SECONDS;
  return { url: signFolder(host, `/${videoId}/`, "playlist.m3u8", expires), expires };
}

export function signFolder(
  { cdn, tokenKey }: Pick<VideoHost, "cdn" | "tokenKey">,
  folder: string,
  file: string,
  expires: number,
) {
  const token = createHmac("sha256", tokenKey)
    .update(`${folder}${expires}token_path=${folder}`)
    .digest("base64url");
  return `${cdn}/bcdn_token=HS256-${token}&token_path=${encodeURIComponent(folder)}&expires=${expires}${folder}${file}`;
}
