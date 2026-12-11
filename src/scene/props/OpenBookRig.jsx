import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { createOpenBookTexturePair } from '../textures/pageTexture';
import { createPageEdgeTexture } from '../textures/proceduralTextures';
import { ContactBlob } from './AtelierProps';

/**
 * Builds a subtly arched open-book page geometry so pages curve naturally into the spine gutter.
 */
function createCurvedPageGeometry(width, height, side) {
  const geo = new THREE.PlaneGeometry(width, height, 24, 6);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    // Normalize u in [0, 1] from spine (0) to outer edge (1)
    const u = THREE.MathUtils.clamp(
      side === 'right' ? (x + width / 2) / width : (width / 2 - x) / width,
      0,
      1
    );
    // Smooth C1 arch with finite derivative at spine (avoids NaN/black normals!)
    const arch = Math.sin(u * Math.PI) * 0.013 + (1 - Math.cos(u * Math.PI * 0.5)) * 0.003;
    pos.setY(i, arch);
  }
  geo.computeVertexNormals();
  return geo;
}

export default function OpenBookRig({
  sceneStateRef,
  storyTitle,
  dedicationText,
  storyPrompt,
  presetName,
  presetDescription,
  chapters,
  chapterWeights,
  activeZone,
  spreadPreview,
}) {
  const penRef = useRef(null);
  const turnLeafRef = useRef(null);
  const turnProgressRef = useRef(0);
  const composeTurnRef = useRef(1);
  const lastSpreadBeatRef = useRef(-1);
  const lastRenderModeRef = useRef('dedication');
  const dirtyRef = useRef(true);
  const lastFlushRef = useRef(0);

  const pageW = 0.215;
  const pageH = 0.285;

  const { leftGeo, rightGeo, turnGeo } = useMemo(() => {
    const l = createCurvedPageGeometry(pageW, pageH, 'left');
    const r = createCurvedPageGeometry(pageW, pageH, 'right');
    // Turn leaf pivots around x = 0 (spine)
    const t = new THREE.PlaneGeometry(pageW, pageH, 16, 4);
    t.rotateX(-Math.PI / 2);
    t.translate(pageW / 2, 0, 0);
    return { leftGeo: l, rightGeo: r, turnGeo: t };
  }, [pageW, pageH]);

  const texturePair = useMemo(() => createOpenBookTexturePair(), []);
  const pageEdgeTex = useMemo(() => createPageEdgeTexture(), []);

  useEffect(() => {
    return () => {
      leftGeo.dispose();
      rightGeo.dispose();
      turnGeo.dispose();
      texturePair.dispose();
      pageEdgeTex.dispose();
    };
  }, [leftGeo, rightGeo, turnGeo, texturePair, pageEdgeTex]);

  const latestDataRef = useRef({
    storyTitle,
    dedicationText,
    storyPrompt,
    presetName,
    presetDescription,
    chapters,
    chapterWeights,
    mode: activeZone >= 1 ? 'story' : 'dedication',
  });

  useEffect(() => {
    latestDataRef.current = {
      storyTitle,
      dedicationText,
      storyPrompt,
      presetName,
      presetDescription,
      chapters,
      chapterWeights,
      mode: activeZone >= 1 ? 'story' : 'dedication',
    };
    dirtyRef.current = true;
  }, [
    storyTitle,
    dedicationText,
    storyPrompt,
    presetName,
    presetDescription,
    chapters,
    chapterWeights,
    activeZone,
  ]);

  // Initial render immediately
  useEffect(() => {
    texturePair.render(latestDataRef.current);
    dirtyRef.current = false;
  }, [texturePair]);

  // Render live photo spread layouts onto the 3D book during Stage A/B composing
  useEffect(() => {
    if (spreadPreview) {
      texturePair.renderSpreadPreview(spreadPreview);
      if (spreadPreview.beat !== lastSpreadBeatRef.current) {
        lastSpreadBeatRef.current = spreadPreview.beat;
        composeTurnRef.current = 0; // trigger smooth 3D page turn!
      }
      dirtyRef.current = false;
    } else if (lastSpreadBeatRef.current !== -1) {
      lastSpreadBeatRef.current = -1;
      dirtyRef.current = true;
    }
  }, [spreadPreview, texturePair]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const now = state.clock.elapsedTime * 1000;
    const u = sceneStateRef.current.currentU;

    if (spreadPreview) {
      // Smoothly turn a 3D page leaf whenever a new composed spread arrives
      composeTurnRef.current = Math.min(1, composeTurnRef.current + dt * 1.85);
      const p = composeTurnRef.current;
      const eased = p * p * (3 - 2 * p);
      if (turnLeafRef.current) {
        const visible = eased > 0.02 && eased < 0.96;
        turnLeafRef.current.visible = visible;
        if (visible) {
          const angle = eased * Math.PI;
          turnLeafRef.current.rotation.z = angle;
          turnLeafRef.current.position.y = 0.019 + Math.sin(angle) * 0.01;
        }
      }
      return;
    }

    // Complete page turn cleanly by u = 0.14 so both Zone 2 pages are fully visible on arrival
    const targetTurn = THREE.MathUtils.clamp((u - 0.03) / 0.11, 0, 1);
    turnProgressRef.current = THREE.MathUtils.damp(turnProgressRef.current, targetTurn, 7, dt);

    const desiredMode = turnProgressRef.current >= 0.48 ? 'story' : 'dedication';
    if (desiredMode !== lastRenderModeRef.current) {
      lastRenderModeRef.current = desiredMode;
      latestDataRef.current.mode = desiredMode;
      dirtyRef.current = true;
    }

    // Coalesce rapid typing updates to at most ~12fps GPU texture uploads
    if (dirtyRef.current && now - lastFlushRef.current > 75) {
      texturePair.render(latestDataRef.current);
      dirtyRef.current = false;
      lastFlushRef.current = now;
    }

    // Animate turning leaf cleanly across spine between Zone 1 and Zone 2
    if (turnLeafRef.current) {
      const p = turnProgressRef.current;
      const visible = p > 0.03 && p < 0.95;
      turnLeafRef.current.visible = visible;
      if (visible) {
        const angle = p * Math.PI;
        turnLeafRef.current.rotation.z = angle;
        turnLeafRef.current.position.y = 0.019 + Math.sin(angle) * 0.008;
      }
    }

    // Subtle brass fountain pen micro-motion when typing
    if (penRef.current) {
      const pulse = sceneStateRef.current.typingPulse || 0;
      const targetRot = -0.06 + Math.sin(state.clock.elapsedTime * 6) * pulse * 0.035;
      penRef.current.rotation.y = THREE.MathUtils.damp(penRef.current.rotation.y, targetRot, 8, dt);
    }
  });

  return (
    <group position={[0, 0.003, 0]}>
      {/* Soft contact shadow / AO pool under open book */}
      <ContactBlob size={[pageW * 2.28, pageH * 1.24]} opacity={0.36} position={[0.004, -0.0022, 0.004]} />

      {/* Outer cloth backing board */}
      <mesh position={[0, 0.003, 0]} castShadow receiveShadow>
        <boxGeometry args={[pageW * 2 + 0.018, 0.006, pageH + 0.014]} />
        <meshStandardMaterial color="#DCD5C9" roughness={0.88} />
      </mesh>

      {/* Left & Right cream page blocks with fine page striations */}
      <mesh position={[-pageW / 2 - 0.002, 0.01, 0]} castShadow receiveShadow>
        <boxGeometry args={[pageW, 0.013, pageH]} />
        <meshStandardMaterial map={pageEdgeTex} color="#FFFDF8" roughness={0.9} />
      </mesh>
      <mesh position={[pageW / 2 + 0.002, 0.01, 0]} castShadow receiveShadow>
        <boxGeometry args={[pageW, 0.013, pageH]} />
        <meshStandardMaterial map={pageEdgeTex} color="#FFFDF8" roughness={0.9} />
      </mesh>

      {/* Spine trough shadow strip */}
      <mesh position={[0, 0.015, 0]} receiveShadow>
        <boxGeometry args={[0.008, 0.004, pageH - 0.002]} />
        <meshStandardMaterial color="#C8BEB0" roughness={0.95} />
      </mesh>

      {/* Curved Left Page (Live CanvasTexture) */}
      <mesh
        geometry={leftGeo}
        position={[-pageW / 2 - 0.001, 0.0165, 0]}
        receiveShadow
      >
        <meshStandardMaterial
          map={texturePair.leftTexture}
          roughness={0.92}
          metalness={0.0}
          envMapIntensity={0.35}
        />
      </mesh>

      {/* Curved Right Page (Live CanvasTexture) */}
      <mesh
        geometry={rightGeo}
        position={[pageW / 2 + 0.001, 0.0165, 0]}
        receiveShadow
      >
        <meshStandardMaterial
          map={texturePair.rightTexture}
          roughness={0.92}
          metalness={0.0}
          envMapIntensity={0.35}
        />
      </mesh>

      {/* Animated Page-Turn Leaf (Zone 1 -> Zone 2) */}
      <mesh
        ref={turnLeafRef}
        geometry={turnGeo}
        position={[0, 0.019, 0]}
        visible={false}
        castShadow
      >
        <meshStandardMaterial
          color="#F6F1E7"
          roughness={0.9}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Brass Fountain Pen resting beside the right page (from reference-1.jpeg) */}
      <group ref={penRef} position={[pageW + 0.022, 0.012, -0.01]} rotation={[0, -0.06, 0]}>
        <ContactBlob size={[0.028, 0.21]} opacity={0.32} position={[0.002, -0.0112, -0.018]} />
        {/* Barrel */}
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.0052, 0.0046, 0.132, 18]} />
          <meshStandardMaterial color="#CAA658" metalness={0.88} roughness={0.23} envMapIntensity={1.3} />
        </mesh>
        {/* Tapered rear finial */}
        <mesh position={[0, 0, 0.072]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.0045, 0.0026, 0.014, 16]} />
          <meshStandardMaterial color="#272421" metalness={0.25} roughness={0.34} />
        </mesh>
        {/* Slim gold band ring */}
        <mesh position={[0, 0, -0.062]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.0055, 0.0055, 0.004, 18]} />
          <meshStandardMaterial color="#E2C170" metalness={0.92} roughness={0.18} envMapIntensity={1.35} />
        </mesh>
        {/* Delicate pocket clip along barrel */}
        <mesh position={[0.0048, 0.0022, 0.028]} castShadow>
          <boxGeometry args={[0.0014, 0.0012, 0.056]} />
          <meshStandardMaterial color="#D8B768" metalness={0.9} roughness={0.2} envMapIntensity={1.3} />
        </mesh>
        {/* Grip section */}
        <mesh position={[0, 0, -0.075]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.0038, 0.0048, 0.022, 16]} />
          <meshStandardMaterial color="#24211E" metalness={0.22} roughness={0.36} />
        </mesh>
        {/* Nib */}
        <mesh position={[0, 0, -0.095]} rotation={[-Math.PI / 2, 0, 0]} castShadow>
          <coneGeometry args={[0.0034, 0.02, 12]} />
          <meshStandardMaterial color="#E2C170" metalness={0.92} roughness={0.18} envMapIntensity={1.35} />
        </mesh>
      </group>
    </group>
  );
}
