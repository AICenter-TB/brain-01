import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface ParticleFieldProps {
  count?: number;
  mouse: { x: number; y: number };
}

const ParticleField = ({ count = 500, mouse }: ParticleFieldProps) => {
  const mesh = useRef<THREE.Points>(null);
  const light = useRef<THREE.PointLight>(null);

  const particles = useMemo(() => {
    const temp = [];
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 20;
      const y = (Math.random() - 0.5) * 20;
      const z = (Math.random() - 0.5) * 20;
      temp.push(x, y, z);
    }
    return new Float32Array(temp);
  }, [count]);

  const colors = useMemo(() => {
    const temp = [];
    for (let i = 0; i < count; i++) {
      const r = Math.random() * 0.3 + 0.2;
      const g = Math.random() * 0.5 + 0.4;
      const b = Math.random() * 0.3 + 0.7;
      temp.push(r, g, b);
    }
    return new Float32Array(temp);
  }, [count]);

  useFrame((state) => {
    if (mesh.current) {
      mesh.current.rotation.x = state.clock.elapsedTime * 0.05;
      mesh.current.rotation.y = state.clock.elapsedTime * 0.08;
      
      // Mouse interaction
      mesh.current.rotation.x += mouse.y * 0.0005;
      mesh.current.rotation.y += mouse.x * 0.0005;
    }
    
    if (light.current) {
      light.current.position.x = Math.sin(state.clock.elapsedTime) * 3;
      light.current.position.y = Math.cos(state.clock.elapsedTime) * 3;
    }
  });

  return (
    <>
      <pointLight ref={light} color="#00d4ff" intensity={2} distance={20} />
      <pointLight position={[-5, 5, -5]} color="#8b5cf6" intensity={1.5} distance={20} />
      <points ref={mesh}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            count={particles.length / 3}
            array={particles}
            itemSize={3}
          />
          <bufferAttribute
            attach="attributes-color"
            count={colors.length / 3}
            array={colors}
            itemSize={3}
          />
        </bufferGeometry>
        <pointsMaterial
          size={0.05}
          vertexColors
          transparent
          opacity={0.8}
          sizeAttenuation
          blending={THREE.AdditiveBlending}
        />
      </points>
    </>
  );
};

export default ParticleField;
