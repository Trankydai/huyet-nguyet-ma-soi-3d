import { Suspense } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment, Lightformer, Sparkles, Stars } from '@react-three/drei';
import { Character3D } from './Character3D';
import { ModelErrorBoundary, NormalizedGLB } from './ModelLoader';
import { Pet3D } from './Pet3D';

function SlowOrbitCamera() {
  useFrame((state) => {
    const t = state.clock.elapsedTime * 0.14;
    state.camera.position.set(Math.sin(t) * 6.8, 2.75, Math.cos(t) * 6.8);
    state.camera.lookAt(0, 1.15, 0);
  });
  return null;
}

/**
 * Full-screen live 3D campfire village backdrop used behind the Steam-app style Main Menu!
 */
export function MenuBackdrop3D({ skinId, petId }: { skinId: string; petId: string }) {
  return (
    <div className="fixed inset-0 z-0 pointer-events-none">
      <Canvas shadows dpr={[1, 1.35]} camera={{ position: [0, 2.8, 6.8], fov: 44 }} gl={{ antialias: true, toneMappingExposure: 1.12 }}>
        <color attach="background" args={['#090814']} />
        <fog attach="fog" args={['#0c0a1a', 10, 32]} />

        <ambientLight intensity={0.6} color="#c7d2fe" />
        <pointLight position={[0, 1.9, 0]} color="#ff8533" intensity={6.2} distance={24} decay={1.3} castShadow />
        <directionalLight position={[-6, 10, -8]} intensity={0.9} color="#fca5a5" />

        <Environment resolution={128}>
          <Lightformer form="ring" intensity={1.5} position={[0, 6, 0]} scale={10} color="#fde68a" />
          <Lightformer form="circle" intensity={2.0} position={[0, 2, 0]} scale={4} color="#fb923c" />
        </Environment>

        <Stars radius={55} depth={30} count={1400} factor={3} saturation={0.35} fade speed={0.5} />

        <Suspense fallback={null}>
          {/* Ground */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <circleGeometry args={[30, 40]} />
            <meshStandardMaterial color="#191d2b" roughness={0.95} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} receiveShadow>
            <circleGeometry args={[5.5, 36]} />
            <meshStandardMaterial color="#312926" roughness={0.92} />
          </mesh>

          {/* Center Lit Campfire */}
          <ModelErrorBoundary fallback={null}>
            <NormalizedGLB path="/models/props/bonfire.glb" targetHeight={1.15} position={[0, 0, 0]} />
          </ModelErrorBoundary>
          <Sparkles count={45} scale={[2.2, 3.8, 2.2]} position={[0, 1.8, 0]} size={3} speed={0.9} color="#fb923c" />

          {/* Player's Equipped 3D Avatar & Pet sitting warmly beside the fire */}
          <group position={[-2.1, 0, 1.2]} rotation={[0, 1.0, 0]}>
            <Character3D skinId={skinId} isAlive showChair seed={2} />
            <Pet3D petId={petId} position={[0.95, 0, 0.35]} seed={7} />
          </group>

          {/* Cute Capybara & Shiba friends chilling on the opposite chairs */}
          <group position={[2.2, 0, 1.0]} rotation={[0, -1.1, 0]}>
            <Character3D skinId="animal_capybara" isAlive showChair seed={5} />
          </group>
          <group position={[0.2, 0, -2.5]} rotation={[0, 0, 0]}>
            <Character3D skinId="animal_shiba" isAlive showChair seed={8} />
          </group>

          {/* Scenic village houses & trees in the mist */}
          <ModelErrorBoundary fallback={null}>
            <NormalizedGLB path="/models/props/inn.glb" targetHeight={5.6} position={[-8.5, 0, -9]} rotationY={0.5} />
            <NormalizedGLB path="/models/props/house1.glb" targetHeight={5.0} position={[9, 0, -8]} rotationY={-0.6} />
            <NormalizedGLB path="/models/props/tree1.glb" targetHeight={5.8} position={[-5, 0, -11]} />
            <NormalizedGLB path="/models/props/tree2.glb" targetHeight={6.0} position={[5.5, 0, -10.5]} />
            <NormalizedGLB path="/models/props/tree2.glb" targetHeight={5.5} position={[-11, 0, 2]} />
            <NormalizedGLB path="/models/props/tree1.glb" targetHeight={5.5} position={[11, 0, 3]} />
          </ModelErrorBoundary>
        </Suspense>

        <SlowOrbitCamera />
      </Canvas>
      {/* Subtle dark vignette to keep foreground game-client UI razor crisp */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#090814]/80 via-[#090814]/35 to-[#090814]/75" />
    </div>
  );
}
