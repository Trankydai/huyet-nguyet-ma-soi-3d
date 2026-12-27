import { Suspense, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, OrbitControls, Sparkles, Stars } from '@react-three/drei';
import { ROLES, type EmoteType, type GamePhase, type MapId, type PlayerPublicState } from '@werewolf/shared';
import * as THREE from 'three';
import { Character3D } from './Character3D';
import { Pet3D } from './Pet3D';

interface CampfireSceneProps {
  mapId: MapId;
  phase: GamePhase;
  players: PlayerPublicState[];
  myPlayerId: string | null;
  selectedTargetId: string | null;
  secondaryTargetId?: string | null;
  wolfTeammateIds: string[];
  loverPartnerId: string | null;
  canSelectTargets: boolean;
  onSelectPlayer: (player: PlayerPublicState) => void;
}

const EMOTE_META: Record<EmoteType, { icon: string; label: string }> = {
  suspect: { icon: '👆', label: 'Nghi ngờ' },
  trust: { icon: '🛡️', label: 'Tin tưởng' },
  question: { icon: '❓', label: 'Vai gì?' },
  laugh: { icon: '😂', label: 'Haha!' },
  scared: { icon: '😱', label: 'Sợ quá!' },
  wolf: { icon: '🐺', label: 'Có Sói!' },
};

function CampfireCenter({ isNight }: { isNight: boolean }) {
  const flameOuter = useRef<THREE.Mesh>(null);
  const flameInner = useRef<THREE.Mesh>(null);
  const lightRef = useRef<THREE.PointLight>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const flicker = Math.sin(t * 11) * 0.1 + Math.cos(t * 17) * 0.06;
    if (flameOuter.current) {
      flameOuter.current.scale.set(1 + flicker * 0.4, 1 + flicker * 1.1, 1 + flicker * 0.4);
      flameOuter.current.rotation.y = t * 1.4;
    }
    if (flameInner.current) {
      flameInner.current.scale.set(1 - flicker * 0.3, 1 + flicker * 0.9, 1 - flicker * 0.3);
      flameInner.current.rotation.y = -t * 2.1;
    }
    if (lightRef.current) {
      lightRef.current.intensity = (isNight ? 4.8 : 3.2) + flicker * 4.5;
    }
  });

  const stones = useMemo(() => {
    return Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      return { x: Math.cos(a) * 1.15, z: Math.sin(a) * 1.15, r: 0.22 + (i % 3) * 0.05 };
    });
  }, []);

  return (
    <group position={[0, 0, 0]}>
      {/* Dynamic Firelight */}
      <pointLight ref={lightRef} position={[0, 1.8, 0]} color="#ff8533" distance={30} decay={1.4} castShadow />

      {/* Ring of stones */}
      {stones.map((s, idx) => (
        <mesh key={idx} position={[s.x, 0.14, s.z]} castShadow receiveShadow>
          <dodecahedronGeometry args={[s.r, 0]} />
          <meshStandardMaterial color="#475569" roughness={0.95} />
        </mesh>
      ))}

      {/* Glowing ash bed */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
        <circleGeometry args={[1.05, 20]} />
        <meshStandardMaterial color="#27130d" emissive="#ea580c" emissiveIntensity={0.7} />
      </mesh>

      {/* Crossed Campfire Logs */}
      {[0, 0.95, 2.05, 2.8].map((rot, i) => (
        <mesh key={i} position={[0, 0.22, 0]} rotation={[0.45, rot, Math.PI / 2 - 0.3]} castShadow>
          <cylinderGeometry args={[0.1, 0.12, 1.55, 8]} />
          <meshStandardMaterial color="#3b2314" roughness={0.95} />
        </mesh>
      ))}

      {/* Stylized Multi-layered Flames */}
      <mesh ref={flameOuter} position={[0, 0.85, 0]}>
        <coneGeometry args={[0.62, 1.5, 7]} />
        <meshBasicMaterial color="#f97316" transparent opacity={0.85} />
      </mesh>
      <mesh ref={flameInner} position={[0, 0.68, 0]}>
        <coneGeometry args={[0.36, 1.05, 6]} />
        <meshBasicMaterial color="#fde047" transparent opacity={0.95} />
      </mesh>

      {/* Rising Glowing Embers */}
      <Sparkles count={45} scale={[2.4, 4.2, 2.4]} position={[0, 2.1, 0]} size={3.2} speed={1.1} color="#fb923c" />
    </group>
  );
}

