'use client';

import type { GameRegistryEntry } from '@playgrid/shared-types';
import { ArrowRight, Compass, MoveHorizontal } from 'lucide-react';
import { motion, useReducedMotion, useScroll } from 'motion/react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DiscoveryControls } from './DiscoveryControls';
import {
  pickSurpriseGame,
  selectEligibleDiscoveryGames,
} from './discovery-logic';
import { PortalInformationPanel } from './PortalInformationPanel';
import { SurpriseMeButton } from './SurpriseMeButton';

const LazyDiscoveryCanvas = dynamic(() => import('./DiscoveryUniverseCanvas'), {
  ssr: false,
});

export function DiscoveryUniverse({
  games,
  playedSlugs = [],
  loading = false,
}: {
  games: GameRegistryEntry[];
  playedSlugs?: string[];
  loading?: boolean;
}) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const [inView, setInView] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [webglOk, setWebglOk] = useState(true);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [hoveredSlug, setHoveredSlug] = useState<string | null>(null);
  const [resetSignal, setResetSignal] = useState(0);

  const entries = useMemo(
    () => selectEligibleDiscoveryGames(games, playedSlugs, 5),
    [games, playedSlugs]
  );

  // Keep selected index valid if list changes
  useEffect(() => {
    if (selectedIndex >= entries.length && entries.length > 0) {
      setSelectedIndex(0);
    }
  }, [entries.length, selectedIndex]);

  useEffect(() => {
    const checkViewport = () => setIsMobile(window.innerWidth < 768);
    checkViewport();
    window.addEventListener('resize', checkViewport);

    try {
      const c = document.createElement('canvas');
      setWebglOk(Boolean(c.getContext('webgl2') || c.getContext('webgl')));
    } catch {
      setWebglOk(false);
    }

    if (stageRef.current) {
      const obs = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) setInView(true);
        },
        { rootMargin: '180px' }
      );
      obs.observe(stageRef.current);
      return () => {
        window.removeEventListener('resize', checkViewport);
        obs.disconnect();
      };
    }

    return () => window.removeEventListener('resize', checkViewport);
  }, []);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end center'],
  });

  const hoveredIndex = hoveredSlug
    ? entries.findIndex((e) => e.game.slug === hoveredSlug)
    : -1;
  const displayIndex = hoveredIndex >= 0 ? hoveredIndex : selectedIndex;
  const activeEntry = entries[displayIndex] ?? entries[0];

  const handleSurpriseMe = () => {
    const pick = pickSurpriseGame(entries, activeEntry?.game.slug);
    if (!pick) return;
    const nextIdx = entries.findIndex((e) => e.game.slug === pick.game.slug);
    if (nextIdx >= 0) {
      setHoveredSlug(null);
      setSelectedIndex(nextIdx);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (entries.length <= 1) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setHoveredSlug(null);
      setSelectedIndex((prev) => (prev - 1 + entries.length) % entries.length);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setHoveredSlug(null);
      setSelectedIndex((prev) => (prev + 1) % entries.length);
    }
  };

  return (
    <motion.section
      ref={sectionRef}
      id="discover-something-new"
      initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.45 }}
      aria-labelledby="discover-something-new-heading"
      className="py-16 sm:py-20 bg-[#F8FAFC] border-y border-slate-200/80 scroll-mt-20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8 sm:space-y-10">
        {/* Section Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center px-3 py-1 rounded-lg bg-[#F0F9FF] border border-[#BAE6FD] text-[11px] font-extrabold uppercase tracking-widest text-[#0284C7]">
              FRESH EXPERIENCES AWAIT
            </div>

            <div className="flex items-center gap-3">
              <h2
                id="discover-something-new-heading"
                className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight"
              >
                Discover Something New
              </h2>
              {/* Dimensional Monochromatic Compass Crystal Accent */}
              <svg viewBox="0 0 48 48" className="w-10 h-10 shrink-0" aria-hidden="true">
                <circle cx="24" cy="24" r="18" fill="#E0F2FE" stroke="#7DD3FC" strokeWidth="2.5" />
                <polygon points="24,8 31,24 24,40 17,24" fill="#0284C7" />
                <polygon points="24,8 31,24 24,40" fill="#0369A1" />
                <circle cx="24" cy="24" r="4" fill="#FFFFFF" />
              </svg>
            </div>

            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Your next favorite game might be just around the corner. Explore fresh worlds, unexpected adventures, and exciting new experiences.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <SurpriseMeButton
              disabled={loading || entries.length < 2}
              onClick={handleSurpriseMe}
            />
            <Link
              href="/games"
              className="group inline-flex items-center gap-2 h-11 px-4 rounded-xl bg-white hover:bg-[#F0F9FF] border border-slate-200 hover:border-[#7DD3FC] text-sm font-bold text-[#0369A1] hover:text-[#0284C7] shadow-xs transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7]"
            >
              <span>All Games</span>
              <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
            </Link>
          </div>
        </div>

        {/* Interactive 3D Discovery Island Universe */}
        {loading ? (
          <div className="h-[440px] sm:h-[520px] rounded-[2rem] bg-white border border-slate-200 animate-pulse" />
        ) : entries.length === 0 || !activeEntry ? (
          <div className="rounded-[2rem] bg-white border border-slate-200 p-10 text-center space-y-3">
            <Compass className="w-8 h-8 text-[#0284C7] mx-auto" />
            <p className="font-bold text-slate-900">New portals are preparing to launch</p>
            <Link
              href="/games"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0284C7] text-white text-sm font-bold"
            >
              Explore Full Catalog
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            <div
              ref={stageRef}
              tabIndex={0}
              onKeyDown={handleKeyDown}
              aria-label="Interactive 3D game discovery island. Drag to rotate or choose a portal."
              className="relative h-[320px] sm:h-[400px] lg:h-[580px] rounded-[2rem] bg-[#F0F9FF] border border-[#BAE6FD]/90 shadow-[0_28px_60px_-28px_rgba(2,132,199,0.25),0_4px_14px_rgba(15,23,42,0.05)] overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7]"
            >
              {/* Subtle Monochromatic Architectural Horizon Backdrop */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,#FFFFFF_0%,#F0F9FF_58%,#E0F2FE_100%)]"
              />

              {/* Top-Left Spatial HUD Prompt */}
              <div className="pointer-events-none absolute top-4 left-4 sm:top-5 sm:left-5 z-20 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/90 backdrop-blur-sm border border-[#BAE6FD] shadow-xs text-[11px] font-bold text-[#0369A1]">
                <MoveHorizontal className="w-3.5 h-3.5 text-[#0284C7]" />
                <span className="hidden sm:inline">Drag to orbit island · Hover or click a 3D portal</span>
                <span className="sm:hidden">Drag to orbit · Tap a portal</span>
              </div>

              {/* Single Shared WebGL Discovery Island Canvas or Fallback */}
              <div className="relative w-full h-full z-10">
                {inView && webglOk ? (
                  <LazyDiscoveryCanvas
                    entries={entries}
                    selectedIndex={selectedIndex}
                    hoveredSlug={hoveredSlug}
                    resetSignal={resetSignal}
                    scrollProgress={scrollYProgress}
                    reducedMotion={prefersReducedMotion}
                    isMobile={isMobile}
                    onHoverSlug={setHoveredSlug}
                    onSelectIndex={(idx) => {
                      setHoveredSlug(null);
                      setSelectedIndex(idx);
                    }}
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center p-6">
                    <img
                      src="/discover/discovery-island.svg"
                      alt="3D Discovery Island featuring game portals"
                      className="w-full max-w-3xl h-full object-contain"
                    />
                  </div>
                )}
              </div>

              {/* Desktop Spatially Anchored Information Panel & Waypoint Controls */}
              <div className="hidden lg:block absolute bottom-5 left-5 z-20 pointer-events-auto">
                <PortalInformationPanel
                  entry={activeEntry}
                  portalNumber={displayIndex + 1}
                  totalPortals={entries.length}
                  variant="overlay"
                />
              </div>

              <div className="hidden lg:block absolute bottom-5 right-5 z-20 pointer-events-auto">
                <DiscoveryControls
                  entries={entries}
                  selectedIndex={selectedIndex}
                  onSelectIndex={(idx) => {
                    setHoveredSlug(null);
                    setSelectedIndex(idx);
                  }}
                  onResetAngle={() => setResetSignal((s) => s + 1)}
                />
              </div>
            </div>

            {/* Mobile & Tablet Stacked Controls and Information Panel */}
            <div className="lg:hidden space-y-4">
              <DiscoveryControls
                entries={entries}
                selectedIndex={selectedIndex}
                onSelectIndex={(idx) => {
                  setHoveredSlug(null);
                  setSelectedIndex(idx);
                }}
                onResetAngle={() => setResetSignal((s) => s + 1)}
                compact
              />
              <PortalInformationPanel
                entry={activeEntry}
                portalNumber={displayIndex + 1}
                totalPortals={entries.length}
                variant="stacked"
              />
            </div>
          </div>
        )}
      </div>
    </motion.section>
  );
}
