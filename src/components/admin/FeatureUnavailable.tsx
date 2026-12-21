import Link from "next/link";
import { ShieldX } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function FeatureUnavailable({
  title = "Feature not available",
  description = "This feature is not included in your current subscription or has been disabled for this business.",
  backHref = "/admin",
  backLabel = "Back to dashboard",
  settingsHref = "/admin/settings",
}: {
  title?: string;
  description?: string;
  backHref?: string;
  backLabel?: string;
  settingsHref?: string;
}) {
  return (
    <div className="mx-auto max-w-2xl py-10">
      <div className="rounded-2xl border border-border bg-card p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
          <ShieldX className="h-7 w-7" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-semibold text-foreground">{title}</h1>
        <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-muted-foreground">{description}</p>
        <p className="mt-3 text-xs text-muted-foreground">
          If you need this capability, contact your platform administrator or review your plan.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link href={backHref} className={cn(buttonVariants())}>{backLabel}</Link>
          <Link href={settingsHref} className={cn(buttonVariants({ variant: "outline" }))}>Settings</Link>
        </div>
      </div>
    </div>
  );
}
