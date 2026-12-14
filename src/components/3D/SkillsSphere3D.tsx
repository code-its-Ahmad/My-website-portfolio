import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Html } from '@react-three/drei';
import * as THREE from 'three';
import {
  RefreshCw,
  Zap,
  Flame,
  Radio,
  Plus,
  Minus,
  Target,
  Layers,
  Sparkles,
  X,
} from 'lucide-react';
import TechIcon from '../common/TechIcon';
import { useInViewport, usePageVisible } from '../../hooks/useInViewport';
import type { Skill } from '../../api/services';

interface SkillsSphere3DProps {
  skills: Skill[];
  onSelectSkill: (skill: Skill) => void;
  selectedSkillId?: number | null;
  selectedCategory?: string;
  onSelectCategory?: (category: string) => void;
  speedMultiplier?: number;
  quality?: 'eco' | 'ultra';
}

/**
 * Scene-wide graphics budget. Leaf meshes read it from context so we do not
 * have to thread a `quality` prop through every nested component.
 */
const SceneQualityContext = createContext<'eco' | 'ultra'>('eco');
const useSceneQuality = () => useContext(SceneQualityContext);

// ─── Domain Planet Visual Presets ─────────────────────────────────────────────
interface PlanetTheme {
  primaryColor: string;
  emissiveColor: string;
  glowColor: string;
  ringColor?: string;
  hasRings?: boolean;
  atmosphereColor: string;
  planetRadius: number;
  orbitRadius: number;
  baseSpeed: number;
  alias: string;
}

const getDomainTheme = (category: string, index: number): PlanetTheme => {
  const normCat = (category || '').toLowerCase();

  // Balanced orbital spacing calibrated for both mobile and desktop viewports
  const orbitBase = 4.2;
  const orbitSpacing = 2.4;
  const orbitRadius = orbitBase + index * orbitSpacing;
  const baseSpeed = 0.42 / Math.sqrt(index + 1); // Natural Keplerian orbital speed decay

  if (normCat.includes('front')) {
    return {
      primaryColor: '#00d2ff',
      emissiveColor: '#0066cc',
      glowColor: '#38bdf8',
      ringColor: '#38bdf8',
      hasRings: true,
      atmosphereColor: 'rgba(56, 189, 248, 0.4)',
      planetRadius: 0.9,
      orbitRadius,
      baseSpeed: baseSpeed * 1.15,
      alias: 'Cybele-Prime (Frontend)',
    };
  }
  if (normCat.includes('back')) {
    return {
      primaryColor: '#10b981',
      emissiveColor: '#047857',
      glowColor: '#34d399',
      hasRings: false,
      atmosphereColor: 'rgba(52, 211, 153, 0.4)',
      planetRadius: 0.85,
      orbitRadius,
      baseSpeed: baseSpeed * 0.95,
      alias: 'Terracore-VII (Backend)',
    };
  }
  if (normCat.includes('ai') || normCat.includes('ml') || normCat.includes('data science')) {
    return {
      primaryColor: '#a855f7',
      emissiveColor: '#7e22ce',
      glowColor: '#c084fc',
      ringColor: '#c084fc',
      hasRings: true,
      atmosphereColor: 'rgba(192, 132, 252, 0.45)',
      planetRadius: 1.0,
      orbitRadius,
      baseSpeed: baseSpeed * 0.85,
      alias: 'Singularity-X (AI / ML)',
    };
  }
  if (normCat.includes('mobile')) {
    return {
      primaryColor: '#0ea5e9',
      emissiveColor: '#0284c7',
      glowColor: '#67e8f9',
      hasRings: false,
      atmosphereColor: 'rgba(103, 232, 249, 0.35)',
      planetRadius: 0.8,
      orbitRadius,
      baseSpeed: baseSpeed * 1.2,
      alias: 'Aetheria-IV (Mobile)',
    };
  }
  if (normCat.includes('database') || normCat.includes('data')) {
    return {
      primaryColor: '#f59e0b',
      emissiveColor: '#b45309',
      glowColor: '#fbbf24',
      ringColor: '#fde68a',
      hasRings: true,
      atmosphereColor: 'rgba(251, 191, 36, 0.4)',
      planetRadius: 1.05,
      orbitRadius,
      baseSpeed: baseSpeed * 0.8,
      alias: 'Chronos-Titan (Databases)',
    };
  }
  if (normCat.includes('devops') || normCat.includes('cloud')) {
    return {
      primaryColor: '#f43f5e',
      emissiveColor: '#be123c',
      glowColor: '#fb7185',
      hasRings: false,
      atmosphereColor: 'rgba(251, 113, 133, 0.4)',
      planetRadius: 0.82,
      orbitRadius,
      baseSpeed: baseSpeed * 1.05,
      alias: 'Vulkan-Forge (DevOps & Cloud)',
    };
  }
  return {
    primaryColor: '#6366f1',
    emissiveColor: '#4338ca',
    glowColor: '#818cf8',
    hasRings: false,
    atmosphereColor: 'rgba(129, 140, 248, 0.35)',
    planetRadius: 0.78,
    orbitRadius,
    baseSpeed: baseSpeed * 1.0,
    alias: `${category} Sphere`,
  };
};

