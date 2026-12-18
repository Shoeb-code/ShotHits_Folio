'use client';

import { useReducedMotion } from 'motion/react';
import dynamic from 'next/dynamic';
import React, { useEffect, useRef, useState } from 'react';

const LazyStarCanvas = dynamic(() => import('./TrendingStarCanvas'), { ssr: false });

export function TrendingStar3D() {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const containerRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [webglOk, setWebglOk] = useState(true);

  useEffect(() => {
    try {
      const c = document.createElement('canvas');
      setWebglOk(Boolean(c.getContext('webgl2') || c.getContext('webgl')));
    } catch {
      setWebglOk(false);
    }

    if (!containerRef.current) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setInView(true);
      },
      { rootMargin: '100px' }
    );
    obs.observe(containerRef.current);
    return () => obs.disconnect();
  }, []);

  return (
    <div ref={containerRef} className="w-11 h-11 sm:w-12 sm:h-12 shrink-0 flex items-center justify-center">
      {inView && webglOk ? (
        <LazyStarCanvas reducedMotion={prefersReducedMotion} />
      ) : (
        <svg viewBox="0 0 48 48" className="w-9 h-9" aria-hidden="true">
          <polygon
            points="24,5 29.5,16.8 42.5,18.6 33,27.7 35.4,40.6 24,34.4 12.6,40.6 15,27.7 5.5,18.6 18.5,16.8"
            fill="#0284C7"
            stroke="#BAE6FD"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </div>
  );
}
