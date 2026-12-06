'use client';

import dynamic from 'next/dynamic';

/** Shown (server-rendered) while the studio bundle downloads, so launch never looks frozen. */
function LoadingScreen() {
  return (
    <div role="status" className="grid h-dvh place-items-center bg-night px-6 text-frost">
      <div className="w-full max-w-[420px]">
        <div aria-hidden className="lumen-glow mx-auto size-28 rounded-full" />
        <p className="mt-10 text-center text-[28px] font-medium leading-tight tracking-[-0.01em]">Lumen Poster Studio</p>
        <div className="lumen-load mx-auto mt-8 w-64">
          <div className="h-[6px] overflow-hidden rounded-full bg-glass-2">
            <div className="lumen-progress h-full rounded-full" />
          </div>
          <div className="mt-3 flex items-baseline justify-between text-[13px] text-dim">
            <span>Warming up the shaders</span>
            <span aria-hidden className="lumen-percent text-[15px] font-medium tabular-nums text-frost" />
          </div>
        </div>
      </div>
    </div>
  );
}

// The studio is GPU + URL-hash driven, so it renders client-only (no hydration mismatch).
const Studio = dynamic(() => import('./Studio'), { ssr: false, loading: LoadingScreen });

export function StudioLoader() {
  return <Studio />;
}
