'use client';

import { useEffect, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { ChevronDown, MoveHorizontal, MoveVertical } from 'lucide-react';
import { cn } from '@/lib/cn';

export const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-[var(--e3)] focus-visible:ring-offset-2 focus-visible:ring-offset-night';

/** "Drag" chip for tiles you edit by dragging; brightens while the tile is hovered. */
export function DragHint({ axis, className }: { axis: 'x' | 'y'; className?: string }) {
  const Icon = axis === 'x' ? MoveHorizontal : MoveVertical;
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex h-5 shrink-0 items-center gap-1 rounded-full border border-white/10 px-1.5 text-[11px] font-medium text-dim transition-colors',
        'group-hover/tile:border-white/25 group-hover/tile:text-frost',
        className,
      )}
    >
      <Icon size={11} strokeWidth={2.25} />
      {/* icon-only where lg tiles are narrowest, so labels never wrap */}
      <span className="lg:max-xl:hidden">Drag</span>
    </span>
  );
}

/** Glass bento tile. `label` renders the tile's heading row; `hint` marks it as drag-to-edit. */
export function Tile({ label, aside, hint, className, style, children }: { label?: string; aside?: ReactNode; hint?: 'x' | 'y'; className?: string; style?: CSSProperties; children?: ReactNode }) {
  return (
    <section
      className={cn('group/tile relative overflow-hidden rounded-[28px] border border-white/[0.07] bg-glass p-[22px] shadow-[inset_0_1px_0_rgba(255,255,255,0.07)]', className)}
      style={style}
    >
      {label && (
        <div className="flex items-center justify-between gap-3 text-[14px] font-medium text-dim">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="whitespace-nowrap font-medium">{label}</h2>
            {hint && <DragHint axis={hint} />}
          </div>
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

export function CircleButton({ className, ...p }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...p}
      className={cn('grid size-10 shrink-0 place-items-center rounded-full bg-glass-2 text-frost transition-colors hover:bg-[#2e2e36] disabled:opacity-40', focusRing, className)}
    />
  );
}

/** Ember gradient across the live palette (re-tints with every shuffle). */
export const EMBER = 'linear-gradient(120deg, var(--e0), var(--e1) 35%, var(--e2) 70%, var(--e3))';

/**
 * Scrolling side column that shows there is more: a bottom fade, a visible thin scrollbar,
 * and a pill naming the tiles still below the fold, which scrolls to them.
 */
export function ScrollPanel({ className, inert, children }: { className?: string; inert?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ bottom: false, below: [] as string[] });

  useEffect(() => {
    const el = ref.current!;
    const update = () => {
      const box = el.getBoundingClientRect();
      const below = [...el.children]
        .filter((c) => c.getBoundingClientRect().top > box.bottom - 24)
        .map((c) => c.querySelector('h2')?.textContent ?? '')
        .filter(Boolean);
      const bottom = el.scrollTop + el.clientHeight < el.scrollHeight - 4;
      setEdge((e) => (e.bottom === bottom && e.below.join() === below.join() ? e : { bottom, below }));
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    for (const c of el.children) ro.observe(c);
    return () => {
      el.removeEventListener('scroll', update);
      ro.disconnect();
    };
  }, []);

  const more = () => {
    const el = ref.current!;
    const box = el.getBoundingClientRect();
    const next = [...el.children].find((c) => c.getBoundingClientRect().bottom > box.bottom + 4);
    const by = next ? Math.min(next.getBoundingClientRect().top - box.top - 8, el.clientHeight * 0.85) : el.clientHeight * 0.85;
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ top: Math.max(by, 80), behavior: smooth ? 'smooth' : 'auto' });
  };

  const fade = 'pointer-events-none absolute inset-x-0 z-10 h-14 transition-opacity duration-300';
  return (
    <div inert={inert} className={cn('relative min-h-0', className)}>
      <div
        ref={ref}
        className="flex h-full flex-col gap-3 lg:overflow-y-auto lg:pr-1.5 lg:[scrollbar-color:rgba(242,242,245,0.22)_transparent] lg:[scrollbar-width:thin]"
      >
        {children}
      </div>
      <div aria-hidden className={cn(fade, 'bottom-0 h-24 bg-gradient-to-t from-night via-night/70 to-transparent', edge.bottom ? 'opacity-100' : 'opacity-0')} />
      {edge.bottom && (
        <button
          type="button"
          onClick={more}
          aria-label={edge.below.length ? `Scroll to ${edge.below.join(', ')}` : 'Scroll for more controls'}
          className={cn(
            'absolute bottom-3 left-1/2 z-20 flex h-8 max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/15 bg-glass-2/90 pl-2.5 pr-3.5 text-[12px] font-medium text-frost shadow-[0_8px_24px_rgba(0,0,0,0.55)] backdrop-blur-md transition-colors hover:bg-[#2e2e36]',
            focusRing,
          )}
        >
          <ChevronDown size={14} aria-hidden className="shrink-0 motion-safe:animate-bounce" />
          <span className="truncate">{edge.below.length ? edge.below.join(' · ') : 'More below'}</span>
        </button>
      )}
    </div>
  );
}
