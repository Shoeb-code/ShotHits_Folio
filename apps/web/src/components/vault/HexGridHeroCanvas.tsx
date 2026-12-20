'use client';

import { Canvas, useFrame } from '@react-three/fiber';
import React, { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';

const INITIAL_ACTIVE = new Set([0, 2, 5, 6, 9, 10, 13, 15]);

function VaultRing({
  radius,
  tube,
  color,
  speed,
  tiltX,
  tiltY,
  reducedMotion,
}: {
  radius: number;
  tube: number;
  color: string;
  speed: number;
  tiltX: number;
  tiltY: number;
  reducedMotion: boolean;
}) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((_, delta) => {
    if (!ref.current || reducedMotion) return;
    ref.current.rotation.z += delta * speed;
  });
  return (
    <mesh ref={ref} rotation={[tiltX, tiltY, 0]} position={[0, 0, -1.6]}>
      <torusGeometry args={[radius, tube, 16, 48]} />
      <meshStandardMaterial
        color={color}
        emissive={color}
        emissiveIntensity={0.45}
        metalness={0.88}
        roughness={0.22}
      />
    </mesh>
  );
}

function FloatingParticles({ reducedMotion }: { reducedMotion: boolean }) {
  const groupRef = useRef<THREE.Group>(null);
  const particles = useMemo(
    () =>
      Array.from({ length: 24 }, (_, i) => ({
        x: ((i * 37) % 100) / 14 - 3.5,
        y: ((i * 53) % 100) / 18 - 2.6,
        z: ((i * 29) % 100) / 30 - 1.8,
        s: 0.035 + (i % 4) * 0.015,
      })),
    []
  );

  useFrame((state) => {
    if (!groupRef.current || reducedMotion) return;
    groupRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.25) * 0.16;
    groupRef.current.position.y = Math.sin(state.clock.elapsedTime * 0.6) * 0.12;
  });

  return (
    <group ref={groupRef}>
      {particles.map((p, idx) => (
        <mesh key={idx} position={[p.x, p.y, p.z]}>
          <octahedronGeometry args={[p.s, 0]} />
          <meshStandardMaterial
            color="#38BDF8"
            emissive="#06B6D4"
            emissiveIntensity={1.2}
          />
        </mesh>
      ))}
    </group>
  );
}