// ─── 3D Central Knowledge Sun (Solar Flare Core) ──────────────────────────────
const CentralKnowledgeSun = ({ onFocusSun }: { onFocusSun: () => void }) => {
  const lowDetail = useSceneQuality() === 'eco';
  const sunMeshRef = useRef<THREE.Mesh>(null);
  const coronaRef = useRef<THREE.Mesh>(null);
  const flareRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);

  useFrame((state, delta) => {
    const cappedDelta = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();
    if (sunMeshRef.current) {
      sunMeshRef.current.rotation.y += cappedDelta * 0.25;
      const pulse = 1 + Math.sin(t * 2.2) * 0.035;
      sunMeshRef.current.scale.set(pulse, pulse, pulse);
    }
    if (coronaRef.current) {
      coronaRef.current.rotation.z -= cappedDelta * 0.15;
      coronaRef.current.rotation.x += cappedDelta * 0.1;
      const s = 1.3 + Math.sin(t * 1.6) * 0.05;
      coronaRef.current.scale.set(s, s, s);
    }
    if (flareRef.current) {
      flareRef.current.rotation.y -= cappedDelta * 0.3;
      flareRef.current.rotation.z += cappedDelta * 0.2;
    }
  });

  return (
    <group
      position={[0, 0, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onFocusSun();
      }}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
    >
      {/* Central Solar Point Lights */}
      <pointLight color="#ffedd5" intensity={2.6} distance={38} decay={1.5} />
      <pointLight color="#f59e0b" intensity={1.6} distance={20} decay={2} />

      {/* Sun Inner Plasma Core */}
      <mesh ref={sunMeshRef}>
        <sphereGeometry args={[1.4, lowDetail ? 12 : 18, lowDetail ? 12 : 18]} />
        <meshStandardMaterial
          color="#fbbf24"
          emissive="#f59e0b"
          emissiveIntensity={1.9}
          roughness={0.2}
          metalness={0.8}
        />
      </mesh>

      {/* Corona Outer Plasma Shield */}
      <mesh ref={coronaRef}>
        <sphereGeometry args={[1.7, lowDetail ? 10 : 14, lowDetail ? 10 : 14]} />
        <meshBasicMaterial
          color="#ea580c"
          transparent
          opacity={0.32}
          wireframe
        />
      </mesh>

      {/* Radiating Energy Flare Cage */}
      <mesh ref={flareRef}>
        <icosahedronGeometry args={[1.95, lowDetail ? 0 : 1]} />
        <meshBasicMaterial
          color="#f43f5e"
          transparent
          opacity={hovered ? 0.4 : 0.16}
          wireframe
        />
      </mesh>

      {/* Interactive 3D Sun Billboard Button */}
      <Html
        center
        distanceFactor={13}
        zIndexRange={[10, 0]}
        style={{ pointerEvents: 'auto', userSelect: 'none' }}
      >
        <button
          onClick={(e) => {
            e.stopPropagation();
            onFocusSun();
          }}
          className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black backdrop-blur-md border transition-all duration-300 shadow-xl ${hovered
              ? 'bg-amber-500 text-black border-yellow-300 scale-110 shadow-amber-500/50'
              : 'bg-black/85 text-amber-300 border-amber-500/40 hover:border-amber-400'
            }`}
        >
          <Flame className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
          <span className="tracking-wider uppercase text-[10px]">Matrix Sun</span>
        </button>
      </Html>
    </group>
  );
};

// ─── Orbital Path Ring Geometry ───────────────────────────────────────────────
const OrbitRing = ({ radius, color = '#ffffff' }: { radius: number; color?: string }) => {
  const lowDetail = useSceneQuality() === 'eco';
  /*
   * Build the whole LineLoop once per radius/colour and dispose it on cleanup.
   * The previous version allocated a new LineLoop + material on every render
   * and never released the GPU buffers, which leaks on a long-lived page.
   */
  const line = useMemo(() => {
    const points: THREE.Vector3[] = [];
    const segments = lowDetail ? 24 : 40; // Lightweight & smooth 60fps on mobile
    for (let i = 0; i <= segments; i += 1) {
      const theta = (i / segments) * Math.PI * 2;
      points.push(new THREE.Vector3(Math.cos(theta) * radius, 0, Math.sin(theta) * radius));
    }

    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({
      color: new THREE.Color(color),
      transparent: true,
      opacity: 0.22,
      linewidth: 1,
    });
    return new THREE.LineLoop(geometry, material);
  }, [radius, color, lowDetail]);

  useEffect(
    () => () => {
      line.geometry.dispose();
      (line.material as THREE.Material).dispose();
    },
    [line],
  );

  return <primitive object={line} />;
};

// ─── Saturn-like Planetary Rings ──────────────────────────────────────────────
const PlanetaryRing = ({ radius, color = '#38bdf8' }: { radius: number; color?: string }) => {
  const lowDetail = useSceneQuality() === 'eco';
  const ringRef = useRef<THREE.Mesh>(null);

  useFrame((_, delta) => {
    if (ringRef.current) {
      ringRef.current.rotation.z += Math.min(delta, 0.05) * 0.12;
    }
  });

  return (
    <mesh ref={ringRef} rotation={[-Math.PI / 2.7, 0.2, 0]}>
      <ringGeometry args={[radius * 1.35, radius * 2.05, lowDetail ? 12 : 20]} />
      <meshBasicMaterial
        color={color}
        side={THREE.DoubleSide}
        transparent
        opacity={0.38}
      />
    </mesh>
  );
};

// ─── Orbiting Skill Satellite (Nested in Planet Local Space) ──────────────────
interface SkillSatelliteProps {
  skill: Skill;
  orbitRadius: number;
  orbitSpeed: number;
  initialAngle: number;
  isFocusedPlanet: boolean;
  isSelected: boolean;
  onSelect: (skill: Skill) => void;
  speedMultiplier: number;
}

const SkillSatellite: React.FC<SkillSatelliteProps> = ({
  skill,
  orbitRadius,
  orbitSpeed,
  initialAngle,
  isFocusedPlanet,
  isSelected,
  onSelect,
  speedMultiplier,
}) => {
  const satelliteRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);
  const angleRef = useRef(initialAngle);

  // Dynamic satellite orbit expansion when planet is focused
  const dynamicRadius = isFocusedPlanet ? orbitRadius * 1.55 + 0.8 : orbitRadius;

  useFrame((_, delta) => {
    const cappedDelta = Math.min(delta, 0.05);
    angleRef.current += cappedDelta * orbitSpeed * speedMultiplier;
    if (satelliteRef.current) {
      // Local coordinates relative to planet group: Zero React re-renders!
      const x = Math.cos(angleRef.current) * dynamicRadius;
      const z = Math.sin(angleRef.current) * dynamicRadius;
      const y = Math.sin(angleRef.current * 1.8) * 0.32;
      satelliteRef.current.position.set(x, y, z);
    }
  });

  const isHighMastery = (skill.percentage || 0) >= 90;

  return (
    <group ref={satelliteRef}>
      {/* 3D Moon Sphere Core */}
      <mesh>
        <sphereGeometry args={[isFocusedPlanet ? 0.15 : 0.1, 10, 10]} />
        <meshStandardMaterial
          color={isSelected ? '#38bdf8' : hovered ? '#ec4899' : '#e0e7ff'}
          emissive={isSelected ? '#0284c7' : hovered ? '#db2777' : '#4338ca'}
          emissiveIntensity={isSelected || hovered ? 1.2 : 0.5}
        />
      </mesh>

      {/* Orbiting HTML Badge for Skill with Accurate TechIcon */}
      <Html
        center
        distanceFactor={isFocusedPlanet ? 9 : 13}
        zIndexRange={[15, 0]}
        style={{
          transform: `scale(${hovered ? 1.15 : isSelected ? 1.1 : 1})`,
          pointerEvents: 'auto',
          userSelect: 'none',
          willChange: 'transform',
        }}
      >
        <button
          onClick={(e) => {
            e.stopPropagation();
            onSelect(skill);
          }}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          className={`flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-bold backdrop-blur-md border transition-all duration-200 shadow-lg whitespace-nowrap ${isSelected
              ? 'bg-cyan-600 text-white border-cyan-300 ring-2 ring-cyan-400 shadow-cyan-500/50 scale-105'
              : hovered
                ? 'bg-purple-900/90 text-white border-purple-400 shadow-purple-500/40'
                : isFocusedPlanet
                  ? 'bg-gray-900/90 text-gray-100 border-white/25 hover:border-cyan-400'
                  : 'bg-black/80 text-gray-300 border-white/10 hover:border-white/30'
            }`}
        >
          <TechIcon name={skill.name} icon={skill.icon} size={13} colored={true} />
          <span className="font-semibold text-white">{skill.name}</span>
          {typeof skill.percentage === 'number' && skill.percentage > 0 && (
            <span
              className={`px-1 py-0.2 rounded-full text-[8px] font-black ${isHighMastery
                  ? 'bg-emerald-500/30 text-emerald-300 border border-emerald-500/40'
                  : 'bg-white/15 text-white'
                }`}
            >
              {skill.percentage}%
            </span>
          )}
        </button>
      </Html>
    </group>
  );
};

// ─── Domain Planet Component ───────────────────────────────────────────────────
interface DomainPlanetProps {
  category: string;
  skills: Skill[];
  theme: PlanetTheme;
  orbitAngleRef: React.MutableRefObject<number>;
  isFocused: boolean;
  selectedSkillId?: number | null;
  onFocusPlanet: (category: string) => void;
  onSelectSkill: (skill: Skill) => void;
  speedMultiplier: number;
}

const DomainPlanet: React.FC<DomainPlanetProps> = ({
  category,
  skills,
  theme,
  orbitAngleRef,
  isFocused,
  selectedSkillId,
  onFocusPlanet,
  onSelectSkill,
  speedMultiplier,
}) => {
  const planetMeshRef = useRef<THREE.Mesh>(null);
  const planetGroupRef = useRef<THREE.Group>(null);
  const lowDetail = useSceneQuality() === 'eco';
  const [hovered, setHovered] = useState(false);

  // Pure Three.js orbit revolution: zero React state updates inside useFrame
  useFrame((_, delta) => {
    const cappedDelta = Math.min(delta, 0.05);
    orbitAngleRef.current += cappedDelta * theme.baseSpeed * 0.25 * speedMultiplier;
    const x = Math.cos(orbitAngleRef.current) * theme.orbitRadius;
    const z = Math.sin(orbitAngleRef.current) * theme.orbitRadius;

    if (planetGroupRef.current) {
      planetGroupRef.current.position.set(x, 0, z);
    }
    if (planetMeshRef.current) {
      planetMeshRef.current.rotation.y += cappedDelta * 0.55;
    }
  });

  // Calculate satellite configurations
  const satelliteConfigs = useMemo(() => {
    const count = Math.max(skills.length, 1);
    return skills.map((skill, i) => {
      const orbitRadius = theme.planetRadius + 0.8 + (i % 3) * 0.42;
      const orbitSpeed = 0.65 + (i % 4) * 0.15;
      const initialAngle = (i / count) * Math.PI * 2;
      return {
        skill,
        orbitRadius,
        orbitSpeed,
        initialAngle,
      };
    });
  }, [skills, theme.planetRadius]);

  return (
    <>
      {/* Planetary Orbit Ring (Centered at Sun) */}
      <OrbitRing radius={theme.orbitRadius} color={theme.glowColor} />

      {/* Orbiting Planet Body & Child Satellites Group */}
      <group ref={planetGroupRef}>
        {/* Planet 3D Sphere */}
        <mesh
          ref={planetMeshRef}
          onClick={(e) => {
            e.stopPropagation();
            onFocusPlanet(category);
          }}
          onPointerOver={() => setHovered(true)}
          onPointerOut={() => setHovered(false)}
        >
          <sphereGeometry
            args={[
              theme.planetRadius,
              lowDetail ? 12 : 16,
              lowDetail ? 12 : 16,
            ]}
          />
          <meshStandardMaterial
            color={theme.primaryColor}
            emissive={theme.emissiveColor}
            emissiveIntensity={hovered || isFocused ? 0.95 : 0.45}
            roughness={0.35}
            metalness={0.65}
          />
        </mesh>

        {/* Atmosphere Glow Bubble */}
        <mesh scale={[1.18, 1.18, 1.18]}>
          <sphereGeometry
            args={[
              theme.planetRadius,
              lowDetail ? 8 : 12,
              lowDetail ? 8 : 12,
            ]}
          />
          <meshBasicMaterial
            color={theme.glowColor}
            transparent
            opacity={hovered || isFocused ? 0.35 : 0.14}
            wireframe
          />
        </mesh>

        {/* Optional Saturn Ring */}
        {theme.hasRings && (
          <PlanetaryRing radius={theme.planetRadius} color={theme.ringColor} />
        )}

        {/* 3D Floating Name Badge for Planet */}
        <Html
          center
          position={[0, theme.planetRadius + 0.65, 0]}
          distanceFactor={10}
          zIndexRange={[12, 0]}
          style={{ pointerEvents: 'auto', userSelect: 'none' }}
        >
          <button
            onClick={(e) => {
              e.stopPropagation();
              onFocusPlanet(category);
            }}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black backdrop-blur-xl border transition-all duration-300 shadow-xl ${isFocused
                ? 'bg-cyan-500 text-black border-cyan-300 ring-2 ring-cyan-400 scale-110 shadow-cyan-500/50'
                : hovered
                  ? 'bg-white text-black border-white scale-105 shadow-white/30'
                  : 'bg-black/85 text-gray-200 border-white/20 hover:border-white/50'
              }`}
          >
            <span
              className="w-2 h-2 rounded-full animate-ping"
              style={{ backgroundColor: theme.glowColor }}
            />
            <span className="whitespace-nowrap tracking-wide">{category}</span>
            <span className="px-1.5 py-0.2 rounded-full text-[9px] font-extrabold bg-white/20 text-white">
              {skills.length}
            </span>
          </button>
        </Html>

        {/* Satellites nested in planet group for 0% React re-render overhead! */}
        {satelliteConfigs.map((cfg) => (
          <SkillSatellite
            key={cfg.skill.id || cfg.skill.name}
            skill={cfg.skill}
            orbitRadius={cfg.orbitRadius}
            orbitSpeed={cfg.orbitSpeed}
            initialAngle={cfg.initialAngle}
            isFocusedPlanet={isFocused}
            isSelected={selectedSkillId === cfg.skill.id}
            onSelect={onSelectSkill}
            speedMultiplier={speedMultiplier}
          />
        ))}
      </group>
    </>
  );
};

