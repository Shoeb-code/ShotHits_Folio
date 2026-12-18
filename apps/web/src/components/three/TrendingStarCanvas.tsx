'use client';

import { Environment, Lightformer, useGLTF } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

function RotatingStar({ reducedMotion }: { reducedMotion: boolean }) {
  const gltf = useGLTF('/models/toy-props.glb');
  const groupRef = useRef<THREE.Group>(null);

  const starNode = useMemo(() => {
    const found = gltf.scene.getObjectByName('Star');
    return found ? found.clone(true) : null;
  }, [gltf.scene]);

  useFrame(({ clock }) => {
    if (!groupRef.current || reducedMotion) return;
    const t = clock.getElapsedTime();
    groupRef.current.rotation.y = t * 0.85;
    groupRef.current.position.y = Math.sin(t * 2.2) * 0.06;
  });

  if (!starNode) return null;

  return (
    <group ref={groupRef} scale={1.55}>
      <primitive object={starNode} />
    </group>
  );
}

export default function TrendingStarCanvas({ reducedMotion }: { reducedMotion: boolean }) {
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
      camera={{ position: [0, 0, 2.7], fov: 36 }}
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
      <ambientLight intensity={0.65} />
      <directionalLight position={[3, 4, 4]} intensity={1.4} color="#FFFFFF" />
      <directionalLight position={[-3, 1, -2]} intensity={0.9} color="#7DD3FC" />
      <Environment resolution={64}>
        <Lightformer form="circle" intensity={1.6} position={[2, 3, 3]} scale={3} color="#FFFFFF" />
        <Lightformer form="rect" intensity={1.0} position={[-3, 0, 2]} scale={[4, 2, 1]} color="#BAE6FD" />
      </Environment>
      <Suspense fallback={null}>
        <RotatingStar reducedMotion={reducedMotion} />
      </Suspense>
    </Canvas>
  );
}
