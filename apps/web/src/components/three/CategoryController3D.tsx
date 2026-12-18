'use client';

import { useReducedMotion } from 'motion/react';
import dynamic from 'next/dynamic';
import React, { useEffect, useRef, useState } from 'react';

const LazyControllerCanvas = dynamic(() => import('./CategoryControllerCanvas'), {
  ssr: false,
});

export function CategoryController3D() {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [webglOk, setWebglOk] = useState(true);

  useEffect(() => {
    try {
      const c = document.createElement('canvas');
      setWebglOk(Boolean(c.getContext('webgl2') || c.getContext('webgl')));
    } catch {
      setWebglOk(false);
    }

    if (!ref.current) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setInView(true);
      },
      { rootMargin: '100px' }
    );
    obs.observe(ref.current);
    return () => obs.disconnect();
  }, []);

  return (
    <div ref={ref} className="w-12 h-11 sm:w-14 sm:h-12 shrink-0 flex items-center justify-center">
      {inView && webglOk ? (
        <LazyControllerCanvas reducedMotion={prefersReducedMotion} />
      ) : (
        <svg viewBox="0 0 56 44" className="w-11 h-9" aria-hidden="true">
          <rect x="6" y="10" width="44" height="24" rx="12" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="3" />
          <circle cx="19" cy="22" r="4.5" fill="#0284C7" />
          <circle cx="37" cy="22" r="4.5" fill="#38BDF8" />
        </svg>
      )}
    </div>
  );
}
