"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useMotionValue, useSpring } from "framer-motion";

type Ripple = { id: number; x: number; y: number };
const INTERACTIVE = "a, button, [role='tab'], input, select, textarea, label, summary";

/**
 * Decorative cursor layer: a soft spotlight that trails the pointer, a ring that grows over
 * interactive elements, and a ripple on click. Only for fine pointers (mouse/trackpad) and
 * never when the user prefers reduced motion. The native cursor stays visible.
 */
export function CursorEffects() {
  const [enabled, setEnabled] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [visible, setVisible] = useState(false);
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const x = useMotionValue(-200);
  const y = useMotionValue(-200);
  const ringX = useSpring(x, { stiffness: 420, damping: 32, mass: 0.6 });
  const ringY = useSpring(y, { stiffness: 420, damping: 32, mass: 0.6 });
  const glowX = useSpring(x, { stiffness: 60, damping: 20 });
  const glowY = useSpring(y, { stiffness: 60, damping: 20 });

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
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      x.set(e.clientX);
      y.set(e.clientY);
      setVisible(true);
      setHovering(!!(e.target as Element | null)?.closest?.(INTERACTIVE));
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      setPressed(true);
      const id = Date.now() + Math.random();
      setRipples((r) => [...r.slice(-4), { id, x: e.clientX, y: e.clientY }]);
      setTimeout(() => setRipples((r) => r.filter((p) => p.id !== id)), 650);
    };
    const up = () => setPressed(false);
    const leave = () => setVisible(false);
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", down, { passive: true });
    window.addEventListener("pointerup", up, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
      document.documentElement.removeEventListener("pointerleave", leave);
    };
  }, [enabled, x, y]);

  if (!enabled) return null;

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[60] overflow-hidden">
      {/* Spotlight */}
      <motion.div
        className="absolute h-[560px] w-[560px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-0 mix-blend-screen transition-opacity duration-500 dark:opacity-100"
        style={{
          left: glowX,
          top: glowY,
          opacity: visible ? undefined : 0,
          background: "radial-gradient(circle, rgba(255,153,0,0.10) 0%, rgba(172,73,252,0.07) 35%, rgba(34,211,238,0.03) 55%, transparent 70%)",
        }}
      />
      {/* Trailing ring */}
      <motion.div
        className="absolute rounded-full border border-brand/70"
        style={{ left: ringX, top: ringY, x: "-50%", y: "-50%" }}
        animate={{
          width: hovering ? 52 : 30,
          height: hovering ? 52 : 30,
          opacity: visible ? 1 : 0,
          scale: pressed ? 0.8 : 1,
          backgroundColor: hovering ? "rgba(255,153,0,0.10)" : "rgba(255,153,0,0)",
          borderColor: hovering ? "rgba(172,73,252,0.8)" : "rgba(255,153,0,0.7)",
        }}
        transition={{ type: "spring", stiffness: 380, damping: 26 }}
      />
      {/* Precise dot */}
      <motion.div className="absolute h-1.5 w-1.5 rounded-full bg-brand" style={{ left: x, top: y, x: "-50%", y: "-50%", opacity: visible ? 1 : 0 }} />
      {/* Click ripples */}
      <AnimatePresence>
        {ripples.map((r) => (
          <motion.span
            key={r.id}
            className="absolute rounded-full border-2 border-violet-glow"
            style={{ left: r.x, top: r.y, x: "-50%", y: "-50%" }}
            initial={{ width: 8, height: 8, opacity: 0.8 }}
            animate={{ width: 90, height: 90, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.6, ease: "easeOut" }}
          />
        ))}
      </AnimatePresence>
    </div>
  );
}
