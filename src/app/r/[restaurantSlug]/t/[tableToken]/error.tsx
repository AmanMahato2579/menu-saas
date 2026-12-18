"use client";

export default function CustomerMenuError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-screen bg-muted flex items-center justify-center p-5">
      <div className="max-w-sm w-full bg-card rounded-3xl shadow-xl p-7 text-center">
        <div className="text-4xl mb-3">⚠️</div>
        <h1 className="text-xl font-bold text-foreground">Something went wrong</h1>
        <p className="text-muted-foreground mt-2 text-sm">
          {error.message || "We couldn't load the menu. Please try again."}
        </p>
        {error.digest && (
          <p className="text-muted-foreground text-xs mt-2">Error ID: {error.digest}</p>
        )}
        <button
          onClick={reset}
          className="mt-4 w-full h-12 bg-primary text-primary-foreground hover:bg-primary/90 font-bold rounded-xl"
        >
          Try again
        </button>
      </div>
    </div>
  );
}
