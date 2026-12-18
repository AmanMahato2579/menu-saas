import { BedDouble, Waves, Users, Mountain, Package } from "lucide-react";
import { cn } from "@/lib/utils";

interface ServiceThumbProps {
  name: string;
  type: string;
  imageUrl?: string | null;
  /** `sm` for list rows, `wide` for the short detail-page banner. */
  size?: "sm" | "wide";
  className?: string;
}

function TypeIcon({ type, className }: { type: string; className?: string }) {
  const props = { className, "aria-hidden": true } as const;
  switch (type) {
    case "ROOM":
      return <BedDouble {...props} />;
    case "POOL":
      return <Waves {...props} />;
    case "TABLE_GAME":
      return <Users {...props} />;
    case "ADVENTURE":
      return <Mountain {...props} />;
    default:
      return <Package {...props} />;
  }
}

/**
 * Small, business-first service visual. Uses the uploaded image when present,
 * otherwise a type-based icon on a soft violet/lavender surface — never a
 * broken image or an image-heavy admin card.
 */
export default function ServiceThumb({ name, type, imageUrl, size = "sm", className }: ServiceThumbProps) {
  const wide = size === "wide";

  return (
    <div
      className={cn(
        "service-thumb relative flex shrink-0 items-center justify-center overflow-hidden",
        wide ? "h-32 w-full rounded-2xl sm:h-40" : "h-12 w-12 rounded-xl",
        className
      )}
    >
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt={`${name} photo`} className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <>
          <TypeIcon type={type} className={wide ? "h-11 w-11 opacity-80" : "h-5 w-5"} />
          {wide && (
            <span className="absolute bottom-2 right-2 rounded-full bg-card/80 px-2 py-0.5 text-[10px] font-medium text-muted-foreground backdrop-blur-sm">
              No photo yet
            </span>
          )}
        </>
      )}
    </div>
  );
}
