/** Matches the check constraint of the certificates table. */
export const CERTIFICATE_KINDS = [
  "bonafide",
  "completion",
  "character",
  "achievement",
  "transfer",
  "other",
] as const;
export type CertificateKind = (typeof CERTIFICATE_KINDS)[number];

export const LEAVE_STATUSES = ["pending", "approved", "rejected", "cancelled"] as const;

type Facts = {
  name: string;
  admissionNo: string;
  birth: string;
  course: string;
  year: string;
  institute: string;
};

/** A first draft. The person who issues the certificate can change every word. */
export function certificateDraft(kind: CertificateKind, facts: Facts) {
  const { name, admissionNo, birth, course, year, institute } = facts;
  const who = `${name} (admission no. ${admissionNo})`;
  const drafts: Record<CertificateKind, { title: string; body: string }> = {
    bonafide: {
      title: "Bonafide certificate",
      body: `This is to certify that ${who}, born on ${birth}, is a bonafide student of ${institute}, studying in ${course} in the academic year ${year}.\n\nThis certificate is issued on request.`,
    },
    completion: {
      title: "Certificate of completion",
      body: `This is to certify that ${who} has completed the course ${course} at ${institute} in the academic year ${year}.`,
    },
    character: {
      title: "Character certificate",
      body: `This is to certify that ${who} was a student of ${institute} in ${course} in the academic year ${year}. To the best of our knowledge, the student's conduct was good.`,
    },
    achievement: {
      title: "Certificate of achievement",
      body: `This certificate is awarded to ${who} of ${course} for `,
    },
    transfer: {
      title: "Transfer certificate",
      body: `This is to certify that ${who}, born on ${birth}, studied at ${institute} in ${course} in the academic year ${year}, and is leaving the institute.\n\nReason for leaving: `,
    },
    other: { title: "Certificate", body: `This is to certify that ${who} ` },
  };
  return drafts[kind];
}

/** Written when the certificate is issued, and never changed. */
export type CertificateSnapshot = {
  institute: { name: string; address: string | null; phone: string | null; email: string | null };
  student: { name: string; admission_no: string };
  issued_by: string | null;
};
