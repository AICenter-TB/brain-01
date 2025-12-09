import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Sphere, MeshDistortMaterial } from '@react-three/drei';
import * as THREE from 'three';

interface FloatingOrbsProps {
  mouse: { x: number; y: number };
}

const FloatingOrbs = ({ mouse }: FloatingOrbsProps) => {
  const orb1 = useRef<THREE.Mesh>(null);
  const orb2 = useRef<THREE.Mesh>(null);
  const orb3 = useRef<THREE.Mesh>(null);
  const orb4 = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;

    if (orb1.current) {
      orb1.current.position.x = Math.sin(t * 0.5) * 3 + mouse.x * 0.002;
      orb1.current.position.y = Math.cos(t * 0.4) * 2 + mouse.y * 0.002;
      orb1.current.position.z = Math.sin(t * 0.3) * 2;
    }

    if (orb2.current) {
      orb2.current.position.x = Math.cos(t * 0.4) * 4 - mouse.x * 0.001;
      orb2.current.position.y = Math.sin(t * 0.5) * 1.5 - mouse.y * 0.001;
      orb2.current.position.z = Math.cos(t * 0.3) * 3;
    }

    if (orb3.current) {
      orb3.current.position.x = Math.sin(t * 0.3) * 2.5 + mouse.x * 0.0015;
      orb3.current.position.y = Math.cos(t * 0.6) * 3 + mouse.y * 0.0015;
      orb3.current.position.z = Math.sin(t * 0.4) * 1.5;
    }

    if (orb4.current) {
      orb4.current.position.x = Math.cos(t * 0.35) * 3.5 - mouse.x * 0.0012;
      orb4.current.position.y = Math.sin(t * 0.45) * 2.5 - mouse.y * 0.0012;
      orb4.current.position.z = Math.cos(t * 0.55) * 2;
    }
  });

  return (
    <>
      {/* Primary orb - Cyan/Blue */}
      <Sphere ref={orb1} args={[0.8, 64, 64]} position={[2, 0, 0]}>
        <MeshDistortMaterial
          color="#00d4ff"
          transparent
          opacity={0.7}
          distort={0.4}
          speed={2}
          roughness={0.1}
          metalness={0.8}
        />
      </Sphere>

      {/* Secondary orb - Purple */}
      <Sphere ref={orb2} args={[0.6, 64, 64]} position={[-3, 1, -2]}>
        <MeshDistortMaterial
          color="#8b5cf6"
          transparent
          opacity={0.6}
          distort={0.5}
          speed={3}
          roughness={0.2}
          metalness={0.9}
        />
      </Sphere>

      {/* Tertiary orb - Pink */}
      <Sphere ref={orb3} args={[0.5, 64, 64]} position={[1, 2, -1]}>
        <MeshDistortMaterial
          color="#ec4899"
          transparent
          opacity={0.5}
          distort={0.3}
          speed={2.5}
          roughness={0.15}
          metalness={0.7}
        />
      </Sphere>

      {/* Quaternary orb - Teal */}
      <Sphere ref={orb4} args={[0.4, 64, 64]} position={[-2, -1, 1]}>
        <MeshDistortMaterial
          color="#14b8a6"
          transparent
          opacity={0.6}
          distort={0.6}
          speed={4}
          roughness={0.1}
          metalness={0.85}
        />
      </Sphere>
    </>
  );
};

export default FloatingOrbs;
