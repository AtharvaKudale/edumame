import type { Metadata } from "next";
import { notFound } from "next/navigation";

import type { CertificateSnapshot } from "@/features/services/values";
import { requirePermission } from "@/lib/auth/session";
import { logoUrl } from "@/lib/files";
import { formatDate } from "@/lib/format";
import { isUuid } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Certificate" };

export default async function CertificatePage({ params }: PageProps<"/print/certificate/[id]">) {
  const session = await requirePermission("certificates.read");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: certificate } = await supabase
    .from("certificates")
    .select("certificate_no, title, body, issued_on, snapshot, revoked_at, revoke_reason")
    .eq("id", id)
    .maybeSingle();
  if (!certificate) notFound();
  const { institute, issued_by } = certificate.snapshot as unknown as CertificateSnapshot;
  const logo = logoUrl(session);

  return (
    <article className="flex min-h-[240mm] flex-col gap-10 border-4 border-double border-neutral-500 p-12 text-center">
      <header className="space-y-1">
        {logo && (
          // eslint-disable-next-line @next/next/no-img-element -- a private file behind a redirect
          <img src={logo} alt="" className="mx-auto mb-3 h-20 w-auto" />
        )}
        <p className="text-2xl font-semibold">{institute.name}</p>
        <p className="text-sm whitespace-pre-line text-neutral-700">
          {[institute.address, institute.phone, institute.email].filter(Boolean).join("\n")}
        </p>
      </header>
      {certificate.revoked_at && (
        <p className="border-2 border-red-700 p-3 font-semibold text-red-700">
          REVOKED: {certificate.revoke_reason}
        </p>
      )}
      <h1 className="text-3xl font-semibold">{certificate.title}</h1>
      <p className="text-left text-lg leading-loose whitespace-pre-line">{certificate.body}</p>
      <footer className="mt-auto flex items-end justify-between gap-8 text-left text-sm">
        <div>
          <p>No. {certificate.certificate_no}</p>
          <p>Date: {formatDate(certificate.issued_on)}</p>
        </div>
        <div className="w-56 border-t border-neutral-500 pt-1 text-center">
          <p>Signature and stamp</p>
          {issued_by && <p className="text-xs text-neutral-600">Issued by {issued_by}</p>}
        </div>
      </footer>
    </article>
  );
}
