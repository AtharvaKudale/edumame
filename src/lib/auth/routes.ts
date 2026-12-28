/** Routes that work without a session. Every other route needs one. */
const PUBLIC_ROUTES = ["/", "/login", "/forgot-password", "/auth/confirm"] as const;

/** Guards itself with isLayoutPreviewEnabled and holds no data. */
const PUBLIC_PREFIXES = ["/preview"] as const;

export const LOGIN_ROUTE = "/login";

export function isPublicRoute(pathname: string): boolean {
  return (
    PUBLIC_ROUTES.some((route) => route === pathname) ||
    PUBLIC_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
  );
}

/**
 * Accepts only a path on this site as a post-login destination, so that a
 * crafted link cannot send a user to another origin.
 */
export function safeRedirectPath(value: string | null | undefined, fallback = "/"): string {
  if (!value?.startsWith("/")) return fallback;
  const base = "https://edumame.invalid";
  try {
    const url = new URL(value, base);
    // "/.//host" stays on this origin but resolves to the path "//host", which a
    // browser would then read as another origin.
    if (url.origin !== base || url.pathname.startsWith("//")) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
