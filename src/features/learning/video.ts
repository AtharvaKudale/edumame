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
