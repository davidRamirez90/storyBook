import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, PerformanceMonitor } from '@react-three/drei';
import { DepthOfField, EffectComposer, Vignette } from '@react-three/postprocessing';
import { buildCameraSplines, sampleZoneScalar, TABLE_LAYOUT } from './sceneConfig';
import AtelierProps from './props/AtelierProps';
import OpenBookRig from './props/OpenBookRig';
import PhotoTriageInstanced from './props/PhotoTriageInstanced';
import BoundBookHero from './props/BoundBookHero';

function smootherstep(t) {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return c * c * c * (c * (c * 6 - 15) + 10);
}

function CameraRig({ sceneStateRef, dofRef }) {
  const { camera } = useThree();
  const { posCurve, targetCurve } = useMemo(() => buildCameraSplines(), []);
  const posVec = useMemo(() => new THREE.Vector3(), []);
  const targetVec = useMemo(() => new THREE.Vector3(), []);
  const composePosVec = useMemo(() => new THREE.Vector3(-1.22, 0.64, 0.62), []);
  const composeTargetVec = useMemo(() => new THREE.Vector3(-1.18, 0.02, 0.14), []);
  const openPosVec = useMemo(
    () =>
      new THREE.Vector3(
        TABLE_LAYOUT.boundBookPos[0] - 0.04,
        0.46,
        TABLE_LAYOUT.boundBookPos[2] + 0.14
      ),
    []
  );
  const openTargetVec = useMemo(
    () =>
      new THREE.Vector3(
        TABLE_LAYOUT.boundBookPos[0] - 0.05,
        0.075,
        TABLE_LAYOUT.boundBookPos[2]
      ),
    []
  );
  const smoothTarget = useMemo(() => new THREE.Vector3(-1.16, 0.02, 0.13), []);
  const initializedRef = useRef(false);

  // Organic S-curve time-dilation glide state for step-to-step transitions
  const glideRef = useRef({
    active: false,
    fromU: 0,
    toU: 0,
    elapsed: 0,
    duration: 1.85,
  });
  const composeBlendRef = useRef(0);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const s = sceneStateRef.current;

    // Trigger a slow-in / ramp / slow-out quintic S-curve glide whenever a discrete step is chosen
    if (s.glideTrigger && s.glideTrigger !== glideRef.current.lastTrigger) {
      const dist = Math.abs(s.targetU - s.currentU);
      glideRef.current = {
        active: dist > 0.002,
        fromU: s.currentU,
        toU: s.targetU,
        elapsed: 0,
        duration: THREE.MathUtils.clamp(1.45 + dist * 1.4, 1.45, 2.35),
        lastTrigger: s.glideTrigger,
      };
    }

    if (s.manualScrollActive) {
      glideRef.current.active = false;
      s.manualScrollActive = false;
    }

    if (glideRef.current.active) {
      glideRef.current.elapsed += dt;
      const p = THREE.MathUtils.clamp(glideRef.current.elapsed / glideRef.current.duration, 0, 1);
      const eased = smootherstep(p);
      s.currentU = THREE.MathUtils.lerp(glideRef.current.fromU, glideRef.current.toU, eased);
      if (p >= 1) {
        s.currentU = glideRef.current.toU;
        glideRef.current.active = false;
      }
    } else {
      // Gentle weighted inertia for manual wheel scrolling
      s.currentU = THREE.MathUtils.damp(s.currentU, s.targetU, 2.8, dt);
    }

    s.typingPulse = THREE.MathUtils.damp(s.typingPulse, 0, 3.2, dt);
    s.smoothPointerX = THREE.MathUtils.damp(s.smoothPointerX, s.pointerX, 4.2, dt);
    s.smoothPointerY = THREE.MathUtils.damp(s.smoothPointerY, s.pointerY, 4.2, dt);

    const u = THREE.MathUtils.clamp(s.currentU, 0, 1);
    // Use getPoint(u) (control-point parametric), NOT getPointAt(u) (arc-length),
    // so u = 0, 0.2, 0.4, 0.6, 0.8, 1.0 lands EXACTLY on each designed camera zone!
    posCurve.getPoint(u, posVec);
    targetCurve.getPoint(u, targetVec);

    // Smoothly blend to Open Book spread-composing showcase during Stage A/B layout composing
    const composeTarget = s.composingSpreadTarget ? 1 : 0;
    composeBlendRef.current = THREE.MathUtils.damp(composeBlendRef.current, composeTarget, 2.4, dt);
    const cb = smootherstep(composeBlendRef.current);
    if (cb > 0.001) {
      posVec.lerp(composePosVec, cb);
      targetVec.lerp(composeTargetVec, cb);
    }

    const op = THREE.MathUtils.clamp(s.bookOpenCurrent || 0, 0, 1);

    // Subtle pointer parallax (clamped tightly on narrow/tablet viewports in Zones 4 & 6 so edge prints/book never slip behind right nav)
    const isNarrowViewport = typeof window !== 'undefined' && window.innerWidth < 1200;
    const nearEdgeZone = Math.abs(u - 0.6) < 0.14 || u > 0.86;
    const maxParallaxX = isNarrowViewport && nearEdgeZone ? 0.013 : 0.022;
    const maxParallaxY = isNarrowViewport && nearEdgeZone ? 0.008 : 0.012;
    const parallaxScale = (1 - op) * (1 - cb);
    posVec.x += THREE.MathUtils.clamp(s.smoothPointerX * maxParallaxX, -0.015, 0.022) * parallaxScale;
    posVec.y += -THREE.MathUtils.clamp(s.smoothPointerY * maxParallaxY, -0.012, 0.012) * parallaxScale;

    if (s.typingPulse > 0.01 && op < 0.05 && cb < 0.05) {
      posVec.lerp(targetVec, s.typingPulse * 0.022);
    }

    // Seamlessly glide camera directly overhead the opening 3D bound book
    if (op > 0.001) {
      posVec.lerp(openPosVec, op);
      targetVec.lerp(openTargetVec, op);
    }

    const baseFov = THREE.MathUtils.lerp(sampleZoneScalar(u, 'fov'), 36, cb);
    const desiredFov = THREE.MathUtils.lerp(baseFov, 32, op);
    if (!initializedRef.current) {
      camera.position.copy(posVec);
      smoothTarget.copy(targetVec);
      camera.fov = desiredFov;
      camera.updateProjectionMatrix();
      initializedRef.current = true;
    } else {
      const followLambda = glideRef.current.active ? 9.5 : 4.2;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, posVec.x, followLambda, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, posVec.y, followLambda, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, posVec.z, followLambda, dt);

      smoothTarget.x = THREE.MathUtils.damp(smoothTarget.x, targetVec.x, followLambda, dt);
      smoothTarget.y = THREE.MathUtils.damp(smoothTarget.y, targetVec.y, followLambda, dt);
      smoothTarget.z = THREE.MathUtils.damp(smoothTarget.z, targetVec.z, followLambda, dt);

      if (Math.abs(camera.fov - desiredFov) > 0.02) {
        camera.fov = THREE.MathUtils.damp(camera.fov, desiredFov, 3.8, dt);
        camera.updateProjectionMatrix();
      }
    }

    camera.lookAt(smoothTarget);

    // Keep active prop 100% razor sharp with selective, subtle background DOF
    if (dofRef?.current) {
      if (dofRef.current.target) {
        dofRef.current.target.copy(smoothTarget);
      }
      const desiredBokeh = sampleZoneScalar(u, 'bokehScale') * (1 - op) * (1 - cb * 0.35);
      dofRef.current.bokehScale = THREE.MathUtils.damp(
        dofRef.current.bokehScale ?? desiredBokeh,
        desiredBokeh,
        3.5,
        dt
      );
    }
  });

  return null;
}

