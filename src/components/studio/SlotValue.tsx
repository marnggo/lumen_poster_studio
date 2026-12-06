'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

type Props = {
  text: string;
  /** Changes on every Shuffle; each change spins the reel. */
  spinKey: number;
  /** Stagger position: later reels spin longer and land later. */
  index: number;
  randomText: () => string;
};

/** Slot-machine readout: cycles random values, then lands on `text` with a spring. */
export function SlotValue({ text, spinKey, index, randomText }: Props) {
  const reduce = useReducedMotion();
  const [reel, setReel] = useState<string | null>(null);

  useEffect(() => {
    if (!spinKey || reduce) return;
    let n = 0;
    const ticks = 6 + index * 2;
    const id = setInterval(() => {
      n++;
      if (n >= ticks) {
        clearInterval(id);
        setReel(null);
      } else setReel(randomText());
    }, 45);
    return () => {
      clearInterval(id);
      setReel(null);
    };
    // randomText is recreated each render; only a new spin should restart the reel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spinKey, index, reduce]);

  const shown = reel ?? text;
  return (
    <span className="relative inline-flex h-[1lh] overflow-hidden tabular-nums">
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={reel === null ? 'rest' : shown}
          initial={{ y: '-100%', opacity: 0.4 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '100%', opacity: 0 }}
          transition={reel === null ? { type: 'spring', stiffness: 520, damping: 22 } : { duration: 0.04 }}
        >
          {shown}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
