import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Html, Lightformer, OrbitControls, Sparkles, Stars } from '@react-three/drei';
import { ROLES, type EmoteType, type GamePhase, type MapId, type PlayerPublicState } from '@werewolf/shared';
import * as THREE from 'three';
import { Character3D } from './Character3D';
import { ModelErrorBoundary, NormalizedGLB } from './ModelLoader';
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
  firstPersonMode: boolean;
  isSleepingAtNight: boolean;
  remoteHeadYaws: Record<string, number>;
  onHeadLook?: (yaw: number) => void;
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

/**
 * Authentic Agrou First-Person Seated Camera:
 * Places your eyes right in your wooden chair around the campfire.
 * Move mouse / drag / press A-D or Left-Right arrows to smoothly turn your head left & right!
 */
function FirstPersonSeatedCamera({
  seatPos,
  onHeadLook,
}: {
  seatPos: [number, number, number];
  onHeadLook?: (yaw: number) => void;
}) {
  const { camera, gl } = useThree();
  const targetYawRef = useRef(0);
  const targetPitchRef = useRef(-0.04);
  const currentYawRef = useRef(0);
  const currentPitchRef = useRef(-0.04);
  const draggingRef = useRef(false);
  const lastXRef = useRef(0);
  const lastYRef = useRef(0);
  const keysRef = useRef<{ left: boolean; right: boolean }>({ left: false, right: false });
  const lastSentAtRef = useRef(0);
  const lastSentYawRef = useRef(0);

  // Base facing angle directly toward the center campfire (0, 0, 0)
  const baseAngle = useMemo(() => Math.atan2(-seatPos[0], -seatPos[2]), [seatPos[0], seatPos[2]]);

  useEffect(() => {
    const dom = gl.domElement;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.button !== 2) return;
      draggingRef.current = true;
      lastXRef.current = e.clientX;
      lastYRef.current = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (draggingRef.current) {
        const dx = e.clientX - lastXRef.current;
        const dy = e.clientY - lastYRef.current;
        lastXRef.current = e.clientX;
        lastYRef.current = e.clientY;
        targetYawRef.current = THREE.MathUtils.clamp(targetYawRef.current - dx * 0.0042, -1.32, 1.32);
        targetPitchRef.current = THREE.MathUtils.clamp(targetPitchRef.current - dy * 0.0024, -0.26, 0.34);
      } else {
        // Gentle natural Agrou head-follow parallax across viewport!
        const rect = dom.getBoundingClientRect();
        if (rect.width > 0) {
          const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1; // -1..1
          const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
          const desiredYaw = -nx * 1.05;
          const desiredPitch = -ny * 0.14 - 0.04;
          targetYawRef.current = THREE.MathUtils.lerp(targetYawRef.current, desiredYaw, 0.22);
          targetPitchRef.current = THREE.MathUtils.lerp(targetPitchRef.current, desiredPitch, 0.2);
        }
      }
    };

    const onPointerUp = () => {
      draggingRef.current = false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keysRef.current.right = true;
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keysRef.current.right = false;
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [gl.domElement]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    if (keysRef.current.left) {
      targetYawRef.current = THREE.MathUtils.clamp(targetYawRef.current + dt * 1.9, -1.32, 1.32);
    }
    if (keysRef.current.right) {
      targetYawRef.current = THREE.MathUtils.clamp(targetYawRef.current - dt * 1.9, -1.32, 1.32);
    }

    currentYawRef.current = THREE.MathUtils.lerp(currentYawRef.current, targetYawRef.current, 0.12);
    currentPitchRef.current = THREE.MathUtils.lerp(currentPitchRef.current, targetPitchRef.current, 0.12);

    // Position camera inside our chair slightly forward of backrest at eye level
    const dirToCenter = new THREE.Vector3(-seatPos[0], 0, -seatPos[2]).normalize();
    const eyeX = seatPos[0] + dirToCenter.x * 0.55;
    const eyeZ = seatPos[2] + dirToCenter.z * 0.55;
    const eyeY = 1.62 + Math.sin(state.clock.elapsedTime * 1.6) * 0.015;
    camera.position.set(eyeX, eyeY, eyeZ);

    const totalYaw = baseAngle + currentYawRef.current;
    const lookDist = 8;
    const lookX = eyeX + Math.sin(totalYaw) * lookDist;
    const lookZ = eyeZ + Math.cos(totalYaw) * lookDist;
    const lookY = eyeY + Math.sin(currentPitchRef.current) * lookDist;
    camera.lookAt(lookX, lookY, lookZ);

    // Sync head look angle to other players at ~8Hz
    const now = performance.now();
    if (
      onHeadLook &&
      now - lastSentAtRef.current > 125 &&
      Math.abs(currentYawRef.current - lastSentYawRef.current) > 0.04
    ) {
      lastSentAtRef.current = now;
      lastSentYawRef.current = currentYawRef.current;
      onHeadLook(currentYawRef.current);
    }
  });

  return null;
}

