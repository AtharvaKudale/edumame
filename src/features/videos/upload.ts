import { toast } from "sonner";

import { finishVideo, startVideo } from "@/features/videos/actions";

type Details = {
  title: string;
  target: Parameters<typeof startVideo>[0]["target"];
  duration: number;
  trimStart?: number;
  trimEnd?: number;
  recordedAt?: string;
};

/**
 * Sends a video from the browser to the video host. It continues by itself after a break in the
 * connection. The progress stays on the screen while the user moves around in EduMame. Throws an
 * error with a text for the user.
 */
export async function uploadVideo(file: Blob, { title, target, ...details }: Details) {
  const notice = toast.loading(`Uploading ${title}`, { description: "Keep this tab open." });
  const warn = (event: BeforeUnloadEvent) => event.preventDefault();
  window.addEventListener("beforeunload", warn);
  try {
    await send(file, { title, target, ...details }, (percent) =>
      toast.loading(`Uploading ${title}: ${percent}%`, {
        id: notice,
        description: "Keep this tab open.",
      }),
    );
    toast.success(`${title} is uploaded`, {
      id: notice,
      description: "It can be watched in a few minutes.",
    });
  } catch (error) {
    toast.dismiss(notice);
    throw error;
  } finally {
    window.removeEventListener("beforeunload", warn);
  }
}

async function send(
  file: Blob,
  { title, target, ...details }: Details,
  onProgress: (percent: number) => void,
) {
  const started = await startVideo({ title, target });
  if ("error" in started) throw new Error(started.error);
  const { id, endpoint, headers } = started.video;
  const { Upload } = await import("tus-js-client");
  await new Promise<void>((resolve, reject) => {
    new Upload(file, {
      endpoint,
      headers,
      metadata: { filetype: file.type, title },
      retryDelays: [0, 3000, 5000, 10_000, 20_000, 60_000, 60_000],
      storeFingerprintForResuming: false,
      onProgress: (sent, total) => onProgress(Math.floor((sent / total) * 100)),
      onSuccess: () => resolve(),
      onError: () => reject(new Error("The upload stopped. Check your connection and try again.")),
    }).start();
  });
  const finished = await finishVideo({ id, ...details });
  if (finished.error) throw new Error(finished.error);
}

/** The length of a video file in seconds, read by the browser. */
export async function readDuration(file: File): Promise<number> {
  const video = document.createElement("video");
  video.preload = "metadata";
  video.src = URL.createObjectURL(file);
  try {
    await new Promise((resolve, reject) => {
      video.onloadedmetadata = resolve;
      video.onerror = reject;
    });
    if (!Number.isFinite(video.duration)) throw new Error("No length");
    return Math.max(1, Math.floor(video.duration));
  } catch {
    throw new Error("This browser cannot read the video. Use an MP4 file.");
  } finally {
    URL.revokeObjectURL(video.src);
  }
}
