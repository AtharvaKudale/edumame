import type { Session } from "@/lib/auth/session";
import { logoUrl } from "@/lib/files";

type PrintHeaderProps = { session: Session; title: string; children?: React.ReactNode };

/** Institute, logo and title at the top of a printed document. */
export function PrintHeader({ session, title, children }: PrintHeaderProps) {
  const logo = logoUrl(session);
  return (
    <header className="flex items-start justify-between gap-4">
      <div className="space-y-1">
        <p className="text-lg font-semibold">{session.instituteName}</p>
        <h1 className="text-xl font-semibold">{title}</h1>
        {children}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- a private file behind a redirect */}
      {logo && <img src={logo} alt="" className="h-14 w-auto" />}
    </header>
  );
}
