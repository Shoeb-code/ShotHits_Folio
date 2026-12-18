'use client';

import { ContactShadows, Environment, Float, Lightformer, useGLTF } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

function CozyLoungeDiorama({
  reducedMotion,
  isMobile,
}: {
  reducedMotion: boolean;
  isMobile: boolean;
}) {
  const loungeGltf = useGLTF('/models/cozy-lounge.glb');
  const propsGltf = useGLTF('/models/toy-props.glb');
  const rigRef = useRef<THREE.Group>(null);
  const ctrlRef = useRef<THREE.Group>(null);
  const starRef = useRef<THREE.Group>(null);

  const loungeScene = useMemo(() => {
    const cloned = loungeGltf.scene.clone(true);
    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    return cloned;
  }, [loungeGltf.scene]);

  const { controllerNode, starNode } = useMemo(() => {
    const prep = (name: string) => {
      const found = propsGltf.scene.getObjectByName(name);
      if (!found) return null;
      const cloned = found.clone(true);
      cloned.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
      });
      return cloned;
    };
    return {
      controllerNode: prep('Controller'),
      starNode: prep('Star'),
    };
  }, [propsGltf.scene]);

  useFrame(({ clock, pointer }) => {
    if (reducedMotion) return;
    const t = clock.getElapsedTime();

    // Very calm restrained parallax on desktop
    if (rigRef.current && !isMobile) {
      rigRef.current.rotation.y = THREE.MathUtils.lerp(
        rigRef.current.rotation.y,
        -0.18 + pointer.x * 0.1,
        0.04
      );
    }

    // Gentle rising steam puffs over the coffee mug
    for (let s = 0; s < 3; s++) {
      const puff = loungeScene.getObjectByName(`SteamPuff-${s}`);
      if (puff) {
        const cycle = (t * 0.45 + s * 0.33) % 1;
        puff.position.y = 0.25 + cycle * 0.28;
        puff.position.x = Math.sin(t * 1.4 + s) * 0.025;
        const scale = 0.75 + Math.sin(cycle * Math.PI) * 0.45;
        puff.scale.setScalar(scale);
      }
    }

    if (ctrlRef.current) {
      ctrlRef.current.rotation.y = 0.38 + Math.sin(t * 0.75) * 0.12;
    }
    if (starRef.current) {
      starRef.current.rotation.y = t * 0.45;
    }
  });

  return (
    <group ref={rigRef} position={[0, 0.1, 0]} rotation={[0, -0.18, 0]}>
      <primitive object={loungeScene} />

      {/* Controller resting gently near the lounge chair & side table */}
      {controllerNode && (
        <Float speed={reducedMotion ? 0 : 1.0} floatIntensity={reducedMotion ? 0 : 0.12}>
          <group
            ref={ctrlRef}
            position={[0.96, -0.24, 0.34]}
            rotation={[-0.35, 0.38, 0.08]}
            scale={0.34}
          >
            <primitive object={controllerNode} />
          </group>
        </Float>
      )}

      {/* Calm floating star above the miniature game portal */}
      {!isMobile && starNode && (
        <Float speed={reducedMotion ? 0 : 1.15} floatIntensity={reducedMotion ? 0 : 0.22}>
          <group ref={starRef} position={[0.55, 0.32, -0.68]} scale={0.42}>
            <primitive object={starNode} />
          </group>
        </Float>
      )}

      <ContactShadows
        position={[0, -1.04, 0]}
        opacity={0.28}
        scale={6}
        blur={2.4}
        far={2.8}
        color="#0369A1"
      />
    </group>
  );
}

export default function RelaxationSceneCanvas({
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
      dpr={isMobile ? [1, 1.35] : [1, 1.85]}
      camera={{ position: [0.3, 1.15, 4.9], fov: 37 }}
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
      <ambientLight intensity={0.5} color="#F8FAFC" />
      <hemisphereLight args={['#E0F2FE', '#CBD5E1', 0.58]} />

      <directionalLight
        position={[4.5, 6.5, 5]}
        intensity={1.45}
        color="#FFFFFF"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0003}
      />
      <directionalLight position={[-4, 3, 2]} intensity={0.55} color="#BAE6FD" />
      <directionalLight position={[-1, 4, -5]} intensity={0.9} color="#7DD3FC" />

      <Environment resolution={128}>
        <Lightformer form="rect" intensity={1.7} position={[0, 5, 2]} rotation={[Math.PI / 2, 0, 0]} scale={[6, 4, 1]} color="#FFFFFF" />
        <Lightformer form="circle" intensity={1.1} position={[4, 2, 3]} scale={3} color="#F0F9FF" />
        <Lightformer form="rect" intensity={0.9} position={[-4, 1.5, -2]} scale={[5, 3, 1]} color="#BAE6FD" />
      </Environment>

      <Suspense fallback={null}>
        <CozyLoungeDiorama reducedMotion={reducedMotion} isMobile={isMobile} />
      </Suspense>
    </Canvas>
  );
}