// ─── Ambient Cosmic Starfield ─────────────────────────────────────────────────
const CosmicStarfield = ({ count = 65 }: { count?: number }) => {
  const [positions, colors] = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const colorPalette = ['#60a5fa', '#c084fc', '#34d399', '#fde047', '#f43f5e', '#ffffff'];

    for (let i = 0; i < count; i++) {
      const radius = 18 + Math.random() * 25;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 2 - 1);

      pos[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta) * 0.6;
      pos[i * 3 + 2] = radius * Math.cos(phi);

      const picked = new THREE.Color(colorPalette[Math.floor(Math.random() * colorPalette.length)]);
      col[i * 3] = picked.r;
      col[i * 3 + 1] = picked.g;
      col[i * 3 + 2] = picked.b;
    }
    return [pos, col];
  }, [count]);

  const pointsRef = useRef<THREE.Points>(null);

  useFrame((_, delta) => {
    if (pointsRef.current) {
      pointsRef.current.rotation.y += Math.min(delta, 0.05) * 0.012;
    }
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          count={positions.length / 3}
          array={positions}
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
        size={0.12}
        vertexColors
        transparent
        opacity={0.7}
        sizeAttenuation
      />
    </points>
  );
};

// ─── Camera Controller for Smooth Orbit Fly-in, Focus & Interactive Zoom ─────
const CameraFocusRig = ({
  focusedCategory,
  categories,
  angleRefs,
  zoomLevel,
}: {
  focusedCategory: string | null;
  categories: [string, Skill[]][];
  angleRefs: React.MutableRefObject<React.MutableRefObject<number>[]>;
  zoomLevel: number;
}) => {
  const { camera } = useThree();
  const currentTarget = useRef(new THREE.Vector3(0, 0, 0));
  const defaultDistance = useRef(24);
  // Reused vectors: allocating inside useFrame produced garbage every frame.
  const destinationRef = useRef(new THREE.Vector3());
  const centerRef = useRef(new THREE.Vector3(0, 0, 0));

  useFrame((_, delta) => {
    const cappedDelta = Math.min(delta, 0.05);

    if (focusedCategory) {
      const idx = categories.findIndex(
        ([cat]) => cat.toLowerCase() === focusedCategory.toLowerCase()
      );
      if (idx >= 0 && angleRefs.current[idx]) {
        const theme = getDomainTheme(categories[idx][0], idx);
        const angle = angleRefs.current[idx].current;
        const targetX = Math.cos(angle) * theme.orbitRadius;
        const targetZ = Math.sin(angle) * theme.orbitRadius;
        const dest = destinationRef.current.set(targetX, 0, targetZ);
        currentTarget.current.lerp(dest, cappedDelta * 2.8);
        camera.lookAt(currentTarget.current);
      }
    } else {
      currentTarget.current.lerp(centerRef.current, cappedDelta * 2.8);
      camera.lookAt(currentTarget.current);
    }

    // Interactive zoom lerp
    if (zoomLevel) {
      const currentLength = camera.position.length();
      const targetLength = defaultDistance.current / zoomLevel;
      if (Math.abs(currentLength - targetLength) > 0.08) {
        camera.position.setLength(
          THREE.MathUtils.lerp(currentLength, targetLength, cappedDelta * 3)
        );
      }
    }
  });

  return null;
};