function CampfireCenter({ isNight }: { isNight: boolean }) {
  const flameOuter = useRef<THREE.Mesh>(null);
  const flameInner = useRef<THREE.Mesh>(null);
  const lightRef = useRef<THREE.PointLight>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const flicker = Math.sin(t * 10.5) * 0.12 + Math.cos(t * 16.3) * 0.07;
    if (flameOuter.current) {
      flameOuter.current.scale.set(1 + flicker * 0.35, 1 + flicker * 1.0, 1 + flicker * 0.35);
      flameOuter.current.rotation.y = t * 1.5;
    }
    if (flameInner.current) {
      flameInner.current.scale.set(1 - flicker * 0.25, 1 + flicker * 0.85, 1 - flicker * 0.25);
      flameInner.current.rotation.y = -t * 2.2;
    }
    if (lightRef.current) {
      lightRef.current.intensity = (isNight ? 7.2 : 5.4) + flicker * 5.0;
    }
  });

  return (
    <group position={[0, 0, 0]}>
      {/* Warm flickering campfire light reaching all 16 seated avatars clearly */}
      <pointLight
        ref={lightRef}
        position={[0, 2.1, 0]}
        color="#ff8c38"
        distance={32}
        decay={1.25}
        castShadow
      />

      {/* Real GLB Medieval Lit Bonfire */}
      <ModelErrorBoundary fallback={null}>
        <Suspense fallback={null}>
          <NormalizedGLB path="/models/props/bonfire.glb" targetHeight={1.25} position={[0, 0, 0]} />
        </Suspense>
      </ModelErrorBoundary>

      {/* Extra animated glowing fire core + rising sparks */}
      <mesh ref={flameOuter} position={[0, 0.92, 0]}>
        <coneGeometry args={[0.56, 1.35, 8]} />
        <meshBasicMaterial color="#f97316" transparent opacity={0.78} />
      </mesh>
      <mesh ref={flameInner} position={[0, 0.72, 0]}>
        <coneGeometry args={[0.32, 0.9, 7]} />
        <meshBasicMaterial color="#fef08a" transparent opacity={0.92} />
      </mesh>
      <Sparkles count={55} scale={[2.6, 4.6, 2.6]} position={[0, 2.2, 0]} size={3.2} speed={1.1} color="#fb923c" />
    </group>
  );
}

