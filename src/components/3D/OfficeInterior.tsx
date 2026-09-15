import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';

interface OfficeInteriorProps {
  isMobile?: boolean;
  isTablet?: boolean;
}

/**
 * OfficeInterior Component
 * A crisp, high-definition 360° architectural developer studio diorama.
 * Engineered with pure Three.js geometries for 60FPS fluid performance and balanced 360° lighting.
 */
export const OfficeInterior: React.FC<OfficeInteriorProps> = ({ isMobile = false }) => {
  // ─── Procedural Window Cityscape Canvas Texture ─────────────────────────────
  const windowTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Crisp daylight sky gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, 512);
      skyGrad.addColorStop(0, '#1e3a8a'); // Deep sky blue
      skyGrad.addColorStop(0.4, '#38bdf8'); // Bright sky
      skyGrad.addColorStop(0.75, '#bae6fd'); // Horizon glow
      skyGrad.addColorStop(1, '#e0f2fe'); // Ground horizon
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, 512, 512);

      // Distant mountain / skyline silhouettes
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.moveTo(0, 360);
      ctx.lineTo(80, 320);
      ctx.lineTo(160, 345);
      ctx.lineTo(240, 300);
      ctx.lineTo(320, 330);
      ctx.lineTo(400, 290);
      ctx.lineTo(512, 340);
      ctx.lineTo(512, 512);
      ctx.lineTo(0, 512);
      ctx.closePath();
      ctx.fill();

      // Modern architecture skyscrapers (crisp geometric vector style)
      const buildings = [
        { x: 20, w: 45, h: 180, c: '#334155' },
        { x: 75, w: 55, h: 220, c: '#1e293b' },
        { x: 140, w: 60, h: 160, c: '#475569' },
        { x: 210, w: 70, h: 250, c: '#0f172a' },
        { x: 290, w: 50, h: 195, c: '#1e293b' },
        { x: 350, w: 65, h: 230, c: '#334155' },
        { x: 425, w: 55, h: 170, c: '#475569' },
      ];

      buildings.forEach((b) => {
        ctx.fillStyle = b.c;
        ctx.fillRect(b.x, 512 - b.h, b.w, b.h);

        // Window grid lights
        ctx.fillStyle = '#fef08a';
        for (let wy = 512 - b.h + 12; wy < 500; wy += 14) {
          for (let wx = b.x + 6; wx < b.x + b.w - 6; wx += 9) {
            if (Math.random() > 0.45) {
              ctx.fillRect(wx, wy, 4, 6);
            }
          }
        }
      });
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    return texture;
  }, []);

  // ─── Framed Poster Canvas Texture ───────────────────────────────────────────
  const posterTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Dark slate background
      ctx.fillStyle = '#090d16';
      ctx.fillRect(0, 0, 512, 360);

      // Border accent
      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = 4;
      ctx.strokeRect(12, 12, 488, 336);

      // Title & Architecture Schematics
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
      ctx.fillText('NEURAL ARCHITECTURE & CLOUD CORE', 32, 54);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '14px monospace';
      ctx.fillText('v3.8.0 • High-Performance Web & AI Systems', 32, 82);

      // Schematic boxes
      const modules = [
        { label: 'React / Three.js', x: 32, y: 110, w: 130, h: 60, col: '#38bdf8' },
        { label: 'FastAPI / PyTorch', x: 190, y: 110, w: 130, h: 60, col: '#a855f7' },
        { label: 'Cloud / CI / QA', x: 350, y: 110, w: 130, h: 60, col: '#10b981' },
        { label: 'AI LLM Agents', x: 32, y: 200, w: 205, h: 60, col: '#f59e0b' },
        { label: 'Microservices Mesh', x: 275, y: 200, w: 205, h: 60, col: '#06b6d4' },
      ];

      modules.forEach((m) => {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(m.x, m.y, m.w, m.h);
        ctx.strokeStyle = m.col;
        ctx.lineWidth = 2;
        ctx.strokeRect(m.x, m.y, m.w, m.h);

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px system-ui, sans-serif';
        ctx.fillText(m.label, m.x + 12, m.y + 35);
      });

      // Status footer
      ctx.fillStyle = '#10b981';
      ctx.font = 'bold 12px monospace';
      ctx.fillText('● SYSTEM STATUS: PRODUCTION OPTIMIZED', 32, 315);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }, []);

  // WebGL Texture Memory Cleanup on Unmount
  useEffect(() => {
    return () => {
      windowTexture.dispose();
      posterTexture.dispose();
    };
  }, [windowTexture, posterTexture]);

  // Slat wall count
  const slatCount = isMobile ? 24 : 36;
  const slats = useMemo(() => {
    return Array.from({ length: slatCount }, (_, i) => {
      const x = -5.4 + i * (10.8 / (slatCount - 1));
      return x;
    });
  }, [slatCount]);

  // Bookshelf items
  const books = useMemo(
    () => [
      { color: '#2563eb', height: 0.55, width: 0.09, x: -2.3 },
      { color: '#059669', height: 0.62, width: 0.11, x: -2.18 },
      { color: '#d97706', height: 0.48, width: 0.08, x: -2.08 },
      { color: '#7c3aed', height: 0.58, width: 0.1, x: -1.98 },
      { color: '#db2777', height: 0.52, width: 0.09, x: -1.88 },
      { color: '#0891b2', height: 0.64, width: 0.12, x: -1.76 },
      { color: '#4b5563', height: 0.5, width: 0.09, x: -1.64 },
    ],
    []
  );

  return (
    <group name="OfficeInterior">
      {/* ─── 1. Balanced 360° Architectural Lighting ─────────────────────────── */}
      <ambientLight intensity={0.7} color="#ffffff" />
      <hemisphereLight intensity={0.75} color="#f8fafc" groundColor="#0f172a" />

      {/* Main Sunlight from Left Studio Window */}
      <directionalLight
        position={[-7, 8, 4]}
        intensity={1.6}
        color="#ffffff"
        castShadow={false}
      />

      {/* Front Fill Light (soft daylight for 360° front angles) */}
      <directionalLight
        position={[6, 6, 6]}
        intensity={0.75}
        color="#f1f5f9"
        castShadow={false}
      />

      {/* Rear Rim Light (gentle cyan/blue backlight for 360° rear orbit) */}
      <directionalLight
        position={[0, 4, -6]}
        intensity={0.65}
        color="#93c5fd"
        castShadow={false}
      />

      {/* Desk Task Light */}
      <pointLight position={[0, 2.2, 0.2]} intensity={1.1} distance={8} color="#e0f2fe" />

      {/* Warm Floor Lamp Accent */}
      <pointLight position={[4.6, 2.8, -1.2]} intensity={1.2} distance={7} color="#fef08a" />

      {/* Shelf Accent Light */}
      <pointLight position={[-1.8, 2.0, -4.6]} intensity={0.8} distance={5} color="#60a5fa" />

      {/* ─── 2. Room Shell & Architectural Diorama Base ─────────────────────── */}
      {/* Diorama Base Podium / Plinth */}
      <mesh position={[0, -3.32, 0]}>
        <boxGeometry args={[14.4, 0.16, 12.4]} />
        <meshStandardMaterial color="#090d16" roughness={0.5} metalness={0.4} />
      </mesh>

      {/* Studio Parquet / Hardwood Floor */}
      <mesh position={[0, -3.22, 0]} receiveShadow>
        <boxGeometry args={[14, 0.08, 12]} />
        <meshStandardMaterial
          color="#18181b"
          roughness={0.35}
          metalness={0.15}
        />
      </mesh>

      {/* Floor Grid Seams Accent (Engineered Tile Planks) */}
      <gridHelper
        args={[13.8, 14, 0x334155, 0x1e293b]}
        position={[0, -3.17, 0]}
      />

      {/* Front Floor Edge Accent Strip (Luminous Studio Trim) */}
      <mesh position={[0, -3.17, 5.95]}>
        <boxGeometry args={[13.8, 0.02, 0.08]} />
        <meshStandardMaterial
          color="#38bdf8"
          emissive="#0284c7"
          emissiveIntensity={0.5}
          roughness={0.2}
        />
      </mesh>

      {/* Back Wall Base Panel (Architectural Dark Slate) */}
      <mesh position={[0, 1.2, -5.5]}>
        <boxGeometry args={[14, 9, 0.25]} />
        <meshStandardMaterial
          color="#0b0f19"
          roughness={0.7}
          metalness={0.2}
        />
      </mesh>

      {/* Left Wall with Window Cutout */}
      <mesh position={[-6.8, 1.2, 0]}>
        <boxGeometry args={[0.25, 9, 12]} />
        <meshStandardMaterial
          color="#0f172a"
          roughness={0.8}
          metalness={0.1}
        />
      </mesh>

      {/* Right Wall with Accent Acoustic Panels */}
      <mesh position={[6.8, 1.2, 0]}>
        <boxGeometry args={[0.25, 9, 12]} />
        <meshStandardMaterial
          color="#0f172a"
          roughness={0.8}
          metalness={0.1}
        />
      </mesh>

      {/* Ceiling Beam & Trim */}
      <mesh position={[0, 5.2, 0]}>
        <boxGeometry args={[14, 0.2, 12]} />
        <meshStandardMaterial
          color="#090d16"
          roughness={0.8}
        />
      </mesh>

      {/* Baseboard Skirting Trim along back wall */}
      <mesh position={[0, -3.1, -5.35]}>
        <boxGeometry args={[13.8, 0.22, 0.08]} />
        <meshStandardMaterial color="#0f172a" roughness={0.5} />
      </mesh>

      {/* ─── 3. Acoustic Wood Slat Wall Accent (Back Wall) ───────────────────── */}
      <group position={[0, 0, -5.32]}>
        {slats.map((xPos, idx) => (
          <mesh key={idx} position={[xPos, 1.2, 0]}>
            <boxGeometry args={[0.07, 8.6, 0.06]} />
            <meshStandardMaterial
              color={idx % 2 === 0 ? '#9a3412' : '#b45309'}
              roughness={0.45}
              metalness={0.05}
            />
          </mesh>
        ))}

        {/* LED Backlight Cove Trim on Slat Wall Top */}
        <mesh position={[0, 4.8, 0.05]}>
          <boxGeometry args={[11.5, 0.08, 0.1]} />
          <meshStandardMaterial
            color="#38bdf8"
            emissive="#0284c7"
            emissiveIntensity={0.6}
            roughness={0.2}
          />
        </mesh>
      </group>

      {/* ─── 4. Floor-to-Ceiling Studio Window & Cityscape Backdrop ──────────── */}
      <group position={[-6.6, 0.8, -0.5]}>
        {/* Exterior View Backdrop Plane (Double-sided for 360° orbit) */}
        <mesh position={[-0.2, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[7.2, 7.5]} />
          <meshBasicMaterial map={windowTexture} side={THREE.DoubleSide} />
        </mesh>

        {/* Window Glass Layer (Clean, high transmission, zero blur) */}
        <mesh position={[0.05, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[6.8, 7.0]} />
          <meshPhysicalMaterial
            color="#ffffff"
            transparent
            opacity={0.2}
            roughness={0.05}
            metalness={0.1}
            transmission={0.9}
            thickness={0.2}
          />
        </mesh>

        {/* Window Metal Frame Outer Box */}
        <mesh position={[0.08, 0, 0]}>
          <boxGeometry args={[0.1, 7.4, 7.2]} />
          <meshStandardMaterial color="#020617" roughness={0.3} metalness={0.8} />
        </mesh>

        {/* Window Mullion Grid Bars (Vertical & Horizontal Dividers) */}
        <mesh position={[0.1, 0, -1.2]}>
          <boxGeometry args={[0.12, 7.0, 0.08]} />
          <meshStandardMaterial color="#0f172a" roughness={0.3} metalness={0.8} />
        </mesh>
        <mesh position={[0.1, 0, 1.2]}>
          <boxGeometry args={[0.12, 7.0, 0.08]} />
          <meshStandardMaterial color="#0f172a" roughness={0.3} metalness={0.8} />
        </mesh>
        <mesh position={[0.1, 0.8, 0]}>
          <boxGeometry args={[0.12, 0.08, 6.8]} />
          <meshStandardMaterial color="#0f172a" roughness={0.3} metalness={0.8} />
        </mesh>
        <mesh position={[0.1, -1.4, 0]}>
          <boxGeometry args={[0.12, 0.08, 6.8]} />
          <meshStandardMaterial color="#0f172a" roughness={0.3} metalness={0.8} />
        </mesh>

        {/* Modern Studio Window Louvers / Venetian Blinds Top Header */}
        <mesh position={[0.15, 3.2, 0]}>
          <boxGeometry args={[0.16, 0.35, 6.9]} />
          <meshStandardMaterial color="#1e293b" roughness={0.4} />
        </mesh>
      </group>

      {/* ─── 5. Modern Geometric Area Rug (Under Desk & Workstation) ─────────── */}
      <group position={[0, -3.15, 0.2]}>
        {/* Main Rug Body */}
        <mesh receiveShadow>
          <boxGeometry args={[5.6, 0.03, 4.4]} />
          <meshStandardMaterial
            color="#1e1b4b"
            roughness={0.9}
            metalness={0.05}
          />
        </mesh>

        {/* Contrast Geometric Inner Border */}
        <mesh position={[0, 0.02, 0]}>
          <boxGeometry args={[5.2, 0.01, 4.0]} />
          <meshStandardMaterial
            color="#312e81"
            roughness={0.85}
          />
        </mesh>

        {/* Center Accent Diamond Strip */}
        <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 4]}>
          <planeGeometry args={[2.2, 2.2]} />
          <meshStandardMaterial
            color="#4338ca"
            roughness={0.8}
          />
        </mesh>
      </group>

      {/* ─── 6. Floating Wall Shelves & Tech Accessories (Back Wall) ─────────── */}
      <group position={[-1.8, 1.4, -5.08]}>
        {/* Top Floating Shelf */}
        <mesh position={[0, 0.8, 0]}>
          <boxGeometry args={[2.8, 0.08, 0.5]} />
          <meshStandardMaterial color="#451a03" roughness={0.4} metalness={0.1} />
        </mesh>
        {/* Metal Brackets */}
        <mesh position={[-1.1, 0.65, -0.1]}>
          <boxGeometry args={[0.04, 0.25, 0.3]} />
          <meshStandardMaterial color="#020617" roughness={0.2} metalness={0.9} />
        </mesh>
        <mesh position={[1.1, 0.65, -0.1]}>
          <boxGeometry args={[0.04, 0.25, 0.3]} />
          <meshStandardMaterial color="#020617" roughness={0.2} metalness={0.9} />
        </mesh>

        {/* Bottom Floating Shelf */}
        <mesh position={[0, -0.4, 0]}>
          <boxGeometry args={[2.8, 0.08, 0.5]} />
          <meshStandardMaterial color="#451a03" roughness={0.4} metalness={0.1} />
        </mesh>
        {/* Metal Brackets */}
        <mesh position={[-1.1, -0.55, -0.1]}>
          <boxGeometry args={[0.04, 0.25, 0.3]} />
          <meshStandardMaterial color="#020617" roughness={0.2} metalness={0.9} />
        </mesh>
        <mesh position={[1.1, -0.55, -0.1]}>
          <boxGeometry args={[0.04, 0.25, 0.3]} />
          <meshStandardMaterial color="#020617" roughness={0.2} metalness={0.9} />
        </mesh>

        {/* Row of Tech Books on Top Shelf */}
        <group position={[0.3, 0.84, 0]}>
          {books.map((b, idx) => (
            <mesh key={idx} position={[b.x, b.height / 2, 0]}>
              <boxGeometry args={[b.width, b.height, 0.35]} />
              <meshStandardMaterial color={b.color} roughness={0.3} />
            </mesh>
          ))}
        </group>

        {/* Golden Trophy Award on Top Shelf */}
        <group position={[-0.85, 0.84, 0]}>
          <mesh position={[0, 0.06, 0]}>
            <cylinderGeometry args={[0.1, 0.12, 0.12, 16]} />
            <meshStandardMaterial color="#090d16" roughness={0.3} metalness={0.7} />
          </mesh>
          <mesh position={[0, 0.25, 0]}>
            <cylinderGeometry args={[0.03, 0.03, 0.25, 12]} />
            <meshStandardMaterial color="#eab308" roughness={0.2} metalness={0.9} />
          </mesh>
          <mesh position={[0, 0.45, 0]}>
            <octahedronGeometry args={[0.12, 0]} />
            <meshStandardMaterial color="#facc15" roughness={0.15} metalness={0.95} />
          </mesh>
        </group>

        {/* Succulent Plant in Ceramic Pot on Top Shelf */}
        <group position={[1.05, 0.84, 0]}>
          <mesh position={[0, 0.12, 0]}>
            <cylinderGeometry args={[0.14, 0.1, 0.24, 16]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.28, 0]}>
            <sphereGeometry args={[0.14, 12, 12]} />
            <meshStandardMaterial color="#16a34a" roughness={0.6} />
          </mesh>
        </group>

        {/* Studio Audio Monitor / Speaker on Bottom Shelf */}
        <group position={[-0.85, -0.36, 0]}>
          <mesh position={[0, 0.22, 0]}>
            <boxGeometry args={[0.32, 0.44, 0.3]} />
            <meshStandardMaterial color="#0f172a" roughness={0.3} metalness={0.6} />
          </mesh>
          {/* Tweeter & Woofer */}
          <mesh position={[0, 0.32, 0.16]}>
            <circleGeometry args={[0.06, 16]} />
            <meshStandardMaterial color="#38bdf8" roughness={0.2} />
          </mesh>
          <mesh position={[0, 0.14, 0.16]}>
            <circleGeometry args={[0.1, 20]} />
            <meshStandardMaterial color="#334155" roughness={0.4} />
          </mesh>
        </group>

        {/* Mini Digital Clock Widget on Bottom Shelf */}
        <group position={[0.7, -0.36, 0]}>
          <mesh position={[0, 0.12, 0]}>
            <boxGeometry args={[0.55, 0.24, 0.16]} />
            <meshStandardMaterial color="#020617" roughness={0.2} metalness={0.8} />
          </mesh>
          <mesh position={[0, 0.12, 0.09]}>
            <planeGeometry args={[0.48, 0.18]} />
            <meshBasicMaterial color="#059669" />
          </mesh>
        </group>
      </group>

      {/* ─── 7. Framed Architecture Poster (Back Wall Right) ─────────────────── */}
      <group position={[2.6, 2.0, -5.22]}>
        {/* Frame Outer Rim */}
        <mesh>
          <boxGeometry args={[3.2, 2.3, 0.08]} />
          <meshStandardMaterial color="#020617" roughness={0.2} metalness={0.8} />
        </mesh>
        {/* Inner Canvas Poster (Double-sided for 360° rendering) */}
        <mesh position={[0, 0, 0.05]}>
          <planeGeometry args={[3.0, 2.1]} />
          <meshBasicMaterial map={posterTexture} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* ─── 8. Acoustic Hexagonal Sound Panels (Right Wall) ─────────────────── */}
      <group position={[6.65, 1.4, -0.8]} rotation={[0, -Math.PI / 2, 0]}>
        {[
          { x: -0.8, y: 0.6, col: '#1e293b' },
          { x: 0, y: 0.6, col: '#2563eb' },
          { x: 0.8, y: 0.6, col: '#0f172a' },
          { x: -0.4, y: 0, col: '#0284c7' },
          { x: 0.4, y: 0, col: '#1e1b4b' },
          { x: 0, y: -0.6, col: '#334155' },
        ].map((hex, i) => (
          <mesh key={i} position={[hex.x, hex.y, 0]}>
            <cylinderGeometry args={[0.38, 0.38, 0.06, 6]} />
            <meshStandardMaterial
              color={hex.col}
              roughness={0.65}
              metalness={0.1}
            />
          </mesh>
        ))}
      </group>

      {/* ─── 9. Floor Lamp (Modern Nordic Minimalist Tripod/Pole) ────────────── */}
      <group position={[4.6, -3.1, -1.2]}>
        {/* Round Base */}
        <mesh position={[0, 0.04, 0]}>
          <cylinderGeometry args={[0.35, 0.38, 0.08, 24]} />
          <meshStandardMaterial color="#090d16" roughness={0.3} metalness={0.8} />
        </mesh>

        {/* Tall Brass / Black Pole */}
        <mesh position={[0, 2.6, 0]}>
          <cylinderGeometry args={[0.035, 0.035, 5.2, 16]} />
          <meshStandardMaterial color="#ca8a04" roughness={0.25} metalness={0.9} />
        </mesh>

        {/* Lamp Shade Dome */}
        <group position={[0, 5.0, 0]}>
          <mesh rotation={[Math.PI, 0, 0]}>
            <cylinderGeometry args={[0.45, 0.25, 0.5, 24, 1, true]} />
            <meshStandardMaterial color="#0f172a" roughness={0.3} metalness={0.7} side={THREE.DoubleSide} />
          </mesh>
          {/* Bulb with warm emission */}
          <mesh position={[0, -0.1, 0]}>
            <sphereGeometry args={[0.12, 16, 16]} />
            <meshBasicMaterial color="#fef08a" />
          </mesh>
        </group>
      </group>

      {/* ─── 10. Lush Indoor Corner Plant (Monstera in Ceramic Pot) ──────────── */}
      <group position={[4.8, -3.1, -4.2]}>
        {/* Large Ceramic Pot */}
        <mesh position={[0, 0.65, 0]}>
          <cylinderGeometry args={[0.48, 0.38, 1.3, 24]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.3} metalness={0.05} />
        </mesh>
        {/* Pot Soil */}
        <mesh position={[0, 1.25, 0]}>
          <cylinderGeometry args={[0.45, 0.45, 0.1, 20]} />
          <meshStandardMaterial color="#271c16" roughness={0.9} />
        </mesh>

        {/* Stems and Monstera Fan Leaves */}
        {[
          { rotZ: 0.35, rotY: 0.4, leafY: 1.9, leafX: 0.25, scale: 0.4 },
          { rotZ: -0.4, rotY: 1.2, leafY: 2.1, leafX: -0.3, scale: 0.45 },
          { rotZ: 0.2, rotY: 2.4, leafY: 2.4, leafX: 0.15, scale: 0.5 },
          { rotZ: -0.25, rotY: 3.5, leafY: 2.2, leafX: -0.2, scale: 0.48 },
          { rotZ: 0.45, rotY: 4.8, leafY: 2.0, leafX: 0.3, scale: 0.42 },
        ].map((leaf, idx) => (
          <group key={idx} rotation={[0, leaf.rotY, leaf.rotZ]}>
            {/* Stem */}
            <mesh position={[0, leaf.leafY / 2 + 0.6, 0]}>
              <cylinderGeometry args={[0.02, 0.03, leaf.leafY, 8]} />
              <meshStandardMaterial color="#15803d" roughness={0.6} />
            </mesh>
            {/* Broad Leaf Mesh */}
            <mesh position={[leaf.leafX, leaf.leafY + 0.6, 0]} rotation={[0.4, 0, 0.5]}>
              <sphereGeometry args={[leaf.scale, 16, 12]} />
              <meshStandardMaterial
                color={idx % 2 === 0 ? '#16a34a' : '#15803d'}
                roughness={0.35}
              />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
};

export default OfficeInterior;
