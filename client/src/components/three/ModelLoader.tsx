import { Component, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

interface ModelErrorBoundaryState {
  hasError: boolean;
}

export class ModelErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, ModelErrorBoundaryState> {
  state: ModelErrorBoundaryState = { hasError: false };
  static getDerivedStateFromError(): ModelErrorBoundaryState {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

export interface NormalizedGLBProps {
  path: string;
  targetHeight: number;
  position?: [number, number, number];
  rotationY?: number;
  ghostMode?: boolean;
  isSpeaking?: boolean;
  isAnimal?: boolean;
  headYaw?: number;
  hasMandarin?: boolean;
  seed?: number;
  castShadow?: boolean;
}

type IdleMood = 'idle' | 'look' | 'hop' | 'wiggle' | 'nod';

export function NormalizedGLB({
  path,
  targetHeight,
  position = [0, 0, 0],
  rotationY = 0,
  ghostMode = false,
  isSpeaking = false,
  isAnimal = false,
  headYaw = 0,
  hasMandarin = false,
  seed = 1,
  castShadow = true,
}: NormalizedGLBProps) {
  const gltf = useGLTF(path);
  const outerRef = useRef<THREE.Group>(null);
  const animRootRef = useRef<THREE.Group>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const headBoneRef = useRef<{ bone: THREE.Object3D; restQuat: THREE.Quaternion } | null>(null);
  const moodRef = useRef<{ mood: IdleMood; startedAt: number; nextChange: number; dir: number }>({
    mood: 'idle',
    startedAt: 0,
    nextChange: 3 + (seed % 7),
    dir: 1,
  });

  // Clone scene safely (preserves skinned mesh skeletons!), pose static T-pose humans into natural seated pose, and compute exact Box3 normalization
  const { clonedScene, normScale, offset, actualHeight, foundHeadBone } = useMemo(() => {
    const clone = SkeletonUtils.clone(gltf.scene);
    clone.updateMatrixWorld(true);

    // Helper: rotate any skeleton bone around a model/world axis regardless of Blender local roll
    const rotateBoneWorld = (bone: THREE.Object3D, axis: THREE.Vector3, angleRad: number) => {
      bone.updateWorldMatrix(true, false);
      const parentQuat = new THREE.Quaternion();
      if (bone.parent) bone.parent.getWorldQuaternion(parentQuat);
      const curWorld = new THREE.Quaternion();
      bone.getWorldQuaternion(curWorld);
      const delta = new THREE.Quaternion().setFromAxisAngle(axis, angleRad);
      const nextWorld = delta.multiply(curWorld);
      bone.quaternion.copy(parentQuat.invert().multiply(nextWorld));
      bone.updateWorldMatrix(true, true);
    };

    // If this is a static T-pose rigged humanoid (Quaternius modular men/women with 0 animations),
    // pose arms & legs cleanly into a natural relaxed campfire seated pose!
    let headBone: { bone: THREE.Object3D; restQuat: THREE.Quaternion } | null = null;
    const hasAnims = Boolean(gltf.animations && gltf.animations.length > 0);
    if (!hasAnims && !isAnimal) {
      const allBones: THREE.Object3D[] = [];
      clone.traverse((obj) => {
        if (obj.name) allBones.push(obj);
      });

      // GLTFLoader sanitizes dots (e.g. "UpperArm.L" -> "UpperArmL"), so match flexibly!
      const findBone = (pattern: RegExp) => allBones.find((b) => pattern.test(b.name));

      const axisX = new THREE.Vector3(1, 0, 0);
      const axisZ = new THREE.Vector3(0, 0, 1);

      const uArmL = findBone(/^upperarm[._]?l$/i);
      const uArmR = findBone(/^upperarm[._]?r$/i);
      const lArmL = findBone(/^lowerarm[._]?l$/i);
      const lArmR = findBone(/^lowerarm[._]?r$/i);
      const uLegL = findBone(/^upperleg[._]?l$/i);
      const uLegR = findBone(/^upperleg[._]?r$/i);
      const lLegL = findBone(/^lowerleg[._]?l$/i);
      const lLegR = findBone(/^lowerleg[._]?r$/i);
      const head = findBone(/^head$/i);

      if (uArmL && uArmR) {
        // Lower both arms naturally from T-pose down beside torso & angled slightly forward
        rotateBoneWorld(uArmL, axisZ, -1.24);
        rotateBoneWorld(uArmL, axisX, 0.34);
        rotateBoneWorld(uArmR, axisZ, 1.24);
        rotateBoneWorld(uArmR, axisX, 0.34);
      }
      if (lArmL && lArmR) {
        rotateBoneWorld(lArmL, axisX, -0.62);
        rotateBoneWorld(lArmR, axisX, -0.62);
      }
      if (uLegL && uLegR && lLegL && lLegR) {
        // Bend hips & knees naturally into a seated campfire chair pose!
        rotateBoneWorld(uLegL, axisX, -1.28);
        rotateBoneWorld(uLegR, axisX, -1.28);
        rotateBoneWorld(lLegL, axisX, 1.32);
        rotateBoneWorld(lLegR, axisX, 1.32);
      }
      if (head) {
        headBone = { bone: head, restQuat: head.quaternion.clone() };
      }
      clone.updateMatrixWorld(true);
    }

    // Measure raw bounds and cap BOTH height and horizontal footprint so long animals never bloat!
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const rawHeight = Math.max(size.y, 0.001);
    const rawMaxHoriz = Math.max(size.x, size.z, 0.001);
    const maxHorizAllowed = isAnimal ? targetHeight * 1.15 : targetHeight * 1.35;
    const scale = Math.min(targetHeight / rawHeight, maxHorizAllowed / rawMaxHoriz);

    clone.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = castShadow;
        mesh.receiveShadow = true;

        const applyMat = (m: THREE.Material): THREE.Material => {
          const mat = m.clone();
          if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
            mat.roughness = Math.min(0.88, Math.max(0.32, mat.roughness || 0.65));
            mat.envMapIntensity = 0.9;
            if (ghostMode) {
              mat.transparent = true;
              mat.opacity = 0.42;
              mat.color = new THREE.Color('#67e8f9');
              mat.emissive = new THREE.Color('#06b6d4');
              mat.emissiveIntensity = 0.45;
            }
          }
          return mat;
        };

        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map(applyMat);
        } else if (mesh.material) {
          mesh.material = applyMat(mesh.material);
        }
      }
    });

    return {
      clonedScene: clone,
      normScale: scale,
      offset: new THREE.Vector3(-center.x * scale, -box.min.y * scale, -center.z * scale),
      actualHeight: rawHeight * scale,
      foundHeadBone: headBone,
    };
  }, [gltf.scene, gltf.animations, isAnimal, targetHeight, ghostMode, castShadow]);

  useEffect(() => {
    headBoneRef.current = foundHeadBone;
  }, [foundHeadBone]);

  // Setup real skeletal animation mixer if GLB carries animations (Quaternius animals & Knight!)
  useEffect(() => {
    if (!gltf.animations || gltf.animations.length === 0) {
      mixerRef.current = null;
      return;
    }

    const mixer = new THREE.AnimationMixer(clonedScene);
    mixerRef.current = mixer;

    const findClip = (names: string[]) =>
      gltf.animations.find((c) => names.some((n) => c.name.toLowerCase().includes(n)));

    const idleClip = findClip(['idle_2', 'idle']) ?? gltf.animations[0];
    const eatClip = findClip(['eating', 'idle_2_headlow']);
    const jumpClip = findClip(['jump', 'roll']);
    const deathClip = findClip(['death']);

    if (ghostMode && deathClip) {
      const act = mixer.clipAction(deathClip);
      act.setLoop(THREE.LoopOnce, 1);
      act.clampWhenFinished = true;
      act.play();
      return () => {
        mixer.stopAllAction();
      };
    }

    let currentAction = mixer.clipAction(idleClip);
    currentAction.play();

    // Autonomous animal/character skeletal behaviors every 6-14s!
    let timerId: number | null = null;
    const scheduleBehavior = () => {
      const delay = 5500 + ((Math.random() * 8500) | 0);
      timerId = window.setTimeout(() => {
        const candidates = [idleClip, eatClip, jumpClip].filter(Boolean) as THREE.AnimationClip[];
        if (candidates.length > 1) {
          const next = candidates[Math.floor(Math.random() * candidates.length)];
          const nextAct = mixer.clipAction(next);
          if (next !== idleClip) {
            nextAct.reset().setLoop(THREE.LoopOnce, 1);
            nextAct.clampWhenFinished = false;
            currentAction.crossFadeTo(nextAct, 0.35, false);
            nextAct.play();
            currentAction = nextAct;

            window.setTimeout(() => {
              if (!mixerRef.current) return;
              const back = mixer.clipAction(idleClip);
              back.reset().setLoop(THREE.LoopRepeat, Infinity);
              currentAction.crossFadeTo(back, 0.4, false);
              back.play();
              currentAction = back;
            }, Math.max(1400, next.duration * 1000));
          }
        }
        scheduleBehavior();
      }, delay);
    };
    scheduleBehavior();

    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      mixer.stopAllAction();
      mixerRef.current = null;
    };
  }, [clonedScene, gltf.animations, ghostMode]);

  // Procedural liveliness + synced player headYaw + autonomous cute animal actions!
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    mixerRef.current?.update(dt);

    const t = state.clock.elapsedTime;
    if (!animRootRef.current) return;

    // Ghost floating hover
    if (ghostMode) {
      animRootRef.current.position.y = 0.25 + Math.sin(t * 2.1 + seed) * 0.1;
      animRootRef.current.rotation.y = THREE.MathUtils.lerp(animRootRef.current.rotation.y, headYaw * 0.55, 0.08);
      return;
    }

    // Cycle autonomous idle moods for cute animals & characters
    const m = moodRef.current;
    if (t >= m.nextChange) {
      const pool: IdleMood[] = isAnimal
        ? ['idle', 'look', 'hop', 'wiggle', 'nod']
        : ['idle', 'look', 'nod'];
      m.mood = pool[Math.floor(Math.random() * pool.length)];
      m.startedAt = t;
      m.dir = Math.random() < 0.5 ? -1 : 1;
      m.nextChange = t + 3.8 + Math.random() * 6.5;
    }

    const elapsedMood = t - m.startedAt;
    let extraY = Math.sin(t * 2.2 + seed) * 0.015;
    let extraRotY = headYaw * 0.6;
    let extraRotZ = 0;
    let extraRotX = 0;
    let breathY = 1 + Math.sin(t * 2.4 + seed) * 0.016;

    if (m.mood === 'hop' && elapsedMood < 1.1) {
      extraY += Math.abs(Math.sin(elapsedMood * Math.PI * 2.5)) * 0.16;
      breathY = 1 + Math.sin(elapsedMood * Math.PI * 5) * 0.05;
    } else if (m.mood === 'wiggle' && elapsedMood < 1.6) {
      extraRotZ = Math.sin(elapsedMood * 12) * 0.12;
      extraRotY += Math.sin(elapsedMood * 8) * 0.18;
    } else if (m.mood === 'look' && elapsedMood < 2.4) {
      extraRotY += Math.sin((elapsedMood / 2.4) * Math.PI) * 0.36 * m.dir;
    } else if (m.mood === 'nod' && elapsedMood < 1.8) {
      extraRotX = Math.sin(elapsedMood * 5) * 0.09;
    }

    if (isSpeaking) {
      extraY += Math.abs(Math.sin(t * 15)) * 0.045;
      extraRotX += Math.sin(t * 14) * 0.04;
    }

    animRootRef.current.position.y = THREE.MathUtils.lerp(animRootRef.current.position.y, extraY, 0.18);
    // If human has a real Head bone, turn the actual Head bone with headYaw and keep torso grounded in chair!
    if (headBoneRef.current) {
      const targetHead = headBoneRef.current.restQuat
        .clone()
        .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), headYaw * 0.85));
      headBoneRef.current.bone.quaternion.slerp(targetHead, 0.16);
      animRootRef.current.rotation.y = THREE.MathUtils.lerp(animRootRef.current.rotation.y, extraRotY * 0.25, 0.12);
    } else {
      animRootRef.current.rotation.y = THREE.MathUtils.lerp(animRootRef.current.rotation.y, extraRotY, 0.12);
    }
    animRootRef.current.rotation.z = THREE.MathUtils.lerp(animRootRef.current.rotation.z, extraRotZ, 0.14);
    animRootRef.current.rotation.x = THREE.MathUtils.lerp(animRootRef.current.rotation.x, extraRotX, 0.14);
    animRootRef.current.scale.set(1, breathY, 1);
  });

  return (
    <group ref={outerRef} position={position} rotation={[0, rotationY, 0]}>
      <group ref={animRootRef}>
        <primitive object={clonedScene} scale={normScale} position={[offset.x, offset.y, offset.z]} />

        {/* Signature Cute Mandarin Orange perched right on Capybara's head! */}
        {hasMandarin && !ghostMode && (
          <group position={[0, actualHeight + 0.04, 0.14]}>
            <mesh castShadow>
              <sphereGeometry args={[0.09, 14, 14]} />
              <meshStandardMaterial color="#f97316" roughness={0.35} emissive="#ea580c" emissiveIntensity={0.12} />
            </mesh>
            <mesh position={[0.035, 0.09, 0]} rotation={[0.2, 0.3, -0.5]}>
              <boxGeometry args={[0.07, 0.02, 0.035]} />
              <meshStandardMaterial color="#22c55e" roughness={0.5} />
            </mesh>
          </group>
        )}
      </group>
    </group>
  );
}
