type CspOptions = { nonce: string; isDevelopment: boolean; supabaseUrl?: string };

export function buildContentSecurityPolicy({ nonce, isDevelopment, supabaseUrl }: CspOptions) {
  const supabase = supabaseUrl ? new URL(supabaseUrl) : undefined;
  const supabaseHttp = supabase ? [supabase.origin] : [];
  const supabaseSocket = supabase ? [supabase.origin.replace(/^http/, "ws")] : [];

  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      ...(isDevelopment ? ["'unsafe-eval'"] : []),
    ],
    // Radix, Recharts and the sidebar set inline style attributes, which a
    // nonce cannot cover.
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "blob:", "data:", ...supabaseHttp],
    "media-src": ["'self'", "blob:", ...supabaseHttp],
    "font-src": ["'self'"],
    "connect-src": [
      "'self'",
      ...supabaseHttp,
      ...supabaseSocket,
      ...(isDevelopment ? ["ws:"] : []),
    ],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };

  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(" ")}`)
    .join("; ");
}
