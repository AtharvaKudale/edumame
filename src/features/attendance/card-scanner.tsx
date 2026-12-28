"use client";

import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { scanCard } from "@/features/attendance/scan-action";
import { readCardCode } from "@/features/services/card-code";

type Props = {
  batchId: string;
  subjectId: string;
  heldOn: string;
  /** Student names by enrollment id. */
  names: Record<string, string>;
};
type Result = { ok: boolean; text: string };

const SCAN_EVERY_MS = 200;

/**
 * Checks "present" for each scanned ID card. It works with the camera and with
 * a USB reader, which types the code and presses Enter. The teacher still
 * looks at the list and submits it.
 */
export function CardScanner({ batchId, subjectId, heldOn, names }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const seen = useRef(new Set<string>());
  const [isOpen, setIsOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string>();
  const [result, setResult] = useState<Result>();

  async function handleCode(text: string) {
    const token = readCardCode(text);
    if (!token) return setResult({ ok: false, text: "This is not an EduMame card" });
    // The camera reads the same card many times a second.
    if (seen.current.has(token)) return;
    seen.current.add(token);
    const answer = await scanCard({ token, batchId, subjectId, heldOn }).catch(() => null);
    const enrollmentId = answer?.status === "success" ? answer.message : undefined;
    const input = root.current
      ?.closest("form")
      ?.querySelector<HTMLInputElement>(
        `input[name="status:${enrollmentId ?? ""}"][value="present"]`,
      );
    if (!enrollmentId || !input) {
      // A failed lookup may be tried again after a moment.
      setTimeout(() => seen.current.delete(token), 3000);
      return setResult({ ok: false, text: answer?.message ?? "No connection. Scan again." });
    }
    input.checked = true;
    setResult({ ok: true, text: `${names[enrollmentId] ?? "Student"} is present` });
  }
  const onCode = useRef(handleCode);
  useEffect(() => {
    onCode.current = handleCode;
  });

  useEffect(() => {
    if (!isOpen) return;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    let isStopped = false;
    async function start() {
      try {
        const [{ default: jsQR }, camera] = await Promise.all([
          import("jsqr"),
          navigator.mediaDevices.getUserMedia({
            video: { facingMode: "environment", width: { ideal: 1280 } },
          }),
        ]);
        stream = camera;
        const element = video.current;
        if (isStopped || !element) return camera.getTracks().forEach((track) => track.stop());
        element.srcObject = camera;
        await element.play();
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d", { willReadFrequently: true });
        timer = setInterval(() => {
          if (!context || element.videoWidth === 0) return;
          const scale = Math.min(1, 800 / element.videoWidth);
          canvas.width = Math.round(element.videoWidth * scale);
          canvas.height = Math.round(element.videoHeight * scale);
          context.drawImage(element, 0, 0, canvas.width, canvas.height);
          const image = context.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(image.data, image.width, image.height, {
            inversionAttempts: "dontInvert",
          });
          if (code?.data) void onCode.current(code.data);
        }, SCAN_EVERY_MS);
      } catch {
        if (!isStopped) {
          setCameraError("The camera is not available. Allow it in the browser, or use a reader.");
        }
      }
    }
    void start();
    return () => {
      isStopped = true;
      clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [isOpen]);

  return (
    <div ref={root} className="space-y-3">
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-expanded={isOpen}
        onClick={() => {
          setCameraError(undefined);
          setResult(undefined);
          setIsOpen(!isOpen);
        }}
      >
        {isOpen ? "Stop scanning" : "Scan ID cards"}
      </Button>
      {isOpen && (
        <div className="w-full max-w-sm space-y-3 rounded-md border p-3">
          {cameraError ? (
            <p className="text-sm text-muted-foreground">{cameraError}</p>
          ) : (
            <video
              ref={video}
              muted
              playsInline
              aria-label="Camera"
              className="aspect-video w-full rounded-md bg-black object-cover"
            />
          )}
          <Input
            aria-label="Card code"
            placeholder="Or scan with a USB reader here"
            autoComplete="off"
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              // Enter must not submit the attendance sheet.
              event.preventDefault();
              const { value } = event.currentTarget;
              event.currentTarget.value = "";
              if (value.trim()) void handleCode(value);
            }}
          />
          <p
            role="status"
            className={result?.ok === false ? "text-sm text-destructive" : "text-sm font-medium"}
          >
            {result?.text ?? "Hold a card in front of the camera."}
          </p>
        </div>
      )}
    </div>
  );
}
