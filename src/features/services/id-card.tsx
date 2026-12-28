import { renderSVG } from "uqr";

import type { Session } from "@/lib/auth/session";
import { logoUrl } from "@/lib/files";
import { formatDate } from "@/lib/format";
import { getInitials } from "@/lib/initials";

export type CardData = {
  token: string;
  validUntil: string;
  name: string;
  admissionNo: string;
  batch: string;
  /** The id of the photo among the student's documents. */
  photoId?: string;
};

/** Marks the code as an EduMame card for the scanner. */
export const CARD_PREFIX = "EDUMAME:";

/** One card, 86 by 54 mm like a bank card. It keeps its light colors on paper and in dark mode. */
export function IdCard({ card, session }: { card: CardData; session: Session }) {
  const logo = logoUrl(session);
  const code = renderSVG(CARD_PREFIX + card.token, { border: 1 });
  return (
    <article
      aria-label={`ID card of ${card.name}`}
      className="flex h-[54mm] w-[86mm] break-inside-avoid flex-col overflow-hidden rounded-lg border border-neutral-400 bg-white text-black"
    >
      <header className="flex items-center gap-2 bg-indigo-700 px-3 py-1.5 text-white print:[print-color-adjust:exact]">
        {/* eslint-disable-next-line @next/next/no-img-element -- a private file behind a redirect */}
        {logo && <img src={logo} alt="" className="h-6 w-auto rounded-sm bg-white" />}
        <p className="truncate text-sm font-semibold">{session.instituteName}</p>
      </header>
      <div className="flex min-h-0 flex-1 items-center gap-2.5 px-3">
        {card.photoId ? (
          // eslint-disable-next-line @next/next/no-img-element -- a private file behind a redirect
          <img
            src={`/files/student-document/${card.photoId}`}
            alt=""
            className="h-[26mm] w-[20mm] shrink-0 rounded-sm object-cover"
          />
        ) : (
          <span className="flex h-[26mm] w-[20mm] shrink-0 items-center justify-center rounded-sm bg-neutral-200 text-xl font-semibold text-neutral-700">
            {getInitials(card.name)}
          </span>
        )}
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="line-clamp-2 text-sm leading-tight font-semibold">{card.name}</p>
          <p className="text-[10px] break-words">{card.admissionNo}</p>
          <p className="line-clamp-2 text-[10px]">{card.batch}</p>
          <p className="text-[10px] text-neutral-600">Valid until {formatDate(card.validUntil)}</p>
        </div>
        <span
          role="img"
          aria-label="QR code"
          className="block size-[21mm] shrink-0 [&_svg]:size-full"
          dangerouslySetInnerHTML={{ __html: code }}
        />
      </div>
    </article>
  );
}
