import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera } from '@react-three/drei';
import ParticleField from './ParticleField';
import FloatingOrbs from './FloatingOrbs';

interface Scene3DProps {
  mouse: { x: number; y: number };
}

const Scene3D = ({ mouse }: Scene3DProps) => {
  return (
    <Canvas
      className="absolute inset-0 z-0"
      style={{ background: 'transparent' }}
      gl={{ alpha: true, antialias: true }}
    >
      <PerspectiveCamera makeDefault position={[0, 0, 10]} fov={60} />
      <ambientLight intensity={0.3} />
      <directionalLight position={[10, 10, 5]} intensity={0.5} />
      
      <Suspense fallback={null}>
        <ParticleField mouse={mouse} count={800} />
        <FloatingOrbs mouse={mouse} />
      </Suspense>
      
      <OrbitControls
        enableZoom={false}
        enablePan={false}
        enableRotate={false}
        autoRotate
        autoRotateSpeed={0.3}
      />
    </Canvas>
  );
};

export default Scene3D;
