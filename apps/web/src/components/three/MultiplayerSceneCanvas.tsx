'use client';

import { ContactShadows, Environment, Float, Lightformer, useGLTF } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

function StyledMascotClone({
  bodyHex,
  shadeHex,
  position,
  rotationY,
  pose,
  reducedMotion,
}: {
  bodyHex: string;
  shadeHex: string;
  position: [number, number, number];
  rotationY: number;
  pose: 'wave-right' | 'pass-left';
  reducedMotion: boolean;
}) {
  const gltf = useGLTF('/models/playful-mascot.glb');
  const rootRef = useRef<THREE.Group>(null);

  const cloned = useMemo(() => {
    const c = gltf.scene.clone(true);
    c.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        const orig = mesh.material as THREE.MeshPhysicalMaterial;
        const mat = orig.clone();
        const hex = orig.color.getHexString().toLowerCase();
        if (hex === '0ea5e9' || mesh.name === 'Body' || mesh.name === 'HelmetCap') {
          mat.color = new THREE.Color(bodyHex);
        } else if (hex === '0369a1') {
          mat.color = new THREE.Color(shadeHex);
        } else if (mesh.name === 'AntennaBall') {
          mat.color = new THREE.Color('#38BDF8');
        }
        mesh.material = mat;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });
    return c;
  }, [gltf.scene, bodyHex, shadeHex]);

  useFrame(({ clock }) => {
    if (!rootRef.current) return;
    const t = clock.getElapsedTime();
    const head = cloned.getObjectByName('HeadGroup');
    const leftArm = cloned.getObjectByName('LeftArm');
    const rightArm = cloned.getObjectByName('RightArm');

    if (reducedMotion) {
      rootRef.current.position.y = position[1];
      return;
    }

    const phase = pose === 'wave-right' ? 0 : Math.PI * 0.65;
    rootRef.current.position.y = position[1] + Math.sin(t * 1.8 + phase) * 0.045;

    if (head) {
      head.rotation.y =
        pose === 'wave-right'
          ? 0.16 + Math.sin(t * 1.2) * 0.08
          : -0.18 + Math.cos(t * 1.1) * 0.08;
      head.rotation.z = Math.sin(t * 1.3 + phase) * 0.04;
    }

    if (leftArm && rightArm) {
      if (pose === 'wave-right') {
        rightArm.rotation.z = 1.45 + Math.sin(t * 3.6) * 0.18;
        leftArm.rotation.z = -0.25 - Math.sin(t * 1.8) * 0.08;
      } else {
        leftArm.rotation.z = -1.25 - Math.sin(t * 2.4) * 0.1;
        leftArm.rotation.x = -0.32;
        rightArm.rotation.z = 0.28 + Math.cos(t * 1.8) * 0.08;
      }
    }
  });

  return (
    <group ref={rootRef} position={position} rotation={[0, rotationY, 0]} scale={0.95}>
      <primitive object={cloned} />
    </group>
  );
}

function SharedControllerAndTokens({
  reducedMotion,
  isMobile,
}: {
  reducedMotion: boolean;
  isMobile: boolean;
}) {
  const gltf = useGLTF('/models/toy-props.glb');
  const controllerRef = useRef<THREE.Group>(null);
  const starRef = useRef<THREE.Group>(null);
  const coinRef = useRef<THREE.Group>(null);

  const { ctrlNode, starNode, coinNode } = useMemo(() => {
    const prep = (name: string) => {
      const n = gltf.scene.getObjectByName(name);
      if (!n) return null;
      const cloned = n.clone(true);
      cloned.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
      });
      return cloned;
    };
    return {
      ctrlNode: prep('Controller'),
      starNode: prep('Star'),
      coinNode: prep('Coin'),
    };
  }, [gltf.scene]);

  useFrame(({ clock }) => {
    if (reducedMotion) return;
    const t = clock.getElapsedTime();
    if (controllerRef.current) {
      // Gentle shared passing sway between the two friends
      controllerRef.current.position.x = Math.sin(t * 1.15) * 0.22;
      controllerRef.current.rotation.y = Math.sin(t * 0.85) * 0.25;
      controllerRef.current.rotation.z = Math.cos(t * 1.15) * 0.08;
    }
    if (starRef.current) {
      starRef.current.rotation.y = t * 0.7;
    }
    if (coinRef.current) {
      coinRef.current.rotation.y = -t * 0.9;
    }
  });

  return (
    <>
      {ctrlNode && (
        <Float speed={reducedMotion ? 0 : 1.5} floatIntensity={reducedMotion ? 0 : 0.25}>
          <group ref={controllerRef} position={[0, 0.35, 0.75]} scale={0.92} rotation={[0.25, 0, 0]}>
            <primitive object={ctrlNode} />
          </group>
        </Float>
      )}

      {!isMobile && starNode && (
        <Float speed={reducedMotion ? 0 : 1.8} floatIntensity={reducedMotion ? 0 : 0.35}>
          <group ref={starRef} position={[0, 1.55, -0.35]} scale={0.54}>
            <primitive object={starNode} />
          </group>
        </Float>
      )}

      {!isMobile && coinNode && (
        <Float speed={reducedMotion ? 0 : 1.6} floatIntensity={reducedMotion ? 0 : 0.35}>
          <group ref={coinRef} position={[-1.45, 1.25, 0.1]} scale={0.52}>
            <primitive object={coinNode} />
          </group>
        </Float>
      )}
    </>
  );
}

