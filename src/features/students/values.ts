export const DOCUMENT_KINDS = [
  "photo",
  "identity",
  "birth_certificate",
  "marksheet",
  "transfer_certificate",
  "other",
] as const;

export const DOCUMENT_TYPES: ("application/pdf" | "image/png" | "image/jpeg" | "image/webp")[] = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
];
