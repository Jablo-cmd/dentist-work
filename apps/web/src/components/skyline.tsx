import { cn } from '@/lib/utils';

/** Small deterministic PRNG so the artwork is identical on server and client (no hydration mismatch). */
function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Building {
  x: number;
  w: number;
  h: number;
}

function layer(
  width: number,
  minH: number,
  maxH: number,
  minW: number,
  maxW: number,
  seed: number,
): Building[] {
  const r = rng(seed);
  const out: Building[] = [];
  let x = -30;
  while (x < width + 30) {
    const w = minW + r() * (maxW - minW);
    out.push({ x, w, h: minH + r() * (maxH - minH) });
    x += w + r() * 6;
  }
  return out;
}

/**
 * Decorative artwork: a calm city skyline in early morning light, seen through floor-to-ceiling glass (soft mullions).
 * Light and airy on purpose (a clinical product, not a nightclub). `panel` is tall (sign-in); `banner` is wide with the
 * sun on the right so text on the left sits on the palest part of the sky.
 */
export function Skyline({
  variant = 'panel',
  className,
}: {
  variant?: 'panel' | 'banner';
  className?: string;
}) {
  const W = variant === 'panel' ? 600 : 1200;
  const H = variant === 'panel' ? 800 : 300;
  const sunX = variant === 'panel' ? 380 : 960;
  const sunY = variant === 'panel' ? H - 270 : H - 120;
  const far = layer(W, H * 0.14, H * 0.28, 26, 60, 11);
  const mid = layer(W, H * 0.09, H * 0.2, 28, 70, 23);
  const near = layer(W, H * 0.04, H * 0.13, 32, 84, 37);
  const win = rng(5);
  const windows: { x: number; y: number }[] = [];
  for (const b of near.concat(mid)) {
    const cols = Math.max(1, Math.floor(b.w / 14));
    const rows = Math.max(1, Math.floor(b.h / 18));
    for (let c = 0; c < cols; c++)
      for (let rr = 0; rr < rows; rr++)
        if (win() > 0.82) windows.push({ x: b.x + 5 + c * 12, y: H - b.h + 8 + rr * 16 });
  }
  const id = `sky-${variant}`;
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio={variant === 'panel' ? 'xMidYMax slice' : 'xMaxYMax slice'}
      className={cn('h-full w-full', className)}
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="hsl(30 100% 97%)" />
          <stop offset="0.55" stopColor="hsl(20 100% 91%)" />
          <stop offset="0.85" stopColor="hsl(8 90% 86%)" />
          <stop offset="1" stopColor="hsl(350 70% 84%)" />
        </linearGradient>
        <radialGradient
          id={`glow-${variant}`}
          cx={sunX}
          cy={sunY}
          r={variant === 'panel' ? 420 : 560}
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="hsl(42 100% 96%)" stopOpacity="1" />
          <stop offset="0.14" stopColor="hsl(36 100% 84%)" stopOpacity="0.9" />
          <stop offset="0.45" stopColor="hsl(24 100% 78%)" stopOpacity="0.45" />
          <stop offset="1" stopColor="hsl(24 100% 90%)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`fade-${variant}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="hsl(30 100% 98%)" stopOpacity="0.92" />
          <stop offset="0.55" stopColor="hsl(30 100% 98%)" stopOpacity="0.35" />
          <stop offset="1" stopColor="hsl(30 100% 98%)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill={`url(#${id})`} />
      <rect width={W} height={H} fill={`url(#glow-${variant})`} />
      <circle cx={sunX} cy={sunY} r={variant === 'panel' ? 70 : 50} fill="hsl(44 100% 97%)" />
      {(
        [
          [far, 'hsl(345 38% 86%)'],
          [mid, 'hsl(340 28% 76%)'],
          [near, 'hsl(336 24% 62%)'],
        ] as const
      ).map(([bs, fill], i) => (
        <g key={i} fill={fill}>
          {bs.map((b, j) => (
            <rect key={j} x={b.x} y={H - b.h} width={b.w} height={b.h + 2} />
          ))}
        </g>
      ))}
      <g fill="hsl(44 100% 96%)" fillOpacity="0.85">
        {windows.map((w, i) => (
          <rect key={i} x={w.x} y={w.y} width="5" height="7" rx="0.5" />
        ))}
      </g>
      {variant === 'banner' && <rect width={W} height={H} fill={`url(#fade-banner)`} />}
      {/* glass mullions: the view is through floor-to-ceiling windows */}
      <g stroke="hsl(0 0% 100%)" strokeOpacity="0.32" strokeWidth="1.5">
        {Array.from({ length: Math.floor(W / 150) + 1 }, (_, i) => (
          <line key={i} x1={i * 150} y1="0" x2={i * 150} y2={H} />
        ))}
        <line x1="0" y1={H * 0.62} x2={W} y2={H * 0.62} />
      </g>
    </svg>
  );
}
