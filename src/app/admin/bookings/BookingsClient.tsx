"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { t, orderStatusLabel } from "@/lib/i18n";
import { useToast } from "@/components/ui/toast";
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

interface Props {
  initialDate: string;
  initialBookings: Booking[];
  language?: string;
  currency?: string;
}

function timeLabel(minutes: number): string {
  const h = String(Math.floor(minutes / 60)).padStart(2, "0");
  const m = String(minutes % 60).padStart(2, "0");
  return `${h}:${m}`;
}

export default function BookingsClient({ initialDate, initialBookings, language = "EN", currency = "Rs." }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [date, setDate] = React.useState(initialDate);
  const [bookings, setBookings] = React.useState<Booking[]>(initialBookings);
  const [loading, setLoading] = React.useState(false);
  const [updatingId, setUpdatingId] = React.useState<string | null>(null);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  const selected = React.useMemo(
    () => bookings.find((b) => b.id === selectedId) ?? null,
    [bookings, selectedId]
  );

  React.useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      setLoading(true);
      fetch(`/api/admin/bookings?date=${date}`)
        .then((res) => (res.ok ? res.json() : Promise.reject()))
        .then((data) => {
          if (!cancelled) {
            setBookings(data);
            router.refresh();
          }
        })
        .catch(() => {})
        .finally(() => !cancelled && setLoading(false));
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [date, router]);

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
        setBookings((prev) => prev.map((b) => (b.id === booking.id ? { ...b, status } : b)));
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

  const statusBadge = (status: string) => {
    const map: Record<string, string> = {
      PENDING: "bg-amber-100 text-amber-700",
      ACCEPTED: "bg-green-100 text-green-700",
      REJECTED: "bg-red-100 text-red-700",
      COMPLETED: "bg-blue-100 text-blue-700",
      CANCELLED: "bg-gray-200 text-gray-600",
    };
    return (
      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${map[status] ?? "bg-gray-100 text-gray-600"}`}>
        {orderStatusLabel(status, language)}
      </span>
    );
  };

  const formatRange = (b: Booking) =>
    `${timeLabel(b.startMinutes)}–${timeLabel(b.startMinutes + b.durationMinutes)}`;

  const formatCreated = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  };

  const totals = React.useMemo(() => {
    const upcoming = bookings.filter(
      (b) => (b.status === "PENDING" || b.status === "ACCEPTED") && b.createdAt
    ).length;
    const pendingUpcoming = bookings.filter((b) => b.status === "PENDING").length;
    return { pendingUpcoming, upcoming };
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
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2 bg-white rounded-xl border border-gray-200 px-3 py-2">
          <CalendarDays className="w-4 h-4 text-gray-400" />
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="text-sm text-gray-700 focus:outline-none"
          />
        </div>
        <div className="text-sm text-gray-500">
          <span className="font-semibold text-amber-600">{totals.pendingUpcoming}</span> {t(language, "awaiting decision", "निर्णय पर्खंदै")} ·{" "}
          <span className="font-semibold text-gray-700">{totals.upcoming}</span> {t(language, "open", "खुला")}
        </div>
        <button
          onClick={exportBookings}
          disabled={bookings.length === 0}
          className="ml-auto flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-300 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          <Download className="w-4 h-4" />
          {t(language, "Export CSV", "CSV निर्यात")}
        </button>
      </div>

      {loading && bookings.length === 0 ? (
        <div className="flex items-center justify-center py-16 text-gray-400">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
      ) : bookings.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center text-sm text-gray-500">
          {t(language, "No bookings on this date", "यस मितिको कुनै बुकिङ छैन")}
        </div>
      ) : (
        <div className="grid gap-3">
          {bookings.map((b) => (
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
              className="w-full text-left bg-white rounded-2xl border border-gray-200 p-5 space-y-3 hover:border-orange-200 hover:shadow-sm transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-orange-200"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-gray-900">{b.contactName || t(language, "Guest", "पाहुना")}</p>
                    {statusBadge(b.status)}
                  </div>
                  <p className="text-sm text-gray-500 mt-0.5">
                    {b.bookingDate} · {formatRange(b)}
                    {b.planName ? <span className="text-gray-400"> · {b.planName}</span> : null}
                  </p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {t(language, "Requested", "अनुरोध गरिएको")} {formatCreated(b.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap" onClick={(e) => e.stopPropagation()}>
                  {b.status === "PENDING" && (
                    <>
                      <button
                        onClick={() => changeStatus(b, "ACCEPTED")}
                        disabled={updatingId === b.id}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-500 hover:bg-green-600 text-white text-xs font-medium"
                      >
                        {updatingId === b.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                        {t(language, "Accept", "स्वीकार गर्नुहोस्")}
                      </button>
                      <button
                        onClick={() => changeStatus(b, "REJECTED")}
                        disabled={updatingId === b.id}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-100 text-red-600 hover:bg-red-200 text-xs font-medium"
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
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-100 text-blue-600 hover:bg-blue-200 text-xs font-medium"
                    >
                      {updatingId === b.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCheck className="w-3.5 h-3.5" />}
                      {t(language, "Mark paid", "भुक्तानी भयो")}
                    </button>
                  )}
                  {(b.status === "PENDING" || b.status === "ACCEPTED") && (
                    <button
                      onClick={() => changeStatus(b, "CANCELLED")}
                      disabled={updatingId === b.id}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-gray-500 hover:text-red-600 hover:border-red-200 text-xs font-medium"
                    >
                      {updatingId === b.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                      {t(language, "Cancel", "रद्द गर्नुहोस्")}
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-gray-600">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-orange-500/70" /> {b.service.name}
                </span>
                <span className="flex items-center gap-1.5"><Users className="w-4 h-4 text-gray-400" /> {b.guests} {t(language, "guests", "जना")}</span>
                <span className="flex items-center gap-1.5"><Phone className="w-4 h-4 text-gray-400" /> {b.contactPhone}</span>
                <span className="flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-gray-400" /> {formatRange(b)}
                </span>
                {b.amount != null && (
                  <span className="font-medium text-gray-800">{currency} {Number(b.amount).toFixed(2)}</span>
                )}
              </div>
              {b.note && (
                <p className="flex items-start gap-1.5 text-sm text-gray-500 bg-gray-50 rounded-lg px-3 py-2">
                  <StickyNote className="w-4 h-4 text-gray-400 mt-0.5 shrink-0" /> <span className="line-clamp-2">{b.note}</span>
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
            className="w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-2xl border border-gray-200 shadow-xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 p-5 border-b border-gray-100">
              <div className="min-w-0">
                <p className="text-xs font-medium text-orange-600 uppercase tracking-wide">
                  {t(language, "Booking request", "बुकिङ अनुरोध")}
                </p>
                <h2 className="text-xl font-bold text-gray-900 mt-1 truncate">
                  {selected.contactName || t(language, "Guest", "पाहुना")}
                </h2>
                <div className="mt-2">{statusBadge(selected.status)}</div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="w-9 h-9 rounded-lg border border-gray-200 flex items-center justify-center text-gray-500 hover:bg-gray-50 shrink-0"
                aria-label={t(language, "Close", "बन्द गर्नुहोस्")}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl bg-gray-50 p-3">
                  <p className="text-xs text-gray-500">{t(language, "Service", "सेवा")}</p>
                  <p className="text-sm font-medium text-gray-900 mt-1">{selected.service.name}</p>
                </div>
                <div className="rounded-xl bg-gray-50 p-3">
                  <p className="text-xs text-gray-500">{t(language, "Date", "मिति")}</p>
                  <p className="text-sm font-medium text-gray-900 mt-1">{selected.bookingDate}</p>
                </div>
                <div className="rounded-xl bg-gray-50 p-3">
                  <p className="text-xs text-gray-500">{t(language, "Time", "समय")}</p>
                  <p className="text-sm font-medium text-gray-900 mt-1">{formatRange(selected)}</p>
                </div>
                <div className="rounded-xl bg-gray-50 p-3">
                  <p className="text-xs text-gray-500">{t(language, "Plan / duration", "योजना / अवधि")}</p>
                  <p className="text-sm font-medium text-gray-900 mt-1">
                    {selected.planName ?? `${Math.round(selected.durationMinutes / 60)}h`}
                  </p>
                </div>
                <div className="rounded-xl bg-gray-50 p-3">
                  <p className="text-xs text-gray-500">{t(language, "Guests", "पाहुना")}</p>
                  <p className="text-sm font-medium text-gray-900 mt-1">{selected.guests}</p>
                </div>
                <div className="rounded-xl bg-gray-50 p-3">
                  <p className="text-xs text-gray-500">{t(language, "Amount", "रकम")}</p>
                  <p className="text-sm font-medium text-gray-900 mt-1">
                    {selected.amount != null ? `${currency} ${Number(selected.amount).toFixed(2)}` : "—"}
                  </p>
                </div>
                <div className="rounded-xl bg-gray-50 p-3">
                  <p className="text-xs text-gray-500">{t(language, "Phone", "फोन")}</p>
                  <p className="text-sm font-medium text-gray-900 mt-1">{selected.contactPhone}</p>
                </div>
                <div className="rounded-xl bg-gray-50 p-3">
                  <p className="text-xs text-gray-500">{t(language, "Requested at", "अनुरोध समय")}</p>
                  <p className="text-sm font-medium text-gray-900 mt-1">{formatCreated(selected.createdAt)}</p>
                </div>
              </div>

              <div className="rounded-xl bg-gray-50 p-3">
                <p className="text-xs text-gray-500">{t(language, "Note", "नोट")}</p>
                <p className="text-sm text-gray-800 mt-1 whitespace-pre-wrap">
                  {selected.note?.trim() ? selected.note : t(language, "No note provided.", "कुनै नोट छैन।")}
                </p>
              </div>
            </div>

            <div className="p-5 border-t border-gray-100 flex flex-wrap gap-2 justify-end">
              {selected.status === "PENDING" && (
                <>
                  <button
                    onClick={() => changeStatus(selected, "ACCEPTED")}
                    disabled={updatingId === selected.id}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-green-500 hover:bg-green-600 text-white text-sm font-medium disabled:opacity-60"
                  >
                    {updatingId === selected.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                    {t(language, "Accept", "स्वीकार गर्नुहोस्")}
                  </button>
                  <button
                    onClick={() => changeStatus(selected, "REJECTED")}
                    disabled={updatingId === selected.id}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-100 text-red-600 hover:bg-red-200 text-sm font-medium disabled:opacity-60"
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
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-100 text-blue-700 hover:bg-blue-200 text-sm font-medium disabled:opacity-60"
                >
                  {updatingId === selected.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCheck className="w-4 h-4" />}
                  {t(language, "Mark paid", "भुक्तानी भयो")}
                </button>
              )}
              {(selected.status === "PENDING" || selected.status === "ACCEPTED") && (
                <button
                  onClick={() => changeStatus(selected, "CANCELLED")}
                  disabled={updatingId === selected.id}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-gray-200 text-gray-600 hover:text-red-600 hover:border-red-200 text-sm font-medium disabled:opacity-60"
                >
                  {updatingId === selected.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                  {t(language, "Cancel", "रद्द गर्नुहोस्")}
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="px-4 py-2 rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 text-sm font-medium"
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