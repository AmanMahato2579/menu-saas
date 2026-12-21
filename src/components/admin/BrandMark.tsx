import { cn } from "@/lib/utils";
import { BRAND } from "@/lib/brand-config";

/**
 * Qveyra brand mark (temporary raster logo) + wordmark.
 * Built as a single component so swapping to the final SVG is one change.
 * TODO(brand): replace /brand/Qveyra-icon.png with final SVG mark when ready.
 */
export function BrandMark({
  className,
  showWordmark = true,
  wordmarkClassName,
  iconClassName,
  subtitle,
}: {
  className?: string;
  showWordmark?: boolean;
  wordmarkClassName?: string;
  iconClassName?: string;
  subtitle?: string;
}) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <img
        src="/brand/Qveyra-icon.png"
        alt={`${BRAND.name} logo`}
        width={36}
        height={36}
        className={cn("h-9 w-9 rounded-xl shrink-0", iconClassName)}
        loading="eager"
        decoding="async"
      />
      {showWordmark && (
        <div className="min-w-0">
          <div className={cn("font-heading text-base font-semibold leading-tight tracking-tight", wordmarkClassName)}>
            {BRAND.wordmark}
          </div>
          {subtitle ? (
            <div className="text-xs leading-tight opacity-70 truncate">{subtitle}</div>
          ) : null}
        </div>
      )}
    </div>
  );
}
