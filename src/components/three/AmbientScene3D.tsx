import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, Sparkles } from '@react-three/drei';
import * as THREE from 'three';

function OrbitalRing({
  radius,
  tube,
  color,
  speed,
  tiltX,
  tiltY,
}: {
  radius: number;
  tube: number;
  color: string;
  speed: number;
  tiltX: number;
  tiltY: number;
}) {
  const meshRef = useRef<THREE.Mesh>(null);

  useFrame((state, delta) => {
    if (!meshRef.current) return;
    meshRef.current.rotation.z += delta * speed;
    meshRef.current.rotation.x = tiltX + Math.sin(state.clock.elapsedTime * 0.3) * 0.08;
  });

  return (
    <mesh ref={meshRef} rotation={[tiltX, tiltY, 0]}>
      <torusGeometry args={[radius, tube, 16, 80]} />
      <meshBasicMaterial color={color} transparent opacity={0.18} />
    </mesh>
  );
}

function FloatingCore() {
  const groupRef = useRef<THREE.Group>(null);
  const icosaGeo = useMemo(() => new THREE.IcosahedronGeometry(1.15, 1), []);

  useEffect(() => {
    return () => {
      icosaGeo.dispose();
    };
  }, [icosaGeo]);

  useFrame((state, delta) => {
    if (!groupRef.current) return;
    groupRef.current.rotation.y += delta * 0.12;
    groupRef.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.25) * 0.14;
  });

  return (
    <Float speed={1.4} rotationIntensity={0.25} floatIntensity={0.45}>
      <group ref={groupRef} position={[0, 0.2, -2.5]}>
        <mesh geometry={icosaGeo}>
          <meshBasicMaterial
            color="#38BDF8"
            wireframe
            transparent
            opacity={0.11}
          />
        </mesh>
        <OrbitalRing
          radius={2.1}
          tube={0.012}
          color="#38BDF8"
          speed={0.16}
          tiltX={1.1}
          tiltY={0.3}
        />
        <OrbitalRing
          radius={2.6}
          tube={0.01}
          color="#FFD43B"
          speed={-0.12}
          tiltX={0.7}
          tiltY={-0.6}
        />
      </group>
    </Float>
  );
}

export default function AmbientScene3D({ active }: { active: boolean }) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      camera={{ position: [0, 0, 5.5], fov: 45 }}
      frameloop={active ? 'always' : 'never'}
      gl={{ alpha: true, antialias: false, powerPreference: 'low-power' }}
      style={{ pointerEvents: 'none' }}
    >
      <FloatingCore />
      <Sparkles
        count={34}
        scale={[9, 7, 4]}
        size={1.7}
        speed={0.25}
        opacity={0.35}
        color="#38BDF8"
      />
      <Sparkles
        count={18}
        scale={[8, 6, 4]}
        size={1.6}
        speed={0.2}
        opacity={0.3}
        color="#FFD43B"
      />
    </Canvas>
  );
}
