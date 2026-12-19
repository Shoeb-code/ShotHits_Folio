'use client';

import { ContactShadows, Environment, Lightformer } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import type { MotionValue } from 'motion/react';
import React, { Suspense, useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  computePortalCoordinates,
  type DiscoveryPortalEntry,
} from './discovery-logic';
import { DiscoveryIsland } from './DiscoveryIsland';
import { GamePortal } from './GamePortal';

function DiscoveryStageRig({
  entries,
  selectedIndex,
  hoveredSlug,
  dragYawRef,
  resetSignal,
  scrollProgress,
  reducedMotion,
  isMobile,
  onHoverSlug,
  onSelectIndex,
}: {
  entries: DiscoveryPortalEntry[];
  selectedIndex: number;
  hoveredSlug: string | null;
  dragYawRef: React.MutableRefObject<number>;
  resetSignal: number;
  scrollProgress?: MotionValue<number>;
  reducedMotion: boolean;
  isMobile: boolean;
  onHoverSlug: (slug: string | null) => void;
  onSelectIndex: (index: number) => void;
}) {
  const islandGroupRef = useRef<THREE.Group>(null);
  const { camera } = useThree();
  const baseCameraPos = useRef(new THREE.Vector3(0, isMobile ? 2.45 : 2.15, isMobile ? 7.3 : 6.15));

  // Gently pan island rotation slightly to frame the chosen portal
  useEffect(() => {
    if (entries.length <= 1) return;
    const { rotationY } = computePortalCoordinates(selectedIndex, entries.length);
    dragYawRef.current = THREE.MathUtils.clamp(-rotationY * 0.45, -0.65, 0.65);
  }, [selectedIndex, entries.length, dragYawRef, resetSignal]);

  useFrame(({ clock, pointer }, delta) => {
    const t = clock.getElapsedTime();
    const smooth = Math.min(1, delta * 5.5);

    if (islandGroupRef.current) {
      // Gentle hover float + scroll-linked subtle entry elevation
      const scrollLift = scrollProgress
        ? THREE.MathUtils.clamp((scrollProgress.get() - 0.15) * 0.45, -0.25, 0.08)
        : 0;
      const idleFloat = reducedMotion ? 0 : Math.sin(t * 0.9) * 0.045;
      islandGroupRef.current.position.y = THREE.MathUtils.lerp(
        islandGroupRef.current.position.y,
        0.22 + scrollLift + idleFloat,
        smooth
      );

      // Combine drag yaw + subtle mouse influence
      const pointerYaw = !isMobile && !reducedMotion ? pointer.x * 0.08 : 0;
      const targetYaw = dragYawRef.current + pointerYaw;
      islandGroupRef.current.rotation.y = THREE.MathUtils.lerp(
        islandGroupRef.current.rotation.y,
        targetYaw,
        smooth
      );
    }

    // Subtle pointer camera parallax (disabled on mobile & reduced motion)
    if (!isMobile && !reducedMotion) {
      camera.position.x = THREE.MathUtils.lerp(
        camera.position.x,
        baseCameraPos.current.x + pointer.x * 0.28,
        Math.min(1, delta * 4)
      );
      camera.position.y = THREE.MathUtils.lerp(
        camera.position.y,
        baseCameraPos.current.y + pointer.y * 0.16,
        Math.min(1, delta * 4)
      );
    } else {
      camera.position.lerp(baseCameraPos.current, smooth);
    }
    camera.lookAt(0, 0.25, 0);
  });

  return (
    <group ref={islandGroupRef} position={[0, 0.22, 0]}>
      <DiscoveryIsland reducedMotion={reducedMotion} isMobile={isMobile} />

      {entries.map((entry, idx) => {
        const coords = computePortalCoordinates(idx, entries.length);
        return (
          <GamePortal
            key={entry.game.id}
            theme={entry.theme}
            position={coords.position}
            rotationY={coords.rotationY}
            isSelected={idx === selectedIndex}
            isHovered={hoveredSlug === entry.game.slug}
            reducedMotion={reducedMotion}
            revealIndex={idx}
            onHoverChange={(hovered) => onHoverSlug(hovered ? entry.game.slug : null)}
            onSelect={() => onSelectIndex(idx)}
          />
        );
      })}

      <ContactShadows
        position={[0, -2.55, 0]}
        opacity={0.28}
        scale={9.5}
        blur={2.8}
        far={4.2}
        color="#0369A1"
      />
    </group>
  );
}

export default function DiscoveryUniverseCanvas({
  entries,
  selectedIndex,
  hoveredSlug,
  resetSignal,
  scrollProgress,
  reducedMotion,
  isMobile,
  onHoverSlug,
  onSelectIndex,
}: {
  entries: DiscoveryPortalEntry[];
  selectedIndex: number;
  hoveredSlug: string | null;
  resetSignal: number;
  scrollProgress?: MotionValue<number>;
  reducedMotion: boolean;
  isMobile: boolean;
  onHoverSlug: (slug: string | null) => void;
  onSelectIndex: (index: number) => void;
}) {
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const dragYawRef = useRef(0);
  const pointerStateRef = useRef({ dragging: false, startX: 0, startYaw: 0 });

  useEffect(() => {
    return () => {
      document.body.style.cursor = 'auto';
      rendererRef.current?.dispose();
      rendererRef.current = null;
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerStateRef.current = {
      dragging: true,
      startX: e.clientX,
      startYaw: dragYawRef.current,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerStateRef.current.dragging) return;
    const dx = e.clientX - pointerStateRef.current.startX;
    dragYawRef.current = THREE.MathUtils.clamp(
      pointerStateRef.current.startYaw + dx * 0.0048,
      -0.85,
      0.85
    );
  };

  const handlePointerUp = () => {
    pointerStateRef.current.dragging = false;
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={handlePointerUp}
      className="w-full h-full touch-pan-y cursor-grab active:cursor-grabbing"
    >
      <Canvas
        shadows={!isMobile}
        dpr={isMobile ? [1, 1.25] : [1, 1.6]}
        camera={{
          position: [0, isMobile ? 2.45 : 2.15, isMobile ? 7.3 : 6.15],
          fov: 36,
        }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => {
          rendererRef.current = gl;
        }}
        className="w-full h-full"
      >
        <ambientLight intensity={0.75} color="#F0F9FF" />
        <directionalLight
          position={[5, 8, 6]}
          intensity={1.55}
          color="#FFFFFF"
          castShadow={!isMobile}
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-bias={-0.0005}
        />
        <directionalLight position={[-5, 3, -4]} intensity={0.65} color="#7DD3FC" />

        <Environment resolution={64}>
          <Lightformer form="circle" intensity={1.7} position={[3, 4, 4]} scale={4} color="#FFFFFF" />
          <Lightformer form="rect" intensity={1.1} position={[-4, 2, 2]} scale={[5, 3, 1]} color="#E0F2FE" />
          <Lightformer form="ring" intensity={0.85} position={[0, 5, -3]} scale={4} color="#BAE6FD" />
        </Environment>

        <Suspense fallback={null}>
          <DiscoveryStageRig
            entries={entries}
            selectedIndex={selectedIndex}
            hoveredSlug={hoveredSlug}
            dragYawRef={dragYawRef}
            resetSignal={resetSignal}
            scrollProgress={scrollProgress}
            reducedMotion={reducedMotion}
            isMobile={isMobile}
            onHoverSlug={onHoverSlug}
            onSelectIndex={onSelectIndex}
          />
        </Suspense>
      </Canvas>
    </div>
  );
}
