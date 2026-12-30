"use client";

import { useState } from "react";

import { VideoStage } from "@/components/shared/video-stage";
import { ChatReplay, type ReplayMessage } from "@/features/videos/chat-replay";
import { HostedVideo } from "@/features/videos/hosted-video";

type WatchVideoProps = React.ComponentProps<typeof HostedVideo> & {
  mark: string | undefined;
  chat?: readonly ReplayMessage[];
};

/** A hosted video with the name of the viewer over it and, for a recording, the chat below. */
export function WatchVideo({ mark, chat = [], onTime, ...props }: WatchVideoProps) {
  const [now, setNow] = useState(0);
  return (
    <div className="space-y-3">
      <VideoStage mark={mark} className="max-w-3xl">
        <HostedVideo
          {...props}
          onTime={(seconds, duration) => {
            setNow(Math.floor(seconds));
            onTime?.(seconds, duration);
          }}
        />
      </VideoStage>
      {chat.length > 0 && <ChatReplay messages={chat} now={now} />}
    </div>
  );
}
