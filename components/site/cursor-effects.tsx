"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, animate, motion, useMotionValue, useSpring } from "framer-motion";

type Ripple = { id: number; x: number; y: number };

const GLOW = 560;

/**
 * Decorative cursor layer: a soft spotlight that glides after the pointer, and a ripple on click.
 * Only for fine pointers (mouse/trackpad) and never when the user prefers reduced motion.
 * The native cursor stays as it is. Everything moves with transforms on motion values, so
 * pointer movement never re-renders React and stays on the compositor.
 */
export function CursorEffects() {
  const [enabled, setEnabled] = useState(false);
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const x = useMotionValue(-GLOW);
  const y = useMotionValue(-GLOW);
  const opacity = useMotionValue(0);
  const glowX = useSpring(x, { stiffness: 90, damping: 22, mass: 0.9, restDelta: 0.01 });
  const glowY = useSpring(y, { stiffness: 90, damping: 22, mass: 0.9, restDelta: 0.01 });

  useEffect(() => {
    const fine = window.matchMedia("(pointer: fine)");
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setEnabled(fine.matches && !calm.matches);
    update();
    fine.addEventListener("change", update);
    calm.addEventListener("change", update);
    return () => {
      fine.removeEventListener("change", update);
      calm.removeEventListener("change", update);
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let shown = false;
    const show = (to: number) => animate(opacity, to, { duration: to ? 0.5 : 0.35, ease: "easeOut" });
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      if (!shown) {
        // First move after entering: start the glow at the pointer instead of sliding in from a corner.
        glowX.jump(e.clientX);
        glowY.jump(e.clientY);
        shown = true;
        show(1);
      }
      x.set(e.clientX);
      y.set(e.clientY);
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const id = Date.now() + Math.random();
      setRipples((r) => [...r.slice(-3), { id, x: e.clientX, y: e.clientY }]);
      setTimeout(() => setRipples((r) => r.filter((p) => p.id !== id)), 700);
    };
    const leave = () => {
      shown = false;
      show(0);
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", down, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", down);
      document.documentElement.removeEventListener("pointerleave", leave);
    };
  }, [enabled, x, y, glowX, glowY, opacity]);

  if (!enabled) return null;

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[60] overflow-hidden">
      {/* Spotlight (dark theme only) */}
      <motion.div
        className="absolute left-0 top-0 hidden rounded-full will-change-transform dark:block"
        style={{
          width: GLOW,
          height: GLOW,
          marginLeft: -GLOW / 2,
          marginTop: -GLOW / 2,
          x: glowX,
          y: glowY,
          opacity,
          background: "radial-gradient(circle, rgba(255,153,0,0.09) 0%, rgba(172,73,252,0.06) 35%, rgba(34,211,238,0.025) 55%, transparent 70%)",
        }}
      />
      {/* Click ripples */}
      <AnimatePresence>
        {ripples.map((r) => (
          <motion.span
            key={r.id}
            className="absolute h-20 w-20 rounded-full border border-violet-glow/80 will-change-transform"
            style={{ left: r.x - 40, top: r.y - 40 }}
            initial={{ scale: 0.1, opacity: 0.7 }}
            animate={{ scale: 1, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          />
        ))}
      </AnimatePresence>
    </div>
  );
}
