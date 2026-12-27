import { Suspense } from 'react';
import { getSkinById } from '@werewolf/shared';
import * as THREE from 'three';
import { ModelErrorBoundary, NormalizedGLB } from './ModelLoader';

interface Character3DProps {
  skinId: string;
  isAlive?: boolean;
  isHighlighted?: boolean;
  isSelected?: boolean;
  isSpeaking?: boolean;
  isWolfTeammate?: boolean;
  headYaw?: number;
  showChair?: boolean;
  scale?: number;
  seed?: number;
}

function ChairSeat({ isAlive }: { isAlive: boolean }) {
  return (
    <group position={[0, 0, -0.05]}>
      {/* Cozy rustic wooden armchair with warm cushion */}
      <ModelErrorBoundary
        fallback={
          <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.45, 0.5, 0.5, 10]} />
            <meshStandardMaterial color="#5c3a21" roughness={0.9} />
          </mesh>
        }
      >
        <Suspense fallback={null}>
          <NormalizedGLB
            path="/models/props/chair_fancy.glb"
            targetHeight={1.08}
            position={[0, 0, -0.14]}
            rotationY={0}
            ghostMode={!isAlive}
          />
        </Suspense>
      </ModelErrorBoundary>

      {/* Cozy woven rug under chair */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0.06]} receiveShadow>
        <circleGeometry args={[0.78, 22]} />
        <meshStandardMaterial color={isAlive ? '#432818' : '#164e63'} roughness={0.95} />
      </mesh>
    </group>
  );
}

export function Character3D({
  skinId,
  isAlive = true,
  isHighlighted = false,
  isSelected = false,
  isSpeaking = false,
  isWolfTeammate = false,
  headYaw = 0,
  showChair = true,
  scale = 1,
  seed = 1,
}: Character3DProps) {
  const skin = getSkinById(skinId);
  const isAnimal = skin.category === 'animal';
  const targetHeight = isAnimal ? 0.96 : 1.52;
  const seatOffsetY = showChair ? (isAnimal ? 0.42 : 0.14) : 0;
  const seatOffsetZ = showChair ? (isAnimal ? -0.06 : -0.04) : 0;

  return (
    <group scale={scale}>
      {/* Interactive Target / Speaking / Wolf Teammate Aura Ring */}
      {(isSelected || isHighlighted || isSpeaking || isWolfTeammate) && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]}>
          <ringGeometry args={[0.74, 0.92, 32]} />
          <meshBasicMaterial
            color={
              isSelected
                ? '#f43f5e'
                : isWolfTeammate
                  ? '#ef4444'
                  : isSpeaking
                    ? '#22c55e'
                    : '#fbbf24'
            }
            transparent
            opacity={0.9}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* Legendary / Epic Subtle Under-Glow */}
      {skin.glowColor && isAlive && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]}>
          <ringGeometry args={[0.52, 0.72, 24]} />
          <meshBasicMaterial color={skin.glowColor} transparent opacity={0.35} side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* Real 3D Wooden Armchair */}
      {showChair && <ChairSeat isAlive={isAlive} />}

      {/* Real GLB Character or Cute Animal sitting on the chair */}
      <ModelErrorBoundary
        fallback={
          <mesh position={[0, 0.9, 0]} castShadow>
            <capsuleGeometry args={[0.28, 0.7, 6, 12]} />
            <meshStandardMaterial color={skin.accentColor} />
          </mesh>
        }
      >
        <Suspense fallback={null}>
          <NormalizedGLB
            path={skin.modelPath}
            targetHeight={targetHeight}
            position={[0, seatOffsetY, seatOffsetZ]}
            ghostMode={!isAlive}
            isSpeaking={isSpeaking}
            isAnimal={isAnimal}
            headYaw={headYaw}
            hasMandarin={skin.hasMandarin}
            seed={seed}
          />
        </Suspense>
      </ModelErrorBoundary>
    </group>
  );
}
