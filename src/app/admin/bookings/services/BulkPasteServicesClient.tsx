"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ClipboardPaste, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { BOOKING_SERVICES_IMPORT_TEMPLATE, parseBookingServicesText } from "@/lib/booking-services-import";

export default function BulkPasteServicesClient({
  backHref,
  successHref,
}: {
  backHref: string;
  successHref: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [source, setSource] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const importServices = async () => {
    const parsed = parseBookingServicesText(source);
    if (parsed.errors.length > 0) {
      toast({
        title: "Fix pasted service text",
        description: parsed.errors.slice(0, 3).join(" "),
        variant: "destructive",
      });
      return;
    }
    if (parsed.services.length === 0) return;

    setSaving(true);
    try {
      const response = await fetch("/api/admin/booking-services/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ services: parsed.services, updateExisting: true }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast({
          title: "Bookable services import failed",
          description: typeof body.error === "string" ? body.error : "Invalid data",
          variant: "destructive",
        });
        return;
      }
      toast({
        title: "Bookable services saved",
        description: `${body.created ?? 0} added, ${body.updated ?? 0} updated, ${body.skipped ?? 0} skipped.`,
        variant: "success",
      });
      router.push(successHref);
      router.refresh();
    } catch {
      toast({ title: "Bookable services import failed", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link href={backHref} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back to services
      </Link>
      <div>
        <h1 className="text-2xl font-bold text-foreground">Bulk paste services</h1>
        <p className="mt-1 text-sm text-muted-foreground">Copy the format, fill in multiple services, paste them below, and import.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ClipboardPaste className="h-4 w-4" /> Service format
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <pre className="max-h-72 overflow-auto rounded-xl border border-border bg-muted/60 p-4 font-mono text-xs leading-6 whitespace-pre-wrap select-all">
            {BOOKING_SERVICES_IMPORT_TEMPLATE}
          </pre>
          <Button type="button" variant="outline" onClick={() => setSource(BOOKING_SERVICES_IMPORT_TEMPLATE)}>
            Insert example
          </Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Paste your services</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Textarea
            value={source}
            onChange={(event) => setSource(event.target.value)}
            placeholder={BOOKING_SERVICES_IMPORT_TEMPLATE}
            rows={16}
            className="font-mono text-xs leading-6"
            aria-label="Paste structured bookable services text"
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={importServices} disabled={saving || !source.trim()}>
              {saving ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <ClipboardPaste className="mr-1.5 h-4 w-4" />}
              Import services
            </Button>
            <Link href={backHref}><Button type="button" variant="outline">Cancel</Button></Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
