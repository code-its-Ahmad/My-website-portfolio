import React, { useEffect, useState, useRef, Suspense, Component, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, useGLTF } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import OfficeInterior from './OfficeInterior';

// ─── Error Boundary ───────────────────────────────────────────────────────────
interface ErrorBoundaryProps {
  children: ReactNode;
  fallback: (error: Error, reset: () => void) => ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ThreeErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.warn('3D Office Canvas caught error:', error.message, errorInfo);
  }

  resetError = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError && this.state.error) {
      return this.props.fallback(this.state.error, this.resetError);
    }
    return this.props.children;
  }
}

// ─── Target & Front-Facing View Configuration ────────────────────────────────
// Center of interest: seated developer and workstation desk
const TARGET_LOOK_AT = new THREE.Vector3(0, -0.6, 0);

// Front-facing avatar target positions tailored per device (balanced studio framing)
const TARGET_POSITIONS = {
  mobile: new THREE.Vector3(0, 0.6, 16.2),
  tablet: new THREE.Vector3(0, 0.7, 17.5),
  desktop: new THREE.Vector3(0, 0.8, 18.5),
};

// Neutral establishing positions (wider, elevated entrance view)
const NEUTRAL_POSITIONS = {
  mobile: new THREE.Vector3(0.3, 2.7, 20.2),
  tablet: new THREE.Vector3(0.4, 2.9, 21.8),
  desktop: new THREE.Vector3(0.5, 3.1, 23.0),
};

// ─── Camera Intro & Reset Animation Controller ───────────────────────────────
interface CameraControllerProps {
  targetPos: THREE.Vector3;
  neutralPos: THREE.Vector3;
  targetLookAt: THREE.Vector3;
  isInView: boolean;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
  resetTrigger?: number;
}

const CameraController: React.FC<CameraControllerProps> = ({
  targetPos,
  neutralPos,
  targetLookAt,
  isInView,
  controlsRef,
  resetTrigger = 0,
}) => {
  const { camera } = useThree();
  const progressRef = useRef(0);
  const isAnimatingRef = useRef(false);
  const startPosRef = useRef(new THREE.Vector3());
  const hasUserInteractedRef = useRef(false);
  const prevInViewRef = useRef(false);
  const prevResetRef = useRef(resetTrigger);

  // Trigger smooth transition whenever section scrolls into view or on initial load
  useEffect(() => {
    if (isInView && !prevInViewRef.current) {
      hasUserInteractedRef.current = false;
      progressRef.current = 0;
      isAnimatingRef.current = true;
      startPosRef.current.copy(neutralPos);

      // Position camera at neutral establishing view and face the target
      camera.position.copy(neutralPos);
      camera.lookAt(targetLookAt);

      if (controlsRef.current) {
        controlsRef.current.target.copy(targetLookAt);
        controlsRef.current.update();
      }
    } else if (!isInView) {
      isAnimatingRef.current = false;
    }
    prevInViewRef.current = isInView;
  }, [isInView, neutralPos, targetLookAt, camera, controlsRef]);

  // Handle explicit Reset View triggers from UI
  useEffect(() => {
    if (resetTrigger !== prevResetRef.current && resetTrigger > 0) {
      hasUserInteractedRef.current = false;
      progressRef.current = 0;
      startPosRef.current.copy(camera.position);
      isAnimatingRef.current = true;

      if (controlsRef.current) {
        controlsRef.current.target.copy(targetLookAt);
      }
    }
    prevResetRef.current = resetTrigger;
  }, [resetTrigger, camera.position, targetLookAt, controlsRef]);

  // If user starts interacting with controls (drag/touch), immediately hand over manual control
  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;

    const onStart = () => {
      hasUserInteractedRef.current = true;
      isAnimatingRef.current = false;
    };

    controls.addEventListener('start', onStart);
    return () => {
      controls.removeEventListener('start', onStart);
    };
  }, [controlsRef]);

  // Frame animation loop: smooth cubic ease-out towards front-facing view
  useFrame((_, delta) => {
    if (!isAnimatingRef.current || hasUserInteractedRef.current) return;

    // Smooth transition taking approx 1.25 seconds
    progressRef.current = Math.min(progressRef.current + delta * 0.8, 1);
    const t = progressRef.current;
    // Cubic ease-out
    const ease = 1 - Math.pow(1 - t, 3);

    camera.position.lerpVectors(startPosRef.current, targetPos, ease);
    if (controlsRef.current) {
      controlsRef.current.target.copy(targetLookAt);
      controlsRef.current.update();
    }

    if (t >= 1) {
      isAnimatingRef.current = false;
      camera.position.copy(targetPos);
      if (controlsRef.current) {
        controlsRef.current.target.copy(targetLookAt);
        controlsRef.current.update();
      }
    }
  });

  return null;
};

