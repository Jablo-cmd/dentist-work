import { cn } from '@/lib/utils';

/** Brand illustration: a friendly tooth with sparkles. Decorative (aria-hidden), uses brand tokens only. */
export function ToothIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" aria-hidden className={cn('h-28 w-28', className)} fill="none">
      <circle cx="60" cy="60" r="54" fill="hsl(var(--accent))" />
      <circle cx="60" cy="60" r="54" stroke="hsl(var(--brand))" strokeOpacity="0.25" />
      <path
        d="M38 44c0-8 6-13 14-13 4 0 6 1.5 8 1.5S64 31 68 31c8 0 14 5 14 13 0 6-2 10-3 16-1.4 8-2 22-6.5 22-4 0-4-13-8.5-13s-4.500 13-8.500 13C47.500 82 47 68 45 60c-1-6-7-10-7-16Z"
        fill="#fff"
        stroke="hsl(var(--forest))"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M48 42c2-2.500 5-3 8-2"
        stroke="hsl(var(--brand))"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <g fill="hsl(var(--brand))">
        <path d="M94 28l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" />
        <path d="M24 78l1.500 3.500 3.500 1.500-3.500 1.500L24 88l-1.500-3.500L19 83l3.500-1.500z" />
      </g>
      <circle cx="90" cy="88" r="3" fill="hsl(var(--brand))" fillOpacity="0.5" />
    </svg>
  );
}
