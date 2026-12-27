import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { ContactShadows, OrbitControls, Sparkles } from '@react-three/drei';
import { Character3D } from './Character3D';
import { Pet3D } from './Pet3D';

interface WardrobePreview3DProps {
  skinId: string;
  petId: string;
  heightClass?: string;
}

export function WardrobePreview3D({ skinId, petId, heightClass = 'h-72' }: WardrobePreview3DProps) {
  return (
    <div className={`relative z-0 isolate w-full min-h-[220px] ${heightClass} rounded-2xl overflow-hidden border border-amber-500/25 bg-gradient-to-b from-[#17122c] via-[#110d20] to-[#090812]`}>
      <Canvas
        shadows
        dpr={[1, 1.5]}
        camera={{ position: [0.3, 1.9, 4.1], fov: 40 }}
        gl={{ antialias: true }}
      >
        <ambientLight intensity={0.65} color="#cbd5e1" />
        <directionalLight position={[4, 6, 4]} intensity={1.35} color="#fde68a" castShadow />
        <pointLight position={[-3, 2, 2]} intensity={1.2} color="#818cf8" />
        <pointLight position={[2, 1.2, -2]} intensity={1.1} color="#f43f5e" />

        <Suspense fallback={null}>
          {/* Stone Display Pedestal */}
          <mesh position={[0, -0.18, 0]} receiveShadow>
            <cylinderGeometry args={[1.65, 1.85, 0.36, 28]} />
            <meshStandardMaterial color="#1e1b2e" roughness={0.85} metalness={0.2} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
            <ringGeometry args={[1.4, 1.55, 36]} />
            <meshBasicMaterial color="#f59e0b" transparent opacity={0.45} />
          </mesh>

          <group position={[-0.25, 0, 0]}>
            <Character3D skinId={skinId} isAlive scale={1.08} />
          </group>
          <Pet3D petId={petId} position={[0.92, 0, 0.35]} scale={1.15} />

          <Sparkles count={28} scale={[4, 3, 4]} size={2.2} speed={0.4} color="#fbbf24" />
          <ContactShadows position={[0, 0.01, 0]} opacity={0.55} scale={5} blur={2} far={2.5} />
        </Suspense>

        <OrbitControls
          enablePan={false}
          enableZoom={false}
          minPolarAngle={Math.PI / 3.5}
          maxPolarAngle={Math.PI / 2.15}
          autoRotate
          autoRotateSpeed={1.6}
          target={[0.1, 0.95, 0]}
        />
      </Canvas>
      <div className="pointer-events-none absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[11px] text-amber-200/75">
        <span>Kéo để xoay 360°</span>
        <span className="rounded-full bg-black/50 px-2.5 py-0.5 border border-amber-400/20">Xem trước 3D</span>
      </div>
    </div>
  );
}
