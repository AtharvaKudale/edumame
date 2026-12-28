"use client";

import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { checkIn } from "@/features/attendance/check-in-actions";
import { IDLE } from "@/lib/actions/state";

const getPosition = () =>
  new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 15_000,
      maximumAge: 0,
    });
  });

/** Reads the location only when the student presses the button. */
export function CheckInButton() {
  const [isPending, setIsPending] = useState(false);

  async function handleClick() {
    setIsPending(true);
    try {
      const { coords } = await getPosition();
      const formData = new FormData();
      formData.set("latitude", String(coords.latitude));
      formData.set("longitude", String(coords.longitude));
      formData.set("accuracy", String(coords.accuracy));
      const result = await checkIn(IDLE, formData);
      if (result.status === "success") toast.success(result.message);
      else toast.error(result.message);
    } catch {
      toast.error("The location is not available. Allow it in the browser and try again.");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button onClick={handleClick} disabled={isPending}>
      {isPending ? "Checking your location…" : "I am here"}
    </Button>
  );
}
