/** The address of the institute's logo. It changes with each upload, so browsers may keep it. */
export function logoUrl({
  instituteId,
  logoPath,
}: {
  instituteId: string;
  logoPath: string | null;
}): string | undefined {
  return logoPath ? `/files/logo/${instituteId}?v=${logoPath.slice(-8)}` : undefined;
}
