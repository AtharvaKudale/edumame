import type { Metadata } from "next";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { isLayoutPreviewEnabled } from "@/lib/env";

export const metadata: Metadata = { title: { absolute: siteConfig.name } };

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-svh max-w-xl flex-col justify-center gap-6 p-6">
      <div className="space-y-3">
        <h1 className="text-4xl font-semibold tracking-tight">{siteConfig.name}</h1>
        <p className="text-lg text-muted-foreground">{siteConfig.description}</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button asChild>
          <Link href="/login">Sign in</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/join">Ask to join</Link>
        </Button>
        {isLayoutPreviewEnabled() && (
          <Button asChild variant="outline">
            <Link href="/preview/administrator">Review the layout</Link>
          </Button>
        )}
      </div>
    </main>
  );
}
