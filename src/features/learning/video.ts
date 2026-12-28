/**
 * The player address for a YouTube or Vimeo link, or null for other hosts.
 * The Content Security Policy allows frames from these two players only.
 */
export function embedUrl(address: string): string | null {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.replace(/^(www|m)\./, "");
  const parts = url.pathname.split("/").filter(Boolean);
  if (host === "youtu.be" || host === "youtube.com" || host === "youtube-nocookie.com") {
    const isPath = ["embed", "shorts", "live"].includes(parts[0] ?? "");
    const video = host === "youtu.be" ? parts[0] : isPath ? parts[1] : url.searchParams.get("v");
    return video && /^[\w-]{11}$/.test(video)
      ? `https://www.youtube-nocookie.com/embed/${video}`
      : null;
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const [video, hash] = parts[0] === "video" ? parts.slice(1) : parts;
    if (!video || !/^\d+$/.test(video)) return null;
    // An unlisted Vimeo video has a second part that the player needs.
    const key = hash ?? url.searchParams.get("h");
    return `https://player.vimeo.com/video/${video}${key && /^\w+$/.test(key) ? `?h=${key}` : ""}`;
  }
  return null;
}

/** The player address that starts at a second and tells the page how far the video is. */
export function trackedUrl(embed: string, startSeconds: number): string {
  const url = new URL(embed);
  if (url.hostname === "player.vimeo.com") {
    if (startSeconds > 0) url.hash = `t=${startSeconds}s`;
  } else {
    url.searchParams.set("enablejsapi", "1");
    if (startSeconds > 0) url.searchParams.set("start", String(startSeconds));
  }
  return url.toString();
}

/** Messages that both players understand, sent to the frame. */
export const playerCommands = {
  listen: (isVimeo: boolean) =>
    JSON.stringify(
      isVimeo
        ? { method: "addEventListener", value: "timeupdate" }
        : { event: "listening", id: "edumame", channel: "widget" },
    ),
  seek: (isVimeo: boolean, seconds: number) =>
    JSON.stringify(
      isVimeo
        ? { method: "setCurrentTime", value: seconds }
        : { event: "command", func: "seekTo", args: [seconds, true] },
    ),
};

/** Reads the time out of a message from a player, or null when it has none. */
export function readPlayerTime(data: unknown): { seconds: number; duration?: number } | null {
  let message: unknown = data;
  if (typeof data === "string") {
    try {
      message = JSON.parse(data);
    } catch {
      return null;
    }
  }
  if (typeof message !== "object" || message === null) return null;
  const { info, data: detail } = message as Record<string, Record<string, unknown> | undefined>;
  const seconds = info?.currentTime ?? detail?.seconds;
  const duration = info?.duration ?? detail?.duration;
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0) return null;
  return typeof duration === "number" && duration > 0 ? { seconds, duration } : { seconds };
}

/** 83 becomes "1:23", and 3723 becomes "1:02:03". */
export function formatSeconds(total: number): string {
  const parts = [Math.floor(total / 3600), Math.floor((total % 3600) / 60), Math.floor(total % 60)];
  const shown = parts[0] === 0 ? parts.slice(1) : parts;
  return shown.map((part, index) => (index === 0 ? part : String(part).padStart(2, "0"))).join(":");
}
