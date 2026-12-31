import type { TrackPublishOptions } from "livekit-client";

import { canRecord } from "@/features/live-classes/recorder";

/** Pictures a second in a live class, where the browser, the camera and the internet allow it. */
export const LIVE_FPS = 45;

/** Browsers other than Chrome and Edge may send VP8, which is too slow for the full size and rate. */
export const screenRate = () => (canRecord() ? LIVE_FPS : 15);

/**
 * VP9 needs about a third of the data that VP8 needs for text. With VP8 a screen dropped to one or
 * two pictures a second on an upload of 1 Mbps. The library uses VP8 by itself where VP9 is missing.
 */
const SCREEN_SENDING: TrackPublishOptions = {
  videoCodec: "vp9",
  // One size, so a weak upload carries one picture. Slow viewers get fewer pictures of it.
  simulcast: false,
  scalabilityMode: "L1T3",
  // For a viewer whose device cannot play VP9. It is sent only while there is one.
  backupCodec: { codec: "vp8", encoding: { maxBitrate: 1_000_000, maxFramerate: 15 } },
  // The voice has high priority in the library, then the lesson, then the camera of the teacher.
  screenShareEncoding: { maxBitrate: 3_000_000, maxFramerate: 15, priority: "medium" },
  degradationPreference: "maintain-resolution",
};
export const screenSending = (): TrackPublishOptions => ({
  ...SCREEN_SENDING,
  screenShareEncoding: { ...SCREEN_SENDING.screenShareEncoding!, maxFramerate: screenRate() },
});

export const screenSize = () => ({
  ...(canRecord() ? { width: 1920, height: 1080 } : { width: 1280, height: 720 }),
  frameRate: screenRate(),
});