function MultiplayerDiorama({
  reducedMotion,
  isMobile,
}: {
  reducedMotion: boolean;
  isMobile: boolean;
}) {
  return (
    <group position={[0, -0.25, 0]}>
      {/* Two friendly 3D characters interacting over the shared controller */}
      <StyledMascotClone
        bodyHex="#0284C7"
        shadeHex="#0369A1"
        position={[-1.08, -0.95, -0.05]}
        rotationY={0.44}
        pose="wave-right"
        reducedMotion={reducedMotion}
      />

      <StyledMascotClone
        bodyHex="#38BDF8"
        shadeHex="#0284C7"
        position={[1.08, -0.95, 0.05]}
        rotationY={-0.46}
        pose="pass-left"
        reducedMotion={reducedMotion}
      />

      <SharedControllerAndTokens reducedMotion={reducedMotion} isMobile={isMobile} />

      {/* Subtle 3D Studio Platform */}
      <mesh position={[0, -1.39, 0]} receiveShadow>
        <cylinderGeometry args={[2.35, 2.48, 0.14, 64]} />
        <meshPhysicalMaterial color="#F1F5F9" roughness={0.65} metalness={0.05} />
      </mesh>
      <mesh position={[0, -1.31, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.32, 0.035, 16, 64]} />
        <meshPhysicalMaterial color="#BAE6FD" roughness={0.45} metalness={0.1} />
      </mesh>

      <ContactShadows
        position={[0, -1.31, 0]}
        opacity={0.32}
        scale={6.4}
        blur={2.2}
        far={3}
        color="#0369A1"
      />
    </group>
  );
}

export default function MultiplayerSceneCanvas({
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
      camera={{ position: [0, 0.55, 5.8], fov: 38 }}
      gl={{
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.04,
      }}
      onCreated={({ gl }) => {
        rendererRef.current = gl;
      }}
      className="w-full h-full"
    >
      <ambientLight intensity={0.48} color="#F8FAFC" />
      <hemisphereLight args={['#E0F2FE', '#CBD5E1', 0.55]} />

      <directionalLight
        position={[4.5, 7, 5]}
        intensity={1.5}
        color="#FFFFFF"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0003}
      />
      <directionalLight position={[-4, 2.5, 3]} intensity={0.6} color="#BAE6FD" />
      <directionalLight position={[0, 4, -5]} intensity={1.05} color="#7DD3FC" />

      <Environment resolution={128}>
        <Lightformer form="rect" intensity={1.8} position={[0, 5, 2]} rotation={[Math.PI / 2, 0, 0]} scale={[6, 4, 1]} color="#FFFFFF" />
        <Lightformer form="circle" intensity={1.2} position={[4, 2, 3]} scale={3} color="#F0F9FF" />
        <Lightformer form="rect" intensity={1.0} position={[-4, 1.5, -2]} scale={[5, 3, 1]} color="#BAE6FD" />
      </Environment>

      <Suspense fallback={null}>
        <MultiplayerDiorama reducedMotion={reducedMotion} isMobile={isMobile} />
      </Suspense>
    </Canvas>
  );
}
