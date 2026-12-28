import { describe, expect, it } from "vitest";

import { embedUrl } from "@/features/learning/video";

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
