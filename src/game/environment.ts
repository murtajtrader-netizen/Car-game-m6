import * as THREE from 'three';
import { WeatherMode } from './types';

export interface AnimatedEnvironment {
  group: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    focusPos: THREE.Vector3,
    sceneFog: THREE.FogExp2 | null,
    sunLight: THREE.DirectionalLight
  ) => void;
  setSkyColors: (topHex: string, horizonHex: string) => void;
  setWeatherMode: (mode: WeatherMode) => void;
  dispose: () => void;
}

const _snowTopColor = new THREE.Color('#6F96BD');
const _snowHorizonColor = new THREE.Color('#DCEAF6');
const _fogTopColor = new THREE.Color('#8BA1B5');
const _fogHorizonColor = new THREE.Color('#CFDCE8');
const _targetTopColor = new THREE.Color();
const _targetHorizonColor = new THREE.Color();

function createSnowflakeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.45, 'rgba(240, 248, 255, 0.85)');
  grad.addColorStop(1, 'rgba(224, 242, 254, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function buildMountainEnvironment(): AnimatedEnvironment {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // 1. Gradient Sky Dome Shader (smooth zenith -> horizon -> mist below)
  const skyUniforms = {
    topColor: { value: new THREE.Color('#2B7CD3') },
    horizonColor: { value: new THREE.Color('#C9E7FA') },
    bottomColor: { value: new THREE.Color('#9EC7E8') },
  };
  const skyMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vWorldPosition;
        void main() {
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          gl_Position = projectionMatrix * viewMatrix * worldPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 bottomColor;
        varying vec3 vWorldPosition;
        void main() {
          float h = normalize(vWorldPosition).y;
          vec3 col = mix(horizonColor, topColor, pow(max(h, 0.0), 0.55));
          col = mix(col, bottomColor, pow(max(-h, 0.0), 0.7));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  const skyDome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(750, 24, 16)), skyMat);
  group.add(skyDome);

  // Glowing Alpine Sun Disc
  const sunMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfff8dc,
      fog: false,
    })
  );
  const sunMesh = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(24, 16, 12)), sunMat);
  sunMesh.position.set(220, 280, -340);
  group.add(sunMesh);

  // 2. Vast Alpine Valley Sea / Cloud Floor Below (prevents empty void)
  const valleyFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7cb0d8,
      roughness: 0.95,
      metalness: 0.0,
    })
  );
  const valleyFloor = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(720, 32)),
    valleyFloorMat
  );
  valleyFloor.rotation.x = -Math.PI / 2;
  valleyFloor.position.y = -45;
  group.add(valleyFloor);

  // 3. Distant Ring of Snow-Capped Granite Mountains & Green Foothills
  const rockPeakMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c6d7e,
      roughness: 0.92,
      metalness: 0.04,
      flatShading: true,
    })
  );
  const snowCapMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf1f6fb,
      roughness: 0.78,
      metalness: 0.02,
      flatShading: true,
    })
  );
  const greenMountMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b7a47,
      roughness: 0.94,
      metalness: 0.0,
      flatShading: true,
    })
  );

  // Outer snow-capped peaks
  const mountainCount = 26;
  const peakGeo = trackGeo(new THREE.ConeGeometry(1, 1, 7));
  const capGeo = trackGeo(new THREE.ConeGeometry(0.42, 0.36, 7));

  for (let i = 0; i < mountainCount; i++) {
    const angle = (i / mountainCount) * Math.PI * 2 + (i % 3) * 0.07;
    const dist = 285 + (i % 4) * 55;
    const height = 140 + ((i * 37) % 115);
    const radius = 68 + ((i * 29) % 52);

    const mGroup = new THREE.Group();
    mGroup.position.set(Math.cos(angle) * dist, -45, Math.sin(angle) * dist - 140);
    mGroup.rotation.y = i * 1.1;

    const base = new THREE.Mesh(peakGeo, i % 3 === 0 ? greenMountMat : rockPeakMat);
    base.scale.set(radius, height, radius);
    base.position.y = height * 0.5;
    mGroup.add(base);

    if (i % 3 !== 0) {
      const cap = new THREE.Mesh(capGeo, snowCapMat);
      cap.scale.set(radius * 0.96, height * 0.96, radius * 0.96);
      cap.position.y = height * 0.835;
      mGroup.add(cap);
    }

    group.add(mGroup);
  }

  // Inner lush green foothills flanking the sky valley
  for (let i = 0; i < 16; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const x = side * (115 + (i % 4) * 32);
    const z = 40 - i * 44;
    const h = 65 + (i % 5) * 18;
    const r = 46 + (i % 3) * 18;
    const hill = new THREE.Mesh(peakGeo, greenMountMat);
    hill.scale.set(r, h, r);
    hill.position.set(x, -45 + h * 0.5, z);
    hill.rotation.y = i * 0.8;
    group.add(hill);
  }

  // 4. Scenic Floating Sky Islands with Waterfalls, Pine Trees & Rocks
  const islandRockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x76685c,
      roughness: 0.92,
      metalness: 0.04,
      flatShading: true,
    })
  );
  const islandGrassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4ca146,
      roughness: 0.86,
      metalness: 0.0,
      flatShading: true,
    })
  );
  const waterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.3,
      roughness: 0.18,
      metalness: 0.1,
      transparent: true,
      opacity: 0.78,
    })
  );
  const foamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    })
  );

  const islandCoords: Array<[number, number, number, number, boolean]> = [
    [-42, 30, -35, 16, true],
    [48, 38, -75, 19, true],
    [-55, 45, -135, 22, true],
    [52, 42, -195, 18, false],
    [-46, 52, -255, 20, true],
    [60, 56, -310, 23, true],
    [-64, 50, -370, 17, false],
    [45, 62, -430, 21, true],
    [-35, 36, 38, 15, false],
    [40, 34, 24, 14, true],
  ];

  const floatingIslands: Array<{ mesh: THREE.Group; baseY: number; phase: number }> = [];
  const waterfalls: Array<{ stream: THREE.Mesh; mist: THREE.Mesh; phase: number }> = [];
  const treePositions: Array<{ pos: THREE.Vector3; scale: number }> = [];
  const rockPositions: Array<{ pos: THREE.Vector3; scale: number }> = [];

  const rockUndersideGeo = trackGeo(new THREE.ConeGeometry(1, 1.35, 7));
  rockUndersideGeo.rotateX(Math.PI);
  const grassCapGeo = trackGeo(new THREE.CylinderGeometry(1.03, 0.96, 0.24, 8));
  const streamGeo = trackGeo(new THREE.PlaneGeometry(3.4, 52, 1, 6));
  const mistGeo = trackGeo(new THREE.SphereGeometry(2.6, 8, 6));

  islandCoords.forEach(([ix, iy, iz, radius, hasWaterfall], idx) => {
    const island = new THREE.Group();
    island.position.set(ix, iy, iz);

    const underside = new THREE.Mesh(rockUndersideGeo, islandRockMat);
    underside.scale.set(radius, radius * 0.95, radius);
    underside.position.y = -radius * 0.64;
    island.add(underside);

    const grassTop = new THREE.Mesh(grassCapGeo, islandGrassMat);
    grassTop.scale.set(radius, radius * 0.45, radius);
    grassTop.position.y = 0;
    grassTop.receiveShadow = true;
    island.add(grassTop);

    // Waterfall plunging from island edge
    if (hasWaterfall) {
      const pond = new THREE.Mesh(
        trackGeo(new THREE.CircleGeometry(radius * 0.36, 12)),
        waterMat
      );
      pond.rotation.x = -Math.PI / 2;
      pond.position.set(ix > 0 ? -radius * 0.35 : radius * 0.35, radius * 0.06, 0);
      island.add(pond);

      const stream = new THREE.Mesh(streamGeo, waterMat);
      const edgeX = ix > 0 ? -radius * 0.88 : radius * 0.88;
      stream.position.set(edgeX, -25, 0);
      stream.rotation.y = ix > 0 ? -Math.PI / 2 : Math.PI / 2;
      island.add(stream);

      const mist = new THREE.Mesh(mistGeo, foamMat);
      mist.position.set(edgeX, -2.5, 0);
      island.add(mist);

      waterfalls.push({ stream, mist, phase: idx * 1.3 });
    }

    group.add(island);
    floatingIslands.push({ mesh: island, baseY: iy, phase: idx * 0.9 });

    // Scatter grounded pine trees and boulders on top of each floating island
    const topY = iy + radius * 0.05;
    for (let t = 0; t < 6; t++) {
      const a = (t / 6) * Math.PI * 2 + idx * 0.6;
      const d = radius * (0.28 + ((t * 17) % 10) * 0.045);
      treePositions.push({
        pos: new THREE.Vector3(ix + Math.cos(a) * d, topY, iz + Math.sin(a) * d),
        scale: 0.85 + ((idx + t) % 4) * 0.14,
      });
    }
    for (let r = 0; r < 3; r++) {
      const a = (r / 3) * Math.PI * 2 + idx;
      const d = radius * 0.62;
      rockPositions.push({
        pos: new THREE.Vector3(ix + Math.cos(a) * d, topY, iz + Math.sin(a) * d),
        scale: 0.9 + (r % 3) * 0.35,
      });
    }
  });

  // 5. Instanced Multi-Tier Alpine Pine Trees (trunk + 3 stacked evergreen cones)
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.42, 2.2, 6));
  trunkGeo.translate(0, 1.1, 0);
  const foliage1Geo = trackGeo(new THREE.ConeGeometry(2.1, 3.6, 7));
  foliage1Geo.translate(0, 3.4, 0);
  const foliage2Geo = trackGeo(new THREE.ConeGeometry(1.6, 3.2, 7));
  foliage2Geo.translate(0, 5.4, 0);
  const foliage3Geo = trackGeo(new THREE.ConeGeometry(1.05, 2.6, 7));
  foliage3Geo.translate(0, 7.1, 0);

  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.95 }));
  const pineMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2a6f44, roughness: 0.88, flatShading: true })
  );

  const treeCount = treePositions.length;
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const f1Inst = new THREE.InstancedMesh(foliage1Geo, pineMat, treeCount);
  const f2Inst = new THREE.InstancedMesh(foliage2Geo, pineMat, treeCount);
  const f3Inst = new THREE.InstancedMesh(foliage3Geo, pineMat, treeCount);

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  treePositions.forEach((tp, i) => {
    dummy.position.copy(tp.pos);
    dummy.rotation.set(0, i * 1.4, 0);
    dummy.scale.setScalar(tp.scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);
    f1Inst.setMatrixAt(i, dummy.matrix);
    f2Inst.setMatrixAt(i, dummy.matrix);
    f3Inst.setMatrixAt(i, dummy.matrix);

    tint.setHSL(0.38 + ((i % 5) - 2) * 0.014, 0.46, 0.28 + (i % 3) * 0.04);
    f1Inst.setColorAt(i, tint);
    f2Inst.setColorAt(i, tint);
    f3Inst.setColorAt(i, tint);
  });
  [trunkInst, f1Inst, f2Inst, f3Inst].forEach((im) => {
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
    group.add(im);
  });

  // Instanced Alpine Rocks
  const boulderGeo = trackGeo(new THREE.DodecahedronGeometry(1.1, 0));
  boulderGeo.translate(0, 0.65, 0);
  const boulderMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7c8691, roughness: 0.92, flatShading: true })
  );
  const rockInst = new THREE.InstancedMesh(boulderGeo, boulderMat, rockPositions.length);
  rockPositions.forEach((rp, i) => {
    dummy.position.copy(rp.pos);
    dummy.rotation.set(i * 0.3, i * 1.2, 0);
    dummy.scale.set(rp.scale * 1.15, rp.scale * 0.85, rp.scale);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
    tint.setHSL(0.58, 0.06, 0.46 + (i % 3) * 0.06);
    rockInst.setColorAt(i, tint);
  });
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);

  // 6. Drifting Volumetric Multi-Puff Cloud Clusters (Cloud Sea Below Bridges + High Sky Clouds)
  const cloudMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.92,
    })
  );
  const puffGeo = trackGeo(new THREE.IcosahedronGeometry(1, 1));
  const clouds: Array<{ mesh: THREE.Group; speed: number; minX: number; maxX: number }> = [];

  for (let i = 0; i < 36; i++) {
    const cloud = new THREE.Group();
    const isBelowDeck = i < 20;
    const puffs = isBelowDeck ? 4 : 3 + (i % 3);
    for (let p = 0; p < puffs; p++) {
      const puff = new THREE.Mesh(puffGeo, cloudMat);
      const s = isBelowDeck ? 9 + ((i + p * 3) % 7) : 6 + ((i + p * 3) % 7);
      puff.scale.set(s * 1.6, s * 0.58, s * 1.2);
      puff.position.set((p - (puffs - 1) * 0.5) * s * 0.85, (p % 2) * 1.5, ((p % 3) - 1) * 2.8);
      cloud.add(puff);
    }
    const cx = isBelowDeck ? ((i * 59) % 240) - 120 : ((i * 73) % 420) - 210;
    const cy = isBelowDeck ? 14 + (i % 5) * 2.2 : 88 + (i % 6) * 12;
    const cz = isBelowDeck ? 20 - i * 24 : 40 - (i - 20) * 32;
    cloud.position.set(cx, cy, cz);
    group.add(cloud);
    clouds.push({ mesh: cloud, speed: 1.2 + (i % 4) * 0.55, minX: -240, maxX: 240 });
  }

  // 7. Procedural Subtle 3D Snow Particles & Dynamic Atmospheric Fog Controller
  const SNOW_COUNT = 600;
  const SNOW_SPAN_XZ = 110;
  const SNOW_SPAN_Y = 58;
  const snowPositions = new Float32Array(SNOW_COUNT * 3);
  const snowSeeds = new Float32Array(SNOW_COUNT * 2);

  for (let i = 0; i < SNOW_COUNT; i++) {
    snowPositions[i * 3] = (Math.random() - 0.5) * SNOW_SPAN_XZ;
    snowPositions[i * 3 + 1] = Math.random() * SNOW_SPAN_Y;
    snowPositions[i * 3 + 2] = (Math.random() - 0.5) * SNOW_SPAN_XZ;
    snowSeeds[i * 2] = Math.random(); // fall speed variation
    snowSeeds[i * 2 + 1] = Math.random() * Math.PI * 2; // sway phase
  }

  const snowGeo = trackGeo(new THREE.BufferGeometry());
  const snowPosAttr = new THREE.BufferAttribute(snowPositions, 3);
  snowPosAttr.setUsage(THREE.DynamicDrawUsage);
  snowGeo.setAttribute('position', snowPosAttr);

  const snowTex = createSnowflakeTexture();
  const snowMat = trackMat(
    new THREE.PointsMaterial({
      color: 0xf8fbff,
      map: snowTex,
      size: 0.62,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: true,
    })
  );
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.frustumCulled = false;
  snowPoints.visible = false;
  group.add(snowPoints);

  const baseTopColor = new THREE.Color('#2B7CD3');
  const baseHorizonColor = new THREE.Color('#C9E7FA');
  let weatherMode: WeatherMode = 'auto';
  let currentSnowOpacity = 0;
  let currentFogDensity = 0.0019;
  let currentSunIntensity = 1.9;
  let snowInitialized = false;

  const wrapCoord = (val: number, center: number, span: number): number => {
    const half = span * 0.5;
    let delta = val - center;
    if (delta > half) delta -= Math.ceil((delta - half) / span) * span;
    else if (delta < -half) delta += Math.ceil((-half - delta) / span) * span;
    return center + delta;
  };

  return {
    group,
    setSkyColors: (topHex: string, horizonHex: string) => {
      baseTopColor.set(topHex);
      baseHorizonColor.set(horizonHex);
      skyUniforms.topColor.value.copy(baseTopColor);
      skyUniforms.horizonColor.value.copy(baseHorizonColor);
      skyUniforms.bottomColor.value.copy(baseHorizonColor).multiplyScalar(0.86);
    },
    setWeatherMode: (mode: WeatherMode) => {
      weatherMode = mode;
    },
    update: (
      dt: number,
      elapsed: number,
      focusPos: THREE.Vector3,
      sceneFog: THREE.FogExp2 | null,
      sunLight: THREE.DirectionalLight
    ) => {
      // Keep sky dome centered on camera/player so horizon never clips
      skyDome.position.set(focusPos.x, 0, focusPos.z);

      // Gentle cloud drift
      for (const c of clouds) {
        c.mesh.position.x += c.speed * dt;
        if (c.mesh.position.x > c.maxX) c.mesh.position.x = c.minX;
      }

      // Subtle hover bob on floating islands (visual ambience)
      for (const fi of floatingIslands) {
        fi.mesh.position.y = fi.baseY + Math.sin(elapsed * 0.45 + fi.phase) * 0.55;
      }

      // Waterfall shimmer & mist pulse
      for (const wf of waterfalls) {
        const pulse = 1 + Math.sin(elapsed * 5.2 + wf.phase) * 0.14;
        wf.mist.scale.set(pulse, pulse * 0.85, pulse);
      }

      // Resolve target weather weights (snowWeight, fogWeight)
      let snowWeight = 0;
      let fogWeight = 0;
      if (weatherMode === 'snow') {
        snowWeight = 1;
        fogWeight = 0.25;
      } else if (weatherMode === 'fog') {
        snowWeight = 0.15;
        fogWeight = 1;
      } else if (weatherMode === 'auto') {
        // 60s smooth atmospheric cycle: Alpine Snow (0-22s) -> Mountain Fog (22-42s) -> Crisp Clear (42-60s)
        const cycleT = elapsed % 60;
        if (cycleT < 22) {
          snowWeight = 0.85;
          fogWeight = 0.25;
        } else if (cycleT < 42) {
          snowWeight = 0.15;
          fogWeight = 0.92;
        } else {
          snowWeight = 0.0;
          fogWeight = 0.0;
        }
      }

      const targetSnowOpacity = snowWeight * 0.82;
      const targetFogDensity = 0.0019 + snowWeight * 0.0022 + fogWeight * 0.0074;
      const targetSunIntensity = 1.9 - snowWeight * 0.35 - fogWeight * 0.62;

      const dampRate = 1.6;
      currentSnowOpacity = THREE.MathUtils.damp(currentSnowOpacity, targetSnowOpacity, dampRate, dt);
      currentFogDensity = THREE.MathUtils.damp(currentFogDensity, targetFogDensity, dampRate, dt);
      currentSunIntensity = THREE.MathUtils.damp(currentSunIntensity, targetSunIntensity, dampRate, dt);

      // Blend sky & horizon colors smoothly for atmospheric weather mood
      _targetTopColor.copy(baseTopColor);
      _targetHorizonColor.copy(baseHorizonColor);
      if (snowWeight > 0.01) {
        _targetTopColor.lerp(_snowTopColor, snowWeight * 0.55);
        _targetHorizonColor.lerp(_snowHorizonColor, snowWeight * 0.6);
      }
      if (fogWeight > 0.01) {
        _targetTopColor.lerp(_fogTopColor, fogWeight * 0.72);
        _targetHorizonColor.lerp(_fogHorizonColor, fogWeight * 0.8);
      }

      const colorAlpha = 1 - Math.exp(-dampRate * dt);
      skyUniforms.topColor.value.lerp(_targetTopColor, colorAlpha);
      skyUniforms.horizonColor.value.lerp(_targetHorizonColor, colorAlpha);
      skyUniforms.bottomColor.value.copy(skyUniforms.horizonColor.value).multiplyScalar(0.88);

      sunLight.intensity = currentSunIntensity;
      if (sceneFog) {
        sceneFog.density = currentFogDensity;
        sceneFog.color.copy(skyUniforms.horizonColor.value);
      }

      // Animate 3D snow particles in a wrap-around volume centered on focusPos
      if (currentSnowOpacity > 0.015) {
        snowPoints.visible = true;
        snowMat.opacity = currentSnowOpacity;
        const centerY = focusPos.y + 12;

        if (!snowInitialized) {
          snowInitialized = true;
          for (let i = 0; i < SNOW_COUNT; i++) {
            snowPositions[i * 3] = focusPos.x + (Math.random() - 0.5) * SNOW_SPAN_XZ;
            snowPositions[i * 3 + 1] = centerY + (Math.random() - 0.5) * SNOW_SPAN_Y;
            snowPositions[i * 3 + 2] = focusPos.z + (Math.random() - 0.5) * SNOW_SPAN_XZ;
          }
        } else {
          for (let i = 0; i < SNOW_COUNT; i++) {
            const idx = i * 3;
            const speedSeed = snowSeeds[i * 2];
            const phaseSeed = snowSeeds[i * 2 + 1];

            const fall = (3.4 + speedSeed * 2.8) * dt;
            const driftX = (1.8 + Math.sin(elapsed * 0.8 + phaseSeed) * 1.1) * dt;
            const driftZ = Math.cos(elapsed * 0.65 + phaseSeed) * 0.8 * dt;

            snowPositions[idx] = wrapCoord(snowPositions[idx] + driftX, focusPos.x, SNOW_SPAN_XZ);
            snowPositions[idx + 1] = wrapCoord(snowPositions[idx + 1] - fall, centerY, SNOW_SPAN_Y);
            snowPositions[idx + 2] = wrapCoord(snowPositions[idx + 2] + driftZ, focusPos.z, SNOW_SPAN_XZ);
          }
        }
        snowPosAttr.needsUpdate = true;
      } else {
        snowPoints.visible = false;
      }
    },
    dispose: () => {
      snowTex.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