function LightingRig() {
  return (
    <>
      <color attach="background" args={['#E9E2D7']} />
      <fog attach="fog" args={['#EAE3D8', 3.4, 7.2]} />

      {/* Warm natural window sunlight from top-left */}
      <directionalLight
        position={[-2.8, 2.6, -1.6]}
        intensity={1.95}
        color="#FFF3DF"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={0.4}
        shadow-camera-far={9.0}
        shadow-camera-left={-2.4}
        shadow-camera-right={2.4}
        shadow-camera-top={1.8}
        shadow-camera-bottom={-1.8}
        shadow-bias={-0.0002}
        shadow-normalBias={0.012}
        shadow-radius={3.5}
      />

      {/* Ambient sky & warm oak tabletop bounce */}
      <hemisphereLight args={['#F5EDE0', '#96724D', 0.54]} />

      {/* Soft right-front rim light so brass tools & gold foil glint crisply */}
      <directionalLight position={[2.2, 1.5, 1.8]} intensity={0.36} color="#FFF6E8" />

      {/* Offline procedural studio reflections for brass, crystal inkwell & foil */}
      <Environment resolution={256} frames={1}>
        {/* Warm plaster room enclosure so curved metals & glass never reflect a black void */}
        <mesh scale={20}>
          <sphereGeometry args={[1, 16, 12]} />
          <meshBasicMaterial color="#7D7162" side={THREE.BackSide} />
        </mesh>
        <Lightformer
          form="rect"
          intensity={2.1}
          color="#FFF7E6"
          scale={[4.5, 2.8, 1]}
          position={[-3.5, 2.6, -2]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={0.7}
          color="#E8DEC9"
          scale={[5, 2.4, 1]}
          position={[3.5, 2.0, 2.0]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={0.65}
          color="#F5EFE4"
          scale={[4.2, 3.6, 1]}
          position={[0, 4.0, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        {/* Warm oak workbench bounce below */}
        <Lightformer
          form="rect"
          intensity={0.45}
          color="#A68158"
          scale={[6, 4, 1]}
          position={[0, -3.0, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      </Environment>
    </>
  );
}

export default function BookbindingStage({
  sceneStateRef,
  activeZone,
  storyTitle,
  dedicationText,
  storyPrompt,
  presetName,
  presetDescription,
  chapters,
  chapterWeights,
  photos,
  isUploading,
  culledIdSet,
  isClassifying,
  classifyProgress,
  spreadPreview,
  activeBinding,
  foilFinishId,
  coverPhotoUrl,
  canOpenBook,
  onSelectBinding,
  onOpenBook,
}) {
  const dofRef = useRef(null);
  const [dpr, setDpr] = useState([1.5, 2]);
  const [dofEnabled, setDofEnabled] = useState(true);
  const [webglLost, setWebglLost] = useState(false);

  useEffect(() => {
    const onPointerMove = (e) => {
      sceneStateRef.current.pointerX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      sceneStateRef.current.pointerY = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', onPointerMove);
  }, [sceneStateRef]);

  if (webglLost) {
    return (
      <div
        className="fixed inset-0 z-0"
        style={{
          background:
            'radial-gradient(circle at 25% 20%, #F5EFE6 0%, #D9C7B2 55%, #B89B7C 100%)',
        }}
      />
    );
  }

  return (
    <div className="fixed inset-0 z-0 select-none">
      <Canvas
        shadows
        dpr={dpr}
        camera={{ fov: 33, near: 0.05, far: 18, position: [-1.06, 0.58, 0.72] }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 0.90,
        }}
        onCreated={({ gl }) => {
          const dom = gl.domElement;
          dom.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            setWebglLost(true);
          });
        }}
      >
        <PerformanceMonitor
          onDecline={() => {
            setDpr(1.25);
            setDofEnabled(false);
          }}
          onIncline={() => {
            setDpr([1.5, 2]);
          }}
        />

        <LightingRig />
        <CameraRig sceneStateRef={sceneStateRef} dofRef={dofRef} />

        {/* Expanded 3.8m x 2.1m Artisan Bookbinding Workshop Table & Sculpted Tools */}
        <AtelierProps />

        {/* Zones 1 & 2 (plus Stage A/B live spread composing): Open Cream Book on Cutting Mat */}
        <group position={TABLE_LAYOUT.openBookPos} rotation={[0, TABLE_LAYOUT.openBookRotY, 0]}>
          <OpenBookRig
            sceneStateRef={sceneStateRef}
            storyTitle={storyTitle}
            dedicationText={dedicationText}
            storyPrompt={storyPrompt}
            presetName={presetName}
            presetDescription={presetDescription}
            chapters={chapters}
            chapterWeights={chapterWeights}
            activeZone={activeZone}
            spreadPreview={spreadPreview}
          />
        </group>

        {/* Zones 3 & 4: Instanced Photo Stack & Spacious 5x4 Triage Grid (Center Island) */}
        <PhotoTriageInstanced
          sceneStateRef={sceneStateRef}
          activeZone={activeZone}
          photos={photos}
          isUploading={isUploading}
          culledIdSet={culledIdSet}
          isClassifying={isClassifying}
          classifyProgress={classifyProgress}
        />

        {/* Zones 5 & 6: Hinged Bound Hardcover Book & Interactive Swatches (Right Island) */}
        <BoundBookHero
          sceneStateRef={sceneStateRef}
          activeBinding={activeBinding}
          foilFinishId={foilFinishId}
          storyTitle={storyTitle}
          chapters={chapters}
          coverPhotoUrl={coverPhotoUrl}
          activeZone={activeZone}
          canOpenBook={canOpenBook}
          onSelectBinding={onSelectBinding}
          onOpenBook={onOpenBook}
        />

        {/* Crisp MSAA + Selective Subtle Depth of Field & Editorial Vignette */}
        {dofEnabled && (
          <EffectComposer multisampling={4}>
            <DepthOfField
              ref={dofRef}
              target={[-1.08, 0.02, 0.12]}
              worldFocusRange={0.78}
              bokehScale={0.75}
              resolutionScale={0.75}
            />
            <Vignette eskil={false} offset={0.34} darkness={0.18} />
          </EffectComposer>
        )}
      </Canvas>
    </div>
  );
}
