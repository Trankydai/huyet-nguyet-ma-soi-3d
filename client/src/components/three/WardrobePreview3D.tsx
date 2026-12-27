import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, OrbitControls, Sparkles } from '@react-three/drei';
import { Character3D } from './Character3D';
import { Pet3D } from './Pet3D';

interface WardrobePreview3DProps {
  skinId: string;
  petId: string;
  heightClass?: string;
  showChair?: boolean;
}

export function WardrobePreview3D({
  skinId,
  petId,
  heightClass = 'h-72',
  showChair = true,
}: WardrobePreview3DProps) {
  return (
    <div
      className={`relative z-0 isolate w-full min-h-[240px] ${heightClass} rounded-2xl overflow-hidden border border-amber-500/25 bg-gradient-to-b from-[#1a132c] via-[#120e1f] to-[#080710]`}
    >
      <Canvas
        shadows
        dpr={[1, 1.5]}
        camera={{ position: [0.45, 2.05, 4.4], fov: 38 }}
        gl={{ antialias: true, toneMappingExposure: 1.15 }}
      >
        <ambientLight intensity={0.75} color="#e2e8f0" />
        <directionalLight position={[4, 7, 5]} intensity={1.7} color="#fef08a" castShadow />
        <pointLight position={[-3, 2.5, 2.5]} intensity={1.4} color="#f59e0b" />
        <pointLight position={[3, 2, -2]} intensity={1.1} color="#818cf8" />

        {/* Self-contained procedural studio reflection map (zero external HDRI CDN dependency) */}
        <Environment resolution={128}>
          <Lightformer form="ring" intensity={2} position={[0, 6, 3]} scale={8} color="#fde68a" />
          <Lightformer form="circle" intensity={1.6} position={[-5, 2, 2]} scale={5} color="#fb923c" />
          <Lightformer form="rect" intensity={1.1} position={[5, 3, -3]} scale={[6, 4, 1]} color="#a78bfa" />
        </Environment>

        <Suspense fallback={null}>
          {/* Carved Stone Hearth Pedestal */}
          <mesh position={[0, -0.16, 0]} receiveShadow>
            <cylinderGeometry args={[1.85, 2.05, 0.32, 32]} />
            <meshStandardMaterial color="#231f33" roughness={0.82} metalness={0.18} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
            <ringGeometry args={[1.65, 1.78, 36]} />
            <meshBasicMaterial color="#f59e0b" transparent opacity={0.45} />
          </mesh>

          <group position={[-0.22, 0, 0]}>
            <Character3D skinId={skinId} isAlive showChair={showChair} scale={1.04} seed={4} />
          </group>
          <Pet3D petId={petId} position={[1.05, 0, 0.35]} scale={1.15} seed={9} />

          <Sparkles count={28} scale={[4.4, 3.2, 4.4]} size={2.2} speed={0.35} color="#fbbf24" />
          <ContactShadows position={[0, 0.015, 0]} opacity={0.6} scale={5.5} blur={2.2} far={3} />
        </Suspense>

        <OrbitControls
          enablePan={false}
          enableZoom={false}
          minPolarAngle={Math.PI / 3.6}
          maxPolarAngle={Math.PI / 2.15}
          autoRotate
          autoRotateSpeed={1.3}
          target={[0.1, 1.0, 0]}
        />
      </Canvas>
      <div className="pointer-events-none absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[11px] text-amber-200/80">
        <span>Kéo để xoay 360°</span>
        <span className="rounded-full bg-black/55 px-2.5 py-0.5 border border-amber-400/25">Mô hình 3D</span>
      </div>
    </div>
  );
}
