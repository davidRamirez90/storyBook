import React, { useEffect, useRef } from 'react';

const VERTEX_SHADER = `
  attribute vec2 aPos;
  varying vec2 vUv;
  void main() {
    // Top-left (0,0) to bottom-right (1,1) to match standard image coordinates
    vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
    gl_Position = vec4(aPos, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision highp float;

  varying vec2 vUv;

  uniform sampler2D uScene0;  // Stage 01: Raw / Story Origin
  uniform sampler2D uScene1;  // Stage 02: In Process / Photographer's Editing Desk
  uniform sampler2D uScene2;  // Stage 03: Refinement / Bookbinder's Bench
  uniform sampler2D uScene3;  // Stage 04: Final Product at Home
  uniform sampler2D uBaseDepth; // Smooth prop-free tabletop + room depth for Stages 01-03
  uniform sampler2D uDepth;     // Full Stage 04 depth (including fluted tray, bowl & candle)
  uniform sampler2D uNormals;   // Full Stage 04 camera-space normals

  uniform vec2 uResolution;
  uniform vec2 uCssResolution;
  uniform float uTexAspect;
  uniform vec2 uPointer;      // normalized [-1, 1] smoothed cursor offset
  uniform vec2 uBasePanPx;    // exact CSS pixel pan shared 1:1 with the grounded tabletop objects
  uniform float uScale;       // subtle breathing zoom across stages
  uniform float uStagePos;    // continuous 0.0 -> 3.0 across Stages 01..04
  uniform float uTime;        // seconds for organic candle flicker

  // Compute object-fit: cover UV with subtle zoom scale
  vec2 getCoverUv(vec2 screenUv, float zoom) {
    float viewAspect = uResolution.x / max(1.0, uResolution.y);
    vec2 uv = screenUv - 0.5;
    if (viewAspect > uTexAspect) {
      uv.y *= uTexAspect / viewAspect;
    } else {
      uv.x *= viewAspect / uTexAspect;
    }
    uv /= max(0.5, zoom);
    return uv + 0.5;
  }

  // Smoothly sample depth blended between prop-free base depth (Stages 01-03) and full Stage 04 depth
  float sampleDepthBlended(vec2 uv, float wStage4) {
    vec2 px = vec2(1.0 / 1344.0, 1.0 / 756.0) * 1.5;
    float baseD = texture2D(uBaseDepth, uv).r;
    if (wStage4 < 0.001) {
      return baseD;
    }
    float c = texture2D(uDepth, uv).r;
    float n = texture2D(uDepth, uv + vec2(0.0, -px.y)).r;
    float s = texture2D(uDepth, uv + vec2(0.0,  px.y)).r;
    float e = texture2D(uDepth, uv + vec2( px.x, 0.0)).r;
    float w = texture2D(uDepth, uv + vec2(-px.x, 0.0)).r;
    float fullD = c * 0.5 + (n + s + e + w) * 0.125;
    return mix(baseD, fullD, wStage4);
  }

  // Decode camera-space normal map (+X right, +Y up, +Z toward viewer)
  // Matches Nano Banana 3 Visual Perception RGB contract: R=(1-nx)/2, G=(1+ny)/2, B=(1+nz)/2
  vec3 decodeNormal(vec2 uv) {
    vec3 rgb = texture2D(uNormals, uv).rgb * 2.0 - 1.0;
    vec3 n = vec3(-rgb.x, rgb.y, max(0.05, rgb.z));
    return normalize(n);
  }

  // Heightfield Parallax Occlusion Mapping (POM) pivoted at the EXACT tabletop depth (0.80)
  // where the 3D book & sheets rest — so grounded objects NEVER slide or float off the table!
  vec2 computeParallaxUv(vec2 baseUv, vec2 pointer, float wStage4) {
    // Slightly gentler POM on Stages 01-03 (no prop bump geometry), full tactile depth on Stage 04
    vec2 parallaxDir = vec2(pointer.x * mix(0.017, 0.023, wStage4), pointer.y * mix(0.011, 0.015, wStage4));
    float pivotDepth = 0.80;

    const int STEPS = 14;
    float layerStep = 1.0 / float(STEPS);
    float currentLayer = 1.0;

    vec2 startUv = baseUv + parallaxDir * (1.0 - pivotDepth);
    vec2 endUv   = baseUv - parallaxDir * pivotDepth;
    vec2 deltaUv = (endUv - startUv) / float(STEPS);

    vec2 curUv = startUv;
    float curDepth = sampleDepthBlended(clamp(curUv, 0.002, 0.998), wStage4);

    vec2 prevUv = curUv;
    float prevLayer = currentLayer;
    float prevDepth = curDepth;

    for (int i = 0; i < STEPS; i++) {
      if (currentLayer <= curDepth) {
        break;
      }
      prevUv = curUv;
      prevLayer = currentLayer;
      prevDepth = curDepth;

      curUv += deltaUv;
      currentLayer -= layerStep;
      curDepth = sampleDepthBlended(clamp(curUv, 0.002, 0.998), wStage4);
    }

    float afterDiff  = curDepth - currentLayer;
    float beforeDiff = prevDepth - prevLayer;
    float denom = afterDiff - beforeDiff;
    float weight = abs(denom) > 0.0001 ? clamp(afterDiff / denom, 0.0, 1.0) : 0.5;
    vec2 finalUv = mix(curUv, prevUv, weight);

    return clamp(finalUv, 0.002, 0.998);
  }

  // Sample a scene with optional gentle focus-pull blur during stage crossfade transitions
  vec3 sampleSceneSoft(sampler2D tex, vec2 uv, float blurRad) {
    if (blurRad < 0.00025) {
      return texture2D(tex, uv).rgb;
    }
    vec2 off = vec2(blurRad, blurRad * uTexAspect);
    vec3 c  = texture2D(tex, uv).rgb * 0.40;
    c += texture2D(tex, clamp(uv + vec2( off.x,  off.y), 0.002, 0.998)).rgb * 0.15;
    c += texture2D(tex, clamp(uv + vec2(-off.x,  off.y), 0.002, 0.998)).rgb * 0.15;
    c += texture2D(tex, clamp(uv + vec2( off.x, -off.y), 0.002, 0.998)).rgb * 0.15;
    c += texture2D(tex, clamp(uv + vec2(-off.x, -off.y), 0.002, 0.998)).rgb * 0.15;
    return c;
  }

  // Short-range screen-space ray-marched shadow from the candle flame across the depth heightfield
  float rayMarchCandleShadow(vec2 startUv, float startDepth, vec3 lightPos) {
    vec2 toLight = lightPos.xy - startUv;
    float dist2D = length(toLight);
    if (dist2D < 0.015) return 1.0;

    const int SHADOW_STEPS = 8;
    float shadow = 1.0;
    for (int i = 1; i <= SHADOW_STEPS; i++) {
      float frac = float(i) / float(SHADOW_STEPS + 1);
      vec2 sampleUv = startUv + toLight * frac;
      float rayZ = mix(startDepth, lightPos.z, frac);
      float mapZ = sampleDepthBlended(clamp(sampleUv, 0.002, 0.998), 1.0);
      float occl = mapZ - (rayZ + 0.022);
      if (occl > 0.0) {
        shadow -= smoothstep(0.0, 0.085, occl) * (0.16 / float(SHADOW_STEPS)) * 5.0;
      }
    }
    return clamp(shadow, 0.42, 1.0);
  }

  void main() {
    float sPos = clamp(uStagePos, 0.0, 3.0);
    float wStage4 = smoothstep(2.15, 2.88, sPos);

    // Exact CSS-pixel base pan shared 1:1 with grounded tabletop objects, plus overscan for clean edges
    vec2 baseScreenUv = vUv - (uBasePanPx / max(vec2(1.0), uCssResolution));
    vec2 baseUv = getCoverUv(baseScreenUv, uScale * 1.045);
    vec2 pUv = computeParallaxUv(baseUv, uPointer, wStage4);

    float depth = sampleDepthBlended(pUv, wStage4);
    // Only apply Stage 04's prop-specific normal map on Stage 04 — on Stages 01-03 use a clean flat tabletop normal!
    vec3 flatTableN = normalize(vec3(0.0, 0.85, 0.52));
    vec3 N = wStage4 > 0.001 ? normalize(mix(flatTableN, decodeNormal(pUv), wStage4)) : flatTableN;

    // Continuous 4-stage crossfade (0.0 = Stage 01 Raw -> 1.0 = Stage 02 Desk -> 2.0 = Stage 03 Craft -> 3.0 = Stage 04 Home)
    float seg = floor(min(sPos, 2.9999));
    float localFrac = clamp(sPos - seg, 0.0, 1.0);
    float easedFrac = smoothstep(0.08, 0.92, localFrac);

    // Subtle cinematic focus-pull blur peaking mid-transition (stronger in the evolving room background, lighter on the table)
    float transitionPulse = sin(easedFrac * 3.14159265);
    float bgFactor = mix(1.0, 0.35, smoothstep(0.45, 0.80, depth));
    float blurRad = transitionPulse * 0.0038 * bgFactor;

    vec3 albedo;
    if (seg < 0.5) {
      vec3 a = sampleSceneSoft(uScene0, pUv, blurRad);
      vec3 b = sampleSceneSoft(uScene1, pUv, blurRad);
      albedo = mix(a, b, easedFrac);
    } else if (seg < 1.5) {
      vec3 a = sampleSceneSoft(uScene1, pUv, blurRad);
      vec3 b = sampleSceneSoft(uScene2, pUv, blurRad);
      albedo = mix(a, b, easedFrac);
    } else {
      vec3 a = sampleSceneSoft(uScene2, pUv, blurRad);
      vec3 b = sampleSceneSoft(uScene3, pUv, blurRad);
      albedo = mix(a, b, easedFrac);
    }

    // View vector shifts with cursor pointer for living specular sheen across the travertine pores
    vec3 V = normalize(vec3(-uPointer.x * 0.38, uPointer.y * 0.32, 1.0));

    // Golden-hour window sheen across the travertine tabletop (subtle & clean on all 4 stages)
    vec3 sunDir = normalize(vec3(-0.62, 0.48, 0.62));
    vec3 sunH = normalize(sunDir + V);
    float sunSpec = pow(max(dot(N, sunH), 0.0), 18.0);
    float tableMask = smoothstep(0.32, 0.58, depth);
    vec3 sunSheen = vec3(1.0, 0.94, 0.84) * sunSpec * mix(0.035, 0.055, wStage4) * tableMask;

    // Stage 04 Dynamic Candlelight + Ray-Marched Micro-Shadows (smoothly fades in as Stage 04 arrives!)
    float candleWeight = wStage4;
    vec3 candleDiffuse = vec3(0.0);
    vec3 candleSpec = vec3(0.0);
    float microOcclusion = 1.0;

    if (candleWeight > 0.001) {
      float flicker =
        1.0 +
        0.065 * sin(uTime * 3.4) +
        0.040 * sin(uTime * 7.1 + 1.3) +
        0.022 * sin(uTime * 12.7 + 0.6);

      vec3 candlePos = vec3(
        0.779 + 0.0014 * sin(uTime * 5.2),
        0.365 + 0.0011 * cos(uTime * 4.3),
        0.86
      );
      vec3 fragPos = vec3(pUv, depth);

      vec3 d = candlePos - fragPos;
      d.x *= uTexAspect;
      d.z *= 0.85;
      float dist = length(d);
      vec3 L = normalize(d);

      float atten = 1.0 / (1.0 + 3.2 * dist * dist + 1.8 * dist);
      float ndotl = max(dot(N, L), 0.0);
      vec3 H = normalize(L + V);
      float spec = pow(max(dot(N, H), 0.0), 28.0);

      float candleShadow = rayMarchCandleShadow(pUv, depth, candlePos);

      vec3 warmCandleColor = vec3(1.0, 0.74, 0.42);
      candleDiffuse = warmCandleColor * ndotl * atten * 0.24 * flicker * candleShadow * candleWeight;
      candleSpec    = vec3(1.0, 0.88, 0.68) * spec * atten * 0.22 * flicker * candleShadow * candleWeight;
      microOcclusion = mix(1.0, mix(0.95, 1.0, candleShadow), candleWeight);
    }

    vec3 color = albedo * microOcclusion + candleDiffuse + candleSpec + sunSheen;
    color = min(color, vec3(1.0));

    gl_FragColor = vec4(color, 1.0);
  }
`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn('[Stage4ParallaxCanvas] Shader compile error:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function loadTexture(gl, url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      resolve({ tex, width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = (err) => reject(err);
    img.src = url;
  });
}

