/** Fills the screen when the stage around it does. */
export const VIDEO_FRAME =
  "aspect-video w-full rounded-lg border bg-black in-[:fullscreen]:aspect-auto in-[:fullscreen]:h-full in-[:fullscreen]:rounded-none in-[:fullscreen]:border-0";

/** A YouTube or Vimeo player. Get the address from embedUrl(). */
export function VideoFrame({
  title,
  ...props
}: React.ComponentProps<"iframe"> & { title: string }) {
  return (
    <iframe
      title={title}
      loading="lazy"
      // Full screen belongs to VideoStage, which also shows the name of the viewer.
      allow="encrypted-media"
      referrerPolicy="strict-origin-when-cross-origin"
      className={VIDEO_FRAME}
      {...props}
    />
  );
}
