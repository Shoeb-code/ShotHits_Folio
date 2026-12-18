'use client';

import { useReducedMotion } from 'motion/react';
import dynamic from 'next/dynamic';
import React, { useEffect, useRef, useState } from 'react';
import { MascotFallbackSvg, type MascotVariant } from './MascotFallbackSvg';
import type { MascotAnimation } from './PlayfulMascotModel';

const LazyMascotCanvas = dynamic(() => import('./PlayfulMascotCanvas'), {
  ssr: false,
});

export function PlayfulMascot({
  variant = 'blue',
  animation = 'idle',
  size = 'md',
  interactive3d = true,
  className = '',
}: {
  variant?: MascotVariant;
  animation?: MascotAnimation;
  size?: 'sm' | 'md' | 'lg';
  interactive3d?: boolean;
  className?: string;
}) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const containerRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    setIsMobile(window.innerWidth < 768);
    if (!interactive3d || !containerRef.current) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
        }
      },
      { rootMargin: '120px' }
    );
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [interactive3d]);

  const sizeMap: Record<'sm' | 'md' | 'lg', string> = {
    sm: 'w-20 h-24',
    md: 'w-32 h-36 sm:w-40 sm:h-44',
    lg: 'w-48 h-52 sm:w-56 sm:h-60',
  };

  const pointDir =
    animation === 'point-left' ? 'left' : animation === 'point-right' ? 'right' : undefined;

  const shouldRender3D = interactive3d && inView && !isMobile;

  return (
    <div
      ref={containerRef}
      className={`relative shrink-0 select-none ${sizeMap[size]} ${className}`}
    >
      {shouldRender3D ? (
        <LazyMascotCanvas
          variant={variant}
          animation={animation}
          reducedMotion={prefersReducedMotion}
        />
      ) : (
        <MascotFallbackSvg variant={variant} pointDirection={pointDir} />
      )}
    </div>
  );
}
