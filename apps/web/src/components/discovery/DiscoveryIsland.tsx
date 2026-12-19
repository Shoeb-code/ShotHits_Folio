'use client';

import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import React, { useMemo } from 'react';
import * as THREE from 'three';

export function DiscoveryIsland({
  reducedMotion,
  isMobile,
}: {
  reducedMotion: boolean;
  isMobile: boolean;
}) {
  const gltf = useGLTF('/models/discovery-island.glb');

  const islandScene = useMemo(() => {
    const clone = gltf.scene.clone(true);
    const templates = clone.getObjectByName('PortalThemes');
    if (templates) {
      templates.visible = false;
    }

    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = !isMobile;
        child.receiveShadow = true;
      }
    });
    return clone;
  }, [gltf.scene, isMobile]);

  useFrame(({ clock }) => {
    if (reducedMotion) return;
    const t = clock.getElapsedTime();

    const crystal = islandScene.getObjectByName('CompassCrystal');
    if (crystal) {
      crystal.rotation.y = t * 0.55;
      crystal.position.y = 0.88 + Math.sin(t * 1.4) * 0.05;
    }

    const outerGimbal = islandScene.getObjectByName('BeaconGimbalOuter');
    if (outerGimbal) {
      outerGimbal.rotation.y = t * 0.35;
      outerGimbal.rotation.z = 0.35 + Math.sin(t * 0.7) * 0.08;
    }

    const innerGimbal = islandScene.getObjectByName('BeaconGimbalInner');
    if (innerGimbal) {
      innerGimbal.rotation.x = -0.55 + Math.cos(t * 0.8) * 0.1;
      innerGimbal.rotation.y = -t * 0.45;
    }

    for (let i = 0; i < 3; i++) {
      const rock = islandScene.getObjectByName(`FloatingRock-${i}`);
      if (rock) {
        rock.position.y += Math.sin(t * 1.2 + i * 2.1) * 0.0008;
        rock.rotation.y = t * (0.18 + i * 0.06);
      }
    }
  });

  return <primitive object={islandScene} />;
}
