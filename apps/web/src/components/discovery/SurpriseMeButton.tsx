'use client';

import { Sparkles } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import React from 'react';

export function SurpriseMeButton({
  disabled = false,
  onClick,
}: {
  disabled?: boolean;
  onClick: () => void;
}) {
  const prefersReducedMotion = Boolean(useReducedMotion());

  if (disabled) return null;

  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileHover={prefersReducedMotion ? undefined : { y: -2 }}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
      className="group inline-flex items-center gap-2 h-11 px-4 sm:px-5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-extrabold shadow-[0_8px_18px_-6px_rgba(2,132,199,0.5),inset_0_1px_0_rgba(255,255,255,0.28)] transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7] focus-visible:ring-offset-2"
    >
      <Sparkles className="w-4 h-4 text-[#E0F2FE] transition-transform duration-300 group-hover:rotate-12 group-hover:scale-110" />
      <span>Surprise Me</span>
    </motion.button>
  );
}
