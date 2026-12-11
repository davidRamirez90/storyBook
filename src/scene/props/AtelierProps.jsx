import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { TABLE_LAYOUT } from '../sceneConfig';
import {
  createBrassRulerTexture,
  createCuttingMatTexture,
  createLinenClothTextures,
  createOakTableTextures,
} from '../textures/proceduralTextures';

let cachedContactTexture = null;

function getContactShadowTexture() {
  if (cachedContactTexture) return cachedContactTexture;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size - 0.5;
      const dy = (y + 0.5) / size - 0.5;
      const dist = Math.min(1, Math.hypot(dx, dy) * 2);
      const falloff = Math.pow(1 - dist, 2.2);
      const idx = (y * size + x) * 4;
      data[idx] = 38;
      data[idx + 1] = 25;
      data[idx + 2] = 14;
      data[idx + 3] = Math.round(falloff * 204);
    }
  }
  ctx.putImageData(img, 0, 0);
  cachedContactTexture = new THREE.CanvasTexture(canvas);
  cachedContactTexture.colorSpace = THREE.SRGBColorSpace;
  return cachedContactTexture;
}

/**
 * Lightweight soft contact-shadow / ambient-occlusion pool anchored on the tabletop XZ plane.
 * Pre-rotates its PlaneGeometry so consumers can scale (x, 1, z), rotate.y, and animate material.opacity directly.
 */
export const ContactBlob = React.forwardRef(function ContactBlob(
  { position = [0, 0.0005, 0], rotation = [0, 0, 0], size = [0.2, 0.2], opacity = 0.42 },
  ref
) {
  const tex = useMemo(() => getContactShadowTexture(), []);
  const w = size[0];
  const d = size[1];
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(w, d);
    g.rotateX(-Math.PI / 2);
    return g;
  }, [w, d]);

  useEffect(() => () => geo.dispose(), [geo]);

  return (
    <mesh ref={ref} geometry={geo} position={position} rotation={rotation} renderOrder={1}>
      <meshBasicMaterial
        map={tex}
        transparent
        opacity={opacity}
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-1}
      />
    </mesh>
  );
});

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

function BrassBinderClip({ position, rotation = [0, 0, 0], scale = 1 }) {
  return (
    <group position={position} rotation={rotation} scale={scale}>
      <mesh castShadow>
        <boxGeometry args={[0.024, 0.012, 0.019]} />
        <meshStandardMaterial color="#B8944C" metalness={0.86} roughness={0.26} envMapIntensity={1.2} />
      </mesh>
      <mesh position={[0, 0.007, -0.015]} rotation={[0.45, 0, 0]} castShadow>
        <torusGeometry args={[0.012, 0.0015, 10, 20]} />
        <meshStandardMaterial color="#CEA95E" metalness={0.9} roughness={0.2} envMapIntensity={1.25} />
      </mesh>
    </group>
  );
}

/**
 * Hollow spun-brass atelier dish (LatheGeometry).
 */
function HammeredBrassDish({ position }) {
  const geo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.026, 0.0),
      new THREE.Vector2(0.031, 0.003),
      new THREE.Vector2(0.044, 0.013),
      new THREE.Vector2(0.050, 0.022),
      new THREE.Vector2(0.0485, 0.0245),
      new THREE.Vector2(0.045, 0.022),
      new THREE.Vector2(0.036, 0.011),
      new THREE.Vector2(0.021, 0.0045),
      new THREE.Vector2(0.0, 0.0038),
    ];
    return new THREE.LatheGeometry(pts, 36);
  }, []);

  useEffect(() => () => geo.dispose(), [geo]);

  return (
    <group position={position}>
      <ContactBlob size={[0.115, 0.115]} opacity={0.44} position={[0.004, 0.0004, 0.004]} />
      <mesh geometry={geo} castShadow receiveShadow>
        <meshStandardMaterial color="#D6B362" metalness={0.88} roughness={0.24} envMapIntensity={1.35} />
      </mesh>
    </group>
  );
}

