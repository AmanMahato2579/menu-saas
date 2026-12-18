import { cn } from "@/lib/utils";

/** Calm, meaning-carrying status colors used across admin lists. */
const TONES: Record<string, string> = {
  PENDING: "status-pending",
  NEW: "status-new",
  RECEIVED: "status-new",
  ACCEPTED: "status-accepted",
  PREPARING: "status-preparing",
  READY: "status-ready",
  SERVED: "status-served",
  COMPLETED: "status-completed",
  REJECTED: "status-rejected",
  CANCELLED: "status-cancelled",
  HIDDEN: "status-completed",
};

export default function StatusChip({
  status,
  label,
  className,
}: {
  status: string;
  label: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold leading-5",
        TONES[status] ?? "status-completed",
        className
      )}
    >
      {label}
    </span>
  );
}
