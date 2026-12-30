import { describe, expect, it, vi } from "vitest";

import { signFolder } from "@/features/videos/host";
import { quietEnds } from "@/features/live-classes/recorder";
import { readVideoHost, videoHostOrigins } from "@/lib/video-host";

vi.mock("server-only", () => ({}));

const ENV = {
  BUNNY_LIBRARY_ID: "1",
  BUNNY_API_KEY: "k",
  BUNNY_CDN_HOST: "vz-demo.b-cdn.net",
  BUNNY_TOKEN_KEY: "t",
};

describe("video host", () => {
  it("signs a folder exactly as the published code of Bunny does", () => {
    const folder = "/11111111-1111-4111-8111-111111111111/";
    expect(
      signFolder(
        { cdn: "https://vz-demo.b-cdn.net", tokenKey: "demo-token-key" },
        folder,
        "playlist.m3u8",
        1_800_000_000,
      ),
    ).toBe(
      "https://vz-demo.b-cdn.net/bcdn_token=HS256-1N9sDnh-pSXMfeCzwwqngkSPCp7EwtL1Q4ptoLQbunY&token_path=%2F11111111-1111-4111-8111-111111111111%2F&expires=1800000000/11111111-1111-4111-8111-111111111111/playlist.m3u8",
    );
  });

  it("is off until every setting is there", () => {
    expect(readVideoHost({ ...ENV, BUNNY_TOKEN_KEY: "" })).toBeUndefined();
    expect(videoHostOrigins({})).toEqual([]);
    expect(videoHostOrigins({ ...ENV, BUNNY_CDN_HOST: "not a host" })).toEqual([]);
    expect(videoHostOrigins(ENV)).toEqual([
      "https://video.bunnycdn.com",
      "https://vz-demo.b-cdn.net",
    ]);
  });
});

describe("quietEnds", () => {
  it("leaves out the silence at both ends", () => {
    expect(quietEnds(3600.7, 120.4, 3000.2)).toEqual({
      duration: 3600,
      trimStart: 117,
      trimEnd: 3006,
    });
  });
  it("stays inside the recording, and keeps all of it when nobody spoke", () => {
    expect(quietEnds(10.2, 1, 9.9)).toEqual({ duration: 10, trimStart: 0, trimEnd: 10 });
    expect(quietEnds(10.2, undefined, 0)).toEqual({ duration: 10 });
  });
});
