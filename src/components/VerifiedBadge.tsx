import { BadgeCheck } from "lucide-react";
import { cn } from "@/lib/utils";

interface VerifiedBadgeProps {
  size?: "sm" | "md" | "lg";
  className?: string;
  title?: string;
}

const sizeMap = {
  sm: "h-3.5 w-3.5",
  md: "h-4 w-4",
  lg: "h-5 w-5",
};

/**
 * Mijedu Verified badge — purple/pink gradient check icon.
 * Render next to verified Tribe, Hub, or Brand display names.
 */
const VerifiedBadge = ({ size = "sm", className, title = "Mijedu Verified" }: VerifiedBadgeProps) => {
  return (
    <span
      title={title}
      aria-label={title}
      className={cn(
        "inline-flex items-center justify-center align-middle text-transparent bg-clip-text",
        className,
      )}
    >
      <BadgeCheck
        className={cn(sizeMap[size], "fill-[url(#mijedu-verified-grad)] stroke-white")}
        strokeWidth={2}
      />
      {/* SVG gradient defs (rendered once is enough; safe to repeat) */}
      <svg width="0" height="0" className="absolute">
        <defs>
          <linearGradient id="mijedu-verified-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#a855f7" />
            <stop offset="100%" stopColor="#ec4899" />
          </linearGradient>
        </defs>
      </svg>
    </span>
  );
};

export default VerifiedBadge;
