"use client";

import { useEffect, useState } from "react";
import { motion, useMotionValue, useSpring } from "motion/react";

export function CustomCursor() {
  const [enabled, setEnabled] = useState(false);
  const [visible, setVisible] = useState(false);
  const [active, setActive] = useState(false);
  const [label, setLabel] = useState<string | null>(null);

  const rawX = useMotionValue(-100);
  const rawY = useMotionValue(-100);
  const x = useSpring(rawX, { stiffness: 420, damping: 34, mass: 0.35 });
  const y = useSpring(rawY, { stiffness: 420, damping: 34, mass: 0.35 });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const finePointer = window.matchMedia("(pointer: fine)").matches;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (!finePointer || reduced) return;

    setEnabled(true);

    const onMove = (e: MouseEvent) => {
      rawX.set(e.clientX);
      rawY.set(e.clientY);
      setVisible(true);

      const target = e.target as HTMLElement | null;
      const cursorEl = target?.closest<HTMLElement>("[data-cursor]");
      const interactiveEl = target?.closest("a, button, input, select, textarea");

      if (cursorEl?.dataset.cursor) {
        setLabel(cursorEl.dataset.cursor);
        setActive(true);
      } else if (interactiveEl) {
        setLabel(null);
        setActive(true);
      } else {
        setLabel(null);
        setActive(false);
      }
    };

    const onLeave = () => setVisible(false);

    window.addEventListener("mousemove", onMove, { passive: true });
    document.addEventListener("mouseleave", onLeave);

    return () => {
      window.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseleave", onLeave);
    };
  }, [rawX, rawY]);

  if (!enabled) return null;

  return (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 z-[70] hidden -translate-x-1/2 -translate-y-1/2 md:flex items-center justify-center rounded-full border transition-[width,height,background-color,border-color] duration-200"
      style={{
        x,
        y,
        opacity: visible ? 1 : 0,
        width: label ? 74 : active ? 42 : 20,
        height: label ? 74 : active ? 42 : 20,
        borderColor: label
          ? "rgba(201,169,110,0.9)"
          : active
            ? "rgba(201,169,110,0.75)"
            : "rgba(243,239,230,0.38)",
        backgroundColor: label
          ? "rgba(9,9,11,0.82)"
          : active
            ? "rgba(201,169,110,0.12)"
            : "transparent",
        backdropFilter: label ? "blur(6px)" : "none",
      }}
    >
      {label ? (
        <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#C9A96E]">
          {label}
        </span>
      ) : null}
    </motion.div>
  );
}