/**
 * Sculpted bookbinder's brass cross-peen hammer with turned wood handle & ferrule.
 */
function BrassBookbinderHammer({ position, rotation = [0, 0, 0] }) {
  const { handleGeo, headGeo } = useMemo(() => {
    // Ergonomic turned wood handle (along +Y, rotated onto X)
    const hPts = [
      new THREE.Vector2(0.0, -0.105),
      new THREE.Vector2(0.0075, -0.105),
      new THREE.Vector2(0.0105, -0.075),
      new THREE.Vector2(0.009, -0.025),
      new THREE.Vector2(0.0072, 0.045),
      new THREE.Vector2(0.0082, 0.095),
      new THREE.Vector2(0.007, 0.11),
      new THREE.Vector2(0.0, 0.11),
    ];
    const hGeo = new THREE.LatheGeometry(hPts, 20);
    hGeo.rotateZ(-Math.PI / 2);

    // Chamfered brass striking cylinder + collar + tapered cross-peen tail
    const bPts = [
      new THREE.Vector2(0.0, -0.036),
      new THREE.Vector2(0.0135, -0.036),
      new THREE.Vector2(0.0155, -0.032),
      new THREE.Vector2(0.0155, -0.014),
      new THREE.Vector2(0.0172, -0.008),
      new THREE.Vector2(0.0172, 0.008),
      new THREE.Vector2(0.015, 0.014),
      new THREE.Vector2(0.012, 0.028),
      new THREE.Vector2(0.006, 0.038),
      new THREE.Vector2(0.0, 0.039),
    ];
    const bGeo = new THREE.LatheGeometry(bPts, 24);
    bGeo.rotateX(Math.PI / 2);
    return { handleGeo: hGeo, headGeo: bGeo };
  }, []);

  useEffect(() => {
    return () => {
      handleGeo.dispose();
      headGeo.dispose();
    };
  }, [handleGeo, headGeo]);

  return (
    <group position={position} rotation={rotation}>
      <ContactBlob size={[0.24, 0.09]} opacity={0.36} position={[0, -0.0115, 0]} />
      <mesh geometry={handleGeo} castShadow receiveShadow>
        <meshStandardMaterial color="#9E744A" roughness={0.68} />
      </mesh>
      {/* Brass ferrule collar at handle/head junction */}
      <mesh position={[-0.072, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.0095, 0.0095, 0.014, 18]} />
        <meshStandardMaterial color="#D4B05E" metalness={0.88} roughness={0.24} envMapIntensity={1.25} />
      </mesh>
      <mesh geometry={headGeo} position={[-0.092, 0.002, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#CFA957" metalness={0.88} roughness={0.23} envMapIntensity={1.35} />
      </mesh>
    </group>
  );
}

/**
 * Sculpted folded linen cloth stack with rounded fold spine & beveled drape.
 */
function FoldedLinenStack({ position, rotation = [0, 0, 0], bumpMap }) {
  const { lowerGeo, upperGeo } = useMemo(() => {
    const makeFolded = (w, d, h) => {
      const s = new THREE.Shape();
      s.moveTo(-w / 2, -d / 2);
      s.quadraticCurveTo(0, -d / 2 - 0.004, w / 2, -d / 2);
      s.quadraticCurveTo(w / 2 + 0.005, 0, w / 2, d / 2);
      s.quadraticCurveTo(0, d / 2 + 0.004, -w / 2, d / 2);
      s.quadraticCurveTo(-w / 2 - 0.006, 0, -w / 2, -d / 2);
      const g = new THREE.ExtrudeGeometry(s, {
        depth: h,
        bevelEnabled: true,
        bevelThickness: 0.0038,
        bevelSize: 0.004,
        bevelSegments: 4,
      });
      g.rotateX(-Math.PI / 2);
      return g;
    };
    return {
      lowerGeo: makeFolded(0.215, 0.165, 0.008),
      upperGeo: makeFolded(0.185, 0.14, 0.0065),
    };
  }, []);

  useEffect(() => {
    return () => {
      lowerGeo.dispose();
      upperGeo.dispose();
    };
  }, [lowerGeo, upperGeo]);

  return (
    <group position={position} rotation={rotation}>
      <ContactBlob size={[0.26, 0.21]} opacity={0.38} position={[0.005, -0.001, 0.005]} />
      <mesh geometry={lowerGeo} position={[0, 0.003, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#DFD6C7" bumpMap={bumpMap} bumpScale={0.34} roughness={0.94} />
      </mesh>
      <mesh geometry={upperGeo} position={[0.012, 0.014, 0.008]} rotation={[0, -0.07, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#E7DFD2" bumpMap={bumpMap} bumpScale={0.34} roughness={0.94} />
      </mesh>
    </group>
  );
}

/**
 * 8-sided faceted Victorian glass inkwell with shoulder taper, ink reservoir, brass collar & fluted cap.
 */
function FacetedGlassInkwell({ position, rotation = [0, 0, 0] }) {
  const { glassGeo, inkGeo } = useMemo(() => {
    const gPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.025, 0.0),
      new THREE.Vector2(0.027, 0.004),
      new THREE.Vector2(0.0265, 0.026),
      new THREE.Vector2(0.021, 0.034),
      new THREE.Vector2(0.016, 0.039),
      new THREE.Vector2(0.016, 0.044),
      new THREE.Vector2(0.0, 0.044),
    ];
    const g = new THREE.LatheGeometry(gPts, 8);

    const iPts = [
      new THREE.Vector2(0.0, 0.004),
      new THREE.Vector2(0.021, 0.004),
      new THREE.Vector2(0.021, 0.024),
      new THREE.Vector2(0.016, 0.028),
      new THREE.Vector2(0.0, 0.028),
    ];
    const ink = new THREE.LatheGeometry(iPts, 8);
    return { glassGeo: g, inkGeo: ink };
  }, []);

  useEffect(() => {
    return () => {
      glassGeo.dispose();
      inkGeo.dispose();
    };
  }, [glassGeo, inkGeo]);

  return (
    <group position={position} rotation={rotation}>
      <ContactBlob size={[0.08, 0.08]} opacity={0.44} position={[0.003, 0.0005, 0.003]} />
      <mesh geometry={glassGeo} castShadow receiveShadow>
        <meshPhysicalMaterial
          color="#EEF5F7"
          roughness={0.05}
          metalness={0.04}
          clearcoat={1}
          clearcoatRoughness={0.06}
          transmission={0.82}
          thickness={0.02}
          ior={1.52}
          envMapIntensity={1.6}
        />
      </mesh>
      <mesh geometry={inkGeo}>
        <meshStandardMaterial color="#121317" roughness={0.14} metalness={0.1} />
      </mesh>
      <mesh position={[0, 0.043, 0]} castShadow>
        <cylinderGeometry args={[0.015, 0.0185, 0.006, 20]} />
        <meshStandardMaterial color="#D2AF5E" metalness={0.88} roughness={0.22} envMapIntensity={1.3} />
      </mesh>
      <mesh position={[0, 0.051, 0]} castShadow>
        <cylinderGeometry args={[0.016, 0.0165, 0.013, 14]} />
        <meshStandardMaterial color="#1E1C1A" roughness={0.3} metalness={0.2} />
      </mesh>
    </group>
  );
}

/**
 * Threaded central steel screw & platen for the nipping press.
 */
function NippingPressScrew() {
  const screwGeo = useMemo(() => {
    const pts = [];
    const threads = 14;
    const h0 = 0.0;
    const h1 = 0.21;
    pts.push(new THREE.Vector2(0.0, h0));
    pts.push(new THREE.Vector2(0.014, h0));
    for (let i = 0; i <= threads * 2; i++) {
      const t = i / (threads * 2);
      const y = h0 + 0.015 + t * (h1 - 0.03);
      const r = i % 2 === 0 ? 0.0145 : 0.0118;
      pts.push(new THREE.Vector2(r, y));
    }
    pts.push(new THREE.Vector2(0.014, h1));
    pts.push(new THREE.Vector2(0.0, h1));
    return new THREE.LatheGeometry(pts, 20);
  }, []);

  useEffect(() => () => screwGeo.dispose(), [screwGeo]);

  return (
    <mesh geometry={screwGeo} position={[0, 0.055, 0]} castShadow>
      <meshStandardMaterial color="#676D74" metalness={0.88} roughness={0.28} envMapIntensity={1.25} />
    </mesh>
  );
}

/**
 * Sculpted pleated sheer linen curtain using sinusoidal folds + gentle morning breeze sway.
 */
function PleatedCurtain({ position, rotation = [0, 0, 0], width = 0.42, height = 1.78, phase = 0 }) {
  const meshRef = useRef(null);
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(width, height, 28, 12);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const u = (x + width / 2) / width;
      const v = (y + height / 2) / height;
      const pleatDepth = (0.024 + (1 - v) * 0.014) * Math.sin(u * Math.PI * 7 + phase);
      const drapeCurve = Math.sin(u * Math.PI) * 0.015 * (1 - v);
      pos.setZ(i, pleatDepth + drapeCurve);
    }
    g.computeVertexNormals();
    return g;
  }, [width, height, phase]);

  useEffect(() => () => geo.dispose(), [geo]);

  useFrame((state) => {
    if (!meshRef.current) return;
    meshRef.current.rotation.y = rotation[1] + Math.sin(state.clock.elapsedTime * 0.45 + phase) * 0.018;
  });

  return (
    <mesh ref={meshRef} geometry={geo} position={position} rotation={rotation}>
      <meshPhysicalMaterial
        color="#F2ECE0"
        roughness={0.94}
        metalness={0}
        transparent
        opacity={0.86}
        transmission={0.22}
        thickness={0.01}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

/**
 * Diagonal morning window-mullion sunlight gobo decal sweeping softly across the oak tabletop.
 */
function WindowSunlightGobo() {
  const goboTex = useMemo(() => {
    const w = 1024;
    const h = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.rotate(-0.34);
    ctx.translate(-w * 0.5, -h * 0.5);

    const panes = [
      [140, 140, 330, 330],
      [515, 140, 330, 330],
      [140, 515, 330, 330],
      [515, 515, 330, 330],
    ];
    ctx.filter = 'blur(26px)';
    for (const [x, y, pw, ph] of panes) {
      const grad = ctx.createRadialGradient(x + pw * 0.5, y + ph * 0.5, 24, x + pw * 0.5, y + ph * 0.5, pw * 0.72);
      grad.addColorStop(0, 'rgba(255, 244, 214, 0.92)');
      grad.addColorStop(0.7, 'rgba(255, 238, 200, 0.48)');
      grad.addColorStop(1, 'rgba(255, 235, 192, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, pw, ph);
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);

  useEffect(() => () => goboTex.dispose(), [goboTex]);

  return (
    <mesh position={[-0.78, 0.0007, -0.18]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
      <planeGeometry args={[2.55, 1.85]} />
      <meshBasicMaterial
        map={goboTex}
        transparent
        opacity={0.14}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </mesh>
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
      if (oak.bumpMap && oak.bumpMap !== oak.roughnessMap) oak.bumpMap.dispose();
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
          bumpScale={0.14}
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
      {/* Sculpted pleated sheer linen curtains flanking window */}
      <PleatedCurtain position={[-1.92, 0.72, -1.07]} rotation={[0, 0.12, 0]} width={0.44} height={1.78} phase={0.3} />
      <PleatedCurtain position={[-0.36, 0.72, -1.07]} rotation={[0, -0.1, 0]} width={0.34} height={1.78} phase={2.1} />

      {/* Warm morning window-mullion sunlight gobo sweeping softly across upper-left oak planks */}
      <WindowSunlightGobo />

      {/* 2. SELF-HEALING CUTTING MAT (Left Island — Zones 1 & 2) */}
      <ContactBlob size={[0.84, 0.6]} opacity={0.28} position={[openX + 0.006, 0.0004, openZ + 0.006]} rotation={[0, TABLE_LAYOUT.openBookRotY, 0]} />
      <mesh position={[openX, 0.0016, openZ]} rotation={[0, TABLE_LAYOUT.openBookRotY, 0]} receiveShadow>
        <boxGeometry args={[0.78, 0.0032, 0.54]} />
        <meshStandardMaterial map={matTex} roughness={0.86} metalness={0.02} />
      </mesh>

      {/* 3. LEFT PERIMETER: FOLDED LINEN CLOTH & PINKED SWATCHES (well clear of mat) */}
      <FoldedLinenStack position={[-1.66, 0.002, -0.06]} rotation={[0, 0.34, 0]} bumpMap={linen.bumpMap} />
      <mesh geometry={pinkedGeo} position={[-1.63, 0.002, 0.32]} rotation={[0, 0.18, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#E5DDD0" bumpMap={linen.bumpMap} bumpScale={0.32} roughness={0.92} />
      </mesh>
      <mesh geometry={pinkedGeo} position={[-1.65, 0.006, 0.38]} rotation={[0, -0.11, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#3F584A" bumpMap={linen.bumpMap} bumpScale={0.32} roughness={0.9} />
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
      <ContactBlob size={[0.075, 0.075]} opacity={0.38} position={[-0.86, 0.0005, -0.44]} />
      <TurnedThreadSpool position={[-0.86, 0.001, -0.44]} />
      <ContactBlob size={[0.105, 0.075]} opacity={0.34} position={[-0.96, 0.0005, -0.36]} rotation={[0, 0.45, 0]} />
      <TurnedThreadSpool
        position={[-0.98, 0.025, -0.38]}
        rotation={[Math.PI / 2, 0.45, 0]}
        scale={0.86}
      />

      <FacetedGlassInkwell position={[-0.72, 0.001, -0.32]} rotation={[0, 0.25, 0]} />

      {/* 6. BRASS RULER & CLIPS BESIDE CUTTING MAT (clear of triage grid!) */}
      <mesh position={[-0.62, 0.002, 0.22]} rotation={[0, -1.42, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.34, 0.0028, 0.038]} />
        <meshStandardMaterial map={rulerTex} metalness={0.82} roughness={0.28} envMapIntensity={1.2} />
      </mesh>
      <BrassBinderClip position={[-0.64, 0.006, -0.02]} rotation={[0, 0.4, 0]} />
      <BrassBinderClip position={[-0.59, 0.006, 0.44]} rotation={[0, -0.5, 0]} />

      {/* 7. DIVIDED WOODEN ORGANIZER TRAY WITH NOTIONS (Upper-Center-Back) */}
      <group position={[-0.14, 0.024, -0.78]} rotation={[0, 0.16, 0]}>
        <ContactBlob size={[0.38, 0.22]} opacity={0.44} position={[0.004, -0.023, 0.005]} />
        <mesh position={[0, -0.018, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.34, 0.01, 0.18]} />
          <meshStandardMaterial map={oak.map} color="#9C724C" roughness={0.78} />
        </mesh>
        <mesh position={[0, 0, -0.086]} castShadow>
          <boxGeometry args={[0.34, 0.044, 0.009]} />
          <meshStandardMaterial map={oak.map} color="#A67B53" roughness={0.76} />
        </mesh>
        <mesh position={[0, 0, 0.086]} castShadow>
          <boxGeometry args={[0.34, 0.044, 0.009]} />
          <meshStandardMaterial map={oak.map} color="#A67B53" roughness={0.76} />
        </mesh>
        <mesh position={[-0.166, 0, 0]} castShadow>
          <boxGeometry args={[0.009, 0.044, 0.18]} />
          <meshStandardMaterial map={oak.map} color="#A67B53" roughness={0.76} />
        </mesh>
        <mesh position={[0.166, 0, 0]} castShadow>
          <boxGeometry args={[0.009, 0.044, 0.18]} />
          <meshStandardMaterial map={oak.map} color="#A67B53" roughness={0.76} />
        </mesh>
        <mesh position={[0, -0.002, 0]}>
          <boxGeometry args={[0.325, 0.036, 0.006]} />
          <meshStandardMaterial map={oak.map} color="#8E6743" roughness={0.82} />
        </mesh>
        {[-0.082, 0, 0.082].map((dx) => (
          <mesh key={dx} position={[dx, -0.002, 0]}>
            <boxGeometry args={[0.006, 0.036, 0.165]} />
            <meshStandardMaterial map={oak.map} color="#8E6743" roughness={0.82} />
          </mesh>
        ))}
        {/* Stocked compartments: brass binder clips, rings, wax discs, linen roll, mini stamp */}
        <BrassBinderClip position={[-0.125, -0.008, -0.045]} rotation={[0, 0.4, 0]} scale={0.85} />
        <BrassBinderClip position={[-0.115, -0.008, -0.035]} rotation={[0, -0.6, 0]} scale={0.85} />
        <BrassBinderClip position={[-0.042, -0.008, 0.042]} rotation={[0, 0.9, 0]} scale={0.85} />
        <mesh position={[-0.042, -0.011, -0.042]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[0.016, 0.0025, 10, 20]} />
          <meshStandardMaterial color="#D2AE5C" metalness={0.9} roughness={0.22} envMapIntensity={1.25} />
        </mesh>
        <mesh position={[0.042, -0.01, -0.042]} castShadow>
          <cylinderGeometry args={[0.016, 0.016, 0.006, 18]} />
          <meshStandardMaterial color="#9E4732" roughness={0.48} />
        </mesh>
        <mesh position={[0.046, -0.005, -0.038]} castShadow>
          <cylinderGeometry args={[0.015, 0.015, 0.006, 18]} />
          <meshStandardMaterial color="#C8A252" metalness={0.75} roughness={0.28} />
        </mesh>
        <mesh position={[0.124, -0.005, -0.042]} rotation={[0, 0.3, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.011, 0.011, 0.056, 16]} />
          <meshStandardMaterial color="#DDD1BC" roughness={0.94} />
        </mesh>
        <mesh position={[0.124, -0.006, 0.042]} castShadow>
          <cylinderGeometry args={[0.012, 0.014, 0.018, 16]} />
          <meshStandardMaterial color="#C8A85A" metalness={0.9} roughness={0.22} envMapIntensity={1.25} />
        </mesh>
        <mesh position={[-0.122, -0.011, 0.044]} rotation={[Math.PI / 2, 0.2, 0]} castShadow>
          <torusGeometry args={[0.014, 0.002, 10, 18]} />
          <meshStandardMaterial color="#C8A658" metalness={0.9} roughness={0.22} />
        </mesh>
      </group>

      {/* 8. WOOD & CAST-IRON BOOKBINDING NIPPING PRESS (Upper-Right-Back) */}
      <group position={[0.52, 0.001, -0.78]} rotation={[0, -0.24, 0]}>
        <ContactBlob size={[0.35, 0.27]} opacity={0.48} position={[0.006, 0.0005, 0.006]} />
        {/* Wooden press bed base */}
        <mesh position={[0, 0.012, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.30, 0.024, 0.22]} />
          <meshStandardMaterial map={oak.map} color="#8B6442" roughness={0.78} />
        </mesh>
        {/* Mitered raised wooden bed rim */}
        <mesh position={[0, 0.029, -0.102]} castShadow>
          <boxGeometry args={[0.30, 0.012, 0.016]} />
          <meshStandardMaterial map={oak.map} color="#825C3C" roughness={0.78} />
        </mesh>
        <mesh position={[0, 0.029, 0.102]} castShadow>
          <boxGeometry args={[0.30, 0.012, 0.016]} />
          <meshStandardMaterial map={oak.map} color="#825C3C" roughness={0.78} />
        </mesh>
        <mesh position={[-0.142, 0.029, 0]} castShadow>
          <boxGeometry args={[0.016, 0.012, 0.19]} />
          <meshStandardMaterial map={oak.map} color="#825C3C" roughness={0.78} />
        </mesh>
        <mesh position={[0.142, 0.029, 0]} castShadow>
          <boxGeometry args={[0.016, 0.012, 0.19]} />
          <meshStandardMaterial map={oak.map} color="#825C3C" roughness={0.78} />
        </mesh>

        {/* Cast-iron platen + reinforcing rib & central boss */}
        <mesh position={[0, 0.068, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.24, 0.018, 0.17]} />
          <meshStandardMaterial color="#34373C" metalness={0.78} roughness={0.42} envMapIntensity={1.15} />
        </mesh>
        <mesh position={[0, 0.081, 0]} castShadow>
          <boxGeometry args={[0.22, 0.012, 0.028]} />
          <meshStandardMaterial color="#3B3F45" metalness={0.78} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.084, 0]} castShadow>
          <cylinderGeometry args={[0.024, 0.028, 0.018, 20]} />
          <meshStandardMaterial color="#3F444A" metalness={0.82} roughness={0.36} />
        </mesh>

        {/* Wooden vertical cheeks + top bridge beam */}
        <mesh position={[-0.122, 0.125, 0]} castShadow>
          <boxGeometry args={[0.028, 0.19, 0.036]} />
          <meshStandardMaterial map={oak.map} color="#8B6442" roughness={0.78} />
        </mesh>
        <mesh position={[0.122, 0.125, 0]} castShadow>
          <boxGeometry args={[0.028, 0.19, 0.036]} />
          <meshStandardMaterial map={oak.map} color="#8B6442" roughness={0.78} />
        </mesh>
        <mesh position={[0, 0.218, 0]} castShadow>
          <boxGeometry args={[0.296, 0.032, 0.044]} />
          <meshStandardMaterial map={oak.map} color="#7D5838" roughness={0.78} />
        </mesh>
        {/* Brass screw collar on top bridge */}
        <mesh position={[0, 0.237, 0]} castShadow>
          <cylinderGeometry args={[0.022, 0.025, 0.009, 20]} />
          <meshStandardMaterial color="#C8A658" metalness={0.9} roughness={0.22} envMapIntensity={1.25} />
        </mesh>

        <NippingPressScrew />

        {/* Top T-bar handle + brass counterweights */}
        <mesh position={[0, 0.268, 0]} rotation={[0, 0.35, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.008, 0.008, 0.24, 16]} />
          <meshStandardMaterial color="#42464B" metalness={0.84} roughness={0.32} />
        </mesh>
        <mesh position={[-0.112, 0.268, 0.04]} castShadow>
          <sphereGeometry args={[0.019, 18, 16]} />
          <meshStandardMaterial color="#CFA957" metalness={0.9} roughness={0.22} envMapIntensity={1.35} />
        </mesh>
        <mesh position={[0.112, 0.268, -0.04]} castShadow>
          <sphereGeometry args={[0.019, 18, 16]} />
          <meshStandardMaterial color="#CFA957" metalness={0.9} roughness={0.22} envMapIntensity={1.35} />
        </mesh>
      </group>

      {/* 9. TURNED BRASS STAMP & SCULPTED BLACK CRAFT SHEARS (Clear of triage grid!) */}
      <ContactBlob size={[0.082, 0.082]} opacity={0.44} position={[0.684, 0.0005, -0.516]} />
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
      <BrassBookbinderHammer position={[1.64, 0.013, -0.04]} rotation={[0, -0.72, 0]} />
      <HammeredBrassDish position={[1.56, 0.001, -0.24]} />
    </group>
  );
}
