import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { TABLE_LAYOUT } from '../sceneConfig';
import { PhotoAtlasManager } from '../textures/photoAtlas';

const INSTANCE_COUNT = 20;
const PRINT_W = 0.148;
const PRINT_H = 0.114;
const PRINT_THICK = 0.0018;

function seeded(i) {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Single-draw-call InstancedMesh for all printed photographs on the table.
 * - Zone 3 (Upload): Top 4 fanned prints ALWAYS reflect the newest uploaded photos (real variation!).
 * - Zone 4 (Curation): Rolling window blends waves of photos across 200+ uploads with smooth fade-in/out.
 * - Zone 4 (Post-curation): Evenly strided representative sample across the entire album.
 */
export default function PhotoTriageInstanced({
  sceneStateRef,
  activeZone,
  photos,
  culledIdSet,
  isClassifying,
  classifyProgress,
}) {
  const meshRef = useRef(null);
  const atlas = useMemo(() => new PhotoAtlasManager(), []);

  // Compute which 20 photos occupy the 20 physical print slots right now
  const triageBatch = isClassifying ? Math.floor((classifyProgress?.done || 0) / 6) : 0;

  const displayedPhotos = useMemo(() => {
    const n = photos.length;
    if (n === 0) return [];

    // 1. Upload / Stack view (Zones 1-3): newest uploaded photos sit on TOP of the stack (slots 0..3)
    if (!isClassifying && activeZone <= 2) {
      return photos.slice(-INSTANCE_COUNT).reverse();
    }

    // 2. Live Curation (Zone 4): rolling window sweeps through ALL 200+ photos in waves of 5
    if (isClassifying) {
      if (n <= INSTANCE_COUNT) return photos;
      const out = [];
      const offset = (triageBatch * 5) % n;
      for (let k = 0; k < INSTANCE_COUNT; k++) {
        out.push(photos[(offset + k) % n]);
      }
      return out;
    }

    // 3. Post-curation Triage Grid: evenly strided sample across the entire album
    if (n <= INSTANCE_COUNT) return photos;
    const out = [];
    for (let k = 0; k < INSTANCE_COUNT; k++) {
      const idx = Math.floor((k * n) / INSTANCE_COUNT);
      out.push(photos[idx]);
    }
    return out;
  }, [photos, activeZone, isClassifying, triageBatch]);

  // Track per-slot photo ID changes to animate smooth card-swap fade & drop-in
  const prevSlotIdsRef = useRef(new Array(INSTANCE_COUNT).fill(null));
  const slotBlendRef = useRef(new Float32Array(INSTANCE_COUNT).fill(1));

  useEffect(() => {
    atlas.syncPhotos(displayedPhotos);
    for (let s = 0; s < INSTANCE_COUNT; s++) {
      const nextId = displayedPhotos[s]?.id ?? null;
      if (prevSlotIdsRef.current[s] !== nextId) {
        prevSlotIdsRef.current[s] = nextId;
        // Start newly swapped print softly faded & elevated so it glides into place
        slotBlendRef.current[s] = 0.05;
      }
    }
  }, [atlas, displayedPhotos]);

  // Precompute deterministic stack poses & non-overlapping 5x4 triage grid poses
  const poses = useMemo(() => {
    const stackCenter = new THREE.Vector3(...TABLE_LAYOUT.photoStackPos);
    const [triX, , triZ] = TABLE_LAYOUT.triageCenter;
    const items = [];
    const cols = 5;
    const rows = 4;
    const colSpacing = 0.215;
    const rowSpacing = 0.168;

    for (let i = 0; i < INSTANCE_COUNT; i++) {
      const isTopFan = i >= INSTANCE_COUNT - 4;
      const fanIdx = i - (INSTANCE_COUNT - 4);
      const fanOffsets = [
        [-0.048, 0.0, 0.042, 0.18],
        [0.052, 0.0, -0.02, -0.2],
        [-0.042, 0.0, -0.036, -0.13],
        [0.02, 0.0, 0.032, 0.08],
      ];
      const jitterX = (seeded(i * 3 + 1) - 0.5) * 0.016;
      const jitterZ = (seeded(i * 3 + 2) - 0.5) * 0.016;
      const jitterRot = (seeded(i * 3 + 3) - 0.5) * 0.14;

      const stackPos = new THREE.Vector3(
        stackCenter.x + (isTopFan ? fanOffsets[fanIdx][0] : jitterX),
        stackCenter.y + i * 0.0017 + (isTopFan ? 0.0025 : 0),
        stackCenter.z + (isTopFan ? fanOffsets[fanIdx][2] : jitterZ)
      );
      const stackRotY = isTopFan ? fanOffsets[fanIdx][3] : jitterRot;

      const col = i % cols;
      const row = Math.floor(i / cols);
      const gridX = triX + (col - (cols - 1) / 2) * colSpacing + (seeded(i * 5) - 0.5) * 0.016;
      const gridZ = triZ + (row - (rows - 1) / 2) * rowSpacing + (seeded(i * 7) - 0.5) * 0.012;
      const gridRotY = (seeded(i * 11) - 0.5) * 0.11;

      items.push({
        stackPos,
        stackRotY,
        gridPos: new THREE.Vector3(gridX, 0.005, gridZ),
        gridRotY,
      });
    }
    return items;
  }, []);

  const geometry = useMemo(() => {
    const geo = new THREE.BoxGeometry(PRINT_W, PRINT_THICK, PRINT_H);
    const uvRects = new Float32Array(INSTANCE_COUNT * 4);
    const triageAttr = new Float32Array(INSTANCE_COUNT * 3); // x: desat/dim, y: highlight, z: swapAlpha

    for (let i = 0; i < INSTANCE_COUNT; i++) {
      const slotIdx = INSTANCE_COUNT - 1 - i;
      const [u0, v0, us, vs] = PhotoAtlasManager.getSlotUvRect(slotIdx);
      uvRects[i * 4 + 0] = u0;
      uvRects[i * 4 + 1] = v0;
      uvRects[i * 4 + 2] = us;
      uvRects[i * 4 + 3] = vs;

      triageAttr[i * 3 + 0] = 0;
      triageAttr[i * 3 + 1] = 0;
      triageAttr[i * 3 + 2] = 1;
    }

    geo.setAttribute('aUvRect', new THREE.InstancedBufferAttribute(uvRects, 4));
    geo.setAttribute('aTriage', new THREE.InstancedBufferAttribute(triageAttr, 3));
    return geo;
  }, []);

  const material = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      map: atlas.texture,
      roughness: 0.38,
      metalness: 0.02,
      transparent: true,
    });

    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute vec4 aUvRect;
          attribute vec3 aTriage;
          varying vec4 vUvRect;
          varying vec3 vTriage;
          varying float vIsTopFace;`
        )
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
          vUvRect = aUvRect;
          vTriage = aTriage;
          vIsTopFace = step(0.5, normal.y);`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec4 vUvRect;
          varying vec3 vTriage;
          varying float vIsTopFace;`
        )
        .replace(
          '#include <map_fragment>',
          `#ifdef USE_MAP
            if (vIsTopFace > 0.5) {
              vec2 atlasUv = vUvRect.xy + vMapUv * vUvRect.zw;
              vec4 sampledDiffuseColor = texture2D(map, atlasUv);
              float luma = dot(sampledDiffuseColor.rgb, vec3(0.299, 0.587, 0.114));
              vec3 mutedTone = mix(vec3(luma), vec3(0.72, 0.62, 0.50), 0.35);
              sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, mutedTone, vTriage.x * 0.85);
              sampledDiffuseColor.rgb *= (1.0 + vTriage.y * 0.06);
              diffuseColor *= sampledDiffuseColor;
              diffuseColor.a *= mix(1.0, 0.34, vTriage.x) * vTriage.z;
            } else {
              diffuseColor.rgb *= vec3(0.95, 0.93, 0.89);
              diffuseColor.a *= mix(1.0, 0.34, vTriage.x) * vTriage.z;
            }
          #endif`
        );
    };
    mat.customProgramCacheKey = () => 'folio-photo-triage-atlas-v3';
    return mat;
  }, [atlas]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
      atlas.dispose();
    };
  }, [geometry, material, atlas]);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const spreadFactorRef = useRef(0);
  const culledWeightsRef = useRef(new Float32Array(INSTANCE_COUNT));

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    // Process up to 8 atlas blits/frame so rolling 200+ batches stay snappy
    atlas.tick(8);

    const mesh = meshRef.current;
    if (!mesh) return;

    const u = sceneStateRef.current.currentU;
    const distFromTriage = Math.abs(u - 0.6);
    const targetSpread = isClassifying
      ? 1.0
      : THREE.MathUtils.clamp(1.0 - Math.max(0, distFromTriage - 0.04) / 0.13, 0, 1);

    spreadFactorRef.current = THREE.MathUtils.damp(spreadFactorRef.current, targetSpread, 3.8, dt);
    const s = spreadFactorRef.current;
    const smoothS = s * s * (3 - 2 * s);

    const triageAttr = geometry.getAttribute('aTriage');
    const photoCount = displayedPhotos.length;
    const visibleSlots = photoCount === 0 ? 6 : Math.min(INSTANCE_COUNT, Math.max(6, photoCount));
    const t = state.clock.elapsedTime;
    const uploadPulse = sceneStateRef.current.uploadPulse || 0;
    if (uploadPulse > 0.001) {
      sceneStateRef.current.uploadPulse = THREE.MathUtils.damp(uploadPulse, 0, 4.2, dt);
    }

    for (let i = 0; i < INSTANCE_COUNT; i++) {
      const slotIdx = INSTANCE_COUNT - 1 - i;
      const photo = photoCount > 0 ? displayedPhotos[slotIdx % photoCount] : null;
      const isCulled = photo ? culledIdSet.has(photo.id) : false;

      // Smoothly blend in newly swapped photos (both on upload & rolling triage waves!)
      slotBlendRef.current[slotIdx] = THREE.MathUtils.damp(slotBlendRef.current[slotIdx], 1.0, 5.0, dt);
      const swapAlpha = slotBlendRef.current[slotIdx];
      const swapDropLift = (1 - swapAlpha) * 0.026;

      let targetDim = 0;
      let targetElevate = 0;
      if (smoothS > 0.1 && photo) {
        if (isClassifying) {
          const hasAnswers = Boolean(photo.answers);
          if (hasAnswers) {
            targetDim = isCulled ? 1.0 : 0.0;
            targetElevate = isCulled ? 0.0 : 1.0;
          } else {
            // Subtle breathing pulse while actively being inspected
            targetElevate = 0.25 + 0.14 * Math.sin(t * 4.5 + i * 0.6);
          }
        } else {
          targetDim = isCulled ? 1.0 : 0.0;
          targetElevate = isCulled ? 0.0 : 0.85;
        }
      }

      culledWeightsRef.current[i] = THREE.MathUtils.damp(
        culledWeightsRef.current[i],
        targetDim * smoothS,
        4.5,
        dt
      );

      const dimVal = culledWeightsRef.current[i];
      triageAttr.setXYZ(i, dimVal, targetElevate * smoothS, swapAlpha);

      const pose = poses[i];
      const active = slotIdx < visibleSlots;
      if (!active) {
        dummy.position.set(0, -10, 0);
        dummy.scale.set(0.0001, 0.0001, 0.0001);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }

      const arcLift = Math.sin(smoothS * Math.PI) * (0.028 + (i % 4) * 0.008);
      const heroLift = targetElevate * smoothS * 0.018 - dimVal * 0.0025;
      const isTopChunk = slotIdx < 4;
      const dropBounce = isTopChunk && smoothS < 0.2 ? uploadPulse * (0.016 + slotIdx * 0.005) : 0;

      dummy.position.lerpVectors(pose.stackPos, pose.gridPos, smoothS);
      dummy.position.y += arcLift + heroLift + dropBounce + swapDropLift;
      dummy.rotation.set(
        0,
        THREE.MathUtils.lerp(pose.stackRotY, pose.gridRotY, smoothS),
        0
      );
      const scaleMul = THREE.MathUtils.lerp(1.0, isCulled ? 0.94 : 1.03, smoothS);
      dummy.scale.set(scaleMul, 1, scaleMul);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }

    mesh.instanceMatrix.needsUpdate = true;
    triageAttr.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, INSTANCE_COUNT]}
      castShadow
      receiveShadow
      frustumCulled={false}
    />
  );
}
