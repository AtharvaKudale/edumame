"use client";

import { BellIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useState } from "react";

import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { NotificationItem } from "@/features/communication/values";
import { createClient } from "@/lib/supabase/client";

export type NotificationCenterProps = {
  /** Left out in the layout preview, which has no account. */
  userId?: string;
  unread?: number;
  latest?: readonly NotificationItem[];
};

/** The server supplies the list. Realtime only says when to load it again. */
export function NotificationCenter({ userId, unread = 0, latest = [] }: NotificationCenterProps) {
  const [isOpen, setIsOpen] = useState(false);
  const router = useRouter();
  const refresh = useEffectEvent(() => router.refresh());

  useEffect(() => {
    if (!userId) return;
    const supabase = createClient();
    let isActive = true;
    const channel = supabase.channel(`notifications:${userId}`).on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "notifications",
        filter: `user_id=eq.${userId}`,
      },
      () => refresh(),
    );
    // Row-Level Security applies to the stream, so it needs the user's token first.
    void supabase.realtime.setAuth().then(() => {
      if (isActive) channel.subscribe();
    });
    return () => {
      isActive = false;
      void supabase.removeChannel(channel);
    };
  }, [userId]);

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        >
          <BellIcon aria-hidden />
          {unread > 0 && (
            <span
              aria-hidden
              className="absolute -top-0.5 -right-0.5 min-w-4 rounded-full bg-primary px-1 text-[10px] leading-4 font-medium text-primary-foreground"
            >
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        {latest.length === 0 ? (
          <EmptyState icon={BellIcon} title="No unread notifications" />
        ) : (
          <ul className="max-h-96 divide-y overflow-y-auto">
            {latest.map((item) => (
              <li key={item.id}>
                <Link
                  href={(item.link ?? "/notifications") as Route}
                  onClick={() => setIsOpen(false)}
                  className="block space-y-0.5 p-3 text-sm hover:bg-muted"
                >
                  <span className="block font-medium">{item.title}</span>
                  {item.body && (
                    <span className="line-clamp-2 text-xs text-muted-foreground">{item.body}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {userId && (
          <Link
            href={"/notifications" as Route}
            onClick={() => setIsOpen(false)}
            className="block border-t p-3 text-center text-sm text-primary hover:underline"
          >
            All notifications
          </Link>
        )}
      </PopoverContent>
    </Popover>
  );
}
