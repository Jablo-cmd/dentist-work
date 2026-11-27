import { cn } from '@/lib/utils';

export interface Slice {
  label: string;
  value: number;
  /** CSS colour, e.g. hsl(var(--success)). */
  color: string;
}

/**
 * Donut chart in plain SVG (no chart library). `summary` is the accessible description; the visible legend lists
 * every figure so the chart is never the only way to read the data.
 */
export function DonutChart({
  slices,
  centre,
  summary,
}: {
  slices: Slice[];
  centre: { value: string; label: string };
  summary: string;
}) {
  const total = slices.reduce((a, s) => a + s.value, 0);
  const R = 52;
  const C = 2 * Math.PI * R;
  let offset = 0;
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
      <div className="relative h-40 w-40 shrink-0">
        <svg
          viewBox="0 0 140 140"
          role="img"
          aria-label={summary}
          className="h-full w-full -rotate-90"
        >
          <circle cx="70" cy="70" r={R} fill="none" stroke="hsl(var(--muted))" strokeWidth="16" />
          {total > 0 &&
            slices
              .filter((s) => s.value > 0)
              .map((s) => {
                const len = (s.value / total) * C;
                const el = (
                  <circle
                    key={s.label}
                    cx="70"
                    cy="70"
                    r={R}
                    fill="none"
                    stroke={s.color}
                    strokeWidth="16"
                    strokeDasharray={`${Math.max(len - 2, 0.5)} ${C - Math.max(len - 2, 0.5)}`}
                    strokeDashoffset={-offset}
                    strokeLinecap="butt"
                  />
                );
                offset += len;
                return el;
              })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-3xl font-semibold tabular-nums tracking-tight">
            {centre.value}
          </span>
          <span className="text-xs text-muted-foreground">{centre.label}</span>
        </div>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-2 text-sm">
        {slices.map((s) => (
          <li key={s.label} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <span
                aria-hidden
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: s.color }}
              />
              {s.label}
            </span>
            <span className="font-medium tabular-nums">{s.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** One labelled horizontal bar; width is value / max. */
export function BarRow({
  label,
  value,
  display,
  max,
  className,
}: {
  label: string;
  value: number;
  display: string;
  max: number;
  className?: string;
}) {
  const pct = max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0;
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium tabular-nums">{display}</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div
          className={cn('h-full rounded-full', className ?? 'bg-brand')}
          style={{ width: value > 0 ? `${pct}%` : '0%' }}
        />
      </div>
    </div>
  );
}
