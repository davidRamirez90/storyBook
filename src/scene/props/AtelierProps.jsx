import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { TABLE_LAYOUT } from '../sceneConfig';
import {
  createBrassRulerTexture,
  createCuttingMatTexture,
  createLinenClothTextures,
  createOakTableTextures,
} from '../textures/proceduralTextures';

/**
 * Creates a sculpted zig-zag pinked fabric swatch geometry.
 */
export function createPinkedSwatchGeometry(size = 0.105, teeth = 14, thickness = 0.0026) {
  const shape = new THREE.Shape();
  const half = size / 2;
  const amp = size * 0.028;
  const step = size / teeth;

  // Bottom edge
  shape.moveTo(-half, -half);
  for (let i = 0; i < teeth; i++) {
    const x0 = -half + i * step;
    shape.lineTo(x0 + step * 0.5, -half - amp);
    shape.lineTo(x0 + step, -half);
  }
  // Right edge
  for (let i = 0; i < teeth; i++) {
    const y0 = -half + i * step;
    shape.lineTo(half + amp, y0 + step * 0.5);
    shape.lineTo(half, y0 + step);
  }
  // Top edge
  for (let i = 0; i < teeth; i++) {
    const x0 = half - i * step;
    shape.lineTo(x0 - step * 0.5, half + amp);
    shape.lineTo(x0 - step, half);
  }
  // Left edge
  for (let i = 0; i < teeth; i++) {
    const y0 = half - i * step;
    shape.lineTo(-half - amp, y0 - step * 0.5);
    shape.lineTo(-half, y0 - step);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.0005,
    bevelSize: 0.0005,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/**
 * Sculpted scissors built from tapered extruded blades and ergonomic oval finger bows.
 */
function SculptedScissors({
  position,
  rotation = [0, 0, 0],
  handleColor = '#282625',
  bladeColor = '#D4D8DD',
  handleMetalness = 0.15,
  scale = 1,
}) {
  const { bladeGeo, handleGeo } = useMemo(() => {
    // Tapered pointed scissor blade
    const bShape = new THREE.Shape();
    bShape.moveTo(-0.012, -0.0042);
    bShape.lineTo(0.088, -0.0018);
    bShape.quadraticCurveTo(0.105, -0.0004, 0.112, 0.0012);
    bShape.quadraticCurveTo(0.085, 0.0068, 0.015, 0.0065);
    bShape.lineTo(-0.016, 0.0042);
    bShape.closePath();

    const bGeo = new THREE.ExtrudeGeometry(bShape, {
      depth: 0.0022,
      bevelEnabled: true,
      bevelThickness: 0.0006,
      bevelSize: 0.0005,
      bevelSegments: 2,
    });
    bGeo.rotateX(-Math.PI / 2);

    // Ergonomic handle shank + oval finger bow with inner hole
    const hShape = new THREE.Shape();
    hShape.moveTo(0.0, 0.0038);
    hShape.lineTo(-0.044, 0.0085);
    hShape.absellipse(-0.068, 0.0165, 0.025, 0.015, 0, Math.PI * 2, false, 0.18);

    const hHole = new THREE.Path();
    hHole.absellipse(-0.068, 0.0165, 0.0175, 0.009, 0, Math.PI * 2, true, 0.18);
    hShape.holes.push(hHole);

    const hGeo = new THREE.ExtrudeGeometry(hShape, {
      depth: 0.0044,
      bevelEnabled: true,
      bevelThickness: 0.0012,
      bevelSize: 0.001,
      bevelSegments: 3,
    });
    hGeo.rotateX(-Math.PI / 2);

    return { bladeGeo: bGeo, handleGeo: hGeo };
  }, []);

  useEffect(() => {
    return () => {
      bladeGeo.dispose();
      handleGeo.dispose();
    };
  }, [bladeGeo, handleGeo]);

  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* Upper blade + handle */}
      <group rotation={[0, 0.14, 0]}>
        <mesh geometry={bladeGeo} position={[0, 0.0035, 0]} castShadow receiveShadow>
          <meshStandardMaterial color={bladeColor} metalness={0.92} roughness={0.18} />
        </mesh>
        <mesh geometry={handleGeo} position={[0, 0.0028, 0]} castShadow receiveShadow>
          <meshStandardMaterial color={handleColor} metalness={handleMetalness} roughness={0.28} />
        </mesh>
      </group>
      {/* Lower mirrored blade + handle */}
      <group rotation={[0, -0.14, 0]} scale={[1, 1, -1]}>
        <mesh geometry={bladeGeo} position={[0, 0.0012, 0]} castShadow receiveShadow>
          <meshStandardMaterial color={bladeColor} metalness={0.92} roughness={0.2} />
        </mesh>
        <mesh geometry={handleGeo} position={[0, 0.0012, 0]} castShadow receiveShadow>
          <meshStandardMaterial color={handleColor} metalness={handleMetalness} roughness={0.28} />
        </mesh>
      </group>
      {/* Turned brass pivot screw */}
      <mesh position={[0, 0.0065, 0]} castShadow>
        <cylinderGeometry args={[0.0036, 0.0036, 0.005, 16]} />
        <meshStandardMaterial color="#C8A658" metalness={0.9} roughness={0.22} />
      </mesh>
    </group>
  );
}

