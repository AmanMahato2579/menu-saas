"use client";

import { useEffect } from "react";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Never render the raw exception to the browser; it may contain database,
    // tenant or infrastructure details. The digest links the report to the
    // server-side log entry emitted by instrumentation.ts.
    console.error("Application error", { digest: error.digest });
  }, [error]);

  return (
    <div className="min-h-screen flex items-center justify-center p-5 bg-muted/40">
      <div className="max-w-sm w-full bg-card rounded-3xl shadow-xl p-7 text-center">
        <div className="text-4xl mb-3">⚠️</div>
        <h1 className="text-xl font-bold text-foreground">Something went wrong</h1>
        <p className="text-muted-foreground mt-2 text-sm">
          We could not complete that request. Please try again.
        </p>
        {error.digest && (
          <p className="text-muted-foreground text-xs mt-2">Reference: {error.digest}</p>
        )}
        <button
          onClick={reset}
          className="mt-4 w-full h-12 bg-primary text-primary-foreground hover:bg-[#5B21B6] font-bold rounded-xl"
        >
          Try again
        </button>
      </div>
    </div>
  );
}
