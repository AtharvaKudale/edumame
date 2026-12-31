import type { TrackPublishOptions } from "livekit-client";

import { canRecord } from "@/features/live-classes/recorder";

/**
 * VP9 needs about a third of the data that VP8 needs for text. With VP8 a screen dropped to one or
 * two pictures a second on an upload of 1 Mbps. The library uses VP8 by itself where VP9 is missing.
 */
export const SCREEN_SENDING: TrackPublishOptions = {
  videoCodec: "vp9",
  // One size, so a weak upload carries one picture. Slow viewers get fewer pictures of it.
  simulcast: false,
  scalabilityMode: "L1T3",
  // For a viewer whose device cannot play VP9. It is sent only while there is one.
  backupCodec: { codec: "vp8", encoding: { maxBitrate: 1_000_000, maxFramerate: 15 } },
  // The picture of the lesson comes before the small picture of the teacher.
  screenShareEncoding: { maxBitrate: 2_000_000, maxFramerate: 15, priority: "high" },
  degradationPreference: "maintain-resolution",
};

/** Browsers other than Chrome and Edge may send VP8, which is too slow for the full size. */
export const screenSize = () =>
  canRecord()
    ? { width: 1920, height: 1080, frameRate: 15 }
    : { width: 1280, height: 720, frameRate: 15 };
