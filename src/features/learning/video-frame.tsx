export const VIDEO_FRAME = "aspect-video w-full max-w-3xl rounded-lg border bg-black";

/** A YouTube or Vimeo player. Get the address from embedUrl(). */
export function VideoFrame({
  title,
  ...props
}: React.ComponentProps<"iframe"> & { title: string }) {
  return (
    <iframe
      title={title}
      loading="lazy"
      allow="fullscreen; picture-in-picture; encrypted-media"
      allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin"
      className={VIDEO_FRAME}
      {...props}
    />
  );
}
