import { Suspense } from 'react';
import { getPetById } from '@werewolf/shared';
import * as THREE from 'three';
import { ModelErrorBoundary, NormalizedGLB } from './ModelLoader';

interface Pet3DProps {
  petId: string;
  position?: [number, number, number];
  scale?: number;
  ghostMode?: boolean;
  seed?: number;
}

export function Pet3D({
  petId,
  position = [0.95, 0, 0.35],
  scale = 1,
  ghostMode = false,
  seed = 3,
}: Pet3DProps) {
  const pet = getPetById(petId);
  if (!pet.modelPath) return null;

  return (
    <group position={position} scale={scale}>
      {/* Cozy mini pet cushion + soft aura */}
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <cylinderGeometry args={[0.34, 0.38, 0.08, 16]} />
        <meshStandardMaterial color="#3b281d" roughness={0.9} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.085, 0]}>
        <ringGeometry args={[0.26, 0.36, 20]} />
        <meshBasicMaterial
          color={pet.glowColor}
          transparent
          opacity={ghostMode ? 0.14 : 0.45}
          side={THREE.DoubleSide}
        />
      </mesh>

      <ModelErrorBoundary fallback={null}>
        <Suspense fallback={null}>
          <NormalizedGLB
            path={pet.modelPath}
            targetHeight={0.62}
            position={[0, 0.08, 0]}
            ghostMode={ghostMode}
            isAnimal
            hasMandarin={pet.hasMandarin}
            seed={seed + 17}
          />
        </Suspense>
      </ModelErrorBoundary>
    </group>
  );
}
