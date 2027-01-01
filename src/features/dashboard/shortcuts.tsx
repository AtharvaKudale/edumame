import Link from "next/link";

import { getMenu } from "@/config/navigation";
import type { Role } from "@/config/roles";

/** The daily pages as large buttons that say what each one is for. */
export function Shortcuts({ roles }: { roles: readonly Role[] }) {
  const pages = getMenu(roles).daily.filter(({ href }) => href !== "/dashboard");
  return (
    <section aria-labelledby="shortcuts" className="space-y-3">
      <h2 id="shortcuts" className="text-base font-semibold">
        Where do you want to go?
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {pages.map(({ href, title, about, icon: Icon }) => (
          <li
            key={href}
            className="relative flex items-start gap-3 rounded-xl border bg-card p-4 focus-within:ring-2 focus-within:ring-ring hover:border-ring"
          >
            <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-ring" />
            <span className="text-sm">
              <Link
                href={href}
                className="font-semibold outline-none after:absolute after:inset-0 after:rounded-xl"
              >
                {title}
              </Link>
              <span className="block text-muted-foreground">{about}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
