"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useId, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { readDuration, uploadVideo } from "@/features/videos/upload";

/** Uploads a long video into a lesson. The teacher can go on working in EduMame meanwhile. */
export function AddVideo({ lessonId }: { lessonId: string }) {
  const router = useRouter();
  const ids = { title: useId(), file: useId(), error: useId() };
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState<string>();

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const file = form.get("file") as File;
    const title = String(form.get("title")).trim();
    setError(undefined);
    let duration: number;
    try {
      duration = await readDuration(file);
    } catch (problem) {
      return setError((problem as Error).message);
    }
    setIsOpen(false);
    await uploadVideo(file, { title, target: { lessonId }, duration })
      .then(() => router.refresh())
      .catch((problem: Error) => toast.error(problem.message, { duration: Infinity }));
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button size="sm">Add video</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add a video</DialogTitle>
          <DialogDescription>
            It plays in 360p to 720p, whichever fits the connection. Only students who can open this
            lesson can watch it.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void submit(event)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor={ids.title}>Title</Label>
            <Input id={ids.title} name="title" required maxLength={150} />
          </div>
          <div className="space-y-2">
            <Label htmlFor={ids.file}>Video file</Label>
            <Input
              id={ids.file}
              name="file"
              type="file"
              accept="video/*"
              required
              aria-describedby={error && ids.error}
            />
          </div>
          {error && (
            <p id={ids.error} role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit">Upload</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
