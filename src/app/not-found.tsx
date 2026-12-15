import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center p-5 bg-muted/40">
      <div className="max-w-sm w-full bg-card rounded-3xl shadow-xl p-7 text-center">
        <div className="text-4xl mb-3">🔍</div>
        <h1 className="text-xl font-bold text-foreground">Page not found</h1>
        <p className="text-muted-foreground mt-2 text-sm">
          The page you are looking for does not exist or has been moved.
        </p>
        <Link
          href="/"
          className="mt-4 inline-flex w-full h-12 items-center justify-center rounded-xl bg-primary text-primary-foreground hover:bg-[#5B21B6] font-bold"
        >
          Back to home
        </Link>
      </div>
    </div>
  );
}