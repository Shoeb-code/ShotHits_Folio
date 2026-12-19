'use client';

import { useGLTF } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { PortalThemeKey } from './discovery-logic';

export function GamePortal({
  theme,
  position,
  rotationY,
  isSelected,
  isHovered,
  reducedMotion,
  revealIndex,
  onHoverChange,
  onSelect,
}: {
  theme: PortalThemeKey;
  position: [number, number, number];
  rotationY: number;
  isSelected: boolean;
  isHovered: boolean;
  reducedMotion: boolean;
  revealIndex: number;
  onHoverChange: (hovered: boolean) => void;
  onSelect: () => void;
}) {
  const gltf = useGLTF('/models/discovery-island.glb');
  const groupRef = useRef<THREE.Group>(null);
  const sculptureRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const coreMatRef = useRef<THREE.MeshPhysicalMaterial>(null);

  const themeSculpture = useMemo(() => {
    const found = gltf.scene.getObjectByName(`Theme-${theme}`);
    if (!found) return null;
    const cloned = found.clone(true);
    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    return cloned;
  }, [gltf.scene, theme]);

  const active = isSelected || isHovered;

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    if (groupRef.current) {
      const targetScale = active ? 1.12 : 0.96;
      const targetY = active ? position[1] + 0.14 : position[1] + (reducedMotion ? 0 : Math.sin(t * 1.3 + revealIndex) * 0.03);
      const targetZ = active ? position[2] + 0.18 : position[2];
      const lerpAlpha = Math.min(1, delta * 7);
      groupRef.current.scale.setScalar(
        THREE.MathUtils.lerp(groupRef.current.scale.x, targetScale, lerpAlpha)
      );
      groupRef.current.position.y = THREE.MathUtils.lerp(groupRef.current.position.y, targetY, lerpAlpha);
      groupRef.current.position.z = THREE.MathUtils.lerp(groupRef.current.position.z, targetZ, lerpAlpha);
    }

    if (sculptureRef.current && !reducedMotion) {
      sculptureRef.current.rotation.y = t * (active ? 1.05 : 0.52) + revealIndex;
      sculptureRef.current.position.y = 0.62 + Math.sin(t * 1.8 + revealIndex) * 0.04;
    }

    if (ringRef.current && !reducedMotion) {
      ringRef.current.rotation.z = Math.sin(t * 0.9 + revealIndex) * (active ? 0.16 : 0.06);
    }

    if (coreMatRef.current) {
      const targetEmissive = isSelected ? 0.65 : isHovered ? 0.5 : 0.2;
      coreMatRef.current.emissiveIntensity = THREE.MathUtils.lerp(
        coreMatRef.current.emissiveIntensity,
        targetEmissive,
        Math.min(1, delta * 8)
      );
    }
  });

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    document.body.style.cursor = 'pointer';
    onHoverChange(true);
  };

  const handlePointerOut = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    document.body.style.cursor = 'auto';
    onHoverChange(false);
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelect();
  };

  return (
    <group
      ref={groupRef}
      position={position}
      rotation={[0, rotationY, 0]}
      onPointerOver={handlePointerOver}
      onPointerOut={handlePointerOut}
      onClick={handleClick}
    >
      {/* Portal Stone & Ceramic Pedestal */}
      <mesh position={[0, 0.08, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[0.42, 0.52, 0.16, 28]} />
        <meshPhysicalMaterial
          color={active ? '#E0F2FE' : '#F8FAFC'}
          roughness={0.35}
          metalness={0.05}
          clearcoat={0.25}
        />
      </mesh>

      {/* Active Ground Ring Highlight */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.165, 0]}>
        <ringGeometry args={[0.31, 0.4, 32]} />
        <meshBasicMaterial
          color={active ? '#0284C7' : '#7DD3FC'}
          transparent
          opacity={active ? 0.92 : 0.45}
        />
      </mesh>

      {/* Outer Arch Ring */}
      <mesh ref={ringRef} position={[0, 0.62, 0]} castShadow>
        <torusGeometry args={[0.44, active ? 0.068 : 0.055, 18, 42]} />
        <meshPhysicalMaterial
          color={active ? '#0284C7' : '#0369A1'}
          roughness={0.24}
          metalness={0.35}
          clearcoat={0.6}
        />
      </mesh>

      {/* Translucent Portal Core Disc */}
      <mesh position={[0, 0.62, -0.02]}>
        <circleGeometry args={[0.39, 32]} />
        <meshPhysicalMaterial
          ref={coreMatRef}
          color="#BAE6FD"
          emissive="#0284C7"
          emissiveIntensity={0.2}
          roughness={0.15}
          metalness={0.1}
          transparent
          opacity={active ? 0.62 : 0.34}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Game-Specific 3D Miniature Object Inside Portal */}
      {themeSculpture && (
        <group ref={sculptureRef} position={[0, 0.62, 0.06]} scale={1.08}>
          <primitive object={themeSculpture} />
        </group>
      )}
    </group>
  );
}
