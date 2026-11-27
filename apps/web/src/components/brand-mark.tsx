import { cn } from '@/lib/utils';

/** Original monogram: a rounded square with a stylised "N" stroke. Decorative (aria-hidden). */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn('h-9 w-9 shrink-0', className)} fill="none">
      <defs>
        <linearGradient
          id="nexus-mark"
          x1="0"
          y1="0"
          x2="32"
          y2="32"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="hsl(153 63% 37%)" />
          <stop offset="1" stopColor="hsl(207 76% 40%)" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill="url(#nexus-mark)" />
      <path
        d="M10 23V9l12 14V9"
        stroke="#fff"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