function VaultGridScene({ reducedMotion }: { reducedMotion: boolean }) {
  const gridGroupRef = useRef<THREE.Group>(null);
  const [activeSet, setActiveSet] = useState<Set<number>>(() => new Set(INITIAL_ACTIVE));
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  useFrame((state) => {
    if (!gridGroupRef.current || reducedMotion) return;
    const t = state.clock.elapsedTime;
    gridGroupRef.current.rotation.y = -0.28 + Math.sin(t * 0.55) * 0.1;
    gridGroupRef.current.rotation.x = 0.22 + Math.cos(t * 0.45) * 0.05;
    gridGroupRef.current.position.y = Math.sin(t * 0.85) * 0.1;
  });

  const toggleTile = (idx: number) => {
    const r = Math.floor(idx / 4);
    const c = idx % 4;
    const next = new Set(activeSet);
    const dirs = [
      [0, 0],
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < 4 && nc >= 0 && nc < 4) {
        const nIdx = nr * 4 + nc;
        if (next.has(nIdx)) next.delete(nIdx);
        else next.add(nIdx);
      }
    }
    setActiveSet(next);
  };

  return (
    <>
      <color attach="background" args={['#050A15']} />
      <fog attach="fog" args={['#050A15', 7, 17]} />
      <ambientLight intensity={0.45} />
      <directionalLight position={[4, 6, 5]} intensity={1.8} color="#E0F2FE" />
      <pointLight position={[-3, -2, 3]} intensity={1.6} color="#06B6D4" />
      <pointLight position={[3, 3, -2]} intensity={1.2} color="#6366F1" />

      {/* Background Futuristic Vault Iris Rings */}
      <VaultRing
        radius={3.15}
        tube={0.08}
        color="#1E293B"
        speed={0.18}
        tiltX={0.16}
        tiltY={-0.25}
        reducedMotion={reducedMotion}
      />
      <VaultRing
        radius={2.62}
        tube={0.045}
        color="#06B6D4"
        speed={-0.26}
        tiltX={0.18}
        tiltY={-0.22}
        reducedMotion={reducedMotion}
      />

      <FloatingParticles reducedMotion={reducedMotion} />

      {/* Dimensional 4x4 Interactive Metallic Grid */}
      <group ref={gridGroupRef} rotation={[0.22, -0.28, 0]} position={[0, 0.05, 0.3]}>
        {/* Metallic Base Chassis */}
        <mesh position={[0, 0, -0.24]}>
          <boxGeometry args={[3.75, 3.75, 0.2]} />
          <meshStandardMaterial color="#0B1324" metalness={0.86} roughness={0.28} />
        </mesh>

        {/* Glowing Cyan Frame Trim */}
        <mesh position={[0, 0, -0.14]}>
          <boxGeometry args={[3.86, 3.86, 0.06]} />
          <meshStandardMaterial
            color="#0EA5E9"
            emissive="#06B6D4"
            emissiveIntensity={0.45}
            metalness={0.8}
            roughness={0.2}
          />
        </mesh>

        {/* Circuit Trace Rails */}
        {[-1.23, -0.41, 0.41, 1.23].map((pos, idx) => (
          <React.Fragment key={idx}>
            <mesh position={[pos, 0, -0.1]}>
              <boxGeometry args={[0.04, 3.35, 0.04]} />
              <meshStandardMaterial color="#0891B2" emissive="#06B6D4" emissiveIntensity={0.6} />
            </mesh>
            <mesh position={[0, pos, -0.1]}>
              <boxGeometry args={[3.35, 0.04, 0.04]} />
              <meshStandardMaterial color="#0891B2" emissive="#06B6D4" emissiveIntensity={0.6} />
            </mesh>
          </React.Fragment>
        ))}

        {/* 16 Interactive Metallic Tiles */}
        {Array.from({ length: 16 }, (_, idx) => {
          const r = Math.floor(idx / 4);
          const c = idx % 4;
          const x = (c - 1.5) * 0.82;
          const y = (1.5 - r) * 0.82;
          const active = activeSet.has(idx);
          const hovered = hoveredIdx === idx;
          const zOffset = active ? 0.12 : hovered ? 0.05 : 0;

          return (
            <group key={idx} position={[x, y, zOffset]}>
              <mesh
                onClick={(e) => {
                  e.stopPropagation();
                  toggleTile(idx);
                }}
                onPointerOver={(e) => {
                  e.stopPropagation();
                  setHoveredIdx(idx);
                }}
                onPointerOut={() => setHoveredIdx((prev) => (prev === idx ? null : prev))}
              >
                <boxGeometry args={[0.68, 0.68, 0.18]} />
                <meshStandardMaterial
                  color={active ? '#0891B2' : hovered ? '#273549' : '#172235'}
                  emissive={active ? '#06B6D4' : '#000000'}
                  emissiveIntensity={active ? 0.72 : 0}
                  metalness={0.82}
                  roughness={active ? 0.18 : 0.34}
                />
              </mesh>
              {/* Inner glowing node */}
              <mesh position={[0, 0, 0.1]}>
                <cylinderGeometry args={[0.14, 0.14, 0.03, 6]} />
                <meshStandardMaterial
                  color={active ? '#A5F3FC' : '#334155'}
                  emissive={active ? '#22D3EE' : '#000000'}
                  emissiveIntensity={active ? 1.4 : 0}
                />
              </mesh>
            </group>
          );
        })}
      </group>
    </>
  );
}

export function HexGridHeroCanvas({ reducedMotion = false }: { reducedMotion?: boolean }) {
  return (
    <div className="relative w-full aspect-[4/3] sm:aspect-[16/11] rounded-3xl overflow-hidden border border-cyan-500/25 bg-[#050A15] shadow-[0_28px_70px_-20px_rgba(6,182,212,0.35)]">
      <Canvas
        dpr={[1, 1.75]}
        camera={{ position: [0, 0.15, 6.2], fov: 42 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <VaultGridScene reducedMotion={reducedMotion} />
      </Canvas>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 p-4 flex items-center justify-between bg-gradient-to-t from-[#050A15]/90 via-[#050A15]/35 to-transparent">
        <span className="text-[11px] font-bold tracking-[0.14em] uppercase text-cyan-300/90">
          Interactive 3D Circuit Matrix &middot; Click Tiles
        </span>
        <span className="text-[11px] font-mono text-slate-400">4&times;4 ORTHOGONAL LOCK</span>
      </div>
    </div>
  );
}
