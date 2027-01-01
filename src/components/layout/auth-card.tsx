import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type AuthCardProps = {
  title: string;
  description?: string;
  /** For longer forms with two columns. */
  isWide?: boolean;
  children: React.ReactNode;
};

export function AuthCard({ title, description, isWide, children }: AuthCardProps) {
  return (
    <main
      className={cn(
        "mx-auto flex min-h-svh flex-col justify-center p-6",
        isWide ? "max-w-2xl" : "max-w-md",
      )}
    >
      <Card>
        <CardHeader>
          <CardTitle>
            <h1>{title}</h1>
          </CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </CardHeader>
        <CardContent className="space-y-4">{children}</CardContent>
      </Card>
    </main>
  );
}
