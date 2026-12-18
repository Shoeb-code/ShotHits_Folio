'use client';

import { ContactShadows, Environment, Float, Lightformer, useGLTF } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { PlayfulMascotModel } from './PlayfulMascotModel';

interface ToyPropItem {
  nodeName: string;
  position: [number, number, number];
  scale: number;
  speed: number;
  rotation: [number, number, number];
}

const DESKTOP_PROPS: ToyPropItem[] = [
  { nodeName: 'Controller', position: [-1.85, 1.0, -0.3], scale: 0.72, speed: 1.2, rotation: [0.22, 0.55, -0.14] },
  { nodeName: 'Star', position: [1.75, 1.25, -0.25], scale: 0.62, speed: 1.45, rotation: [0.1, -0.35, 0.18] },
  { nodeName: 'Dice', position: [-1.72, -0.78, 0.35], scale: 0.62, speed: 1.05, rotation: [0.42, 0.65, 0.2] },
  { nodeName: 'Rocket', position: [1.82, -0.58, 0.25], scale: 0.7, speed: 1.5, rotation: [0.12, -0.3, -0.28] },
  { nodeName: 'Coin', position: [-0.95, 1.65, -0.55], scale: 0.6, speed: 1.6, rotation: [0.18, 0.4, 0] },
];

const MOBILE_PROPS: ToyPropItem[] = [
  { nodeName: 'Controller', position: [-1.45, 0.95, -0.25], scale: 0.62, speed: 1.1, rotation: [0.22, 0.5, -0.12] },
  { nodeName: 'Star', position: [1.4, 1.1, -0.2], scale: 0.55, speed: 1.3, rotation: [0.1, -0.35, 0.15] },
];

function FloatingToyProp({
  item,
  reducedMotion,
}: {
  item: ToyPropItem;
  reducedMotion: boolean;
}) {
  const gltf = useGLTF('/models/toy-props.glb');
  const meshRef = useRef<THREE.Group>(null);

  const node = useMemo(() => {
    const found = gltf.scene.getObjectByName(item.nodeName);
    if (!found) return null;
    const cloned = found.clone(true);
    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    return cloned;
  }, [gltf.scene, item.nodeName]);

  useFrame(({ clock }) => {
    if (!meshRef.current || reducedMotion) return;
    meshRef.current.rotation.y += 0.0038 * item.speed;
    meshRef.current.rotation.z = item.rotation[2] + Math.sin(clock.getElapsedTime() * item.speed) * 0.06;
  });

  if (!node) return null;

  return (
    <Float
      speed={reducedMotion ? 0 : item.speed}
      rotationIntensity={reducedMotion ? 0 : 0.25}
      floatIntensity={reducedMotion ? 0 : 0.42}
    >
      <group
        ref={meshRef}
        position={item.position}
        scale={item.scale}
        rotation={item.rotation}
      >
        <primitive object={node} />
      </group>
    </Float>
  );
}

function HeroSceneRig({
  reducedMotion,
  isMobile,
}: {
  reducedMotion: boolean;
  isMobile: boolean;
}) {
  const propsToRender = isMobile ? MOBILE_PROPS : DESKTOP_PROPS;

  return (
    <group>
      <PlayfulMascotModel
        variant="blue"
        animation="point-left"
        scale={isMobile ? 1.05 : 1.18}
        position={[0.05, -1.08, 0.2]}
        reducedMotion={reducedMotion}
        mouseFollow={!isMobile}
      />

      {propsToRender.map((item) => (
        <FloatingToyProp key={item.nodeName} item={item} reducedMotion={reducedMotion} />
      ))}

      {/* Subtle monochromatic studio stage disc for physical grounding & depth */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.48, 0]} receiveShadow>
        <circleGeometry args={[2.1, 64]} />
        <shadowMaterial transparent opacity={0.14} color="#0C4A6E" />
      </mesh>

      <ContactShadows
        position={[0, -1.47, 0]}
        opacity={0.34}
        scale={6.2}
        blur={2.2}
        far={3.2}
        color="#0369A1"
      />
    </group>
  );
}

export default function HeroPlaygroundCanvas({
  reducedMotion = false,
  isMobile = false,
}: {
  reducedMotion?: boolean;
  isMobile?: boolean;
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
      shadows
      dpr={isMobile ? [1, 1.35] : [1, 2]}
      camera={{ position: [0, 0.35, 5.15], fov: 38 }}
      gl={{
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.05,
      }}
      onCreated={({ gl }) => {
        rendererRef.current = gl;
      }}
      className="w-full h-full"
    >
      {/* Ambient fill + hemisphere sky/ground bounce */}
      <ambientLight intensity={0.42} color="#F8FAFC" />
      <hemisphereLight args={['#E0F2FE', '#CBD5E1', 0.58]} />

      {/* Soft Key Light casting realistic shadows */}
      <directionalLight
        position={[4.5, 7, 5.5]}
        intensity={1.55}
        color="#FFFFFF"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={1}
        shadow-camera-far={20}
        shadow-camera-left={-4}
        shadow-camera-right={4}
        shadow-camera-top={4}
        shadow-camera-bottom={-4}
        shadow-bias={-0.0003}
        shadow-radius={4}
      />

      {/* Cool Sky Fill Light */}
      <directionalLight position={[-4.5, 2.5, 3]} intensity={0.55} color="#BAE6FD" />

      {/* Subtle Back Rim Light to sculpt 3D silhouette */}
      <directionalLight position={[-2.5, 4, -5]} intensity={1.1} color="#7DD3FC" />

      {/* Procedural Studio Reflections (zero external network fetches) */}
      <Environment resolution={256}>
        <Lightformer form="rect" intensity={2.0} position={[0, 5, 2]} rotation={[Math.PI / 2, 0, 0]} scale={[6, 4, 1]} color="#FFFFFF" />
        <Lightformer form="circle" intensity={1.3} position={[4, 2, 3]} scale={3.5} color="#F0F9FF" />
        <Lightformer form="rect" intensity={1.1} position={[-4, 1.5, -2]} scale={[5, 3, 1]} color="#BAE6FD" />
        <Lightformer form="rect" intensity={0.6} position={[0, -3, 2]} rotation={[-Math.PI / 2, 0, 0]} scale={[6, 4, 1]} color="#E2E8F0" />
      </Environment>

      <Suspense fallback={null}>
        <HeroSceneRig reducedMotion={reducedMotion} isMobile={isMobile} />
      </Suspense>
    </Canvas>
  );
}