/**
 * Turned wooden bookbinding linen thread spool (LatheGeometry).
 */
function TurnedThreadSpool({ position, rotation = [0, 0, 0], scale = 1 }) {
  const { woodGeo, threadGeo } = useMemo(() => {
    const woodPts = [
      new THREE.Vector2(0.006, 0.0),
      new THREE.Vector2(0.025, 0.0),
      new THREE.Vector2(0.0265, 0.004),
      new THREE.Vector2(0.025, 0.0085),
      new THREE.Vector2(0.015, 0.012),
      new THREE.Vector2(0.015, 0.076),
      new THREE.Vector2(0.025, 0.0795),
      new THREE.Vector2(0.0265, 0.084),
      new THREE.Vector2(0.025, 0.088),
      new THREE.Vector2(0.006, 0.088),
    ];
    const wGeo = new THREE.LatheGeometry(woodPts, 28);

    // Wound linen thread profile with subtle barrel bulge
    const threadPts = [];
    const steps = 18;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = 0.009 + t * 0.07;
      const bulge = Math.sin(t * Math.PI) * 0.0022;
      const ridge = Math.sin(t * Math.PI * 16) * 0.00045;
      threadPts.push(new THREE.Vector2(0.022 + bulge + ridge, y));
    }
    const tGeo = new THREE.LatheGeometry(threadPts, 28);
    return { woodGeo: wGeo, threadGeo: tGeo };
  }, []);

  useEffect(() => {
    return () => {
      woodGeo.dispose();
      threadGeo.dispose();
    };
  }, [woodGeo, threadGeo]);

  return (
    <group position={position} rotation={rotation} scale={scale}>
      <mesh geometry={woodGeo} castShadow receiveShadow>
        <meshStandardMaterial color="#B58B5E" roughness={0.72} />
      </mesh>
      <mesh geometry={threadGeo} castShadow receiveShadow>
        <meshStandardMaterial color="#DDD1BC" roughness={0.95} />
      </mesh>
    </group>
  );
}

/**
 * Turned solid brass paperweight / wax-seal stamp knob (LatheGeometry).
 */
function TurnedBrassStamp({ position }) {
  const geo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.028, 0.0),
      new THREE.Vector2(0.029, 0.004),
      new THREE.Vector2(0.026, 0.011),
      new THREE.Vector2(0.014, 0.018),
      new THREE.Vector2(0.011, 0.026),
      new THREE.Vector2(0.019, 0.036),
      new THREE.Vector2(0.021, 0.044),
      new THREE.Vector2(0.016, 0.052),
      new THREE.Vector2(0.0, 0.055),
    ];
    return new THREE.LatheGeometry(pts, 32);
  }, []);

  useEffect(() => () => geo.dispose(), [geo]);

  return (
    <mesh geometry={geo} position={position} castShadow receiveShadow>
      <meshStandardMaterial color="#C8A85A" metalness={0.9} roughness={0.22} />
    </mesh>
  );
}