// ─── 3D Man Working GLTF Model ────────────────────────────────────────────────
const DeveloperAvatar: React.FC<{ isMobile: boolean; isTablet: boolean }> = ({ isMobile, isTablet }) => {
  const { scene, animations } = useGLTF('/man_working/scene.gltf');
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);

  useEffect(() => {
    // Setup shadow and material optimizations
    scene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });

    if (animations && animations.length > 0) {
      mixerRef.current = new THREE.AnimationMixer(scene);
      animations.forEach((clip) => {
        const action = mixerRef.current!.clipAction(clip);
        action.setLoop(THREE.LoopRepeat, Infinity);
        action.play();
      });
    }

    return () => {
      if (mixerRef.current) {
        mixerRef.current.stopAllAction();
        mixerRef.current.uncacheRoot(scene);
        mixerRef.current = null;
      }
    };
  }, [scene, animations]);

  useFrame((_, delta) => {
    if (mixerRef.current) {
      mixerRef.current.update(delta);
    }
  });

  // Responsive scaling and positioning directly on top of the studio rug and floor
  const scale = isMobile ? 0.52 : isTablet ? 0.62 : 0.72;
  const position: [number, number, number] = isMobile
    ? [0, -2.45, -0.6]
    : isTablet
      ? [0, -2.75, -0.8]
      : [0, -3.05, -1.0];

  return (
    <primitive
      object={scene}
      scale={scale}
      position={position}
      rotation={[-0.01, -0.2, -0.05]}
    />
  );
};

// Preload the model asset
try {
  useGLTF.preload('/man_working/scene.gltf');
} catch {
  // Ignore preloading errors in non-browser or test environments
}

// ─── Lightweight Suspense Fallback ───────────────────────────────────────────
const Fallback3D = () => (
  <mesh position={[0, 0, 0]}>
    <boxGeometry args={[1.5, 1.5, 1.5]} />
    <meshStandardMaterial color="#3b82f6" wireframe />
  </mesh>
);

// ─── Graceful UI Fallback ─────────────────────────────────────────────────────
const FallbackCard: React.FC<{ reset: () => void }> = ({ reset }) => (
  <div className="w-full h-full flex flex-col items-center justify-center p-4 bg-slate-900/90 rounded-2xl border border-blue-500/20 text-center select-none">
    <div className="relative mb-2">
      <div className="w-12 h-12 rounded-xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-center shadow-lg shadow-blue-500/10">
        <span className="text-2xl">🏢</span>
      </div>
      <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-blue-400 animate-ping" />
    </div>
    <span className="text-xs font-bold text-gray-200 tracking-wide">3D Studio Workspace</span>
    <span className="text-[10px] text-gray-400 mt-0.5">Full Stack & AI Development Office</span>
    <button
      onClick={reset}
      type="button"
      className="mt-2.5 px-3 py-1 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/30 text-blue-400 text-[10px] font-medium transition-all hover:scale-105 active:scale-95"
    >
      Retry 3D View
    </button>
  </div>
);

