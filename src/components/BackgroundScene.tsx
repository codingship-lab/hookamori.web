import { Canvas, useFrame } from '@react-three/fiber'
import { Bloom, EffectComposer, Noise, Vignette } from '@react-three/postprocessing'
import { useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  MathUtils,
} from 'three'

const RING_COUNT = 9
const PARTICLE_COUNT = 1400

function SignalField() {
  const group = useRef<Group>(null)

  const particleGeometry = useMemo(() => {
    const positions = new Float32Array(PARTICLE_COUNT * 3)

    for (let index = 0; index < PARTICLE_COUNT; index += 1) {
      const ratio = index / PARTICLE_COUNT
      const swirl = ratio * Math.PI * 18
      const radius = 1.8 + Math.sin(ratio * Math.PI * 6) * 0.8

      positions[index * 3] = Math.cos(swirl) * radius
      positions[index * 3 + 1] = MathUtils.lerp(-4.8, 4.8, ratio)
      positions[index * 3 + 2] = Math.sin(swirl) * radius
    }

    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
    return geometry
  }, [])

  useFrame(({ clock }) => {
    if (!group.current) {
      return
    }

    const elapsed = clock.elapsedTime
    group.current.rotation.y = elapsed * 0.08
    group.current.rotation.z = Math.sin(elapsed * 0.3) * 0.08
    group.current.position.y = Math.sin(elapsed * 0.22) * 0.22
  })

  return (
    <group ref={group}>
      {Array.from({ length: RING_COUNT }, (_, index) => {
        const depth = -5 + index * 1.25
        const scale = 1 + index * 0.12

        return (
          <mesh
            key={depth}
            position={[0, 0, depth]}
            rotation={[Math.PI / 2, 0, index * 0.2]}
            scale={scale}
          >
            <torusGeometry args={[1.72, 0.02, 16, 160]} />
            <meshBasicMaterial
              color={index % 2 === 0 ? '#c7f5ff' : '#5ab9ea'}
              opacity={0.2 + index * 0.045}
              transparent
              blending={AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        )
      })}

      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -2.8, -2]}>
        <ringGeometry args={[2.6, 4.8, 128]} />
        <meshBasicMaterial
          color="#17384c"
          transparent
          opacity={0.42}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      <points geometry={particleGeometry}>
        <pointsMaterial
          color="#d8f6ff"
          size={0.046}
          sizeAttenuation
          transparent
          opacity={0.92}
          blending={AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </points>
    </group>
  )
}

export function BackgroundScene() {
  return (
    <div className="scene-root" aria-hidden="true">
      <Canvas
        camera={{ position: [0, 0.3, 8], fov: 46 }}
        dpr={[1, 1.5]}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <color attach="background" args={['#02050a']} />
        <fog attach="fog" args={['#02050a', 7.5, 15]} />
        <ambientLight intensity={0.25} />
        <pointLight position={[0, 0, 4]} color="#9de6ff" intensity={18} />
        <pointLight position={[0, -3, -5]} color="#347faa" intensity={10} />
        <SignalField />
        <EffectComposer multisampling={0}>
          <Bloom
            intensity={1.1}
            luminanceThreshold={0.14}
            luminanceSmoothing={0.6}
            mipmapBlur
          />
          <Noise premultiply opacity={0.04} />
          <Vignette eskil offset={0.14} darkness={0.8} />
        </EffectComposer>
      </Canvas>
    </div>
  )
}