function EnvironmentProps({ mapId, isNight }: { mapId: MapId; isNight: boolean }) {
  const outerRing = useMemo(() => {
    return Array.from({ length: 16 }, (_, i) => {
      const angle = (i / 16) * Math.PI * 2 + 0.18;
      const dist = 12.8 + (i % 3) * 2.2;
      return {
        x: Math.cos(angle) * dist,
        z: Math.sin(angle) * dist,
        rotY: -angle + Math.PI / 2,
        idx: i,
      };
    });
  }, []);

  const lanternPosts = useMemo(() => {
    return Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      return { x: Math.cos(a) * 9.2, z: Math.sin(a) * 9.2 };
    });
  }, []);

  const groundColor =
    mapId === 'village'
      ? isNight
        ? '#1a202c'
        : '#2a3342'
      : mapId === 'forest'
        ? isNight
          ? '#12241f'
          : '#1e3a32'
        : isNight
          ? '#191329'
          : '#251c3d';

  const clearingColor =
    mapId === 'village' ? '#3a322d' : mapId === 'forest' ? '#233c33' : '#30204c';

  return (
    <group>
      {/* Main Ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <circleGeometry args={[42, 48]} />
        <meshStandardMaterial color={groundColor} roughness={0.96} />
      </mesh>

      {/* Cozy Campfire Plaza Clearing */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]} receiveShadow>
        <circleGeometry args={[8.8, 44]} />
        <meshStandardMaterial color={clearingColor} roughness={0.92} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[8.6, 8.85, 48]} />
        <meshBasicMaterial
          color={mapId === 'village' ? '#f59e0b' : mapId === 'forest' ? '#34d399' : '#a78bfa'}
          transparent
          opacity={0.32}
        />
      </mesh>

      {/* Cozy Warm Lantern Posts around the plaza so every character & animal skin shines clearly */}
      {lanternPosts.map((lp, idx) => (
        <group key={idx} position={[lp.x, 0, lp.z]}>
          <mesh position={[0, 1.5, 0]} castShadow>
            <cylinderGeometry args={[0.07, 0.1, 3.0, 8]} />
            <meshStandardMaterial color="#422c1d" roughness={0.9} />
          </mesh>
          <mesh position={[0, 2.95, 0]}>
            <octahedronGeometry args={[0.24, 0]} />
            <meshBasicMaterial color={mapId === 'cavern' ? '#c084fc' : '#fde68a'} />
          </mesh>
          {idx % 2 === 0 && (
            <pointLight
              position={[0, 2.8, 0]}
              color={mapId === 'cavern' ? '#c084fc' : '#ffcf7d'}
              intensity={2.2}
              distance={14}
              decay={1.8}
            />
          )}
        </group>
      ))}

      {/* Giant Blood Moon / Golden Harvest Moon */}
      <group position={[-12, 15, -26]}>
        <mesh>
          <sphereGeometry args={[3.4, 24, 24]} />
          <meshBasicMaterial color={isNight ? '#ef4444' : '#fef3c7'} />
        </mesh>
      </group>

      {/* Real GLB Scenery Props around the outer ring */}
      <ModelErrorBoundary fallback={null}>
        <Suspense fallback={null}>
          {outerRing.map((item) => {
            if (mapId === 'village') {
              if (item.idx % 4 === 0) {
                return (
                  <NormalizedGLB
                    key={item.idx}
                    path={item.idx % 8 === 0 ? '/models/props/inn.glb' : '/models/props/house1.glb'}
                    targetHeight={5.8}
                    position={[item.x, 0, item.z]}
                    rotationY={item.rotY}
                  />
                );
              }
              if (item.idx % 4 === 2) {
                return (
                  <NormalizedGLB
                    key={item.idx}
                    path="/models/props/house2.glb"
                    targetHeight={5.2}
                    position={[item.x, 0, item.z]}
                    rotationY={item.rotY}
                  />
                );
              }
              return (
                <NormalizedGLB
                  key={item.idx}
                  path={item.idx % 2 === 0 ? '/models/props/tree1.glb' : '/models/props/tree2.glb'}
                  targetHeight={5.6}
                  position={[item.x, 0, item.z]}
                  rotationY={item.rotY}
                />
              );
            }

            if (mapId === 'forest') {
              return (
                <group key={item.idx} position={[item.x, 0, item.z]} rotation={[0, item.rotY, 0]}>
                  <NormalizedGLB
                    path={item.idx % 2 === 0 ? '/models/props/tree2.glb' : '/models/props/tree1.glb'}
                    targetHeight={6.2}
                    position={[0, 0, 0]}
                  />
                  {item.idx % 2 === 0 && (
                    <NormalizedGLB
                      path="/models/props/mushroom.glb"
                      targetHeight={1.25}
                      position={[1.5, 0, 1.4]}
                    />
                  )}
                </group>
              );
            }

            // Cavern map: Crystal clusters + boulders
            return (
              <group key={item.idx} position={[item.x, 0, item.z]} rotation={[0, item.rotY, 0]}>
                <NormalizedGLB path="/models/props/rock1.glb" targetHeight={3.4} position={[0, 0, 0]} />
                <mesh position={[0.4, 2.5, 0.3]} rotation={[0.15, 0.2, 0.1]}>
                  <coneGeometry args={[0.7, 4.4, 6]} />
                  <meshStandardMaterial
                    color="#7c3aed"
                    emissive="#a855f7"
                    emissiveIntensity={0.7}
                    roughness={0.2}
                    metalness={0.35}
                  />
                </mesh>
              </group>
            );
          })}

          {/* Cozy village foreground props (barrels, cauldron) */}
          <NormalizedGLB path="/models/props/barrel.glb" targetHeight={1.0} position={[8.2, 0, -4.5]} />
          <NormalizedGLB path="/models/props/cauldron.glb" targetHeight={0.95} position={[-8.1, 0, -4.8]} />
        </Suspense>
      </ModelErrorBoundary>

      <Sparkles
        count={65}
        scale={[24, 7, 24]}
        position={[0, 3.0, 0]}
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
  hideAvatarBody: boolean;
  isSelected: boolean;
  isSecondarySelected: boolean;
  isWolfTeammate: boolean;
  isLover: boolean;
  canClick: boolean;
  phase: GamePhase;
  syncedHeadYaw: number;
  onClick: () => void;
}

