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

function smootherstep(t) {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return c * c * c * (c * (c * 6 - 15) + 10);
}

/**
 * Single-draw-call InstancedMesh for all printed photographs on the table.
 * - Zone 3 (Upload): While `isUploading` is true, picks a random uploaded photo every ~700ms
 *   and glides it slowly & organically (~950ms) onto the top of the grounded stack.
 *   Stops immediately when `isUploading` ends (zero backlog!).
 * - Zone 4 (Curation): Rolling window blends waves of photos across 200+ uploads with smooth fade.
 * - Zone 4 (Post-curation): Evenly strided representative sample across the entire album.
 */
export default function PhotoTriageInstanced({
  sceneStateRef,
  activeZone,
  photos,
  isUploading,
  culledIdSet,
  isClassifying,
  classifyProgress,
}) {
  const meshRef = useRef(null);
  const atlas = useMemo(() => new PhotoAtlasManager(), []);

  // Per-instance stable state for calm, organic dealing in Zone 3
  const stackOrderRef = useRef(Array.from({ length: INSTANCE_COUNT }, (_, i) => i));
  const dealProgressRef = useRef(new Float32Array(INSTANCE_COUNT).fill(1));
  const dealFromOffsetRef = useRef(
    Array.from({ length: INSTANCE_COUNT }, () => ({ x: 0.28, y: 0.055, z: -0.05, rot: 0.24 }))
  );
  const slotPhotoRef = useRef(new Array(INSTANCE_COUNT).fill(null));
  const recentIdsRef = useRef([]);
  const nextDealCursorRef = useRef(0);
  const lastDealTimeRef = useRef(-1000);
  const prevPhotoLenRef = useRef(0);
  const pendingInstantBurstRef = useRef(0);

  const photosRef = useRef(photos);
  photosRef.current = photos;
  const isUploadingRef = useRef(isUploading);
  isUploadingRef.current = isUploading;

  // Triage mode state (Zone 4)
  const triageBatch = isClassifying ? Math.floor((classifyProgress?.done || 0) / 6) : 0;
  const isTriageMode = isClassifying || activeZone >= 3;

  // Handle clear/reset and instant sample loading ("Beispiele") cleanly
  useEffect(() => {
    const n = photos.length;
    if (n === 0) {
      prevPhotoLenRef.current = 0;
      pendingInstantBurstRef.current = 0;
      recentIdsRef.current = [];
      slotPhotoRef.current.fill(null);
      dealProgressRef.current.fill(1);
      atlas.syncPhotos([]);
      return;
    }

    // If user clicked "Beispiele" (instant load without isUploading), populate stack + glide in 3 top prints
    if (prevPhotoLenRef.current === 0 && !isUploading) {
      const initCount = Math.min(INSTANCE_COUNT, n);
      for (let i = 0; i < initCount; i++) {
        const p = photos[i];
        slotPhotoRef.current[i] = p;
        const key = `${p.id}:${p.dataUrl?.slice(0, 32) || ''}`;
        atlas.setSlotPhoto(i, key, p.dataUrl);
      }
      pendingInstantBurstRef.current = Math.min(3, n);
      lastDealTimeRef.current = -1000;
    }
    prevPhotoLenRef.current = n;
  }, [photos, isUploading, atlas]);

  // Sync Zone 4 (Triage) rolling window when in triage mode
  const triageDisplayedPhotos = useMemo(() => {
    if (!isTriageMode) return null;
    const n = photos.length;
    if (n === 0) return [];

    if (isClassifying) {
      if (n <= INSTANCE_COUNT) return photos;
      const out = [];
      const offset = (triageBatch * 5) % n;
      for (let k = 0; k < INSTANCE_COUNT; k++) {
        out.push(photos[(offset + k) % n]);
      }
      return out;
    }

    if (n <= INSTANCE_COUNT) return photos;
    const out = [];
    for (let k = 0; k < INSTANCE_COUNT; k++) {
      const idx = Math.floor((k * n) / INSTANCE_COUNT);
      out.push(photos[idx]);
    }
    return out;
  }, [isTriageMode, photos, isClassifying, triageBatch]);

  const triageBlendRef = useRef(new Float32Array(INSTANCE_COUNT).fill(1));

  useEffect(() => {
    if (!isTriageMode || !triageDisplayedPhotos) return;
    for (let i = 0; i < INSTANCE_COUNT; i++) {
      const photo = triageDisplayedPhotos[i % Math.max(1, triageDisplayedPhotos.length)] || null;
      const prevId = slotPhotoRef.current[i]?.id ?? null;
      const nextId = photo?.id ?? null;
      if (prevId !== nextId) {
        slotPhotoRef.current[i] = photo;
        const key = photo ? `${photo.id}:${photo.dataUrl?.slice(0, 32) || ''}` : null;
        atlas.setSlotPhoto(i, key, photo?.dataUrl, () => {
          triageBlendRef.current[i] = 0.08;
        });
      }
    }
  }, [isTriageMode, triageDisplayedPhotos, atlas]);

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
        [-0.046, 0.0, 0.04, 0.17],
        [0.05, 0.0, -0.02, -0.19],
        [-0.04, 0.0, -0.034, -0.12],
        [0.018, 0.0, 0.03, 0.08],
      ];
      const jitterX = (seeded(i * 3 + 1) - 0.5) * 0.016;
      const jitterZ = (seeded(i * 3 + 2) - 0.5) * 0.016;
      const jitterRot = (seeded(i * 3 + 3) - 0.5) * 0.14;

      const stackPos = new THREE.Vector3(
        stackCenter.x + (isTopFan ? fanOffsets[fanIdx][0] : jitterX),
        stackCenter.y + i * 0.0017 + (isTopFan ? 0.0022 : 0),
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
    const triageAttr = new Float32Array(INSTANCE_COUNT * 3);

    for (let i = 0; i < INSTANCE_COUNT; i++) {
      const [u0, v0, us, vs] = PhotoAtlasManager.getSlotUvRect(i);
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
    mat.customProgramCacheKey = () => 'folio-photo-triage-atlas-v5';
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
    const nowMs = state.clock.elapsedTime * 1000;

    atlas.tick(4);

    // Pick a random uploaded photo and glide it in slowly ONLY while upload is active
    // (or during the brief 3-card intro when clicking "Beispiele") — stops immediately when upload finishes!
    const livePhotos = photosRef.current;
    const shouldDeal = !isTriageMode && livePhotos.length > 0 && (isUploadingRef.current || pendingInstantBurstRef.current > 0);
    const dealCadenceMs = isUploadingRef.current ? 720 : 480;

    if (shouldDeal && nowMs - lastDealTimeRef.current >= dealCadenceMs) {
      lastDealTimeRef.current = nowMs;
      if (!isUploadingRef.current && pendingInstantBurstRef.current > 0) {
        pendingInstantBurstRef.current -= 1;
      }

      // Choose a random uploaded photo (preferring one not shown in the last few cards)
      let picked = livePhotos[Math.floor(Math.random() * livePhotos.length)];
      if (livePhotos.length > 4) {
        for (let attempt = 0; attempt < 6; attempt++) {
          const candidate = livePhotos[Math.floor(Math.random() * livePhotos.length)];
          if (!recentIdsRef.current.includes(candidate.id)) {
            picked = candidate;
            break;
          }
        }
      }

      if (picked) {
        recentIdsRef.current.push(picked.id);
        if (recentIdsRef.current.length > 6) recentIdsRef.current.shift();

        const targetInstance = nextDealCursorRef.current % INSTANCE_COUNT;
        nextDealCursorRef.current += 1;

        const key = `${picked.id}:${picked.dataUrl?.slice(0, 32) || ''}`;
        slotPhotoRef.current[targetInstance] = picked;

        atlas.setSlotPhoto(targetInstance, key, picked.dataUrl, () => {
          const order = stackOrderRef.current;
          const oldRank = order[targetInstance];
          for (let j = 0; j < INSTANCE_COUNT; j++) {
            if (order[j] > oldRank) order[j] -= 1;
          }
          order[targetInstance] = INSTANCE_COUNT - 1;

          const v = seeded(nextDealCursorRef.current * 17);
          dealFromOffsetRef.current[targetInstance] = {
            x: 0.28 + v * 0.09,
            y: 0.055 + v * 0.018,
            z: (v - 0.5) * 0.14,
            rot: (v - 0.5) * 0.36,
          };
          dealProgressRef.current[targetInstance] = 0;
        });
      }
    }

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
    const photoCount = livePhotos.length;
    const visibleSlots = photoCount === 0 ? 6 : Math.min(INSTANCE_COUNT, Math.max(6, photoCount));
    const t = state.clock.elapsedTime;
    const order = stackOrderRef.current;

    for (let i = 0; i < INSTANCE_COUNT; i++) {
      const rank = order[i];
      const photo = slotPhotoRef.current[i];
      const isCulled = photo ? culledIdSet.has(photo.id) : false;

      // Slow, unhurried organic glide-in (~950ms) so the user can appreciate each photo landing
      if (dealProgressRef.current[i] < 1) {
        dealProgressRef.current[i] = Math.min(1, dealProgressRef.current[i] + dt * 1.05);
      }
      const dealT = smootherstep(dealProgressRef.current[i]);
      const dealAlpha = THREE.MathUtils.clamp(dealProgressRef.current[i] * 2.6, 0, 1);

      triageBlendRef.current[i] = THREE.MathUtils.damp(triageBlendRef.current[i], 1.0, 4.8, dt);
      const cardAlpha = isTriageMode ? triageBlendRef.current[i] : dealAlpha;

      let targetDim = 0;
      let targetElevate = 0;
      if (smoothS > 0.1 && photo) {
        if (isClassifying) {
          if (photo.answers) {
            targetDim = isCulled ? 1.0 : 0.0;
            targetElevate = isCulled ? 0.0 : 1.0;
          } else {
            targetElevate = 0.22 + 0.12 * Math.sin(t * 4.2 + i * 0.6);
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
      triageAttr.setXYZ(i, dimVal, targetElevate * smoothS, cardAlpha);

      const isActive = rank >= INSTANCE_COUNT - visibleSlots;
      if (!isActive) {
        dummy.position.set(0, -10, 0);
        dummy.scale.set(0.0001, 0.0001, 0.0001);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }

      const stackPose = poses[rank];
      const gridPose = poses[i];

      const arcLift = Math.sin(smoothS * Math.PI) * (0.028 + (i % 4) * 0.008);
      const heroLift = targetElevate * smoothS * 0.018 - dimVal * 0.0025;
      const triageSwapLift = isTriageMode ? (1 - triageBlendRef.current[i]) * 0.02 : 0;

      dummy.position.lerpVectors(stackPose.stackPos, gridPose.gridPos, smoothS);
      dummy.position.y += arcLift + heroLift + triageSwapLift;

      let rotY = THREE.MathUtils.lerp(stackPose.stackRotY, gridPose.gridRotY, smoothS);
      let rotZ = 0;

      if (dealT < 1 && smoothS < 0.25) {
        const rem = 1 - dealT;
        const from = dealFromOffsetRef.current[i];
        dummy.position.x += from.x * rem;
        dummy.position.y += from.y * rem + Math.sin(dealT * Math.PI) * 0.015;
        dummy.position.z += from.z * rem;
        rotY += from.rot * rem;
        rotZ = -0.11 * rem;
      }

      dummy.rotation.set(0, rotY, rotZ);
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
