import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { BOOK_BINDINGS, FOIL_FINISHES, TABLE_LAYOUT } from '../sceneConfig';
import { createBoundCoverTextureSet } from '../textures/coverTexture';
import { createLinenClothTextures, createPageEdgeTexture } from '../textures/proceduralTextures';
import { createPinkedSwatchGeometry } from './AtelierProps';

const SWATCH_BINDINGS = ['terracotta', 'forest', 'ivory', 'index', 'cobalt'];

export default function BoundBookHero({
  sceneStateRef,
  activeBinding,
  foilFinishId,
  storyTitle,
  activeZone,
  canOpenBook,
  onSelectBinding,
  onOpenBook,
}) {
  const bookGroupRef = useRef(null);
  const coverHingeRef = useRef(null);
  const swatchesGroupRef = useRef(null);
  const [bookHovered, setBookHovered] = useState(false);

  const coverTextures = useMemo(() => createBoundCoverTextureSet(), []);
  const linenTextures = useMemo(() => createLinenClothTextures(), []);
  const pageEdgeTex = useMemo(() => createPageEdgeTexture(), []);
  const pinkedGeo = useMemo(() => createPinkedSwatchGeometry(0.088, 12, 0.0026), []);

  useEffect(() => {
    coverTextures.render({
      binding: activeBinding,
      foilId: foilFinishId,
      storyTitle: storyTitle || 'UNSERE GESCHICHTE',
      subtitle: '2026',
    });
  }, [coverTextures, activeBinding, foilFinishId, storyTitle]);

  useEffect(() => {
    return () => {
      coverTextures.dispose();
      linenTextures.bumpMap.dispose();
      pageEdgeTex.dispose();
      pinkedGeo.dispose();
    };
  }, [coverTextures, linenTextures, pageEdgeTex, pinkedGeo]);

  useEffect(() => {
    if (bookHovered && activeZone === 5 && canOpenBook) {
      document.body.style.cursor = 'pointer';
      return () => {
        document.body.style.cursor = 'auto';
      };
    }
    return undefined;
  }, [bookHovered, activeZone, canOpenBook]);

  const baseW = 0.23;
  const baseH = 0.288;
  const bookThickness = 0.034;

  const targetW = activeBinding?.bookWidth3D || baseW;
  const targetH = activeBinding?.bookHeight3D || baseH;

  const scaleRef = useRef({ x: 1, z: 1 });
  const openAnimRef = useRef(0);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const s = sceneStateRef.current;
    const u = s.currentU;

    // Smoothly morph aspect ratio between 4:5, 1:1, 3:4
    scaleRef.current.x = THREE.MathUtils.damp(scaleRef.current.x, targetW / baseW, 7, dt);
    scaleRef.current.z = THREE.MathUtils.damp(scaleRef.current.z, targetH / baseH, 7, dt);

    // Seamless 3D book open progress (0 = closed on table, 1 = lifted & cover hinged open!)
    const targetOpen = s.bookOpenTarget || 0;
    openAnimRef.current = THREE.MathUtils.damp(openAnimRef.current, targetOpen, 5.2, dt);
    s.bookOpenCurrent = openAnimRef.current;
    const op = openAnimRef.current;

    if (bookGroupRef.current) {
      bookGroupRef.current.scale.set(scaleRef.current.x, 1, scaleRef.current.z);

      const hoverLift = bookHovered && activeZone === 5 && canOpenBook && op < 0.05 ? 0.009 : 0;
      const openLift = op * 0.065;
      bookGroupRef.current.position.y = THREE.MathUtils.damp(
        bookGroupRef.current.position.y,
        0.002 + hoverLift + openLift,
        8,
        dt
      );

      // Straighten book cleanly toward camera when opening into full-screen reader
      const finalBlend = THREE.MathUtils.clamp((u - 0.85) / 0.15, 0, 1);
      const restRotY = THREE.MathUtils.lerp(-0.22, -0.30, finalBlend);
      const targetRotY = THREE.MathUtils.lerp(restRotY, 0.0, op);
      bookGroupRef.current.rotation.y = THREE.MathUtils.damp(
        bookGroupRef.current.rotation.y,
        targetRotY,
        6,
        dt
      );
    }

    // Physically hinge the front hardcover open around the left spine!
    if (coverHingeRef.current) {
      const hingeAngle = op * Math.PI * 0.84; // opens smoothly to ~151 degrees
      coverHingeRef.current.rotation.z = hingeAngle;
    }

    // Gently clear swatches out of the clean Zone 6 hero corner
    if (swatchesGroupRef.current) {
      const clearBlend = THREE.MathUtils.clamp((u - 0.86) / 0.12, 0, 1);
      const targetX = -clearBlend * 0.52;
      const targetY = -clearBlend * 0.016;
      swatchesGroupRef.current.position.x = THREE.MathUtils.damp(
        swatchesGroupRef.current.position.x,
        targetX,
        4.5,
        dt
      );
      swatchesGroupRef.current.position.y = THREE.MathUtils.damp(
        swatchesGroupRef.current.position.y,
        targetY,
        4.5,
        dt
      );
    }
  });

  const coverRoughness = activeBinding?.roughness ?? 0.86;
  const activeFoil = FOIL_FINISHES.find((f) => f.id === foilFinishId) || FOIL_FINISHES[0];
  const foilMetalness = activeFoil.isBlind ? 0.02 : activeFoil.metalness;
  const spineHalf = baseW / 2;

  return (
    <group position={TABLE_LAYOUT.boundBookPos}>
      {/* HERO BOUND HARDCOVER BOOK */}
      <group
        ref={bookGroupRef}
        rotation={[0, TABLE_LAYOUT.boundBookRotY, 0]}
        onPointerOver={(e) => {
          e.stopPropagation();
          setBookHovered(true);
        }}
        onPointerOut={() => setBookHovered(false)}
        onClick={(e) => {
          if (activeZone === 5 && canOpenBook) {
            e.stopPropagation();
            onOpenBook?.();
          }
        }}
      >
        {/* Back hardcover board */}
        <mesh position={[0, 0.0028, 0]} castShadow receiveShadow>
          <boxGeometry args={[baseW, 0.0052, baseH]} />
          <meshStandardMaterial
            color={activeBinding?.coverBg || '#B4563F'}
            bumpMap={linenTextures.bumpMap}
            bumpScale={0.002}
            roughness={coverRoughness}
          />
        </mesh>

        {/* Cream page block with fine horizontal page striations */}
        <mesh position={[0.003, bookThickness / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[baseW - 0.011, bookThickness - 0.0085, baseH - 0.012]} />
          <meshStandardMaterial map={pageEdgeTex} roughness={0.9} />
        </mesh>

        {/* First open interior page revealed as the front cover hinges open */}
        <mesh position={[0.003, bookThickness - 0.0038, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[baseW - 0.014, baseH - 0.014]} />
          <meshStandardMaterial color="#F7F2E8" roughness={0.92} />
        </mesh>

        {/* Rounded cloth spine */}
        <mesh position={[-spineHalf + 0.001, bookThickness / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.008, bookThickness, baseH]} />
          <meshStandardMaterial
            map={coverTextures.spineMap}
            bumpMap={linenTextures.bumpMap}
            bumpScale={0.002}
            roughness={coverRoughness}
          />
        </mesh>

        {/* Woven satin ribbon bookmark tail protruding subtly at bottom edge */}
        <mesh position={[0.022, 0.004, baseH / 2 + 0.018]} rotation={[0.08, 0.14, 0]} castShadow>
          <boxGeometry args={[0.011, 0.0012, 0.044]} />
          <meshStandardMaterial
            color={activeBinding?.trim || '#E8CFA2'}
            roughness={0.42}
            metalness={0.12}
          />
        </mesh>

        {/* HINGED FRONT HARDCOVER BOARD (pivots around left spine x = -spineHalf) */}
        <group ref={coverHingeRef} position={[-spineHalf, bookThickness - 0.0026, 0]}>
          {/* Front linen board with live foil-embossed texture, metalness & subtle metallic sheen */}
          <mesh position={[spineHalf, 0, 0]} castShadow receiveShadow>
            <boxGeometry args={[baseW, 0.0052, baseH]} />
            <meshStandardMaterial
              map={coverTextures.frontMap}
              metalnessMap={coverTextures.frontMetalMap}
              emissiveMap={coverTextures.frontMetalMap}
              emissive={activeFoil.emissiveTint || '#000000'}
              emissiveIntensity={activeFoil.isBlind ? 0 : 0.45}
              metalness={foilMetalness}
              bumpMap={linenTextures.bumpMap}
              bumpScale={0.002}
              roughness={coverRoughness}
            />
          </mesh>
          {/* Cream inner endpaper on underside of front cover */}
          <mesh position={[spineHalf, -0.0027, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <planeGeometry args={[baseW - 0.01, baseH - 0.01]} />
            <meshStandardMaterial color="#EFE9DC" roughness={0.92} />
          </mesh>
        </group>
      </group>

      {/* INTERACTIVE PINKED CLOTH SWATCHES, MINI BOARDS & ROLLED LINEN BOLTS (Zone 5) */}
      <group ref={swatchesGroupRef}>
        {SWATCH_BINDINGS.map((bindingId, idx) => {
          const b = BOOK_BINDINGS.find((item) => item.id === bindingId);
          if (!b) return null;
          const isSelected = activeBinding?.id === b.id;
          const x = -0.29 + (idx % 3) * 0.068;
          const z = 0.045 + Math.floor(idx / 3) * 0.072;
          const rotY = -0.18 + idx * 0.1;
          return (
            <mesh
              key={b.id}
              geometry={pinkedGeo}
              position={[x, isSelected ? 0.0075 : 0.0022 + idx * 0.0005, z]}
              rotation={[0, rotY, 0]}
              castShadow
              receiveShadow
              onClick={(e) => {
                e.stopPropagation();
                onSelectBinding?.(b.id);
              }}
              onPointerOver={(e) => {
                e.stopPropagation();
                document.body.style.cursor = 'pointer';
              }}
              onPointerOut={() => {
                document.body.style.cursor = 'auto';
              }}
            >
              <meshStandardMaterial
                color={b.coverBg}
                bumpMap={linenTextures.bumpMap}
                bumpScale={0.0024}
                roughness={0.9}
                emissive={isSelected ? '#3A2A1A' : '#000000'}
                emissiveIntensity={isSelected ? 0.16 : 0}
              />
            </mesh>
          );
        })}

        {/* Mini bound cover board samples */}
        <mesh position={[-0.22, 0.006, -0.045]} rotation={[0, -0.28, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.082, 0.009, 0.112]} />
          <meshStandardMaterial color="#3D5647" bumpMap={linenTextures.bumpMap} bumpScale={0.002} roughness={0.88} />
        </mesh>
        <mesh position={[-0.17, 0.012, -0.025]} rotation={[0, -0.15, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.082, 0.009, 0.112]} />
          <meshStandardMaterial color="#DCD3C4" bumpMap={linenTextures.bumpMap} bumpScale={0.002} roughness={0.88} />
        </mesh>

        {/* Rolled Linen Cloth Bolts with hollow cardboard cores (behind book) */}
        <group position={[-0.14, 0.02, -0.27]} rotation={[0, 0.2, Math.PI / 2]}>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.02, 0.02, 0.22, 24]} />
            <meshStandardMaterial color="#3D5647" bumpMap={linenTextures.bumpMap} bumpScale={0.002} roughness={0.88} />
          </mesh>
          <mesh position={[0, 0.111, 0]}>
            <cylinderGeometry args={[0.008, 0.008, 0.003, 16]} />
            <meshStandardMaterial color="#8A7258" roughness={0.9} />
          </mesh>
        </group>
        <group position={[-0.07, 0.018, -0.22]} rotation={[0, 0.22, Math.PI / 2]}>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.018, 0.018, 0.21, 24]} />
            <meshStandardMaterial color="#B4563F" bumpMap={linenTextures.bumpMap} bumpScale={0.002} roughness={0.88} />
          </mesh>
          <mesh position={[0, 0.106, 0]}>
            <cylinderGeometry args={[0.007, 0.007, 0.003, 16]} />
            <meshStandardMaterial color="#8A7258" roughness={0.9} />
          </mesh>
        </group>

        {/* Gold foil stamping sheet accent */}
        <mesh position={[0.18, 0.002, -0.10]} rotation={[0, -0.15, 0]} receiveShadow>
          <boxGeometry args={[0.084, 0.0014, 0.058]} />
          <meshStandardMaterial color="#E2C374" metalness={0.9} roughness={0.2} />
        </mesh>
      </group>
    </group>
  );
}
