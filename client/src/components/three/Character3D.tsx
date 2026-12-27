import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { getSkinById } from '@werewolf/shared';
import * as THREE from 'three';

interface Character3DProps {
  skinId: string;
  isAlive?: boolean;
  isHighlighted?: boolean;
  isSelected?: boolean;
  isSpeaking?: boolean;
  isWolfTeammate?: boolean;
  scale?: number;
}

export function Character3D({
  skinId,
  isAlive = true,
  isHighlighted = false,
  isSelected = false,
  isSpeaking = false,
  isWolfTeammate = false,
  scale = 1,
}: Character3DProps) {
  const skin = getSkinById(skinId);
  const rootRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (!rootRef.current) return;

    if (!isAlive) {
      // Floating ghostly bob
      rootRef.current.position.y = 0.22 + Math.sin(t * 2.1) * 0.12;
    } else {
      // Subtle breathing + speaking bounce
      const speakBounce = isSpeaking ? Math.abs(Math.sin(t * 14)) * 0.06 : 0;
      rootRef.current.position.y = Math.sin(t * 2.0) * 0.02 + speakBounce;
    }

    if (headRef.current && isAlive) {
      headRef.current.rotation.y = Math.sin(t * 0.9) * 0.14;
      headRef.current.rotation.x = isSpeaking ? Math.sin(t * 12) * 0.06 : 0;
    }
  });

  const ghostOpacity = isAlive ? 1 : 0.38;
  const primary = isAlive ? skin.primaryColor : '#67e8f9';
  const secondary = isAlive ? skin.secondaryColor : '#38bdf8';
  const accent = isAlive ? skin.accentColor : '#cffafe';
  const emissive = !isAlive ? '#06b6d4' : skin.glowColor ?? '#000000';
  const emissiveIntensity = !isAlive ? 0.45 : skin.glowColor ? 0.22 : 0;

  return (
    <group ref={rootRef} scale={scale}>
      {/* Selection / Target / Speaking ground ring */}
      {(isSelected || isHighlighted || isSpeaking || isWolfTeammate) && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
          <ringGeometry args={[0.58, 0.76, 28]} />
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
            opacity={0.85}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* Wooden Stool / Stump (visible under alive players) */}
      {isAlive && (
        <mesh position={[0, 0.2, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.38, 0.44, 0.4, 10]} />
          <meshStandardMaterial color="#4a3122" roughness={0.95} />
        </mesh>
      )}

      {/* Legs */}
      <mesh position={[-0.14, 0.34, 0.14]} castShadow>
        <capsuleGeometry args={[0.09, 0.24, 6, 8]} />
        <meshStandardMaterial color="#1f2937" transparent={!isAlive} opacity={ghostOpacity} />
      </mesh>
      <mesh position={[0.14, 0.34, 0.14]} castShadow>
        <capsuleGeometry args={[0.09, 0.24, 6, 8]} />
        <meshStandardMaterial color="#1f2937" transparent={!isAlive} opacity={ghostOpacity} />
      </mesh>

      {/* Torso / Cloak Body */}
      <mesh position={[0, 0.84, 0]} castShadow>
        <cylinderGeometry args={[0.28, 0.42, 0.84, 12]} />
        <meshStandardMaterial
          color={primary}
          emissive={emissive}
          emissiveIntensity={emissiveIntensity}
          roughness={skin.cloakStyle === 'armor' ? 0.28 : 0.7}
          metalness={skin.cloakStyle === 'armor' ? 0.75 : 0.1}
          transparent={!isAlive}
          opacity={ghostOpacity}
        />
      </mesh>

      {/* Secondary Trim / Scarf / Belt */}
      <mesh position={[0, 0.62, 0]} castShadow>
        <cylinderGeometry args={[0.35, 0.37, 0.12, 12]} />
        <meshStandardMaterial color={secondary} roughness={0.6} transparent={!isAlive} opacity={ghostOpacity} />
      </mesh>

      {/* Shoulder Mantle / Cape */}
      <mesh position={[0, 1.16, -0.02]} castShadow>
        <cylinderGeometry args={[0.25, 0.39, 0.24, 12]} />
        <meshStandardMaterial
          color={secondary}
          emissive={emissive}
          emissiveIntensity={emissiveIntensity * 0.8}
          roughness={0.65}
          transparent={!isAlive}
          opacity={ghostOpacity}
        />
      </mesh>

      {/* Royal Vampire High Collar / Cape flare */}
      {skin.cloakStyle === 'royal_cape' && (
        <mesh position={[0, 1.38, -0.18]} rotation={[0.15, 0, 0]}>
          <boxGeometry args={[0.56, 0.44, 0.06]} />
          <meshStandardMaterial color="#7f1d1d" emissive="#fb7185" emissiveIntensity={0.25} />
        </mesh>
      )}

      {/* Arms */}
      <mesh position={[-0.36, 0.86, 0.08]} rotation={[0.3, 0, 0.25]} castShadow>
        <capsuleGeometry args={[0.085, 0.36, 6, 8]} />
        <meshStandardMaterial color={primary} transparent={!isAlive} opacity={ghostOpacity} />
      </mesh>
      <mesh position={[0.36, 0.86, 0.08]} rotation={[0.3, 0, -0.25]} castShadow>
        <capsuleGeometry args={[0.085, 0.36, 6, 8]} />
        <meshStandardMaterial color={primary} transparent={!isAlive} opacity={ghostOpacity} />
      </mesh>

      {/* Head Group */}
      <group ref={headRef} position={[0, 1.48, 0]}>
        {/* Stylized Head */}
        <mesh castShadow>
          <sphereGeometry args={[0.27, 16, 16]} />
          <meshStandardMaterial
            color={isAlive ? '#f3cfb6' : '#a5f3fc'}
            roughness={0.65}
            transparent={!isAlive}
            opacity={ghostOpacity}
          />
        </mesh>

        {/* Expressive Eyes */}
        <mesh position={[-0.09, 0.03, 0.24]}>
          <sphereGeometry args={[0.034, 8, 8]} />
          <meshBasicMaterial color={isWolfTeammate ? '#ef4444' : !isAlive ? '#ffffff' : '#111827'} />
        </mesh>
        <mesh position={[0.09, 0.03, 0.24]}>
          <sphereGeometry args={[0.034, 8, 8]} />
          <meshBasicMaterial color={isWolfTeammate ? '#ef4444' : !isAlive ? '#ffffff' : '#111827'} />
        </mesh>

        {/* --- HAT / HEADGEAR VARIANTS PER SKIN --- */}
        {skin.hatStyle === 'hood' && (
          <mesh position={[0, 0.06, -0.04]}>
            <sphereGeometry args={[0.3, 14, 14, 0, Math.PI * 2, 0, Math.PI * 0.68]} />
            <meshStandardMaterial color={primary} roughness={0.8} transparent={!isAlive} opacity={ghostOpacity} />
          </mesh>
        )}

        {skin.hatStyle === 'hunter_hat' && (
          <group position={[0, 0.2, 0]}>
            <mesh>
              <cylinderGeometry args={[0.45, 0.45, 0.04, 18]} />
              <meshStandardMaterial color="#18181b" roughness={0.75} />
            </mesh>
            <mesh position={[0, 0.14, 0]}>
              <cylinderGeometry args={[0.22, 0.28, 0.26, 14]} />
              <meshStandardMaterial color="#18181b" roughness={0.75} />
            </mesh>
            <mesh position={[0, 0.04, 0]}>
              <cylinderGeometry args={[0.275, 0.285, 0.06, 14]} />
              <meshStandardMaterial color={secondary} />
            </mesh>
          </group>
        )}

        {skin.hatStyle === 'wizard_hat' && (
          <group position={[0, 0.18, 0]}>
            <mesh>
              <cylinderGeometry args={[0.44, 0.46, 0.04, 18]} />
              <meshStandardMaterial color={primary} />
            </mesh>
            <mesh position={[0, 0.34, -0.03]} rotation={[-0.12, 0, 0.08]}>
              <coneGeometry args={[0.26, 0.68, 16]} />
              <meshStandardMaterial color={primary} emissive={skin.glowColor} emissiveIntensity={0.25} />
            </mesh>
            <mesh position={[0, 0.06, 0]}>
              <torusGeometry args={[0.25, 0.035, 8, 20]} />
              <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.5} />
            </mesh>
          </group>
        )}

        {skin.hatStyle === 'knight_helm' && (
          <group position={[0, 0.04, 0]}>
            <mesh>
              <sphereGeometry args={[0.31, 14, 14, 0, Math.PI * 2, 0, Math.PI * 0.65]} />
              <meshStandardMaterial color="#f59e0b" metalness={0.85} roughness={0.22} />
            </mesh>
            {/* Helmet Crest Plume */}
            <mesh position={[0, 0.32, -0.05]}>
              <boxGeometry args={[0.07, 0.24, 0.38]} />
              <meshStandardMaterial color="#fef3c7" emissive="#fde047" emissiveIntensity={0.25} />
            </mesh>
          </group>
        )}

        {skin.hatStyle === 'antlers' && (
          <group position={[0, 0.22, 0]}>
            <mesh position={[-0.18, 0.16, 0]} rotation={[0, 0, 0.45]}>
              <cylinderGeometry args={[0.025, 0.04, 0.42, 8]} />
              <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={0.7} />
            </mesh>
            <mesh position={[0.18, 0.16, 0]} rotation={[0, 0, -0.45]}>
              <cylinderGeometry args={[0.025, 0.04, 0.42, 8]} />
              <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={0.7} />
            </mesh>
            <mesh position={[-0.26, 0.28, 0.06]} rotation={[0.4, 0, 0.8]}>
              <cylinderGeometry args={[0.015, 0.025, 0.2, 6]} />
              <meshStandardMaterial color="#bae6fd" emissive="#38bdf8" emissiveIntensity={0.8} />
            </mesh>
            <mesh position={[0.26, 0.28, 0.06]} rotation={[0.4, 0, -0.8]}>
              <cylinderGeometry args={[0.015, 0.025, 0.2, 6]} />
              <meshStandardMaterial color="#bae6fd" emissive="#38bdf8" emissiveIntensity={0.8} />
            </mesh>
          </group>
        )}

        {skin.hatStyle === 'ninja_band' && (
          <group>
            {/* Face mask */}
            <mesh position={[0, -0.09, 0.13]}>
              <cylinderGeometry args={[0.25, 0.23, 0.18, 14]} />
              <meshStandardMaterial color="#0f172a" />
            </mesh>
            {/* Headband */}
            <mesh position={[0, 0.14, 0]}>
              <torusGeometry args={[0.265, 0.045, 8, 20]} />
              <meshStandardMaterial color="#dc2626" />
            </mesh>
            {/* Metal front plate */}
            <mesh position={[0, 0.14, 0.28]}>
              <boxGeometry args={[0.18, 0.07, 0.03]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
            </mesh>
          </group>
        )}

        {skin.hatStyle === 'plague_hat' && (
          <group>
            {/* Iconic Plague Doctor Silver Beak Mask */}
            <mesh position={[0, -0.03, 0.34]} rotation={[Math.PI / 2 + 0.2, 0, 0]}>
              <coneGeometry args={[0.08, 0.28, 8]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.5} roughness={0.35} />
            </mesh>
            {/* Glowing green goggles */}
            <mesh position={[-0.09, 0.04, 0.265]}>
              <cylinderGeometry args={[0.055, 0.055, 0.03, 12]} />
              <meshStandardMaterial color="#10b981" emissive="#34d399" emissiveIntensity={0.85} />
            </mesh>
            <mesh position={[0.09, 0.04, 0.265]}>
              <cylinderGeometry args={[0.055, 0.055, 0.03, 12]} />
              <meshStandardMaterial color="#10b981" emissive="#34d399" emissiveIntensity={0.85} />
            </mesh>
            {/* Tall Top Hat */}
            <mesh position={[0, 0.22, 0]}>
              <cylinderGeometry args={[0.42, 0.42, 0.04, 16]} />
              <meshStandardMaterial color="#0f172a" />
            </mesh>
            <mesh position={[0, 0.4, 0]}>
              <cylinderGeometry args={[0.23, 0.25, 0.34, 14]} />
              <meshStandardMaterial color="#1e1b4b" />
            </mesh>
          </group>
        )}

        {skin.hatStyle === 'vampire_crown' && (
          <group position={[0, 0.24, 0]}>
            <mesh>
              <cylinderGeometry args={[0.23, 0.21, 0.1, 8]} />
              <meshStandardMaterial color="#f59e0b" metalness={0.9} roughness={0.2} />
            </mesh>
            {[0, 1, 2, 3, 4].map((idx) => {
              const a = (idx / 5) * Math.PI * 2;
              return (
                <mesh key={idx} position={[Math.sin(a) * 0.2, 0.12, Math.cos(a) * 0.2]}>
                  <coneGeometry args={[0.045, 0.16, 4]} />
                  <meshStandardMaterial color="#fbbf24" emissive="#fb7185" emissiveIntensity={0.45} metalness={0.85} />
                </mesh>
              );
            })}
          </group>
        )}
      </group>
    </group>
  );
}
