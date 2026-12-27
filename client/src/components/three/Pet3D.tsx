import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { getPetById } from '@werewolf/shared';
import * as THREE from 'three';

interface Pet3DProps {
  petId: string;
  position?: [number, number, number];
  scale?: number;
  ghostMode?: boolean;
}

export function Pet3D({ petId, position = [0.85, 0, 0.25], scale = 1, ghostMode = false }: Pet3DProps) {
  const pet = getPetById(petId);
  const groupRef = useRef<THREE.Group>(null);
  const tailRef = useRef<THREE.Mesh>(null);
  const leftWingRef = useRef<THREE.Mesh>(null);
  const rightWingRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (!groupRef.current) return;

    if (pet.species === 'dragon' || pet.species === 'cat') {
      // Levitating magical companions
      groupRef.current.position.y = position[1] + 0.52 + Math.sin(t * 2.6) * 0.14;
      groupRef.current.rotation.y = Math.sin(t * 1.1) * 0.28;
    } else if (pet.species === 'crow' || pet.species === 'owl') {
      // Gentle perch bobbing & curious head look
      groupRef.current.position.y = position[1] + Math.abs(Math.sin(t * 1.9)) * 0.04;
      groupRef.current.rotation.y = Math.sin(t * 1.4) * 0.35;
    } else {
      // Ground wolf/fox idle breathing
      groupRef.current.position.y = position[1] + Math.sin(t * 3.1) * 0.025;
    }

    if (tailRef.current) {
      tailRef.current.rotation.z = Math.sin(t * 7) * 0.35;
    }
    if (leftWingRef.current && rightWingRef.current) {
      const flap = Math.sin(t * 7.5) * 0.45;
      leftWingRef.current.rotation.z = 0.25 + flap;
      rightWingRef.current.rotation.z = -0.25 - flap;
    }
  });

  if (pet.species === 'none') return null;

  const opacity = ghostMode ? 0.32 : 1;
  const transparent = ghostMode || pet.species === 'wolf' || pet.species === 'cat';
  const baseOpacity = ghostMode ? 0.32 : pet.species === 'wolf' ? 0.88 : 1;

  return (
    <group ref={groupRef} position={position} scale={scale}>
      {/* Soft magical halo beneath pet */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[0.16, 0.28, 20]} />
        <meshBasicMaterial color={pet.glowColor} transparent opacity={ghostMode ? 0.14 : 0.35} side={THREE.DoubleSide} />
      </mesh>

      {/* SPIRIT WOLF or EMBER FOX */}
      {(pet.species === 'wolf' || pet.species === 'fox') && (
        <group>
          {/* Body */}
          <mesh position={[0, 0.24, 0]} castShadow>
            <boxGeometry args={[0.26, 0.22, 0.44]} />
            <meshStandardMaterial
              color={pet.bodyColor}
              emissive={pet.glowColor}
              emissiveIntensity={pet.species === 'wolf' ? 0.45 : 0.22}
              transparent={transparent}
              opacity={baseOpacity}
              roughness={0.4}
            />
          </mesh>
          {/* Chest tuft */}
          <mesh position={[0, 0.24, 0.2]}>
            <sphereGeometry args={[0.13, 10, 10]} />
            <meshStandardMaterial color={pet.accentColor} transparent={transparent} opacity={baseOpacity} />
          </mesh>
          {/* Head */}
          <mesh position={[0, 0.41, 0.2]} castShadow>
            <boxGeometry args={[0.22, 0.2, 0.22]} />
            <meshStandardMaterial
              color={pet.bodyColor}
              emissive={pet.glowColor}
              emissiveIntensity={pet.species === 'wolf' ? 0.4 : 0.15}
              transparent={transparent}
              opacity={baseOpacity}
            />
          </mesh>
          {/* Snout */}
          <mesh position={[0, 0.37, 0.34]}>
            <boxGeometry args={[0.11, 0.09, 0.12]} />
            <meshStandardMaterial color={pet.accentColor} transparent={transparent} opacity={baseOpacity} />
          </mesh>
          {/* Pointy Ears */}
          <mesh position={[-0.08, 0.55, 0.18]} rotation={[0, 0, 0.18]}>
            <coneGeometry args={[0.055, 0.14, 4]} />
            <meshStandardMaterial color={pet.bodyColor} />
          </mesh>
          <mesh position={[0.08, 0.55, 0.18]} rotation={[0, 0, -0.18]}>
            <coneGeometry args={[0.055, 0.14, 4]} />
            <meshStandardMaterial color={pet.bodyColor} />
          </mesh>
          {/* Glowing Eyes */}
          <mesh position={[-0.06, 0.43, 0.315]}>
            <sphereGeometry args={[0.025, 8, 8]} />
            <meshBasicMaterial color={pet.species === 'fox' ? '#fde047' : '#ffffff'} />
          </mesh>
          <mesh position={[0.06, 0.43, 0.315]}>
            <sphereGeometry args={[0.025, 8, 8]} />
            <meshBasicMaterial color={pet.species === 'fox' ? '#fde047' : '#ffffff'} />
          </mesh>
          {/* Legs */}
          {[-0.08, 0.08].map((lx) =>
            [-0.14, 0.14].map((lz) => (
              <mesh key={`${lx}_${lz}`} position={[lx, 0.09, lz]} castShadow>
                <boxGeometry args={[0.07, 0.18, 0.07]} />
                <meshStandardMaterial color={pet.bodyColor} transparent={transparent} opacity={baseOpacity} />
              </mesh>
            ))
          )}
          {/* Fluffy wagging tail */}
          <mesh ref={tailRef} position={[0, 0.34, -0.28]} rotation={[-0.6, 0, 0]}>
            <coneGeometry args={[0.09, 0.32, 8]} />
            <meshStandardMaterial
              color={pet.species === 'fox' ? '#fb923c' : pet.accentColor}
              emissive={pet.glowColor}
              emissiveIntensity={0.6}
            />
          </mesh>
        </group>
      )}

      {/* SHADOW CROW or MOON OWL */}
      {(pet.species === 'crow' || pet.species === 'owl') && (
        <group>
          {/* Wooden Perch Post */}
          <mesh position={[0, 0.25, 0]} castShadow>
            <cylinderGeometry args={[0.04, 0.055, 0.5, 8]} />
            <meshStandardMaterial color="#4a3525" roughness={0.9} />
          </mesh>
          {/* Plump Bird Body */}
          <mesh position={[0, 0.62, 0]} castShadow>
            <sphereGeometry args={[0.17, 14, 14]} />
            <meshStandardMaterial color={pet.bodyColor} roughness={0.5} transparent={ghostMode} opacity={opacity} />
          </mesh>
          {/* Head */}
          <mesh position={[0, 0.81, 0.04]} castShadow>
            <sphereGeometry args={[0.13, 12, 12]} />
            <meshStandardMaterial color={pet.bodyColor} roughness={0.5} transparent={ghostMode} opacity={opacity} />
          </mesh>
          {/* Beak */}
          <mesh position={[0, 0.79, 0.18]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.04, 0.12, 6]} />
            <meshStandardMaterial color={pet.accentColor} />
          </mesh>
          {/* Eyes */}
          <mesh position={[-0.06, 0.83, 0.14]}>
            <sphereGeometry args={[0.03, 8, 8]} />
            <meshBasicMaterial color="#fbbf24" />
          </mesh>
          <mesh position={[0.06, 0.83, 0.14]}>
            <sphereGeometry args={[0.03, 8, 8]} />
            <meshBasicMaterial color="#fbbf24" />
          </mesh>
          {/* Wings */}
          <mesh ref={leftWingRef} position={[-0.17, 0.64, 0]}>
            <boxGeometry args={[0.06, 0.24, 0.16]} />
            <meshStandardMaterial color={pet.bodyColor} />
          </mesh>
          <mesh ref={rightWingRef} position={[0.17, 0.64, 0]}>
            <boxGeometry args={[0.06, 0.24, 0.16]} />
            <meshStandardMaterial color={pet.bodyColor} />
          </mesh>
          {pet.species === 'owl' && (
            <>
              <mesh position={[-0.08, 0.93, 0.04]} rotation={[0, 0, 0.3]}>
                <coneGeometry args={[0.035, 0.09, 5]} />
                <meshStandardMaterial color="#e2e8f0" />
              </mesh>
              <mesh position={[0.08, 0.93, 0.04]} rotation={[0, 0, -0.3]}>
                <coneGeometry args={[0.035, 0.09, 5]} />
                <meshStandardMaterial color="#e2e8f0" />
              </mesh>
            </>
          )}
        </group>
      )}

      {/* GHOST CAT WITH MINI WITCH HAT */}
      {pet.species === 'cat' && (
        <group>
          <mesh position={[0, 0.26, 0]} castShadow>
            <capsuleGeometry args={[0.14, 0.18, 8, 14]} />
            <meshStandardMaterial
              color={pet.bodyColor}
              emissive={pet.glowColor}
              emissiveIntensity={0.45}
              transparent
              opacity={ghostMode ? 0.3 : 0.85}
            />
          </mesh>
          {/* Cat Ears */}
          <mesh position={[-0.09, 0.47, 0.02]}>
            <coneGeometry args={[0.045, 0.1, 4]} />
            <meshStandardMaterial color={pet.bodyColor} emissive={pet.glowColor} emissiveIntensity={0.4} />
          </mesh>
          <mesh position={[0.09, 0.47, 0.02]}>
            <coneGeometry args={[0.045, 0.1, 4]} />
            <meshStandardMaterial color={pet.bodyColor} emissive={pet.glowColor} emissiveIntensity={0.4} />
          </mesh>
          {/* Mini Witch Hat */}
          <mesh position={[0, 0.51, 0]}>
            <cylinderGeometry args={[0.17, 0.17, 0.02, 14]} />
            <meshStandardMaterial color="#1e1b4b" />
          </mesh>
          <mesh position={[0, 0.65, 0]} rotation={[0, 0, 0.12]}>
            <coneGeometry args={[0.11, 0.28, 12]} />
            <meshStandardMaterial color="#312e81" />
          </mesh>
          {/* Glowing teal eyes */}
          <mesh position={[-0.055, 0.35, 0.13]}>
            <sphereGeometry args={[0.028, 8, 8]} />
            <meshBasicMaterial color="#5eead4" />
          </mesh>
          <mesh position={[0.055, 0.35, 0.13]}>
            <sphereGeometry args={[0.028, 8, 8]} />
            <meshBasicMaterial color="#5eead4" />
          </mesh>
          {/* Swishing tail */}
          <mesh ref={tailRef} position={[0, 0.22, -0.18]} rotation={[-0.7, 0, 0]}>
            <cylinderGeometry args={[0.025, 0.04, 0.26, 8]} />
            <meshStandardMaterial color={pet.accentColor} emissive={pet.glowColor} emissiveIntensity={0.5} />
          </mesh>
        </group>
      )}

      {/* CRYSTAL DRAGON */}
      {pet.species === 'dragon' && (
        <group>
          {/* Crystalline body */}
          <mesh position={[0, 0.3, 0]} castShadow>
            <octahedronGeometry args={[0.19, 1]} />
            <meshStandardMaterial
              color={pet.bodyColor}
              emissive={pet.glowColor}
              emissiveIntensity={0.55}
              metalness={0.45}
              roughness={0.2}
              transparent={ghostMode}
              opacity={opacity}
            />
          </mesh>
          {/* Dragon Head */}
          <mesh position={[0, 0.45, 0.16]} castShadow>
            <boxGeometry args={[0.16, 0.14, 0.22]} />
            <meshStandardMaterial
              color={pet.bodyColor}
              emissive={pet.glowColor}
              emissiveIntensity={0.4}
              metalness={0.4}
              roughness={0.25}
            />
          </mesh>
          {/* Crystal Horns */}
          <mesh position={[-0.06, 0.56, 0.12]} rotation={[-0.4, 0, 0.25]}>
            <coneGeometry args={[0.03, 0.13, 5]} />
            <meshStandardMaterial color={pet.accentColor} emissive={pet.accentColor} emissiveIntensity={0.7} />
          </mesh>
          <mesh position={[0.06, 0.56, 0.12]} rotation={[-0.4, 0, -0.25]}>
            <coneGeometry args={[0.03, 0.13, 5]} />
            <meshStandardMaterial color={pet.accentColor} emissive={pet.accentColor} emissiveIntensity={0.7} />
          </mesh>
          {/* Glowing Dragon Eyes */}
          <mesh position={[-0.05, 0.47, 0.27]}>
            <sphereGeometry args={[0.024, 8, 8]} />
            <meshBasicMaterial color="#fde047" />
          </mesh>
          <mesh position={[0.05, 0.47, 0.27]}>
            <sphereGeometry args={[0.024, 8, 8]} />
            <meshBasicMaterial color="#fde047" />
          </mesh>
          {/* Flapping Crystal Wings */}
          <mesh ref={leftWingRef} position={[-0.26, 0.36, -0.02]}>
            <boxGeometry args={[0.34, 0.03, 0.22]} />
            <meshStandardMaterial
              color={pet.accentColor}
              emissive={pet.glowColor}
              emissiveIntensity={0.65}
              transparent
              opacity={0.85}
            />
          </mesh>
          <mesh ref={rightWingRef} position={[0.26, 0.36, -0.02]}>
            <boxGeometry args={[0.34, 0.03, 0.22]} />
            <meshStandardMaterial
              color={pet.accentColor}
              emissive={pet.glowColor}
              emissiveIntensity={0.65}
              transparent
              opacity={0.85}
            />
          </mesh>
          {/* Crystal Tail */}
          <mesh ref={tailRef} position={[0, 0.24, -0.26]} rotation={[-0.5, 0, 0]}>
            <coneGeometry args={[0.06, 0.34, 6]} />
            <meshStandardMaterial color={pet.bodyColor} emissive={pet.glowColor} emissiveIntensity={0.5} />
          </mesh>
        </group>
      )}
    </group>
  );
}