// ─── Main Computers & Office Canvas ───────────────────────────────────────────
export interface ComputersCanvasProps {
  className?: string;
  isInView?: boolean;
  autoRotate?: boolean;
  resetTrigger?: number;
  /**
   * `lite` caps the pixel ratio at 1, disables antialiasing and asks for the
   * low-power GPU profile. Used when a budget phone explicitly opts into 3D.
   */
  quality?: 'lite' | 'full';
}

const ComputersCanvas: React.FC<ComputersCanvasProps> = ({
  className = '',
  isInView = true,
  autoRotate = false,
  resetTrigger = 0,
  quality = 'full',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [isTablet, setIsTablet] = useState(false);
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    const checkViewport = () => {
      const width = window.innerWidth;
      setIsMobile(width < 640);
      setIsTablet(width >= 640 && width < 1024);
    };

    checkViewport();
    window.addEventListener('resize', checkViewport, { passive: true });

    // Intersection Observer to stop WebGL rendering when outside viewport
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsVisible(entry.isIntersecting);
      },
      { threshold: 0.05 }
    );

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => {
      window.removeEventListener('resize', checkViewport);
      observer.disconnect();
    };
  }, []);

  const deviceKey = isMobile ? 'mobile' : isTablet ? 'tablet' : 'desktop';
  const targetPos = TARGET_POSITIONS[deviceKey];
  const neutralPos = NEUTRAL_POSITIONS[deviceKey];
  const cameraFov = isMobile ? 37 : isTablet ? 33 : 31;

  // Active rendering condition
  const isSceneActive = isVisible && isInView;

  return (
    <div
      ref={containerRef}
      className={`w-full h-full relative select-none transform-gpu cursor-grab active:cursor-grabbing ${className}`}
      style={{ touchAction: 'none' }}
    >
      {isVisible && (
        <ThreeErrorBoundary fallback={(_error, reset) => <FallbackCard reset={reset} />}>
          <Canvas
            frameloop="always"
            dpr={
              quality === 'lite'
                ? [1, 1]
                : [1, Math.min(typeof window !== 'undefined' ? window.devicePixelRatio : 1, 2)]
            }
            camera={{
              position: [neutralPos.x, neutralPos.y, neutralPos.z],
              fov: cameraFov,
            }}
            gl={{
              preserveDrawingBuffer: false,
              powerPreference: quality === 'lite' ? 'low-power' : 'high-performance',
              antialias: quality !== 'lite',
              alpha: true,
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.05,
            }}
            style={{ width: '100%', height: '100%', display: 'block', touchAction: 'none' }}
          >
            {/* Interactive Front-View OrbitControls with strict leeway: keeps front focus, never rotates to walls */}
            <OrbitControls
              ref={controlsRef}
              target={[TARGET_LOOK_AT.x, TARGET_LOOK_AT.y, TARGET_LOOK_AT.z]}
              enablePan={false}
              enableZoom={false}
              enableDamping={true}
              dampingFactor={0.06}
              rotateSpeed={0.65}
              autoRotate={autoRotate}
              autoRotateSpeed={0.5}
              minAzimuthAngle={-Math.PI / 8}
              maxAzimuthAngle={Math.PI / 8}
              minPolarAngle={Math.PI / 2.35}
              maxPolarAngle={Math.PI / 1.95}
            />

            {/* Cinematic Camera Animator: Smooth entrance & Reset-to-front transition */}
            <CameraController
              targetPos={targetPos}
              neutralPos={neutralPos}
              targetLookAt={TARGET_LOOK_AT}
              isInView={isSceneActive}
              controlsRef={controlsRef}
              resetTrigger={resetTrigger}
            />

            <Suspense fallback={<Fallback3D />}>
              <group name="MainOfficeScene">
                {/* 3D Detailed Architectural Office Interior */}
                <OfficeInterior isMobile={isMobile} isTablet={isTablet} />

                {/* Animated Developer Avatar & Desk GLTF */}
                <DeveloperAvatar isMobile={isMobile} isTablet={isTablet} />
              </group>
            </Suspense>
          </Canvas>
        </ThreeErrorBoundary>
      )}
    </div>
  );
};

export default ComputersCanvas;