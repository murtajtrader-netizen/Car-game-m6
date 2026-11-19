import * as THREE from 'three';
import { VehicleId, VehicleSpec, VehicleUpgradeLevels } from './types';

export const VEHICLE_SPECS: VehicleSpec[] = [
  {
    id: 'monster_truck',
    name: 'Titan Crusher',
    category: 'Monster Truck',
    price: 0,
    defaultColor: '#D92D20',
    description: 'High-clearance off-road monster truck with oversized coil-over suspension and massive jump stability.',
    baseStats: {
      topSpeed: 37,
      acceleration: 25,
      handling: 2.35,
      nitroPower: 17,
      nitroCapacity: 3.4,
      wheelRadius: 0.78,
      chassisHeight: 0.88,
      wheelBase: 2.65,
      trackWidth: 2.22,
    },
  },
  {
    id: 'offroad_jeep',
    name: 'Alpine Ranger',
    category: 'Offroad Jeep',
    price: 350,
    defaultColor: '#15803D',
    description: 'Agile trail crawler with an open tubular roll-cage, nimble cornering, and tight air control.',
    baseStats: {
      topSpeed: 39,
      acceleration: 28,
      handling: 2.65,
      nitroPower: 18,
      nitroCapacity: 3.6,
      wheelRadius: 0.64,
      chassisHeight: 0.72,
      wheelBase: 2.45,
      trackWidth: 2.02,
    },
  },
  {
    id: 'racing_suv',
    name: 'Apex Trailhawk',
    category: 'Racing SUV',
    price: 650,
    defaultColor: '#1D6AE5',
    description: 'Rally-tuned mountain SUV with wide aerodynamic arches, balanced grip, and rapid boost recharge.',
    baseStats: {
      topSpeed: 42,
      acceleration: 30,
      handling: 2.55,
      nitroPower: 20,
      nitroCapacity: 4.0,
      wheelRadius: 0.62,
      chassisHeight: 0.68,
      wheelBase: 2.68,
      trackWidth: 2.1,
    },
  },
  {
    id: 'heavy_monster',
    name: 'Colossus Titan',
    category: 'Heavy Monster Truck',
    price: 1050,
    defaultColor: '#EA580C',
    description: 'Colossal mega-rig with twin vertical exhaust stacks, reinforced bull bar, and relentless momentum.',
    baseStats: {
      topSpeed: 44,
      acceleration: 29,
      handling: 2.25,
      nitroPower: 23,
      nitroCapacity: 4.5,
      wheelRadius: 0.88,
      chassisHeight: 0.98,
      wheelBase: 2.86,
      trackWidth: 2.42,
    },
  },
  {
    id: 'sports_offroad',
    name: 'Viper Dune GT',
    category: 'Sports Offroad Car',
    price: 1550,
    defaultColor: '#EAB308',
    description: 'Low-slung desert rally prototype with rear downforce wing, blistering top speed, and razor steering.',
    baseStats: {
      topSpeed: 47,
      acceleration: 33,
      handling: 2.8,
      nitroPower: 24,
      nitroCapacity: 4.6,
      wheelRadius: 0.6,
      chassisHeight: 0.62,
      wheelBase: 2.74,
      trackWidth: 2.18,
    },
  },
];

export function getVehicleSpec(id: VehicleId): VehicleSpec {
  return VEHICLE_SPECS.find((v) => v.id === id) || VEHICLE_SPECS[0];
}

export function getEffectiveVehicleStats(spec: VehicleSpec, upgrades: VehicleUpgradeLevels) {
  const b = spec.baseStats;
  return {
    topSpeed: b.topSpeed + (upgrades.speed - 1) * 2.4,
    acceleration: b.acceleration + (upgrades.engine - 1) * 2.5,
    handling: b.handling + (upgrades.wheels - 1) * 0.14,
    nitroPower: b.nitroPower + (upgrades.nitro - 1) * 2.2,
    nitroCapacity: b.nitroCapacity + (upgrades.nitro - 1) * 0.45,
    wheelRadius: b.wheelRadius,
    chassisHeight: b.chassisHeight,
    wheelBase: b.wheelBase,
    trackWidth: b.trackWidth,
  };
}

