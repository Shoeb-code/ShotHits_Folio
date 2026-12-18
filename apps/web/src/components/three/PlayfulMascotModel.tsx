'use client';

import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { MASCOT_COLORS, type MascotVariant } from './MascotFallbackSvg';

export type MascotAnimation =
  | 'idle'
  | 'wave'
  | 'point-left'
  | 'point-right'
  | 'jump'
  | 'celebrate'
  | 'look-around';

export function PlayfulMascotModel({
  variant = 'blue',
  animation = 'idle',
  scale = 1,
  position = [0, -1.05, 0],
  reducedMotion = false,
  mouseFollow = false,
}: {
  variant?: MascotVariant;
  animation?: MascotAnimation;
  scale?: number;
  position?: [number, number, number];
  reducedMotion?: boolean;
  mouseFollow?: boolean;
}) {
  const gltf = useGLTF('/models/playful-mascot.glb');
  const rootRef = useRef<THREE.Group>(null);

  const clonedScene = useMemo(() => {
    const clone = gltf.scene.clone(true);
    const colors = MASCOT_COLORS[variant];

    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        const origMat = mesh.material as THREE.MeshPhysicalMaterial;
        const mat = origMat.clone();

        if (variant !== 'blue') {
          const hex = origMat.color.getHexString().toLowerCase();
          if (hex === '0ea5e9' || mesh.name === 'Body' || mesh.name === 'HelmetCap') {
            mat.color = new THREE.Color(colors.main);
          } else if (hex === '0369a1') {
            mat.color = new THREE.Color(colors.shade);
          } else if (mesh.name === 'AntennaBall') {
            mat.color = new THREE.Color(colors.antenna);
          }
        }

        mesh.material = mat;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });
    return clone;
  }, [gltf.scene, variant]);

  useFrame(({ clock, pointer }) => {
    if (!rootRef.current) return;
    const t = clock.getElapsedTime();
    const head = clonedScene.getObjectByName('HeadGroup');
    const leftArm = clonedScene.getObjectByName('LeftArm');
    const rightArm = clonedScene.getObjectByName('RightArm');
    const leftLeg = clonedScene.getObjectByName('LeftLeg');
    const rightLeg = clonedScene.getObjectByName('RightLeg');

    if (reducedMotion) {
      rootRef.current.position.y = position[1];
      if (leftArm) leftArm.rotation.z = animation === 'point-left' ? -1.15 : 0;
      if (rightArm) rightArm.rotation.z = animation === 'point-right' ? 1.15 : 0;
      return;
    }

    // Subtle natural breathing & hover float
    rootRef.current.position.y = position[1] + Math.sin(t * 1.9) * 0.055;

    const targetBodyYaw =
      animation === 'point-left'
        ? -0.22 + (mouseFollow ? pointer.x * 0.18 : 0)
        : animation === 'point-right'
          ? 0.22 + (mouseFollow ? pointer.x * 0.18 : 0)
          : mouseFollow
            ? pointer.x * 0.2
            : Math.sin(t * 0.7) * 0.1;

    rootRef.current.rotation.y = THREE.MathUtils.lerp(rootRef.current.rotation.y, targetBodyYaw, 0.06);

    if (head) {
      head.rotation.z = Math.sin(t * 1.4) * 0.035;
      const targetHeadYaw =
        animation === 'look-around'
          ? Math.sin(t * 1.7) * 0.38
          : (mouseFollow ? pointer.x * 0.26 : 0) +
            (animation === 'point-left' ? -0.14 : animation === 'point-right' ? 0.14 : 0);
      const targetHeadPitch = mouseFollow ? -pointer.y * 0.14 : Math.sin(t * 1.1) * 0.03;

      head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, targetHeadYaw, 0.08);
      head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, targetHeadPitch, 0.08);
    }

    if (leftArm && rightArm) {
      if (animation === 'wave') {
        rightArm.rotation.z = 1.85 + Math.sin(t * 5.8) * 0.28;
        leftArm.rotation.z = Math.sin(t * 1.8) * 0.06;
      } else if (animation === 'point-left') {
        leftArm.rotation.z = -1.25 - Math.sin(t * 2.8) * 0.08;
        leftArm.rotation.x = -0.35;
        rightArm.rotation.z = 0.08 + Math.sin(t * 1.8) * 0.06;
      } else if (animation === 'point-right') {
        rightArm.rotation.z = 1.25 + Math.sin(t * 2.8) * 0.08;
        rightArm.rotation.x = -0.35;
        leftArm.rotation.z = -0.08 - Math.sin(t * 1.8) * 0.06;
      } else if (animation === 'jump') {
        rootRef.current.position.y = position[1] + Math.abs(Math.sin(t * 3.5)) * 0.28;
        leftArm.rotation.z = -1.5;
        rightArm.rotation.z = 1.5;
      } else if (animation === 'celebrate') {
        rootRef.current.position.y = position[1] + Math.abs(Math.sin(t * 4.2)) * 0.22;
        leftArm.rotation.z = -1.6 + Math.sin(t * 6.5) * 0.2;
        rightArm.rotation.z = 1.6 + Math.cos(t * 6.5) * 0.2;
      } else {
        leftArm.rotation.z = -Math.sin(t * 1.9) * 0.1;
        rightArm.rotation.z = Math.sin(t * 1.9) * 0.1;
      }
    }

    if (leftLeg && rightLeg && (animation === 'jump' || animation === 'celebrate')) {
      leftLeg.rotation.x = Math.sin(t * 4.8) * 0.16;
      rightLeg.rotation.x = -Math.sin(t * 4.8) * 0.16;
    }
  });

  return (
    <group ref={rootRef} position={position} scale={scale}>
      <primitive object={clonedScene} />
    </group>
  );
}
