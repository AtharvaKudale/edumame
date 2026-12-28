import { Section } from "@/components/shared/details";
import { CheckInButton } from "@/features/attendance/check-in-button";
import type { Session } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

/** Shown to a student when the institute has set a place for check-in. */
export async function CheckInCard({ session }: { session: Session }) {
  const supabase = await createClient();
  const [places, today] = await Promise.all([
    supabase.from("check_in_places").select("name").is("archived_at", null).then(unwrap),
    supabase
      .from("student_check_ins")
      .select("created_at")
      .eq("held_on", session.today)
      .limit(1)
      .then(unwrap),
  ]);
  if (places.length === 0) return null;
  return (
    <Section title="Check in">
      {today[0] ? (
        <p className="text-sm">
          You checked in, {formatDateTime(today[0].created_at, session.timeZone)}.
        </p>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Press the button when you arrive at {places.map(({ name }) => name).join(" or ")}. Your
            location is used once and not stored, only your distance from the place. The teacher
            still takes attendance.
          </p>
          <CheckInButton />
        </div>
      )}
    </Section>
  );
}