export interface WheelRig {
  anchor: THREE.Group;
  steerPivot: THREE.Group;
  spinGroup: THREE.Group;
  springMesh: THREE.Mesh;
  isFront: boolean;
  restLocalY: number;
}

export interface VehicleRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: WheelRig[];
  paintMaterials: THREE.MeshPhysicalMaterial[];
  brakeLightMaterial: THREE.MeshStandardMaterial;
  nitroFlames: THREE.Mesh[];
  contactShadow: THREE.Mesh;
  dispose: () => void;
}

export function buildVehicleRig(
  spec: VehicleSpec,
  paintHex: string,
  upgrades: VehicleUpgradeLevels,
  tireTreadTex: THREE.Texture,
  contactShadowTex: THREE.Texture
): VehicleRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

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

  // PBR Materials with clear roughness/metalness contrast
  const paintMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paintHex),
      metalness: 0.42,
      roughness: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.12,
    })
  );

  const darkTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b222c,
      roughness: 0.78,
      metalness: 0.15,
    })
  );

  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdbe4ee,
      roughness: 0.14,
      metalness: 0.92,
    })
  );

  const springMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.3,
      metalness: 0.75,
    })
  );

  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0f1d2e,
      roughness: 0.08,
      metalness: 0.15,
      clearcoat: 1.0,
    })
  );

  const headlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xfef08a,
      emissiveIntensity: 1.8,
      roughness: 0.15,
    })
  );

  const brakeLightMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      emissive: 0xef4444,
      emissiveIntensity: 0.45,
      roughness: 0.2,
    })
  );

  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22262c,
      map: tireTreadTex,
      roughness: 0.9,
      metalness: 0.05,
    })
  );

  const rimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: upgrades.wheels >= 4 ? 0xf59e0b : 0xcbd5e1,
      roughness: 0.22,
      metalness: 0.88,
    })
  );

  const flameMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    })
  );

  const b = spec.baseStats;
  const bodyY = b.chassisHeight;
  const bodyW = spec.id === 'heavy_monster' ? 2.15 : spec.id === 'offroad_jeep' ? 1.72 : 1.92;
  const bodyL = spec.id === 'heavy_monster' ? 4.35 : spec.id === 'offroad_jeep' ? 3.65 : 4.05;

  // 1. Heavy steel chassis frame + skid plate underneath
  const frameMesh = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(bodyW * 0.68, 0.26, bodyL * 0.88)),
    darkTrimMat
  );
  frameMesh.position.set(0, bodyY - 0.14, 0);
  frameMesh.castShadow = true;
  frameMesh.receiveShadow = true;
  bodyGroup.add(frameMesh);

  // Front & rear axles
  const axleGeo = trackGeo(new THREE.CylinderGeometry(0.1, 0.1, b.trackWidth * 0.92, 10));
  axleGeo.rotateZ(Math.PI / 2);
  const frontAxle = new THREE.Mesh(axleGeo, darkTrimMat);
  frontAxle.position.set(0, b.wheelRadius, -b.wheelBase * 0.5);
  bodyGroup.add(frontAxle);
  const rearAxle = new THREE.Mesh(axleGeo, darkTrimMat);
  rearAxle.position.set(0, b.wheelRadius, b.wheelBase * 0.5);
  bodyGroup.add(rearAxle);

  // 2. Main Sculpted Lower Body Shell
  const lowerH = spec.id === 'sports_offroad' ? 0.52 : 0.66;
  const lowerBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(bodyW, lowerH, bodyL)),
    paintMat
  );
  lowerBody.position.set(0, bodyY + lowerH * 0.5, 0);
  lowerBody.castShadow = true;
  lowerBody.receiveShadow = true;
  bodyGroup.add(lowerBody);

  // 3. Flared Wheel Fender Arches (distinct secondary silhouette)
  const fenderGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.26, 1.15));
  const halfBW = bodyW * 0.5 + 0.06;
  const wheelZ = b.wheelBase * 0.5;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const fender = new THREE.Mesh(fenderGeo, darkTrimMat);
      fender.position.set(sx * halfBW, bodyY + lowerH * 0.68, sz * wheelZ);
      fender.castShadow = true;
      bodyGroup.add(fender);
    }
  }

  // 4. Hood Scoop / Supercharger Intake
  const hoodScoop = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(bodyW * 0.42, 0.2, 0.95)),
    spec.id === 'heavy_monster' ? chromeMat : darkTrimMat
  );
  hoodScoop.position.set(0, bodyY + lowerH + 0.08, -bodyL * 0.26);
  hoodScoop.castShadow = true;
  bodyGroup.add(hoodScoop);

  // 5. Vehicle-Specific Upper Cabin / Roll-Cage / Rear Deck
  const cabTopY = bodyY + lowerH;
  if (spec.id === 'offroad_jeep') {
    // Open tubular roll-cage + upright windshield + rear spare wheel
    const windshield = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(bodyW * 0.86, 0.54, 0.1)),
      glassMat
    );
    windshield.position.set(0, cabTopY + 0.26, -0.45);
    windshield.rotation.x = 0.25;
    bodyGroup.add(windshield);

    const barGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 1.55, 8));
    barGeo.rotateX(Math.PI / 2);
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(barGeo, darkTrimMat);
      rail.position.set(sx * (bodyW * 0.4), cabTopY + 0.56, 0.35);
      bodyGroup.add(rail);

      const post = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.58, 8)),
        darkTrimMat
      );
      post.position.set(sx * (bodyW * 0.4), cabTopY + 0.29, 1.1);
      bodyGroup.add(post);
    }
    // Rear-mounted spare tire
    const spare = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.46, 0.46, 0.28, 16)),
      tireMat
    );
    spare.rotation.x = Math.PI / 2;
    spare.position.set(0, bodyY + 0.48, bodyL * 0.5 + 0.14);
    bodyGroup.add(spare);
  } else {
    // Enclosed aerodynamic / monster truck cabin
    const cabL = spec.id === 'racing_suv' ? bodyL * 0.56 : spec.id === 'sports_offroad' ? bodyL * 0.42 : bodyL * 0.44;
    const cabH = spec.id === 'sports_offroad' ? 0.5 : 0.66;
    const cabZ = spec.id === 'racing_suv' ? 0.28 : 0.15;

    const cab = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(bodyW * 0.84, cabH, cabL)),
      paintMat
    );
    cab.position.set(0, cabTopY + cabH * 0.5 - 0.04, cabZ);
    cab.castShadow = true;
    bodyGroup.add(cab);

    // Tinted wraparound windshield + side windows
    const frontGlass = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(bodyW * 0.78, cabH * 0.72, 0.08)),
      glassMat
    );
    frontGlass.position.set(0, cabTopY + cabH * 0.5, cabZ - cabL * 0.5 - 0.01);
    frontGlass.rotation.x = 0.18;
    bodyGroup.add(frontGlass);

    const sideGlass = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(bodyW * 0.86, cabH * 0.6, cabL * 0.78)),
      glassMat
    );
    sideGlass.position.set(0, cabTopY + cabH * 0.52, cabZ);
    bodyGroup.add(sideGlass);

    // Roof LED light bar
    const lightBarFrame = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(bodyW * 0.68, 0.1, 0.14)),
      darkTrimMat
    );
    lightBarFrame.position.set(0, cabTopY + cabH + 0.03, cabZ - cabL * 0.36);
    bodyGroup.add(lightBarFrame);

    const lightBarGlow = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(bodyW * 0.6, 0.06, 0.04)),
      headlightMat
    );
    lightBarGlow.position.set(0, cabTopY + cabH + 0.03, cabZ - cabL * 0.36 - 0.06);
    bodyGroup.add(lightBarGlow);

    // Sports Offroad Rear Wing Spoiler OR Monster Roll Bar
    if (spec.id === 'sports_offroad' || spec.id === 'racing_suv') {
      const wing = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(bodyW * 0.96, 0.08, 0.42)),
        darkTrimMat
      );
      wing.position.set(0, cabTopY + 0.48, bodyL * 0.42);
      wing.rotation.x = 0.14;
      wing.castShadow = true;
      bodyGroup.add(wing);

      for (const sx of [-0.55, 0.55]) {
        const strut = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.08, 0.46, 0.24)),
          darkTrimMat
        );
        strut.position.set(sx, cabTopY + 0.24, bodyL * 0.42);
        bodyGroup.add(strut);
      }
    } else {
      // Monster Truck chrome bed roll-bar + roof rally spotlights + twin cyan Nitro tanks in bed
      const rollGeo = trackGeo(new THREE.TorusGeometry(bodyW * 0.38, 0.06, 8, 16, Math.PI));
      const rollBar = new THREE.Mesh(rollGeo, chromeMat);
      rollBar.position.set(0, cabTopY + 0.02, cabZ + cabL * 0.5 + 0.14);
      bodyGroup.add(rollBar);

      // Twin pressurized Nitro canisters visible in rear pickup bed from chase cam
      const tankMat = trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0x06b6d4,
          metalness: 0.72,
          roughness: 0.2,
          clearcoat: 1.0,
        })
      );
      const tankGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.92, 12));
      tankGeo.rotateX(Math.PI / 2);
      for (const sx of [-0.32, 0.32]) {
        const tank = new THREE.Mesh(tankGeo, tankMat);
        tank.position.set(sx, cabTopY + 0.14, cabZ + cabL * 0.5 + 0.52);
        tank.castShadow = true;
        bodyGroup.add(tank);
      }

      // Twin racing accent stripes across hood & roof
      const stripeMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xf8fafc,
          roughness: 0.35,
          metalness: 0.1,
        })
      );
      for (const sx of [-0.22, 0.22]) {
        const roofStripe = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.14, 0.025, cabL * 0.92)),
          stripeMat
        );
        roofStripe.position.set(sx, cabTopY + cabH - 0.03, cabZ);
        bodyGroup.add(roofStripe);
      }
    }
  }

  // 6. Front & Rear Chrome Bumpers, Grille, Headlights & Taillights
  const bumper = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(bodyW * 0.94, 0.22, 0.24)),
    chromeMat
  );
  bumper.position.set(0, bodyY + 0.12, -bodyL * 0.5 - 0.08);
  bumper.castShadow = true;
  bodyGroup.add(bumper);

  const rearBumper = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(bodyW * 0.94, 0.22, 0.22)),
    chromeMat
  );
  rearBumper.position.set(0, bodyY + 0.14, bodyL * 0.5 + 0.08);
  rearBumper.castShadow = true;
  bodyGroup.add(rearBumper);

  const grille = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(bodyW * 0.54, 0.3, 0.08)),
    darkTrimMat
  );
  grille.position.set(0, bodyY + lowerH * 0.55, -bodyL * 0.5 - 0.01);
  bodyGroup.add(grille);

  for (const sx of [-1, 1]) {
    const headlight = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.32, 0.18, 0.08)),
      headlightMat
    );
    headlight.position.set(sx * (bodyW * 0.35), bodyY + lowerH * 0.6, -bodyL * 0.5 - 0.01);
    bodyGroup.add(headlight);

    const taillight = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.38, 0.2, 0.08)),
      brakeLightMaterial
    );
    taillight.position.set(sx * (bodyW * 0.35), bodyY + lowerH * 0.62, bodyL * 0.5 + 0.02);
    bodyGroup.add(taillight);
  }

  // 7. Twin Exhaust Pipes & Dynamic Nitro Flame Cones
  const nitroFlames: THREE.Mesh[] = [];
  const pipeGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.09, 0.5, 10));
  pipeGeo.rotateX(Math.PI / 2);
  const flameGeo = trackGeo(new THREE.ConeGeometry(0.2, 1.45, 10));
  flameGeo.rotateX(Math.PI / 2);

  for (const sx of [-0.46, 0.46]) {
    const pipe = new THREE.Mesh(pipeGeo, chromeMat);
    pipe.position.set(sx, bodyY + 0.14, bodyL * 0.5 + 0.16);
    bodyGroup.add(pipe);

    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(sx, bodyY + 0.14, bodyL * 0.5 + 0.96);
    flame.visible = false;
    bodyGroup.add(flame);
    nitroFlames.push(flame);
  }

  // Heavy monster vertical chrome smoke stacks
  if (spec.id === 'heavy_monster') {
    const stackGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 1.15, 10));
    for (const sx of [-bodyW * 0.46, bodyW * 0.46]) {
      const stack = new THREE.Mesh(stackGeo, chromeMat);
      stack.position.set(sx, cabTopY + 0.46, 0.98);
      stack.castShadow = true;
      bodyGroup.add(stack);
    }
  }

  // 8. Four Articulated Wheel & Coil-Over Suspension Assemblies with 3D Off-Road Lugs
  const wheelWidth = (spec.id === 'heavy_monster' ? 0.64 : spec.id === 'monster_truck' ? 0.56 : 0.44) * (1 + (upgrades.wheels - 1) * 0.04);
  const wheelR = b.wheelRadius;
  const tireGeo = trackGeo(new THREE.CylinderGeometry(wheelR, wheelR, wheelWidth, 22));
  tireGeo.rotateZ(Math.PI / 2);

  const lugGeo = trackGeo(new THREE.BoxGeometry(wheelWidth * 0.94, 0.08, 0.16));

  const rimGeo = trackGeo(new THREE.CylinderGeometry(wheelR * 0.54, wheelR * 0.54, wheelWidth + 0.03, 12));
  rimGeo.rotateZ(Math.PI / 2);

  const hubGeo = trackGeo(new THREE.CylinderGeometry(wheelR * 0.18, wheelR * 0.18, wheelWidth + 0.08, 10));
  hubGeo.rotateZ(Math.PI / 2);

  const spokeGeo = trackGeo(new THREE.BoxGeometry(wheelWidth + 0.05, wheelR * 0.92, 0.09));
  const springGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.72, 10));

  const wheels: WheelRig[] = [];
  const halfTrack = b.trackWidth * 0.5;
  const halfBase = b.wheelBase * 0.5;
  const wheelPositions: Array<{ x: number; z: number; isFront: boolean }> = [
    { x: -halfTrack, z: -halfBase, isFront: true },
    { x: halfTrack, z: -halfBase, isFront: true },
    { x: -halfTrack, z: halfBase, isFront: false },
    { x: halfTrack, z: halfBase, isFront: false },
  ];

  for (const wp of wheelPositions) {
    const anchor = new THREE.Group();
    anchor.position.set(wp.x, wheelR, wp.z);
    root.add(anchor);

    const steerPivot = new THREE.Group();
    anchor.add(steerPivot);

    const spinGroup = new THREE.Group();
    steerPivot.add(spinGroup);

    const tireMesh = new THREE.Mesh(tireGeo, tireMat);
    tireMesh.castShadow = true;
    tireMesh.receiveShadow = true;
    spinGroup.add(tireMesh);

    // 10 radial off-road mud lugs around circumference so wheel spin is unmistakably visible
    const lugCount = 10;
    for (let l = 0; l < lugCount; l++) {
      const a = (l / lugCount) * Math.PI * 2;
      const lug = new THREE.Mesh(lugGeo, darkTrimMat);
      lug.position.set(0, Math.cos(a) * wheelR, Math.sin(a) * wheelR);
      lug.rotation.x = a;
      spinGroup.add(lug);
    }

    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    spinGroup.add(rimMesh);

    const hubMesh = new THREE.Mesh(hubGeo, chromeMat);
    spinGroup.add(hubMesh);

    // Cross spokes so wheel rotation is unmistakably readable
    const spoke1 = new THREE.Mesh(spokeGeo, darkTrimMat);
    const spoke2 = new THREE.Mesh(spokeGeo, darkTrimMat);
    spoke2.rotation.x = Math.PI / 2;
    spinGroup.add(spoke1, spoke2);

    // Visible coil-over spring strut connecting wheel hub up toward chassis
    const springMesh = new THREE.Mesh(springGeo, springMat);
    springMesh.position.set(wp.x * 0.76, bodyY - 0.16, wp.z);
    root.add(springMesh);

    wheels.push({
      anchor,
      steerPivot,
      spinGroup,
      springMesh,
      isFront: wp.isFront,
      restLocalY: wheelR,
    });
  }

  // 9. Grounded Soft Contact Shadow Plane directly under truck
  const shadowGeo = trackGeo(new THREE.PlaneGeometry(b.trackWidth * 1.45, bodyL * 1.25));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.5,
    })
  );
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.set(0, 0.04, 0);
  root.add(contactShadow);

  return {
    root,
    bodyGroup,
    wheels,
    paintMaterials: [paintMat],
    brakeLightMaterial,
    nitroFlames,
    contactShadow,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