// ─── Main Solar System Canvas Scene ───────────────────────────────────────────
const SolarSystemScene: React.FC<{
  skills: Skill[];
  selectedSkillId?: number | null;
  focusedCategory: string | null;
  onFocusPlanet: (category: string) => void;
  onFocusSun: () => void;
  onSelectSkill: (skill: Skill) => void;
  speedMultiplier: number;
  quality: 'eco' | 'ultra';
  zoomLevel: number;
}> = ({
  skills,
  selectedSkillId,
  focusedCategory,
  onFocusPlanet,
  onFocusSun,
  onSelectSkill,
  speedMultiplier,
  quality,
  zoomLevel,
}) => {
    // Group skills by category
    const categories = useMemo(() => {
      const map = new Map<string, Skill[]>();
      skills.forEach((s) => {
        const cat = s.category || 'Other';
        if (!map.has(cat)) map.set(cat, []);
        map.get(cat)!.push(s);
      });
      return Array.from(map.entries());
    }, [skills]);

    // Persistent angle references for planets
    const angleRefs = useRef<React.MutableRefObject<number>[]>([]);
    if (angleRefs.current.length !== categories.length) {
      angleRefs.current = categories.map((_, i) => ({
        current: (i / Math.max(categories.length, 1)) * Math.PI * 2,
      }));
    }

    return (
      <SceneQualityContext.Provider value={quality}>
        <ambientLight intensity={0.45} />
        <directionalLight position={[10, 15, 10]} intensity={0.7} color="#ffffff" />

        {/* Central Star */}
        <CentralKnowledgeSun onFocusSun={onFocusSun} />

        {/* Cosmic Dust */}
        <CosmicStarfield count={quality === 'ultra' ? 100 : 50} />

        {/* Domain Planets & Orbiting Satellites */}
        {categories.map(([category, catSkills], index) => {
          const theme = getDomainTheme(category, index);
          const isFocused = focusedCategory?.toLowerCase() === category.toLowerCase();

          return (
            <DomainPlanet
              key={category}
              category={category}
              skills={catSkills}
              theme={theme}
              orbitAngleRef={angleRefs.current[index]}
              isFocused={isFocused}
              selectedSkillId={selectedSkillId}
              onFocusPlanet={onFocusPlanet}
              onSelectSkill={onSelectSkill}
              speedMultiplier={speedMultiplier}
            />
          );
        })}

        <CameraFocusRig
          focusedCategory={focusedCategory}
          categories={categories}
          angleRefs={angleRefs}
          zoomLevel={zoomLevel}
        />
      </SceneQualityContext.Provider>
    );
  };