function EnvironmentProps({ mapId, isNight }: { mapId: MapId; isNight: boolean }) {
  const outerRing = useMemo(() => {
    return Array.from({ length: 18 }, (_, i) => {
      const angle = (i / 18) * Math.PI * 2 + 0.14;
      const dist = 12.2 + (i % 3) * 2.1;
      return {
        x: Math.cos(angle) * dist,
        z: Math.sin(angle) * dist,
        rotY: -angle + Math.PI / 2,
        scale: 0.85 + (i % 4) * 0.22,
        idx: i,
      };
    });
  }, []);

  const groundColor =
    mapId === 'village'
      ? isNight
        ? '#181c28'
        : '#262d38'
      : mapId === 'forest'
        ? isNight
          ? '#0f1f1c'
          : '#19322c'
        : isNight
          ? '#161124'
          : '#211936';

  const circleColor =
    mapId === 'village' ? '#334155' : mapId === 'forest' ? '#1e3a34' : '#2e1d4a';

  return (
    <group>
      {/* Main Ground Plane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <circleGeometry args={[38, 48]} />
        <meshStandardMaterial color={groundColor} roughness={0.95} />
      </mesh>

      {/* Inner Gathering Clearing */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]} receiveShadow>
        <circleGeometry args={[8.4, 40]} />
        <meshStandardMaterial color={circleColor} roughness={0.92} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]}>
        <ringGeometry args={[8.25, 8.5, 48]} />
        <meshBasicMaterial
          color={mapId === 'village' ? '#f59e0b' : mapId === 'forest' ? '#34d399' : '#a78bfa'}
          transparent
          opacity={0.28}
        />
      </mesh>

      {/* Blood Moon / Harvest Moon in the sky */}
      <group position={[-12, 16, -24]}>
        <mesh>
          <sphereGeometry args={[3.1, 24, 24]} />
          <meshBasicMaterial color={isNight ? '#ef4444' : '#fef3c7'} />
        </mesh>
        <pointLight intensity={isNight ? 1.5 : 0.8} color={isNight ? '#ef4444' : '#fde68a'} distance={60} />
      </group>

      {/* Map-specific scenic ring */}
      {outerRing.map((item) => {
        if (mapId === 'village' && item.idx % 3 === 0) {
          // Medieval Village Cottage with glowing windows
          return (
            <group key={item.idx} position={[item.x, 0, item.z]} rotation={[0, item.rotY, 0]} scale={item.scale}>
              <mesh position={[0, 1.5, 0]} castShadow receiveShadow>
                <boxGeometry args={[3.2, 3.0, 2.8]} />
                <meshStandardMaterial color="#332c38" roughness={0.9} />
              </mesh>
              <mesh position={[0, 3.7, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
                <coneGeometry args={[2.6, 1.9, 4]} />
                <meshStandardMaterial color="#451a1a" roughness={0.85} />
              </mesh>
              {/* Warm lantern window */}
              <mesh position={[0, 1.7, 1.42]}>
                <planeGeometry args={[0.85, 0.9]} />
                <meshBasicMaterial color={isNight ? '#fbbf24' : '#fde68a'} />
              </mesh>
            </group>
          );
        }

        if (mapId === 'cavern') {
          // Glowing Amethyst Crystals & Stalagmites
          return (
            <group key={item.idx} position={[item.x, 0, item.z]} rotation={[0, item.rotY, 0]} scale={item.scale}>
              <mesh position={[0, 2.3, 0]} rotation={[0.1, 0, 0.08]} castShadow>
                <coneGeometry args={[0.85, 4.8, 6]} />
                <meshStandardMaterial
                  color="#6d28d9"
                  emissive="#a855f7"
                  emissiveIntensity={isNight ? 0.65 : 0.35}
                  roughness={0.25}
                  metalness={0.35}
                />
              </mesh>
              <mesh position={[0.9, 1.1, 0.4]} rotation={[-0.2, 0.4, -0.25]}>
                <coneGeometry args={[0.45, 2.4, 5]} />
                <meshStandardMaterial
                  color="#ec4899"
                  emissive="#f472b6"
                  emissiveIntensity={0.55}
                  roughness={0.25}
                />
              </mesh>
            </group>
          );
        }

        // Pine trees (for Forest & Village backdrop) + Glowing mushrooms in Forest
        return (
          <group key={item.idx} position={[item.x, 0, item.z]} scale={item.scale}>
            <mesh position={[0, 1.1, 0]} castShadow>
              <cylinderGeometry args={[0.25, 0.38, 2.2, 7]} />
              <meshStandardMaterial color="#3b271c" roughness={0.95} />
            </mesh>
            <mesh position={[0, 3.0, 0]} castShadow>
              <coneGeometry args={[1.6, 3.2, 7]} />
              <meshStandardMaterial color={mapId === 'forest' ? '#0f3d33' : '#182c2b'} roughness={0.9} />
            </mesh>
            <mesh position={[0, 4.6, 0]} castShadow>
              <coneGeometry args={[1.15, 2.5, 7]} />
              <meshStandardMaterial color={mapId === 'forest' ? '#115e59' : '#1e3a3a'} roughness={0.9} />
            </mesh>
            {mapId === 'forest' && item.idx % 2 === 0 && (
              <group position={[1.1, 0, 0.9]}>
                <mesh position={[0, 0.3, 0]}>
                  <cylinderGeometry args={[0.09, 0.12, 0.6, 7]} />
                  <meshStandardMaterial color="#cbd5e1" />
                </mesh>
                <mesh position={[0, 0.65, 0]}>
                  <sphereGeometry args={[0.35, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
                  <meshStandardMaterial color="#2dd4bf" emissive="#14b8a6" emissiveIntensity={0.85} />
                </mesh>
              </group>
            )}
          </group>
        );
      })}

      {/* Ambient map sparkles */}
      <Sparkles
        count={60}
        scale={[22, 7, 22]}
        position={[0, 3.2, 0]}
        size={2.2}
        speed={0.35}
        color={mapId === 'forest' ? '#5eead4' : mapId === 'cavern' ? '#c084fc' : '#fde68a'}
      />
    </group>
  );
}

interface SeatedPlayer3DProps {
  player: PlayerPublicState;
  angle: number;
  radius: number;
  isMe: boolean;
  isSelected: boolean;
  isSecondarySelected: boolean;
  isWolfTeammate: boolean;
  isLover: boolean;
  canClick: boolean;
  phase: GamePhase;
  onClick: () => void;
}

function SeatedPlayer3D({
  player,
  angle,
  radius,
  isMe,
  isSelected,
  isSecondarySelected,
  isWolfTeammate,
  isLover,
  canClick,
  phase,
  onClick,
}: SeatedPlayer3DProps) {
  const [hovered, setHovered] = useState(false);

  const x = Math.cos(angle) * radius;
  const z = Math.sin(angle) * radius;
  // Face directly inward toward the campfire at (0,0,0)
  const facingY = Math.atan2(-x, -z);

  const revealedDef = player.revealedRole ? ROLES[player.revealedRole] : null;
  const emoteInfo = player.activeEmote ? EMOTE_META[player.activeEmote.type] : null;

  return (
    <group
      position={[x, 0, z]}
      rotation={[0, facingY, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        if (canClick) {
          setHovered(true);
          document.body.style.cursor = 'pointer';
        }
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
    >
      <Character3D
        skinId={player.skinId}
        isAlive={player.isAlive}
        isHighlighted={hovered || isMe || isSecondarySelected}
        isSelected={isSelected}
        isSpeaking={player.isSpeaking}
        isWolfTeammate={isWolfTeammate && phase !== 'LOBBY'}
      />

      {/* Companion 3D Pet sitting beside player */}
      {player.petId !== 'none' && (
        <Pet3D petId={player.petId} position={[0.78, 0, 0.25]} scale={0.95} ghostMode={!player.isAlive} />
      )}

      {/* Compact Agrou-style floating nameplate & badges (strictly below HUD z-30) */}
      <Html
        position={[0, 2.35, 0]}
        center
        distanceFactor={12}
        zIndexRange={[8, 1]}
        style={{ pointerEvents: 'none', userSelect: 'none' }}
      >
        <div className="flex flex-col items-center gap-0.5 whitespace-nowrap">
          {/* Active Emote Bubble */}
          {emoteInfo && (
            <div className="animate-bounce rounded-full bg-amber-500/95 text-slate-950 px-2 py-0.5 text-[10px] font-bold shadow-lg border border-amber-200">
              {emoteInfo.icon} {emoteInfo.label}
              {player.activeEmote?.targetName ? ` ${player.activeEmote.targetName}` : ''}
            </div>
          )}

          {/* Vote Count Pill */}
          {phase === 'DAY_VOTE' && player.votesAgainst > 0 && (
            <div className="rounded-full bg-rose-600 text-white px-2 py-0.5 text-[11px] font-extrabold shadow-lg border border-rose-300 animate-pulse">
              🔥 {player.votesAgainst} phiếu
            </div>
          )}

          {/* Nameplate */}
          <div
            className={`flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold backdrop-blur-md border shadow-md transition-all ${
              isSelected
                ? 'bg-rose-600/95 border-rose-200 text-white scale-110'
                : isSecondarySelected
                  ? 'bg-pink-600/95 border-pink-200 text-white scale-105'
                  : !player.isAlive
                    ? 'bg-slate-900/75 border-cyan-500/35 text-cyan-200/75 line-through'
                    : isMe
                      ? 'bg-amber-950/90 border-amber-400 text-amber-200'
                      : 'bg-slate-950/80 border-slate-600/60 text-slate-100'
            }`}
          >
            {player.isHost && <span title="Chủ phòng">👑</span>}
            {isWolfTeammate && phase !== 'LOBBY' && <span>🐺</span>}
            {isLover && <span>💘</span>}
            {player.isCursedByCrow && <span>🪶</span>}
            <span>{player.displayName}</span>
            <span className="text-[10px] text-amber-300/80">Lv.{player.level}</span>
            {phase === 'LOBBY' && !player.isHost && (
              <span className={player.isReady ? 'text-emerald-400' : 'text-slate-400'}>
                {player.isReady ? '✓' : '…'}
              </span>
            )}
          </div>

          {/* Revealed Role Badge */}
          {revealedDef && (
            <div
              className="rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide shadow"
              style={{
                backgroundColor: `${revealedDef.accentColor}e6`,
                color: '#fff',
                border: `1px solid ${revealedDef.color}`,
              }}
            >
              {revealedDef.name}
            </div>
          )}
        </div>
      </Html>
    </group>
  );
}

export function CampfireScene({
  mapId,
  phase,
  players,
  myPlayerId,
  selectedTargetId,
  secondaryTargetId,
  wolfTeammateIds,
  loverPartnerId,
  canSelectTargets,
  onSelectPlayer,
}: CampfireSceneProps) {
  const isNight = phase === 'NIGHT' || phase === 'ROLE_REVEAL';
  const isDawn = phase === 'DAWN_REPORT';

  const bgColor = isNight ? '#060712' : isDawn ? '#221424' : '#0f1629';
  const fogColor = isNight ? '#070815' : isDawn ? '#2d192c' : '#131d35';

  // Arrange players smoothly around the campfire circle (scales cleanly from 4 up to 16 players!)
  const slotCount = Math.max(8, players.length);
  const radius = players.length > 12 ? 6.5 : 5.7;

  return (
    <div className="relative z-0 isolate h-full w-full select-none">
      <Canvas
        shadows
        dpr={[1, 1.5]}
        camera={{ position: [0, 9.2, 16.2], fov: 44 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <color attach="background" args={[bgColor]} />
        <fog attach="fog" args={[fogColor, 18, 48]} />

        {/* Dynamic Phase Lighting */}
        <ambientLight intensity={isNight ? 0.44 : isDawn ? 0.62 : 0.75} color={isNight ? '#818cf8' : isDawn ? '#fda4af' : '#bfdbfe'} />
        <hemisphereLight
          args={[
            isNight ? '#4338ca' : isDawn ? '#fb923c' : '#60a5fa',
            '#1e1b2e',
            isNight ? 0.5 : 0.65,
          ]}
        />
        <directionalLight
          position={isNight ? [-10, 14, -14] : [10, 14, 8]}
          intensity={isNight ? 0.65 : isDawn ? 1.15 : 1.05}
          color={isNight ? '#fca5a5' : isDawn ? '#fdba74' : '#fef08a'}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
        />

        <Stars radius={65} depth={35} count={isNight ? 1800 : 700} factor={3.2} saturation={0.4} fade speed={0.8} />

        <Suspense fallback={null}>
          <EnvironmentProps mapId={mapId} isNight={isNight} />
          <CampfireCenter isNight={isNight} />

          {players.map((player, idx) => {
            const angle = (idx / slotCount) * Math.PI * 2 + Math.PI / 2;
            return (
              <SeatedPlayer3D
                key={player.id}
                player={player}
                angle={angle}
                radius={radius}
                isMe={player.id === myPlayerId}
                isSelected={player.id === selectedTargetId}
                isSecondarySelected={player.id === secondaryTargetId}
                isWolfTeammate={wolfTeammateIds.includes(player.id)}
                isLover={player.id === loverPartnerId}
                canClick={canSelectTargets}
                phase={phase}
                onClick={() => onSelectPlayer(player)}
              />
            );
          })}
        </Suspense>

        <OrbitControls
          enablePan={false}
          minDistance={6.5}
          maxDistance={19}
          minPolarAngle={Math.PI / 6}
          maxPolarAngle={Math.PI / 2.25}
          target={[0, 1.0, 0]}
        />
      </Canvas>
    </div>
  );
}
