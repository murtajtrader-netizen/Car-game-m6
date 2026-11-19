import * as THREE from 'three';

export interface AnimatedEnvironment {
  group: THREE.Group;
  update: (dt: number, elapsed: number, focusPos: THREE.Vector3) => void;
  setSkyColors: (topHex: string, horizonHex: string) => void;
  dispose: () => void;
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

  return {
    group,
    setSkyColors: (topHex: string, horizonHex: string) => {
      skyUniforms.topColor.value.set(topHex);
      skyUniforms.horizonColor.value.set(horizonHex);
      skyUniforms.bottomColor.value.set(horizonHex).multiplyScalar(0.86);
    },
    update: (dt: number, elapsed: number, focusPos: THREE.Vector3) => {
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
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