/**
 * Sculpted ivory bone folder (ExtrudeGeometry).
 */
function IvoryBoneFolder({ position, rotation = [0, 0, 0] }) {
  const geo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-0.085, -0.008);
    s.quadraticCurveTo(0.02, -0.011, 0.075, -0.006);
    s.quadraticCurveTo(0.095, 0.0, 0.075, 0.006);
    s.quadraticCurveTo(0.02, 0.011, -0.085, 0.008);
    s.quadraticCurveTo(-0.096, 0.0, -0.085, -0.008);
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.0032,
      bevelEnabled: true,
      bevelThickness: 0.0014,
      bevelSize: 0.0012,
      bevelSegments: 3,
    });
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);

  useEffect(() => () => geo.dispose(), [geo]);

  return (
    <mesh geometry={geo} position={position} rotation={rotation} castShadow receiveShadow>
      <meshStandardMaterial color="#F2EBDC" roughness={0.36} metalness={0.02} />
    </mesh>
  );
}

function BrassBinderClip({ position, rotation = [0, 0, 0] }) {
  return (
    <group position={position} rotation={rotation}>
      <mesh castShadow>
        <boxGeometry args={[0.024, 0.012, 0.019]} />
        <meshStandardMaterial color="#B8944C" metalness={0.86} roughness={0.26} />
      </mesh>
      <mesh position={[0, 0.007, -0.015]} rotation={[0.45, 0, 0]} castShadow>
        <torusGeometry args={[0.012, 0.0015, 10, 20]} />
        <meshStandardMaterial color="#CEA95E" metalness={0.9} roughness={0.2} />
      </mesh>
    </group>
  );
}

/**
 * Spacious 3.8m x 2.1m artisan bookbinding workbench & sculpted tools.
 * Every zone has dedicated breathing space so zero props overlap interactive zones.
 */
