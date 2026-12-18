'use client';

import { Environment, Lightformer, useGLTF } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

function FloatingController({ reducedMotion }: { reducedMotion: boolean }) {
  const gltf = useGLTF('/models/toy-props.glb');
  const ref = useRef<THREE.Group>(null);

  const node = useMemo(() => {
    const found = gltf.scene.getObjectByName('Controller');
    return found ? found.clone(true) : null;
  }, [gltf.scene]);

  useFrame(({ clock }) => {
    if (!ref.current || reducedMotion) return;
    const t = clock.getElapsedTime();
    ref.current.rotation.y = Math.sin(t * 1.1) * 0.35;
    ref.current.rotation.z = -0.1 + Math.cos(t * 1.4) * 0.06;
    ref.current.position.y = Math.sin(t * 2.0) * 0.05;
  });

  if (!node) return null;

  return (
    <group ref={ref} scale={1.45} rotation={[0.22, 0.25, -0.08]}>
      <primitive object={node} />
    </group>
  );
}

export default function CategoryControllerCanvas({ reducedMotion }: { reducedMotion: boolean }) {
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);

  useEffect(() => {
    return () => {
      rendererRef.current?.dispose();
      rendererRef.current = null;
    };
  }, []);

  return (
    <Canvas
      dpr={[1, 1.75]}
      camera={{ position: [0, 0.15, 2.8], fov: 36 }}
      gl={{
        antialias: true,
        alpha: true,
        toneMapping: THREE.ACESFilmicToneMapping,
      }}
      onCreated={({ gl }) => {
        rendererRef.current = gl;
      }}
      className="w-full h-full"
    >
      <ambientLight intensity={0.7} />
      <directionalLight position={[3, 4, 4]} intensity={1.4} color="#FFFFFF" />
      <directionalLight position={[-3, 1, -2]} intensity={0.85} color="#7DD3FC" />
      <Environment resolution={64}>
        <Lightformer form="circle" intensity={1.5} position={[2, 3, 3]} scale={3} color="#FFFFFF" />
        <Lightformer form="rect" intensity={0.9} position={[-3, 0, 2]} scale={[4, 2, 1]} color="#BAE6FD" />
      </Environment>
      <Suspense fallback={null}>
        <FloatingController reducedMotion={reducedMotion} />
      </Suspense>
    </Canvas>
  );
}
