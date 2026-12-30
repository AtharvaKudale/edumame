type Settings = Record<string, string | undefined>;

/** Tests set another address. A host name without a protocol gets HTTPS. */
const withProtocol = (host: string) => (/^https?:\/\//.test(host) ? host : `https://${host}`);

/** The settings of the video host. Undefined until the institute has one. */
export function readVideoHost(env: Settings) {
  const {
    BUNNY_LIBRARY_ID: library,
    BUNNY_API_KEY: key,
    BUNNY_CDN_HOST: cdn,
    BUNNY_TOKEN_KEY: tokenKey,
  } = env;
  if (!library || !key || !cdn || !tokenKey) return undefined;
  return {
    library,
    key,
    tokenKey,
    cdn: new URL(withProtocol(cdn.trim())).origin,
    api: new URL(env.BUNNY_API_URL || "https://video.bunnycdn.com").origin,
  };
}
export type VideoHost = NonNullable<ReturnType<typeof readVideoHost>>;

/** The addresses that the browser may talk to. */
export function videoHostOrigins(env: Settings): string[] {
  try {
    const host = readVideoHost(env);
    return host ? [host.api, host.cdn] : [];
  } catch {
    // A mistyped host name must not take the whole website down.
    return [];
  }
}