export default function AtelierProps() {
  const oak = useMemo(() => createOakTableTextures(), []);
  const matTex = useMemo(() => createCuttingMatTexture(), []);
  const rulerTex = useMemo(() => createBrassRulerTexture(), []);
  const linen = useMemo(() => createLinenClothTextures(), []);
  const pinkedGeo = useMemo(() => createPinkedSwatchGeometry(0.115, 14, 0.0026), []);

  useEffect(() => {
    return () => {
      oak.map.dispose();
      oak.roughnessMap.dispose();
      matTex.dispose();
      rulerTex.dispose();
      linen.bumpMap.dispose();
      pinkedGeo.dispose();
    };
  }, [oak, matTex, rulerTex, linen, pinkedGeo]);

  const [openX, , openZ] = TABLE_LAYOUT.openBookPos;

  return (
    <group>
      {/* 1. EXPANDED ARTISAN OAK WORKBENCH TABLETOP (3.8m x 2.1m) */}
      <mesh position={[0, -0.028, 0]} receiveShadow>
        <boxGeometry args={[3.8, 0.056, 2.1]} />
        <meshStandardMaterial
          map={oak.map}
          roughnessMap={oak.roughnessMap}
          bumpMap={oak.bumpMap}
          bumpScale={0.003}
          roughness={0.76}
          metalness={0.02}
        />
      </mesh>

      {/* Front workbench apron & 3 drawers with bronze cup pulls */}
      <mesh position={[0, -0.135, 0.99]} receiveShadow>
        <boxGeometry args={[3.68, 0.16, 0.06]} />
        <meshStandardMaterial color="#8B6844" roughness={0.82} />
      </mesh>
      {[-1.05, 0, 1.05].map((x) => (
        <mesh key={x} position={[x, -0.135, 1.03]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[0.036, 0.0075, 12, 24, Math.PI]} />
          <meshStandardMaterial color="#4A3D31" metalness={0.8} roughness={0.36} />
        </mesh>
      ))}

      {/* Back atelier plaster wall + warm sunlit window on back-left */}
      <mesh position={[0, 0.72, -1.18]} receiveShadow>
        <planeGeometry args={[6.4, 2.8]} />
        <meshStandardMaterial color="#E6DFD3" roughness={0.95} />
      </mesh>
      <mesh position={[-1.15, 0.85, -1.16]}>
        <planeGeometry args={[1.55, 1.25]} />
        <meshBasicMaterial color="#FFFDF7" />
      </mesh>
      {/* Window mullions */}
      <mesh position={[-1.15, 0.85, -1.15]}>
        <boxGeometry args={[0.04, 1.25, 0.02]} />
        <meshStandardMaterial color="#EFECE6" roughness={0.8} />
      </mesh>
      <mesh position={[-1.15, 0.85, -1.15]}>
        <boxGeometry args={[1.55, 0.04, 0.02]} />
        <meshStandardMaterial color="#EFECE6" roughness={0.8} />
      </mesh>
      {/* Sheer linen curtains flanking window */}
      <mesh position={[-1.92, 0.72, -1.08]} rotation={[0, 0.1, 0]}>
        <boxGeometry args={[0.36, 1.75, 0.035]} />
        <meshStandardMaterial color="#EFE8DB" roughness={0.95} transparent opacity={0.88} />
      </mesh>
      <mesh position={[-0.36, 0.72, -1.08]} rotation={[0, -0.08, 0]}>
        <boxGeometry args={[0.28, 1.75, 0.035]} />
        <meshStandardMaterial color="#EFE8DB" roughness={0.95} transparent opacity={0.84} />
      </mesh>

      {/* 2. SELF-HEALING CUTTING MAT (Left Island — Zones 1 & 2) */}
      <mesh position={[openX, 0.0016, openZ]} rotation={[0, TABLE_LAYOUT.openBookRotY, 0]} receiveShadow>
        <boxGeometry args={[0.78, 0.0032, 0.54]} />
        <meshStandardMaterial map={matTex} roughness={0.86} metalness={0.02} />
      </mesh>

      {/* 3. LEFT PERIMETER: FOLDED LINEN CLOTH & PINKED SWATCHES (well clear of mat) */}
      <group position={[-1.66, 0.009, -0.06]} rotation={[0, 0.34, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.22, 0.015, 0.17]} />
          <meshStandardMaterial color="#DDD4C5" bumpMap={linen.bumpMap} bumpScale={0.0025} roughness={0.94} />
        </mesh>
        <mesh position={[0.012, 0.012, 0.008]} rotation={[0, -0.07, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.19, 0.01, 0.145]} />
          <meshStandardMaterial color="#E5DDD0" bumpMap={linen.bumpMap} bumpScale={0.0025} roughness={0.94} />
        </mesh>
      </group>
      <mesh geometry={pinkedGeo} position={[-1.63, 0.002, 0.32]} rotation={[0, 0.18, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#E5DDD0" bumpMap={linen.bumpMap} bumpScale={0.0022} roughness={0.92} />
      </mesh>
      <mesh geometry={pinkedGeo} position={[-1.65, 0.006, 0.38]} rotation={[0, -0.11, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#3F584A" bumpMap={linen.bumpMap} bumpScale={0.0022} roughness={0.9} />
      </mesh>

      {/* 4. SCULPTED SILVER SCISSORS ABOVE CUTTING MAT */}
      <SculptedScissors
        position={[-1.32, 0.002, -0.32]}
        rotation={[0, 0.32, 0]}
        handleColor="#C8CCD1"
        bladeColor="#DCE0E5"
        handleMetalness={0.88}
        scale={1.08}
      />

      {/* 5. TURNED WOODEN THREAD SPOOLS & FACETED GLASS INKWELL */}
      <TurnedThreadSpool position={[-0.86, 0.001, -0.44]} />
      <TurnedThreadSpool
        position={[-0.98, 0.025, -0.38]}
        rotation={[Math.PI / 2, 0.45, 0]}
        scale={0.86}
      />

      {/* Smooth Glass Inkwell with dark ink core & ridged bakelite cap */}
      <group position={[-0.72, 0.021, -0.32]} rotation={[0, 0.25, 0]}>
        <mesh castShadow receiveShadow>
          <cylinderGeometry args={[0.025, 0.027, 0.04, 28]} />
          <meshPhysicalMaterial
            color="#D8E2E7"
            roughness={0.07}
            metalness={0.05}
            transmission={0.78}
            thickness={0.018}
            ior={1.5}
          />
        </mesh>
        {/* Inner black ink reservoir */}
        <mesh position={[0, -0.006, 0]}>
          <cylinderGeometry args={[0.02, 0.022, 0.025, 24]} />
          <meshStandardMaterial color="#141518" roughness={0.18} />
        </mesh>
        {/* Collar */}
        <mesh position={[0, 0.022, 0]} castShadow>
          <cylinderGeometry args={[0.014, 0.018, 0.006, 24]} />
          <meshStandardMaterial color="#C8A658" metalness={0.86} roughness={0.25} />
        </mesh>
        {/* Ridged cap */}
        <mesh position={[0, 0.031, 0]} castShadow>
          <cylinderGeometry args={[0.0155, 0.016, 0.014, 24]} />
          <meshStandardMaterial color="#1E1C1A" roughness={0.35} metalness={0.18} />
        </mesh>
      </group>

      {/* 6. BRASS RULER & CLIPS BESIDE CUTTING MAT (clear of triage grid!) */}
      <mesh position={[-0.62, 0.002, 0.22]} rotation={[0, -1.42, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.34, 0.0028, 0.038]} />
        <meshStandardMaterial map={rulerTex} metalness={0.82} roughness={0.28} />
      </mesh>
      <BrassBinderClip position={[-0.64, 0.006, -0.02]} rotation={[0, 0.4, 0]} />
      <BrassBinderClip position={[-0.59, 0.006, 0.44]} rotation={[0, -0.5, 0]} />

      {/* 7. DIVIDED WOODEN ORGANIZER TRAY (Upper-Center-Back, clear of photo stack & triage grid) */}
      <group position={[-0.14, 0.024, -0.78]} rotation={[0, 0.16, 0]}>
        <mesh position={[0, -0.018, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.34, 0.01, 0.18]} />
          <meshStandardMaterial color="#8A633E" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0, -0.086]} castShadow>
          <boxGeometry args={[0.34, 0.044, 0.009]} />
          <meshStandardMaterial color="#916842" roughness={0.78} />
        </mesh>
        <mesh position={[0, 0, 0.086]} castShadow>
          <boxGeometry args={[0.34, 0.044, 0.009]} />
          <meshStandardMaterial color="#916842" roughness={0.78} />
        </mesh>
        <mesh position={[-0.166, 0, 0]} castShadow>
          <boxGeometry args={[0.009, 0.044, 0.18]} />
          <meshStandardMaterial color="#916842" roughness={0.78} />
        </mesh>
        <mesh position={[0.166, 0, 0]} castShadow>
          <boxGeometry args={[0.009, 0.044, 0.18]} />
          <meshStandardMaterial color="#916842" roughness={0.78} />
        </mesh>
        <mesh position={[0, -0.002, 0]}>
          <boxGeometry args={[0.325, 0.036, 0.006]} />
          <meshStandardMaterial color="#7C5634" roughness={0.84} />
        </mesh>
        {[-0.082, 0, 0.082].map((dx) => (
          <mesh key={dx} position={[dx, -0.002, 0]}>
            <boxGeometry args={[0.006, 0.036, 0.165]} />
            <meshStandardMaterial color="#7C5634" roughness={0.84} />
          </mesh>
        ))}
      </group>

      {/* 8. WOOD & CAST-IRON BOOKBINDING NIPPING PRESS (Upper-Right-Back) */}
      <group position={[0.52, 0.018, -0.78]} rotation={[0, -0.24, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.30, 0.036, 0.22]} />
          <meshStandardMaterial color="#7A5534" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0.056, 0]} castShadow>
          <boxGeometry args={[0.24, 0.02, 0.17]} />
          <meshStandardMaterial color="#34373B" metalness={0.76} roughness={0.44} />
        </mesh>
        <mesh position={[-0.12, 0.115, 0]} castShadow>
          <boxGeometry args={[0.028, 0.19, 0.034]} />
          <meshStandardMaterial color="#7A5534" roughness={0.8} />
        </mesh>
        <mesh position={[0.12, 0.115, 0]} castShadow>
          <boxGeometry args={[0.028, 0.19, 0.034]} />
          <meshStandardMaterial color="#7A5534" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0.205, 0]} castShadow>
          <boxGeometry args={[0.29, 0.032, 0.042]} />
          <meshStandardMaterial color="#6D4B2D" roughness={0.8} />
        </mesh>
        {/* Threaded vertical screw */}
        <mesh position={[0, 0.155, 0]} castShadow>
          <cylinderGeometry args={[0.014, 0.014, 0.21, 20]} />
          <meshStandardMaterial color="#585D63" metalness={0.88} roughness={0.3} />
        </mesh>
        {/* Top T-bar handle + brass counterweights */}
        <mesh position={[0, 0.255, 0]} rotation={[0, 0.35, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.008, 0.008, 0.24, 16]} />
          <meshStandardMaterial color="#3D4044" metalness={0.82} roughness={0.34} />
        </mesh>
        <mesh position={[-0.112, 0.255, 0.04]} castShadow>
          <sphereGeometry args={[0.019, 18, 16]} />
          <meshStandardMaterial color="#C8A658" metalness={0.9} roughness={0.22} />
        </mesh>
        <mesh position={[0.112, 0.255, -0.04]} castShadow>
          <sphereGeometry args={[0.019, 18, 16]} />
          <meshStandardMaterial color="#C8A658" metalness={0.9} roughness={0.22} />
        </mesh>
      </group>

      {/* 9. TURNED BRASS STAMP & SCULPTED BLACK CRAFT SHEARS (Clear of triage grid!) */}
      <TurnedBrassStamp position={[0.68, 0.001, -0.52]} />
      <SculptedScissors
        position={[0.74, 0.002, -0.26]}
        rotation={[0, -0.78, 0]}
        handleColor="#252322"
        bladeColor="#C7CCD2"
        handleMetalness={0.12}
        scale={1.25}
      />

      {/* 10. FAR-RIGHT BOOKBINDING TOOLS (Bone Folder, Brass Scissors, Hammer, Dish) */}
      <IvoryBoneFolder position={[1.48, 0.002, 0.22]} rotation={[0, -1.18, 0]} />
      <SculptedScissors
        position={[1.58, 0.002, 0.20]}
        rotation={[0, -0.92, 0]}
        handleColor="#C8A556"
        bladeColor="#D4D8DD"
        handleMetalness={0.88}
        scale={1.12}
      />
      {/* Brass Bookbinder's Cross-Peen Hammer */}
      <group position={[1.64, 0.012, -0.04]} rotation={[0, -0.72, 0]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.0075, 0.01, 0.21, 18]} />
          <meshStandardMaterial color="#A37A50" roughness={0.7} />
        </mesh>
        <mesh position={[-0.088, 0, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.015, 0.015, 0.072, 20]} />
          <meshStandardMaterial color="#C2A052" metalness={0.88} roughness={0.26} />
        </mesh>
      </group>
      {/* Hammered Brass Dish */}
      <mesh position={[1.56, 0.011, -0.24]} castShadow receiveShadow>
        <cylinderGeometry args={[0.048, 0.032, 0.02, 32]} />
        <meshStandardMaterial color="#C2A052" metalness={0.88} roughness={0.25} />
      </mesh>
    </group>
  );
}
