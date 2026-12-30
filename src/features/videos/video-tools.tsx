import { ActionButton } from "@/components/forms/action-button";
import { FormDialog } from "@/components/forms/form-dialog";
import { formatSeconds } from "@/features/learning/video";
import { removeVideo, trimVideo } from "@/features/videos/actions";

type VideoToolsProps = {
  video: {
    id: string;
    duration_seconds: number | null;
    trim_start: number;
    trim_end: number | null;
  };
};

/** For the teacher: where the video starts and ends, and deleting it. */
export function VideoTools({ video }: VideoToolsProps) {
  const length = video.duration_seconds ?? 0;
  return (
    <div className="flex flex-wrap gap-2">
      <FormDialog
        trigger="Trim"
        size="sm"
        variant="outline"
        title="Where the video starts and ends"
        description={`Students see this part. The file stays complete and is ${formatSeconds(length)} long, so you can change this again.`}
        action={trimVideo}
        fields={[
          { type: "hidden", name: "id", value: video.id },
          {
            type: "text",
            name: "starts",
            label: "Starts at",
            required: true,
            defaultValue: formatSeconds(video.trim_start),
          },
          {
            type: "text",
            name: "ends",
            label: "Ends at",
            required: true,
            defaultValue: formatSeconds(video.trim_end ?? length),
          },
        ]}
      />
      <ActionButton
        action={removeVideo}
        values={{ id: video.id }}
        label="Delete video"
        confirm={{
          title: "Delete this video?",
          description:
            "The file is deleted, also from lessons that show it. This cannot be undone.",
        }}
      />
    </div>
  );
}
