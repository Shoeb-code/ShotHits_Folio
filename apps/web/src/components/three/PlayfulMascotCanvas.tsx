'use client';

import { ContactShadows, Environment, Lightformer } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import React, { Suspense, useEffect, useRef } from 'react';
import type * as THREE from 'three';
import type { MascotVariant } from './MascotFallbackSvg';
import { PlayfulMascotModel, type MascotAnimation } from './PlayfulMascotModel';

export default function PlayfulMascotCanvas({
  variant,
  animation,
  reducedMotion,
}: {
  variant: MascotVariant;
  animation: MascotAnimation;
  reducedMotion: boolean;
}) {
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);

  useEffect(() => {
    return () => {
      rendererRef.current?.dispose();
      rendererRef.current = null;
    };
  }, []);

  return (
    <Canvas
      dpr={[1, 1.5]}
      camera={{ position: [0, 0.25, 3.8], fov: 36 }}
      gl={{ antialias: true, alpha: true }}
      onCreated={({ gl }) => {
        rendererRef.current = gl;
      }}
      className="w-full h-full"
    >
      <ambientLight intensity={0.9} />
      <directionalLight position={[3, 5, 4]} intensity={1.3} />
      <Environment resolution={64}>
        <Lightformer form="circle" intensity={1.4} position={[2, 3, 3]} scale={3} color="#FFFFFF" />
        <Lightformer form="rect" intensity={0.9} position={[-3, 1, 2]} scale={[4, 2, 1]} color="#EDE9FE" />
      </Environment>
      <Suspense fallback={null}>
        <PlayfulMascotModel
          variant={variant}
          animation={animation}
          scale={1.08}
          position={[0, -0.95, 0]}
          reducedMotion={reducedMotion}
        />
        <ContactShadows position={[0, -1.25, 0]} opacity={0.22} scale={4} blur={2} far={2} />
      </Suspense>
    </Canvas>
  );
}