function SeatedPlayer3D({
  player,
  angle,
  radius,
  isMe,
  hideAvatarBody,
  isSelected,
  isSecondarySelected,
  isWolfTeammate,
  isLover,
  canClick,
  phase,
  syncedHeadYaw,
  onClick,
}: SeatedPlayer3DProps) {
  const [hovered, setHovered] = useState(false);

  const x = Math.cos(angle) * radius;
  const z = Math.sin(angle) * radius;
  const facingY = Math.atan2(-x, -z);

  const revealedDef = player.revealedRole ? ROLES[player.revealedRole] : null;
  const emoteInfo = player.activeEmote ? EMOTE_META[player.activeEmote.type] : null;

  // In First-Person mode, hide ONLY our own character mesh so the camera doesn't clip inside our own head,
  // while still keeping our companion pet visible right next to our seat!
  return (
    <group
      position={[x, 0, z]}
      rotation={[0, facingY, 0]}
      onClick={(e) => {
        if (hideAvatarBody) return;
        e.stopPropagation();
        onClick();
      }}
      onPointerOver={(e) => {
        if (hideAvatarBody) return;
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
      <group visible={!hideAvatarBody}>
        <Character3D
          skinId={player.skinId}
          isAlive={player.isAlive}
          isHighlighted={hovered || isMe || isSecondarySelected}
          isSelected={isSelected}
          isSpeaking={player.isSpeaking}
          isWolfTeammate={isWolfTeammate && phase !== 'LOBBY'}
          headYaw={syncedHeadYaw}
          showChair
          seed={player.seatIndex + 1}
        />
      </group>

      {/* Companion 3D Pet sitting beside chair */}
      {player.petId !== 'none' && (
        <Pet3D
          petId={player.petId}
          position={[0.98, 0, 0.36]}
          scale={0.98}
          ghostMode={!player.isAlive}
          seed={player.seatIndex + 5}
        />
      )}

      {/* Keep Html portal stably mounted (toggle visibility via CSS) to prevent React 19 removeChild errors */}
      <Html
        position={[0, 2.38, 0]}
        center
        distanceFactor={11.5}
        zIndexRange={[8, 1]}
        style={{ pointerEvents: 'none', userSelect: 'none' }}
      >
        <div className={hideAvatarBody ? 'hidden' : 'flex flex-col items-center gap-0.5 whitespace-nowrap'}>
            {emoteInfo && (
              <div className="animate-bounce rounded-full bg-amber-400 text-slate-950 px-2 py-0.5 text-[10px] font-extrabold shadow-lg border border-amber-100">
                {emoteInfo.icon} {emoteInfo.label}
                {player.activeEmote?.targetName ? ` ${player.activeEmote.targetName}` : ''}
              </div>
            )}

            {phase === 'DAY_VOTE' && player.votesAgainst > 0 && (
              <div className="rounded-full bg-rose-600 text-white px-2.5 py-0.5 text-[11px] font-extrabold shadow-lg border border-rose-200 animate-pulse">
                🔥 {player.votesAgainst} phiếu
              </div>
            )}

            <div
              className={`flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold backdrop-blur-md border shadow-md transition-all ${
                isSelected
                  ? 'bg-rose-600/95 border-rose-200 text-white scale-110'
                  : isSecondarySelected
                    ? 'bg-pink-600/95 border-pink-200 text-white scale-105'
                    : !player.isAlive
                      ? 'bg-slate-950/75 border-cyan-500/40 text-cyan-200/75 line-through'
                      : player.isSpeaking
                        ? 'bg-emerald-950/90 border-emerald-400 text-emerald-200 shadow-emerald-500/30'
                        : isMe
                          ? 'bg-amber-950/90 border-amber-400 text-amber-200'
                          : 'bg-black/75 border-white/15 text-slate-100'
              }`}
            >
              {player.isSpeaking && <span className="text-emerald-400">🎙️</span>}
              {player.isHost && <span>👑</span>}
              {isWolfTeammate && phase !== 'LOBBY' && <span>🐺</span>}
              {isLover && <span>💘</span>}
              {player.isCursedByCrow && <span>🪶</span>}
              <span>{player.displayName}</span>
              {phase === 'LOBBY' && !player.isHost && (
                <span className={player.isReady ? 'text-emerald-400' : 'text-slate-400'}>
                  {player.isReady ? '✓' : '…'}
                </span>
              )}
            </div>

            {revealedDef && (
              <div
                className="rounded px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide shadow"
                style={{
                  backgroundColor: `${revealedDef.accentColor}eb`,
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
  firstPersonMode,
  isSleepingAtNight,
  remoteHeadYaws,
  onHeadLook,
  onSelectPlayer,
}: CampfireSceneProps) {
  const isNight = phase === 'NIGHT' || phase === 'ROLE_REVEAL';
  const isDawn = phase === 'DAWN_REPORT';

  const bgColor = isNight ? '#070815' : isDawn ? '#261528' : '#10182b';
  const fogColor = isNight ? '#090a1a' : isDawn ? '#301a2f' : '#142038';

  const slotCount = Math.max(8, players.length);
  const radius = players.length > 12 ? 6.8 : 5.9;

  // Compute my seat coordinates for First-Person Seated Agrou Camera
  const myIndex = players.findIndex((p) => p.id === myPlayerId);
  const mySeatPos = useMemo<[number, number, number]>(() => {
    const idx = myIndex >= 0 ? myIndex : 0;
    const angle = (idx / slotCount) * Math.PI * 2 + Math.PI / 2;
    return [Math.cos(angle) * radius, 0, Math.sin(angle) * radius];
  }, [myIndex, slotCount, radius]);

  const useFpv = firstPersonMode && myIndex >= 0;

  return (
    <div className="relative z-0 isolate h-full w-full select-none">
      <Canvas
        shadows
        dpr={[1, 1.5]}
        camera={{ position: [0, 8.6, 15.2], fov: useFpv ? 62 : 44 }}
        gl={{ antialias: true, powerPreference: 'high-performance', toneMappingExposure: isSleepingAtNight ? 0.65 : 1.15 }}
      >
        <color attach="background" args={[bgColor]} />
        <fog attach="fog" args={[fogColor, 18, 48]} />

        {/* Rich Warm + Moonlit PBR Lighting so every 3D animal & skin pops clearly */}
        <ambientLight
          intensity={isSleepingAtNight ? 0.25 : isNight ? 0.58 : isDawn ? 0.72 : 0.88}
          color={isNight ? '#a5b4fc' : isDawn ? '#fecdd3' : '#e0f2fe'}
        />
        <hemisphereLight
          args={[
            isNight ? '#4f46e5' : isDawn ? '#fb923c' : '#93c5fd',
            '#2b1e1a',
            isSleepingAtNight ? 0.35 : 0.75,
          ]}
        />
        <directionalLight
          position={isNight ? [-10, 15, -14] : [10, 15, 10]}
          intensity={isSleepingAtNight ? 0.45 : isNight ? 0.95 : 1.35}
          color={isNight ? '#fca5a5' : isDawn ? '#fed7aa' : '#fef9c3'}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
        />

        {/* Procedural Lightformers give realistic rim sheen on GLB animal fur & armor */}
        <Environment resolution={128}>
          <Lightformer form="ring" intensity={isNight ? 1.2 : 1.8} position={[0, 8, 0]} scale={14} color={isNight ? '#818cf8' : '#fde68a'} />
          <Lightformer form="circle" intensity={2.2} position={[0, 2, 0]} scale={4} color="#fb923c" />
        </Environment>

        <Stars radius={68} depth={35} count={isNight ? 2000 : 800} factor={3.2} saturation={0.4} fade speed={0.8} />

        <Suspense fallback={null}>
          <EnvironmentProps mapId={mapId} isNight={isNight} />
          <CampfireCenter isNight={isNight} />

          {players.map((player, idx) => {
            const angle = (idx / slotCount) * Math.PI * 2 + Math.PI / 2;
            const isMe = player.id === myPlayerId;
            return (
              <SeatedPlayer3D
                key={player.id}
                player={player}
                angle={angle}
                radius={radius}
                isMe={isMe}
                hideAvatarBody={useFpv && isMe}
                isSelected={player.id === selectedTargetId}
                isSecondarySelected={player.id === secondaryTargetId}
                isWolfTeammate={wolfTeammateIds.includes(player.id)}
                isLover={player.id === loverPartnerId}
                canClick={canSelectTargets}
                phase={phase}
                syncedHeadYaw={remoteHeadYaws[player.id] ?? player.headYaw ?? 0}
                onClick={() => onSelectPlayer(player)}
              />
            );
          })}
        </Suspense>

        {useFpv ? (
          <FirstPersonSeatedCamera seatPos={mySeatPos} onHeadLook={onHeadLook} />
        ) : (
          <OrbitControls
            enablePan={false}
            minDistance={6.5}
            maxDistance={19}
            minPolarAngle={Math.PI / 6}
            maxPolarAngle={Math.PI / 2.25}
            target={[0, 1.0, 0]}
          />
        )}
      </Canvas>

      {/* Atmospheric Sleep Eyelid Vignette during Night when waiting for your role turn */}
      {isSleepingAtNight && (
        <div
          className="pointer-events-none fixed inset-0 z-10 transition-opacity duration-700"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(6,7,18,0.18) 25%, rgba(4,5,14,0.82) 85%, rgba(2,3,10,0.95) 100%)',
          }}
        />
      )}
    </div>
  );
}