/**
 * Unified 4-Stage WebGL 2.5D Depth-Displaced Parallax & Atmospheric Morphing Renderer
 * Seamlessly morphs Stage 01 (Raw) -> Stage 02 (Editing Desk) -> Stage 03 (Bookbinding Bench) -> Stage 04 (Home)
 * with continuous 3D parallax occlusion mapping, focus-pull transitions, and Stage 04 dynamic candlelight.
 */
export default function Stage4ParallaxCanvas({ motionRef, onReady }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    if (!gl) {
      onReady?.(false);
      return;
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) {
      onReady?.(false);
      return;
    }

    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn('[Stage4ParallaxCanvas] Program link error:', gl.getProgramInfoLog(program));
      onReady?.(false);
      return;
    }

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const aPos = gl.getAttribLocation(program, 'aPos');
    const uScene0 = gl.getUniformLocation(program, 'uScene0');
    const uScene1 = gl.getUniformLocation(program, 'uScene1');
    const uScene2 = gl.getUniformLocation(program, 'uScene2');
    const uScene3 = gl.getUniformLocation(program, 'uScene3');
    const uBaseDepth = gl.getUniformLocation(program, 'uBaseDepth');
    const uDepth = gl.getUniformLocation(program, 'uDepth');
    const uNormals = gl.getUniformLocation(program, 'uNormals');
    const uResolution = gl.getUniformLocation(program, 'uResolution');
    const uCssResolution = gl.getUniformLocation(program, 'uCssResolution');
    const uTexAspect = gl.getUniformLocation(program, 'uTexAspect');
    const uPointer = gl.getUniformLocation(program, 'uPointer');
    const uBasePanPx = gl.getUniformLocation(program, 'uBasePanPx');
    const uScale = gl.getUniformLocation(program, 'uScale');
    const uStagePos = gl.getUniformLocation(program, 'uStagePos');
    const uTime = gl.getUniformLocation(program, 'uTime');

    let destroyed = false;
    let rafId = 0;
    let textures = [];
    let texAspect = 1344 / 756;

    const resize = () => {
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    window.addEventListener('resize', resize);
    resize();

    Promise.all([
      loadTexture(gl, '/atelier/stage1-scene.jpg'),
      loadTexture(gl, '/atelier/stage2-scene.jpg'),
      loadTexture(gl, '/atelier/stage3-scene.jpg'),
      loadTexture(gl, '/atelier/coffee-table-perspective.jpg'),
      loadTexture(gl, '/atelier/stage-base-depth.png'),
      loadTexture(gl, '/atelier/stage4-depth.png'),
      loadTexture(gl, '/atelier/stage4-normals.png'),
    ])
      .then(([s0, s1, s2, s3, baseDepthRes, depthRes, normalRes]) => {
        if (destroyed) return;
        textures = [s0.tex, s1.tex, s2.tex, s3.tex, baseDepthRes.tex, depthRes.tex, normalRes.tex];
        if (s3.width && s3.height) {
          texAspect = s3.width / s3.height;
        }
        canvas.style.opacity = '1';
        onReady?.(true);

        const startMs = performance.now();
        const render = (now) => {
          if (destroyed) return;
          const m = motionRef?.current || { px: 0, py: 0, panX: 0, panY: 0, stagePos: 0, scale: 1.02 };

          resize();
          gl.viewport(0, 0, canvas.width, canvas.height);
          gl.useProgram(program);

          gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
          gl.enableVertexAttribArray(aPos);
          gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, s0.tex);
          gl.uniform1i(uScene0, 0);

          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, s1.tex);
          gl.uniform1i(uScene1, 1);

          gl.activeTexture(gl.TEXTURE2);
          gl.bindTexture(gl.TEXTURE_2D, s2.tex);
          gl.uniform1i(uScene2, 2);

          gl.activeTexture(gl.TEXTURE3);
          gl.bindTexture(gl.TEXTURE_2D, s3.tex);
          gl.uniform1i(uScene3, 3);

          gl.activeTexture(gl.TEXTURE4);
          gl.bindTexture(gl.TEXTURE_2D, baseDepthRes.tex);
          gl.uniform1i(uBaseDepth, 4);

          gl.activeTexture(gl.TEXTURE5);
          gl.bindTexture(gl.TEXTURE_2D, depthRes.tex);
          gl.uniform1i(uDepth, 5);

          gl.activeTexture(gl.TEXTURE6);
          gl.bindTexture(gl.TEXTURE_2D, normalRes.tex);
          gl.uniform1i(uNormals, 6);

          gl.uniform2f(uResolution, canvas.width, canvas.height);
          gl.uniform2f(uCssResolution, Math.max(1, canvas.clientWidth), Math.max(1, canvas.clientHeight));
          gl.uniform1f(uTexAspect, texAspect);
          gl.uniform2f(uPointer, m.px || 0, m.py || 0);
          gl.uniform2f(uBasePanPx, m.panX || 0, m.panY || 0);
          gl.uniform1f(uScale, m.scale || 1.02);
          gl.uniform1f(uStagePos, m.stagePos || 0);
          gl.uniform1f(uTime, (now - startMs) * 0.001);

          gl.drawArrays(gl.TRIANGLES, 0, 6);

          rafId = requestAnimationFrame(render);
        };

        rafId = requestAnimationFrame(render);
      })
      .catch((err) => {
        console.warn('[Stage4ParallaxCanvas] Texture load failed, using CSS fallback:', err);
        onReady?.(false);
      });

    return () => {
      destroyed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      textures.forEach((t) => gl.deleteTexture(t));
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [motionRef, onReady]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full z-[5] will-change-[opacity]"
      style={{ opacity: 0 }}
    />
  );
}
