"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, X } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { t } from "@/lib/i18n";

interface Props {
  bookingId: string;
  language?: string;
}

/**
 * Inline accept/reject controls for the dashboard's pending-request queue.
 * Uses the same status endpoint as the bookings page, then refreshes the
 * server component so the row and the stat cards update together.
 */
export default function PendingBookingActions({ bookingId, language = "EN" }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [updating, setUpdating] = React.useState<"ACCEPTED" | "REJECTED" | null>(null);

  const update = async (status: "ACCEPTED" | "REJECTED") => {
    if (
      status === "REJECTED" &&
      !window.confirm(
        t(language, "Reject this booking request?", "यो बुकिङ अनुरोध अस्वीकार गर्ने?")
      )
    ) {
      return;
    }

    setUpdating(status);
    try {
      const res = await fetch(`/api/admin/bookings/${bookingId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error();
      toast({
        title:
          status === "ACCEPTED"
            ? t(language, "Booking accepted", "बुकिङ स्वीकार गरियो")
            : t(language, "Booking rejected", "बुकिङ अस्वीकार गरियो"),
        variant: "success",
      });
      router.refresh();
    } catch {
      toast({
        title: t(language, "Could not update booking", "बुकिङ अपडेट गर्न सकिएन"),
        variant: "destructive",
      });
    } finally {
      setUpdating(null);
    }
  };

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => update("ACCEPTED")}
        disabled={updating !== null}
        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-green-600 text-white text-xs font-medium hover:bg-green-700 disabled:opacity-50"
      >
        {updating === "ACCEPTED" ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <Check className="w-3.5 h-3.5" />
        )}
        {t(language, "Accept", "स्वीकार")}
      </button>
      <button
        type="button"
        onClick={() => update("REJECTED")}
        disabled={updating !== null}
        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#FECACA] text-[#DC2626] text-xs font-medium hover:bg-[#FEE2E2] disabled:opacity-50"
      >
        {updating === "REJECTED" ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <X className="w-3.5 h-3.5" />
        )}
        {t(language, "Reject", "अस्वीकार")}
      </button>
    </div>
  );
}