// ─── Main SkillsSphere3D Export Component ─────────────────────────────────────
export const SkillsSphere3D: React.FC<SkillsSphere3DProps> = ({
  skills,
  onSelectSkill,
  selectedSkillId,
  selectedCategory = 'All',
  onSelectCategory,
  speedMultiplier: propSpeed = 1,
  quality: propQuality = 'eco',
}) => {
  // Pause the WebGL loop completely when the section is off-screen or the
  // tab is hidden. This is the single biggest battery win on budget phones.
  const [containerRef, inView] = useInViewport<HTMLDivElement>({ rootMargin: '240px' });
  const pageVisible = usePageVisible();
  const controlsRef = useRef<React.ComponentRef<typeof OrbitControls>>(null);

  // Planetary focus state
  const [focusedCategory, setFocusedCategory] = useState<string | null>(
    selectedCategory !== 'All' ? selectedCategory : null
  );

  // Zoom management state
  const [zoomLevel, setZoomLevel] = useState<number>(1.0);
  const [speedMultiplier, setSpeedMultiplier] = useState(propSpeed);
  const [quality, setQuality] = useState<'eco' | 'ultra'>(propQuality);
  const [isMobile, setIsMobile] = useState(false);

  // Keep local overrides in sync when the parent's capability decision changes
  // (for example after a rotation or a reduced-motion change).
  useEffect(() => {
    setQuality(propQuality);
  }, [propQuality]);

  useEffect(() => {
    setSpeedMultiplier(propSpeed);
  }, [propSpeed]);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(typeof window !== 'undefined' && window.innerWidth < 768);
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // Sync when parent category filter changes
  useEffect(() => {
    if (selectedCategory && selectedCategory !== 'All') {
      setFocusedCategory(selectedCategory);
      setZoomLevel(1.4);
    } else {
      setFocusedCategory(null);
    }
  }, [selectedCategory]);

  const handleZoomIn = () => {
    setZoomLevel((prev) => Math.min(prev + 0.3, 2.4));
  };

  const handleZoomOut = () => {
    setZoomLevel((prev) => Math.max(prev - 0.3, 0.6));
  };

  const handleResetCamera = useCallback(() => {
    setFocusedCategory(null);
    setZoomLevel(1.0);
    if (onSelectCategory) onSelectCategory('All');
    if (controlsRef.current) {
      controlsRef.current.reset();
    }
  }, [onSelectCategory]);

  const handleFocusPlanet = useCallback(
    (cat: string) => {
      setFocusedCategory(cat);
      setZoomLevel(1.5);
      if (onSelectCategory) onSelectCategory(cat);
    },
    [onSelectCategory]
  );

  const handleFocusSun = useCallback(() => {
    setFocusedCategory(null);
    setZoomLevel(1.0);
    if (onSelectCategory) onSelectCategory('All');
  }, [onSelectCategory]);

  // Unique categories list
  const uniqueCategories = useMemo(() => {
    return Array.from(new Set(skills.map((s) => s.category).filter(Boolean)));
  }, [skills]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-[420px] sm:h-[520px] lg:h-[620px] rounded-3xl overflow-hidden bg-gradient-to-b from-gray-950 via-[#050614] to-black border border-cyan-500/20 shadow-[0_0_50px_rgba(0,0,0,0.85)] backdrop-blur-2xl group transform-gpu select-none"
      style={{ touchAction: 'pan-y' }}
    >
      {/* ─── TOP RESPONSIVE HUD & CONTROLS BAR (Optimized for 360px Infinix Hot 10) ─── */}
      <div className="absolute top-2 sm:top-4 inset-x-2 sm:inset-x-4 z-20 flex flex-wrap items-center justify-between gap-1.5 pointer-events-none">
        {/* Left Telemetry Badges */}
        <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-2xl bg-black/80 border border-white/15 text-[10px] sm:text-xs text-gray-200 backdrop-blur-xl shadow-lg">
            <div className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
            <span className="hidden bg-gradient-to-r from-cyan-300 via-blue-200 to-indigo-300 bg-clip-text font-extrabold text-transparent min-[380px]:inline">
              Solar Cosmos
            </span>
            <span className="text-[9px] text-gray-400 font-mono">
              [{skills.length}]
            </span>
          </div>

          {focusedCategory && (
            <div className="flex items-center gap-1 px-2.5 py-0.5 rounded-2xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-300 text-[10px] font-bold backdrop-blur-xl shadow-lg">
              <Radio className="w-2.5 h-2.5 text-cyan-400 animate-pulse" />
              <span>Target: {focusedCategory}</span>
              <button
                onClick={handleFocusSun}
                className="ml-0.5 text-gray-400 hover:text-white p-0.5"
                title="Reset target"
                aria-label="Exit planet focus"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </div>
          )}
        </div>

        {/* Right Controls Pill */}
        <div className="flex items-center gap-1 sm:gap-1.5 pointer-events-auto ml-auto">
          {/* Speed Multiplier */}
          <div className="flex items-center p-0.5 rounded-2xl bg-black/80 border border-white/15 backdrop-blur-xl shadow-lg">
            {[
              { label: '0x', val: 0 },
              { label: '1x', val: 1.0 },
              { label: '2x', val: 2.0 },
            ].map((spd) => (
              <button
                key={spd.label}
                aria-pressed={speedMultiplier === spd.val}
                onClick={() => setSpeedMultiplier(spd.val)}
                className={`px-1.5 sm:px-2 py-0.5 rounded-xl text-[9px] font-mono font-bold transition-all ${speedMultiplier === spd.val
                    ? 'bg-cyan-500 text-black font-extrabold shadow-md'
                    : 'text-gray-400 hover:text-white'
                  }`}
              >
                {spd.label}
              </button>
            ))}
          </div>

          {/* Eco / Ultra Toggle */}
          <button
            onClick={() => setQuality(quality === 'eco' ? 'ultra' : 'eco')}
            className={`flex items-center gap-1 px-2 py-1 rounded-2xl text-[9px] font-bold border backdrop-blur-xl transition-all shadow-lg ${quality === 'ultra'
                ? 'bg-purple-600/80 text-white border-purple-400/50 shadow-purple-500/30'
                : 'bg-black/80 text-emerald-300 border-emerald-500/30 hover:border-emerald-400'
              }`}
            title="Toggle Graphics Performance Mode (Infinix Hot 10 60FPS Mode)"
            aria-label={quality === 'ultra' ? 'Switch to 60FPS mode' : 'Switch to Ultra graphics'}
            aria-pressed={quality === 'ultra'}
          >
            <Zap className="w-2.5 h-2.5 text-emerald-400" />
            <span className="hidden xs:inline sm:inline">
              {quality === 'ultra' ? 'Ultra' : '60FPS'}
            </span>
          </button>

          {/* Reset Camera */}
          <button
            onClick={handleResetCamera}
            className="p-1.5 rounded-2xl bg-black/80 hover:bg-gray-800 border border-white/15 text-gray-300 hover:text-white transition-colors shadow-lg backdrop-blur-xl"
            title="Reset Perspective"
            aria-label="Reset camera perspective"
          >
            <RefreshCw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* ─── DEDICATED ON-SCREEN ZOOM CONTROLS RIG ─────────────────────────── */}
      <div className="absolute right-2 top-[92px] z-20 flex flex-col gap-1 rounded-2xl border border-white/15 bg-black/85 p-1 shadow-2xl backdrop-blur-xl sm:right-4 sm:top-16">
        <button
          onClick={handleZoomIn}
          className="p-1.5 rounded-xl bg-white/10 hover:bg-cyan-500 hover:text-black text-white transition-all shadow-md active:scale-95"
          title="Zoom In (+)"
          aria-label="Zoom in"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>

        <div className="text-[8px] font-mono text-center text-cyan-400 font-bold py-0.5">
          {Math.round(zoomLevel * 100)}%
        </div>

        <button
          onClick={handleZoomOut}
          className="p-1.5 rounded-xl bg-white/10 hover:bg-cyan-500 hover:text-black text-white transition-all shadow-md active:scale-95"
          title="Zoom Out (-)"
          aria-label="Zoom out"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={handleResetCamera}
          className="p-1.5 rounded-xl bg-white/10 hover:bg-purple-500 text-white transition-all shadow-md active:scale-95"
          title="Center Matrix"
          aria-label="Center matrix"
        >
          <Target className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* ─── BOTTOM QUICK-JUMP PLANETARY DOCK (Responsive Swipe) ───────────── */}
      <div className="absolute bottom-2 sm:bottom-4 left-1/2 -translate-x-1/2 z-20 w-[96%] sm:w-auto max-w-2xl pointer-events-auto">
        <div className="flex items-center justify-start sm:justify-center gap-1 p-1 rounded-2xl bg-black/85 border border-cyan-500/20 backdrop-blur-2xl shadow-2xl overflow-x-auto custom-scrollbar">
          <button
            aria-pressed={focusedCategory === null}
            onClick={handleFocusSun}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-xl text-[9px] sm:text-[10px] font-black whitespace-nowrap transition-all shrink-0 ${focusedCategory === null
                ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-black shadow-md scale-105'
                : 'text-gray-400 hover:text-white hover:bg-white/5'
              }`}
          >
            <Flame className="w-2.5 h-2.5 text-amber-300" />
            <span>Core Sun</span>
          </button>

          {uniqueCategories.map((cat) => {
            const isCatFocused = focusedCategory?.toLowerCase() === cat.toLowerCase();
            return (
              <button
                key={cat}
                aria-pressed={isCatFocused}
                onClick={() => handleFocusPlanet(cat)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-xl text-[9px] sm:text-[10px] font-bold whitespace-nowrap transition-all shrink-0 ${isCatFocused
                    ? 'bg-cyan-500 text-black font-black shadow-lg shadow-cyan-500/40 scale-105'
                    : 'text-gray-300 hover:text-white hover:bg-white/10'
                  }`}
              >
                <span>{cat}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ─── 3D WEBGL CANVAS LAYER WITH SCROLL-RESILIENT PERSISTENCE ─────────── */}
      <Canvas
        frameloop={inView && pageVisible ? 'always' : 'never'}
        dpr={
          quality === 'ultra'
            ? [1, Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 1.75)]
            : // 1x on a 2x/3x phone looked blurred. 1.35 is ~1.8x the pixels
              // while the low-detail geometry keeps the GPU cost modest.
              [1, isMobile ? 1.35 : 1.5]
        }
        camera={{
          position: [0, 15, 22],
          fov: isMobile ? 55 : 45,
          near: 0.1,
          far: 150,
        }}
        gl={{
          alpha: true,
          antialias: quality === 'ultra' ? true : !isMobile,
          powerPreference: quality === 'ultra' ? 'high-performance' : 'low-power',
        }}
        onPointerMissed={handleFocusSun}
        style={{ width: '100%', height: '100%', touchAction: 'pan-y' }}
      >
        <SolarSystemScene
          skills={skills}
          selectedSkillId={selectedSkillId}
          focusedCategory={focusedCategory}
          onFocusPlanet={handleFocusPlanet}
          onFocusSun={handleFocusSun}
          onSelectSkill={onSelectSkill}
          speedMultiplier={speedMultiplier}
          quality={quality}
          zoomLevel={zoomLevel}
        />

        <OrbitControls
          ref={controlsRef}
          enableZoom={!isMobile} // use on-screen buttons on mobile to avoid scroll conflict
          minDistance={5}
          maxDistance={50}
          enablePan={false}
          rotateSpeed={isMobile ? 0.6 : 0.45}
          dampingFactor={0.06}
          maxPolarAngle={Math.PI / 2.05}
        />
      </Canvas>
    </div>
  );
};

export default SkillsSphere3D;
