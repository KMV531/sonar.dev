import { cn } from "@/lib/utils";

/** Le point et ses ondes, puis le nom. Même dessin que src/app/icon.svg. */
export function SonarLogo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 text-foreground", className)}>
      <svg width="28" height="28" viewBox="0 0 30 30" aria-hidden="true" className="text-primary">
        <circle cx="15" cy="15" r="3" fill="currentColor" />
        <path
          d="M9 21a8.5 8.5 0 0 1 0-12M21 9a8.5 8.5 0 0 1 0 12M5.5 24.5a13.5 13.5 0 0 1 0-19M24.5 5.5a13.5 13.5 0 0 1 0 19"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
      <span className="font-heading text-xl leading-none font-bold tracking-[-0.02em]">sonar</span>
    </span>
  );
}
