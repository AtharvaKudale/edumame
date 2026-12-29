import { describe, expect, it } from "vitest";

import { embedUrl, formatSeconds, readPlayerTime, trackedUrl } from "@/features/learning/video";

describe("embedUrl", () => {
  it.each([
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10",
    "https://youtu.be/dQw4w9WgXcQ?si=x",
    "https://m.youtube.com/shorts/dQw4w9WgXcQ",
    "https://www.youtube.com/embed/dQw4w9WgXcQ",
  ])("plays %s", (address) => {
    expect(embedUrl(address)).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  });

  it("keeps the key of an unlisted Vimeo video", () => {
    expect(embedUrl("https://vimeo.com/123456/abc123")).toBe(
      "https://player.vimeo.com/video/123456?h=abc123",
    );
    expect(embedUrl("https://player.vimeo.com/video/123456")).toBe(
      "https://player.vimeo.com/video/123456",
    );
  });

  it.each([
    "https://example.com/watch?v=dQw4w9WgXcQ",
    "https://youtube.com.example.com/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/watch?v=../../x",
    "http://youtu.be/dQw4w9WgXcQ",
    "not an address",
  ])("leaves %s as a link", (address) => {
    expect(embedUrl(address)).toBeNull();
  });
});

describe("video progress", () => {
  it("starts a player where the student stopped", () => {
    expect(trackedUrl("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ", 83)).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?enablejsapi=1&start=83",
    );
    expect(trackedUrl("https://player.vimeo.com/video/123?h=abc", 83)).toBe(
      "https://player.vimeo.com/video/123?h=abc#t=83s",
    );
  });

  it("reads the time from both players and ignores the rest", () => {
    expect(
      readPlayerTime('{"event":"infoDelivery","info":{"currentTime":12.5,"duration":60}}'),
    ).toEqual({ seconds: 12.5, duration: 60 });
    expect(readPlayerTime('{"event":"timeupdate","data":{"seconds":3,"duration":9}}')).toEqual({
      seconds: 3,
      duration: 9,
    });
    for (const other of ["text", "null", '{"event":"ready"}', '{"info":{"currentTime":"9"}}', 7]) {
      expect(readPlayerTime(other)).toBeNull();
    }
  });

  it("writes minutes and hours", () => {
    expect([0, 83, 3723].map(formatSeconds)).toEqual(["0:00", "1:23", "1:02:03"]);
  });
});
