// Stands in for Bunny Stream in the browser tests: keeps uploads in memory, checks every signature and
// plays one small video in two sizes. Nothing here is a real key.
import { createHash, createHmac, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";

const PORT = 3199;
const LIBRARY = "1";
const KEY = "test-library-key";
const TOKEN_KEY = "test-token-key";
const videos = new Map();

const server = createServer(async (request, response) => {
  const url = new URL(request.url, `http://localhost:${PORT}`);
  const { method, headers } = request;
  const end = (status, body, extra = {}) => {
    response.writeHead(status, extra);
    response.end(body);
  };
  response.setHeader("Access-Control-Allow-Origin", "*");
  response.setHeader("Access-Control-Allow-Headers", "*");
  response.setHeader("Access-Control-Allow-Methods", "*");
  response.setHeader("Access-Control-Expose-Headers", "Location, Upload-Offset, Upload-Length");
  if (method === "OPTIONS") return end(204);
  if (url.pathname === "/") return end(200, "ok");
  // For the tests only: the file that arrived.
  const arrived = videos.get(url.pathname.split("/uploaded/")[1]);
  if (arrived) return end(200, Buffer.concat(arrived.parts));

  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const body = Buffer.concat(chunks);

  if (url.pathname.startsWith("/library/")) {
    if (headers.accesskey !== KEY) return end(401);
    const [, , library, , id] = url.pathname.split("/");
    if (library !== LIBRARY) return end(404);
    const json = (value) => end(200, JSON.stringify(value), { "Content-Type": "application/json" });
    if (method === "POST") {
      const guid = randomUUID();
      const { title, isReady } = JSON.parse(body);
      // The device test of the app asks for a video that is there already.
      const size = isReady === true ? 1 : 0;
      videos.set(guid, { size, received: size, parts: [] });
      return json({ guid, title });
    }
    const video = videos.get(id);
    if (!video) return end(404);
    if (method === "DELETE") {
      videos.delete(id);
      return json({ success: true });
    }
    const isThere = video.size > 0 && video.received === video.size;
    return json({
      guid: id,
      status: isThere ? 4 : 0,
      availableResolutions: isThere ? "360p,720p" : null,
    });
  }

  if (url.pathname.startsWith("/tusupload")) {
    const tus = { "Tus-Resumable": "1.0.0" };
    if (method === "POST") {
      const { authorizationsignature, authorizationexpire, libraryid, videoid } = headers;
      const expected = createHash("sha256")
        .update(`${LIBRARY}${KEY}${authorizationexpire}${videoid}`)
        .digest("hex");
      if (libraryid !== LIBRARY || authorizationsignature !== expected) return end(401);
      if (!videos.has(videoid) || Number(authorizationexpire) * 1000 < Date.now()) return end(401);
      videos.get(videoid).size = Number(headers["upload-length"]);
      return end(201, "", { ...tus, Location: `http://localhost:${PORT}/tusupload/${videoid}` });
    }
    const video = videos.get(url.pathname.split("/")[2]);
    if (!video) return end(404);
    if (method === "PATCH") {
      video.received += body.length;
      video.parts.push(body);
    }
    return end(method === "PATCH" ? 204 : 200, "", {
      ...tus,
      "Upload-Offset": String(video.received),
      "Upload-Length": String(video.size),
    });
  }

  const match =
    /^\/bcdn_token=HS256-([\w-]+)&token_path=([^/&]+)&expires=(\d+)(\/([\w-]+)\/([\w.]+))$/.exec(
      url.pathname,
    );
  if (!match) return end(403);
  const [, token, encoded, expires, path, id, file] = match;
  const folder = decodeURIComponent(encoded);
  const expected = createHmac("sha256", TOKEN_KEY)
    .update(`${folder}${expires}token_path=${folder}`)
    .digest("base64url");
  const isValid =
    token === expected && path.startsWith(folder) && Number(expires) * 1000 > Date.now();
  if (!isValid || !videos.has(id)) return end(403);
  const data = await readFile(new URL(`./fixtures/hls/${file}`, import.meta.url)).catch(() => null);
  if (!data) return end(404);
  end(200, data, {
    "Content-Type": file.endsWith(".m3u8") ? "application/vnd.apple.mpegurl" : "video/mp2t",
  });
});
server.listen(PORT);
