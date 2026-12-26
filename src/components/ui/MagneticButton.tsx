"use client";

import { useRef } from "react";
import Link from "next/link";
import { motion, useMotionValue, useSpring } from "motion/react";
import { cn } from "@/lib/utils";

interface MagneticButtonProps {
  children: React.ReactNode;
  href?: string;
  onClick?: () => void;
  variant?: "primary" | "outline" | "ghost";
  size?: "sm" | "md" | "lg";
  className?: string;
  external?: boolean;
  type?: "button" | "submit";
  disabled?: boolean;
  cursorLabel?: string;
}

export function MagneticButton({
  children,
  href,
  onClick,
  variant = "primary",
  size = "md",
  className,
  external = false,
  type = "button",
  disabled = false,
  cursorLabel,
}: MagneticButtonProps) {
  const ref = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);

  const springX = useSpring(x, { stiffness: 260, damping: 20, mass: 0.4 });
  const springY = useSpring(y, { stiffness: 260, damping: 20, mass: 0.4 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (disabled || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    x.set(dx * 0.22);
    y.set(dy * 0.22);
  };

  const handleMouseLeave = () => {
    x.set(0);
    y.set(0);
  };

  const baseStyles = cn(
    "group relative inline-flex items-center justify-center gap-3 overflow-hidden font-mono uppercase tracking-[0.18em] transition-colors duration-300",
    size === "sm" && "px-4 py-2.5 text-[11px]",
    size === "md" && "px-6 py-3.5 text-[11px]",
    size === "lg" && "px-8 py-4 text-xs",
    variant === "primary" &&
      "bg-[#C9A96E] text-[#09090B] hover:bg-[#E0C794] border border-[#C9A96E]",
    variant === "outline" &&
      "bg-transparent text-[#F3EFE6] border border-white/20 hover:border-[#C9A96E] hover:text-[#C9A96E]",
    variant === "ghost" &&
      "bg-transparent text-[#F3EFE6]/80 hover:text-[#C9A96E] px-0",
    disabled && "opacity-45 pointer-events-none",
    className
  );

  const content = (
    <span className="relative z-10 inline-flex items-center gap-3">
      {children}
    </span>
  );

  return (
    <motion.div
      ref={ref}
      style={{ x: springX, y: springY }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="inline-block"
      data-cursor={cursorLabel}
    >
      {href ? (
        external ? (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className={baseStyles}
          >
            {content}
          </a>
        ) : (
          <Link href={href} className={baseStyles}>
            {content}
          </Link>
        )
      ) : (
        <button
          type={type}
          onClick={onClick}
          disabled={disabled}
          className={baseStyles}
        >
          {content}
        </button>
      )}
    </motion.div>
  );
}
