"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

interface Props {
  /** Where to go when there is no page to return to (e.g. the link was opened directly). */
  fallbackHref?: string;
  label?: string;
  className?: string;
}

/**
 * Browser-style back button: returns to the page the user came from (overview,
 * restaurant list, …) instead of always jumping to a fixed route.
 */
export default function BackButton({ fallbackHref = "/super-admin", label = "Back", className = "" }: Props) {
  const router = useRouter();

  const goBack = () => {
    if (window.history.length > 1) {
      router.back();
    } else {
      router.push(fallbackHref);
    }
  };

  return (
    <button
      type="button"
      onClick={goBack}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/20 text-sm text-gray-200 hover:bg-white/10 hover:text-white transition-colors shrink-0 ${className}`}
    >
      <ArrowLeft className="w-4 h-4" />
      {label}
    </button>
  );
}
