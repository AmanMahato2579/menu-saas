"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { t, orderStatusLabel } from "@/lib/i18n";
import { formatCurrency } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";
import StatusChip from "@/components/admin/StatusChip";
import { downloadCsv, todayStamp } from "@/lib/csv";
import { Loader2, Phone, Users, Clock, StickyNote, Check, X, Trash2, CheckCheck, CalendarDays, Download } from "lucide-react";

interface BookingService {
  name: string;
  type: string;
}

interface Booking {
  id: string;
  contactName: string;
  contactPhone: string;
  note: string | null;
  bookingDate: string;
  startMinutes: number;
  durationMinutes: number;
  guests: number;
  status: string;
  createdAt: string;
  planId: string | null;
  planName: string | null;
  amount: string | null;
  service: BookingService;
}

type ViewMode = "date" | "awaiting-payment";

interface Props {
  initialDate: string;
  initialBookings: Booking[];
  language?: string;
  currency?: string;
  initialView?: ViewMode;
}

function timeLabel(minutes: number): string {
  const h = String(Math.floor(minutes / 60)).padStart(2, "0");
  const m = String(minutes % 60).padStart(2, "0");
  return `${h}:${m}`;
}

export default function BookingsClient({ initialDate, initialBookings, language = "EN", currency = "Rs.", initialView = "date" }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [date, setDate] = React.useState(initialDate);
  const [view, setView] = React.useState<ViewMode>(initialView);
  const [bookings, setBookings] = React.useState<Booking[]>(initialBookings);
  const [loading, setLoading] = React.useState(false);
  const [updatingId, setUpdatingId] = React.useState<string | null>(null);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);



  const selected = React.useMemo(
    () => bookings.find((b) => b.id === selectedId) ?? null,
    [bookings, selectedId]
  );

  // Refetch when the user changes date/view. Skip the initial mount because the
  // server already provided initialBookings (and calling router.refresh() here
  // caused a reload loop, especially with locale-dependent date rendering).
  const didMount = React.useRef(false);
  React.useEffect(() => {
    if (!didMount.current) {
      didMount.current = true;
      return;
    }
    let cancelled = false;
    setLoading(true);
    const url = view === "awaiting-payment"
      ? `/api/admin/bookings?status=awaiting-payment`
      : `/api/admin/bookings?date=${date}`;
    fetch(url)
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => {
        if (!cancelled) setBookings(data);
      })
      .catch(() => {})
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [date, view]);

  // Keep the URL shareable (so dashboard links / refresh land on the same view).
  // Skip initial mount to avoid an unnecessary replace/re-render loop.
  const didSyncUrl = React.useRef(false);
  React.useEffect(() => {
    if (!didSyncUrl.current) {
      didSyncUrl.current = true;
      return;
    }
    const params = new URLSearchParams();
    if (view === "awaiting-payment") params.set("view", "awaiting-payment");
    else params.set("date", date);
    const base = window.location.pathname.startsWith("/bookings-admin") ? "/bookings-admin/bookings" : "/admin/bookings";
    router.replace(`${base}?${params.toString()}`);
  }, [date, view, router]);

  const changeStatus = async (booking: Booking, status: "ACCEPTED" | "REJECTED" | "CANCELLED" | "COMPLETED") => {
    setUpdatingId(booking.id);
    try {
      const res = await fetch(`/api/admin/bookings/${booking.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        toast({ title: `Booking ${status.toLowerCase().replace("_", " ")}`, variant: "success" });
        setBookings((prev) => {
          // In "awaiting payment" view, paid/cancelled bookings no longer belong here.
          if (view === "awaiting-payment" && status !== "ACCEPTED") {
            return prev.filter((b) => b.id !== booking.id);
          }
          return prev.map((b) => (b.id === booking.id ? { ...b, status } : b));
        });
        router.refresh();
      } else {
        const err = await res.json();
        toast({ title: "Could not update booking", variant: "destructive", description: err.error });
      }
    } catch {
      toast({ title: "Something went wrong", variant: "destructive" });
    } finally {
      setUpdatingId(null);
    }
  };

  const statusBadge = (status: string) => (
    <StatusChip status={status} label={orderStatusLabel(status, language)} />
  );

  const formatRange = (b: Booking) =>
    `${timeLabel(b.startMinutes)}–${timeLabel(b.startMinutes + b.durationMinutes)}`;

  const formatCreated = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    // Fixed locale/timezone to avoid SSR/client hydration mismatches (which can
    // trigger reload loops in dev).
    return d.toLocaleString("en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Kathmandu",
    });
  };

  const totals = React.useMemo(() => {
    const upcoming = bookings.filter(
      (b) => (b.status === "PENDING" || b.status === "ACCEPTED") && b.createdAt
    ).length;
    const pendingUpcoming = bookings.filter((b) => b.status === "PENDING").length;
    return { pendingUpcoming, upcoming };
  }, [bookings]);

  const orderedBookings = React.useMemo(() => {
    const priority = (b: Booking) =>
      b.status === "PENDING" ? 0 : b.status === "ACCEPTED" ? 1 : 2;
    return [...bookings].sort((a, b) => {
      if (priority(a) !== priority(b)) return priority(a) - priority(b);
      return a.startMinutes - b.startMinutes;
    });
  }, [bookings]);

  const exportBookings = () => {
    const rows: (string | number | null | undefined)[][] = [
      ["Date", "Time / Plan", "Service", "Guest", "Phone", "Guests", "Status", "Amount", "Note", "Created at"],
    ];
    for (const b of bookings) {
      rows.push([
        b.bookingDate,
        b.planName ?? `${timeLabel(b.startMinutes)}–${timeLabel(b.startMinutes + b.durationMinutes)}`,
        b.service?.name ?? "",
        b.contactName,
        b.contactPhone,
        b.guests,
        b.status,
        b.amount ?? "",
        b.note ?? "",
        b.createdAt,
      ]);
    }
    downloadCsv(`bookings-${date || todayStamp()}.csv`, rows);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-card p-1">
          <button
            type="button"
            onClick={() => setView("date")}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${view === "date" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-muted/40"}`}
          >
            {t(language, "By date", "मिति अनुसार")}
          </button>
          <button
            type="button"
            onClick={() => setView("awaiting-payment")}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${view === "awaiting-payment" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-muted/40"}`}
          >
            {t(language, "Awaiting payment", "भुक्तानी पर्खिरहेको")}
          </button>
        </div>

        {view === "date" ? (
          <div className="flex items-center gap-2 bg-card rounded-xl border border-border px-3 py-2">
            <CalendarDays className="w-4 h-4 text-muted-foreground" />
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="text-sm text-foreground focus:outline-none"
            />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {t(language, "Accepted bookings across all dates that are not marked paid yet.", "सबै मितिका स्वीकृत बुकिङ जसको भुक्तानी अझै चिन्ह लगाइएको छैन।")}
          </p>
        )}

        <div className="text-sm text-muted-foreground">
          {view === "awaiting-payment" ? (
            <>
              <span className="font-semibold text-primary-text">{bookings.length}</span> {t(language, "awaiting payment", "भुक्तानी पर्खिरहेको")}
            </>
          ) : (
            <>
              <span className="font-semibold text-[#B45309]">{totals.pendingUpcoming}</span> {t(language, "awaiting decision", "निर्णय पर्खंदै")} ·{" "}
              <span className="font-semibold text-foreground">{totals.upcoming}</span> {t(language, "open", "खुला")}
            </>
          )}
        </div>
        <button
          onClick={exportBookings}
          disabled={bookings.length === 0}
          className="ml-auto flex items-center gap-2 px-3 py-2 rounded-lg border border-border bg-card text-sm font-medium text-foreground hover:bg-muted/40 disabled:opacity-50"
        >
          <Download className="w-4 h-4" />
          {t(language, "Export CSV", "CSV निर्यात")}
        </button>
      </div>

      {loading && bookings.length === 0 ? (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
      ) : bookings.length === 0 ? (
        <div className="bg-card rounded-2xl border border-dashed border-border p-10 text-center">
          <CalendarDays className="mx-auto h-8 w-8 text-primary-text" aria-hidden="true" />
          <p className="mt-3 text-base font-semibold text-foreground">
            {view === "awaiting-payment"
              ? t(language, "No bookings awaiting payment", "भुक्तानी पर्खिरहेको कुनै बुकिङ छैन")
              : t(language, "No bookings on this date", "यस मितिको कुनै बुकिङ छैन")}
          </p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            {view === "awaiting-payment"
              ? t(language, "Accepted bookings that still need to be marked paid will show up here, from any date.", "कुनै पनि मितिका स्वीकृत तर भुक्तानी नचिन्हिएका बुकिङ यहाँ देखिनेछन्।")
              : t(language, "Pick another date, or share your booking page so guests can request a slot.", "अर्को मिति छान्नुहोस्, वा ग्राहकहरूले स्लट अनुरोध गर्न बुकिङ पृष्ठ सेयर गर्नुहोस्।")}
          </p>
        </div>
      ) : (
        <div className="grid gap-3">
          {orderedBookings.map((b) => (
            <div
              key={b.id}
              role="button"
              tabIndex={0}
              onClick={() => setSelectedId(b.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setSelectedId(b.id);
                }
              }}
              className="w-full text-left bg-card rounded-2xl border border-border p-5 space-y-3 hover:border-primary/20 hover:shadow-sm transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-orange-200"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-foreground">{b.contactName || t(language, "Guest", "पाहुना")}</p>
                    {statusBadge(b.status)}
                    <span
                      className="step-pill"
                      data-state={b.status === "PENDING" ? "current" : b.status === "ACCEPTED" ? "todo" : "done"}
                    >
                      {b.status === "PENDING"
                        ? t(language, "Needs action", "कार्य आवश्यक")
                        : b.status === "ACCEPTED"
                          ? t(language, "Waiting", "पर्खिरहेको")
                          : t(language, "Done", "सम्पन्न")}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground mt-0.5">
                    {b.bookingDate} · {formatRange(b)}
                    {b.planName ? <span className="text-muted-foreground"> · {b.planName}</span> : null}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t(language, "Requested", "अनुरोध गरिएको")} {formatCreated(b.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap" onClick={(e) => e.stopPropagation()}>
                  {b.status === "PENDING" && (
                    <>
                      <button
                        onClick={() => changeStatus(b, "ACCEPTED")}
                        disabled={updatingId === b.id}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#166534] hover:bg-[#14532d] text-white text-xs font-medium"
                      >
                        {updatingId === b.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                        {t(language, "Accept", "स्वीकार गर्नुहोस्")}
                      </button>
                      <button
                        onClick={() => changeStatus(b, "REJECTED")}
                        disabled={updatingId === b.id}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FEE2E2] text-[#DC2626] hover:bg-[#FECACA] text-xs font-medium"
                      >
                        {updatingId === b.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <X className="w-3.5 h-3.5" />}
                        {t(language, "Reject", "अस्वीकार गर्नुहोस्")}
                      </button>
                    </>
                  )}
                  {b.status === "ACCEPTED" && (
                    <button
                      onClick={() => changeStatus(b, "COMPLETED")}
                      disabled={updatingId === b.id}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/10 text-primary-text hover:bg-blue-200 text-xs font-medium"
                    >
                      {updatingId === b.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCheck className="w-3.5 h-3.5" />}
                      {t(language, "Mark paid", "भुक्तानी भयो")}
                    </button>
                  )}
                  {(b.status === "PENDING" || b.status === "ACCEPTED") && (
                    <button
                      onClick={() => changeStatus(b, "CANCELLED")}
                      disabled={updatingId === b.id}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-muted-foreground hover:text-[#DC2626] hover:border-[#FECACA] text-xs font-medium"
                    >
                      {updatingId === b.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                      {t(language, "Cancel", "रद्द गर्नुहोस्")}
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-primary/70" /> {b.service.name}
                </span>
                <span className="flex items-center gap-1.5"><Users className="w-4 h-4 text-muted-foreground" /> {b.guests} {t(language, "guests", "जना")}</span>
                <span className="flex items-center gap-1.5"><Phone className="w-4 h-4 text-muted-foreground" /> {b.contactPhone}</span>
                <span className="flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-muted-foreground" /> {formatRange(b)}
                </span>
                {b.amount != null && (
                  <span className="font-semibold text-foreground">{formatCurrency(Number(b.amount), currency)}</span>
                )}
              </div>
              {b.note && (
                <p className="flex items-start gap-1.5 text-sm text-muted-foreground bg-muted/40 rounded-lg px-3 py-2">
                  <StickyNote className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" /> <span className="line-clamp-2">{b.note}</span>
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4"
          onClick={() => setSelectedId(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full sm:max-w-lg bg-card rounded-t-2xl sm:rounded-2xl border border-border shadow-xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 p-5 border-b border-border">
              <div className="min-w-0">
                <p className="text-xs font-medium text-primary-text uppercase tracking-wide">
                  {t(language, "Booking request", "बुकिङ अनुरोध")}
                </p>
                <h2 className="text-xl font-bold text-foreground mt-1 truncate">
                  {selected.contactName || t(language, "Guest", "पाहुना")}
                </h2>
                <div className="mt-2">{statusBadge(selected.status)}</div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="w-9 h-9 rounded-lg border border-border flex items-center justify-center text-muted-foreground hover:bg-muted/40 shrink-0"
                aria-label={t(language, "Close", "बन्द गर्नुहोस्")}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl bg-muted/40 p-3">
                  <p className="text-xs text-muted-foreground">{t(language, "Service", "सेवा")}</p>
                  <p className="text-sm font-medium text-foreground mt-1">{selected.service.name}</p>
                </div>
                <div className="rounded-xl bg-muted/40 p-3">
                  <p className="text-xs text-muted-foreground">{t(language, "Date", "मिति")}</p>
                  <p className="text-sm font-medium text-foreground mt-1">{selected.bookingDate}</p>
                </div>
                <div className="rounded-xl bg-muted/40 p-3">
                  <p className="text-xs text-muted-foreground">{t(language, "Time", "समय")}</p>
                  <p className="text-sm font-medium text-foreground mt-1">{formatRange(selected)}</p>
                </div>
                <div className="rounded-xl bg-muted/40 p-3">
                  <p className="text-xs text-muted-foreground">{t(language, "Plan / duration", "योजना / अवधि")}</p>
                  <p className="text-sm font-medium text-foreground mt-1">
                    {selected.planName ?? `${Math.round(selected.durationMinutes / 60)}h`}
                  </p>
                </div>
                <div className="rounded-xl bg-muted/40 p-3">
                  <p className="text-xs text-muted-foreground">{t(language, "Guests", "पाहुना")}</p>
                  <p className="text-sm font-medium text-foreground mt-1">{selected.guests}</p>
                </div>
                <div className="rounded-xl bg-muted/40 p-3">
                  <p className="text-xs text-muted-foreground">{t(language, "Amount", "रकम")}</p>
                  <p className="text-sm font-medium text-foreground mt-1">
                    {selected.amount != null ? `${currency} ${Number(selected.amount).toFixed(2)}` : "—"}
                  </p>
                </div>
                <div className="rounded-xl bg-muted/40 p-3">
                  <p className="text-xs text-muted-foreground">{t(language, "Phone", "फोन")}</p>
                  <p className="text-sm font-medium text-foreground mt-1">{selected.contactPhone}</p>
                </div>
                <div className="rounded-xl bg-muted/40 p-3">
                  <p className="text-xs text-muted-foreground">{t(language, "Requested at", "अनुरोध समय")}</p>
                  <p className="text-sm font-medium text-foreground mt-1">{formatCreated(selected.createdAt)}</p>
                </div>
              </div>

              <div className="rounded-xl bg-muted/40 p-3">
                <p className="text-xs text-muted-foreground">{t(language, "Note", "नोट")}</p>
                <p className="text-sm text-foreground mt-1 whitespace-pre-wrap">
                  {selected.note?.trim() ? selected.note : t(language, "No note provided.", "कुनै नोट छैन।")}
                </p>
              </div>
            </div>

            <div className="p-5 border-t border-border flex flex-wrap gap-2 justify-end">
              {selected.status === "PENDING" && (
                <>
                  <button
                    onClick={() => changeStatus(selected, "ACCEPTED")}
                    disabled={updatingId === selected.id}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#166534] hover:bg-[#14532d] text-white text-sm font-medium disabled:opacity-60"
                  >
                    {updatingId === selected.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                    {t(language, "Accept", "स्वीकार गर्नुहोस्")}
                  </button>
                  <button
                    onClick={() => changeStatus(selected, "REJECTED")}
                    disabled={updatingId === selected.id}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FEE2E2] text-[#DC2626] hover:bg-[#FECACA] text-sm font-medium disabled:opacity-60"
                  >
                    {updatingId === selected.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
                    {t(language, "Reject", "अस्वीकार गर्नुहोस्")}
                  </button>
                </>
              )}
              {selected.status === "ACCEPTED" && (
                <button
                  onClick={() => changeStatus(selected, "COMPLETED")}
                  disabled={updatingId === selected.id}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary/10 text-foreground hover:bg-blue-200 text-sm font-medium disabled:opacity-60"
                >
                  {updatingId === selected.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCheck className="w-4 h-4" />}
                  {t(language, "Mark paid", "भुक्तानी भयो")}
                </button>
              )}
              {(selected.status === "PENDING" || selected.status === "ACCEPTED") && (
                <button
                  onClick={() => changeStatus(selected, "CANCELLED")}
                  disabled={updatingId === selected.id}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-border text-muted-foreground hover:text-[#DC2626] hover:border-[#FECACA] text-sm font-medium disabled:opacity-60"
                >
                  {updatingId === selected.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                  {t(language, "Cancel", "रद्द गर्नुहोस्")}
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="px-4 py-2 rounded-lg border border-border text-foreground hover:bg-muted/40 text-sm font-medium"
              >
                {t(language, "Close", "बन्द गर्नुहोस्")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}