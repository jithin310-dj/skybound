import * as THREE from 'three';
import {
  createCourtyardTexture,
  createFlameTexture,
  createGlowSpriteTexture,
  createRangoliTexture,
} from './textures.ts';

export interface FestivalVillageSystem {
  group: THREE.Group;
  update: (
    elapsed: number,
    dt: number,
    sunsetProgress: number,
    windAngle: number,
    windStrength: number
  ) => void;
  createRooftopFestivalProps: (
    w: number,
    d: number,
    seed: number,
    parentY: number
  ) => THREE.Group;
  dispose: () => void;
}

interface AnimatedFlame {
  sprite: THREE.Sprite;
  baseX: number;
  baseY: number;
  baseZ: number;
  baseW: number;
  baseH: number;
  phase: number;
  speed: number;
}

interface AnimatedSteam {
  sprite: THREE.Sprite;
  originX: number;
  originY: number;
  originZ: number;
  phase: number;
  riseHeight: number;
  speed: number;
  baseSize: number;
}

interface AnimatedCow {
  headGroup: THREE.Group;
  tailPivot: THREE.Group;
  phase: number;
}

interface AnimatedVillager {
  mesh: THREE.Group;
  baseY: number;
  phase: number;
  swayAmp: number;
}

/**
 * Builds the central Makar Sankranti / Pongal / Bhogi festival courtyard right below the players:
 * - Giant Rangoli / Kolam mandala plaza
 * - Blazing Bhogi / Lohri bonfire with flickering flames, ember sparks & warm point light
 * - Boiling Pongal earthen pots with overflowing rice foam, hearth flames, steam & sugarcane bundles
 * - Decorated Mattu Pongal cows/bulls with painted horns, saddle blankets & marigold garlands
 * - Festive peacocks, banana plantain trees, marigold entrance arches & celebrating villagers
 */
export function buildFestivalVillage(anisotropy: number): FestivalVillageSystem {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  const rangoliTex = track(createRangoliTexture(anisotropy));
  const courtyardTex = track(createCourtyardTexture(anisotropy));
  const flameTex = track(createFlameTexture());
  const glowTex = track(createGlowSpriteTexture());

  // Shared materials
  const stoneMat = track(new THREE.MeshStandardMaterial({ color: 0x6b5c58, roughness: 0.92 }));
  const curbMat = track(new THREE.MeshStandardMaterial({ color: 0xe6c7a8, roughness: 0.85 }));
  const woodMat = track(new THREE.MeshStandardMaterial({ color: 0x3b2316, roughness: 0.95 }));
  const clayMat = track(new THREE.MeshStandardMaterial({ color: 0xc25432, roughness: 0.72 }));
  const brassMat = track(
    new THREE.MeshStandardMaterial({ color: 0xdca53f, roughness: 0.32, metalness: 0.78 })
  );
  const foamMat = track(
    new THREE.MeshStandardMaterial({ color: 0xfffdf5, roughness: 0.65, emissive: 0x2b1e08 })
  );
  const caneMat = track(new THREE.MeshStandardMaterial({ color: 0x4d8b31, roughness: 0.62 }));
  const caneBandMat = track(new THREE.MeshStandardMaterial({ color: 0x84cc16, roughness: 0.58 }));
  const leafMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2e7d32,
      roughness: 0.68,
      side: THREE.DoubleSide,
    })
  );
  const marigoldMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.72, emissive: 0x3a1400 })
  );
  const yellowMarigoldMat = track(
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.7, emissive: 0x2e2100 })
  );
  const ribbonMat = track(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.6 }));
  const whiteMat = track(new THREE.MeshStandardMaterial({ color: 0xf6efe4, roughness: 0.82 }));
  const brownCowMat = track(new THREE.MeshStandardMaterial({ color: 0x8d4c2d, roughness: 0.82 }));
  const darkCowMat = track(new THREE.MeshStandardMaterial({ color: 0x3e2d29, roughness: 0.84 }));
  const goldHornMat = track(
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.36, metalness: 0.55 })
  );
  const redHornMat = track(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.48 }));
  const tealMat = track(new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.52 }));
  const royalBlueMat = track(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.55 }));
  const skinMat = track(new THREE.MeshStandardMaterial({ color: 0x9c6644, roughness: 0.85 }));

  // Shared geometries
  const boxGeo = track(new THREE.BoxGeometry(1, 1, 1));
  const cylGeo = track(new THREE.CylinderGeometry(0.5, 0.5, 1, 10));
  const sphereGeo = track(new THREE.SphereGeometry(0.5, 12, 10));
  const coneGeo = track(new THREE.ConeGeometry(0.5, 1, 10));
  const torusGeo = track(new THREE.TorusGeometry(0.5, 0.14, 8, 16));

  const animatedFlames: AnimatedFlame[] = [];
  const animatedSteams: AnimatedSteam[] = [];
  const animatedCows: AnimatedCow[] = [];
  const animatedVillagers: AnimatedVillager[] = [];
  const animatedFoliage: Array<{ obj: THREE.Object3D; phase: number; amp: number }> = [];

  // 1. CENTRAL PAVED COURTYARD & GIANT RANGOLI / KOLAM MANDALA
  const plazaGeo = track(new THREE.CircleGeometry(21.5, 40));
  plazaGeo.rotateX(-Math.PI / 2);
  const plazaMat = track(
    new THREE.MeshStandardMaterial({
      map: courtyardTex,
      roughness: 0.9,
    })
  );
  const plaza = new THREE.Mesh(plazaGeo, plazaMat);
  plaza.position.y = 0.02;
  plaza.receiveShadow = true;
  group.add(plaza);

  const curbGeo = track(new THREE.TorusGeometry(21.2, 0.45, 8, 48));
  curbGeo.rotateX(Math.PI / 2);
  const curb = new THREE.Mesh(curbGeo, curbMat);
  curb.position.y = 0.25;
  group.add(curb);

  // Giant circular Rangoli right under the bonfire
  const rangoliGeo = track(new THREE.PlaneGeometry(18.5, 18.5));
  rangoliGeo.rotateX(-Math.PI / 2);
  const rangoliMat = track(
    new THREE.MeshStandardMaterial({
      map: rangoliTex,
      transparent: true,
      roughness: 0.85,
      depthWrite: false,
    })
  );
  const rangoliMesh = new THREE.Mesh(rangoliGeo, rangoliMat);
  rangoliMesh.position.y = 0.07;
  group.add(rangoliMesh);

  // Warm glowing diya ring circling the courtyard curb
  const diyaPositions: number[] = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    diyaPositions.push(Math.cos(a) * 20.6, 0.65, Math.sin(a) * 20.6);
  }
  const diyaGeo = track(new THREE.BufferGeometry());
  diyaGeo.setAttribute('position', new THREE.Float32BufferAttribute(diyaPositions, 3));
  const diyaPointsMat = track(
    new THREE.PointsMaterial({
      map: glowTex,
      color: 0xffc857,
      size: 2.2,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  group.add(new THREE.Points(diyaGeo, diyaPointsMat));

  // 2. BLAZING BHOGI / LOHRI BONFIRE AT (0, 0, 0)
  const fireGroup = new THREE.Group();
  group.add(fireGroup);

  // Stone border circle
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const st = new THREE.Mesh(sphereGeo, stoneMat);
    st.scale.set(1.05, 0.65, 0.85);
    st.position.set(Math.cos(a) * 2.55, 0.25, Math.sin(a) * 2.55);
    st.rotation.y = -a;
    fireGroup.add(st);
  }

  // Glowing hot ember bed
  const emberBedGeo = track(new THREE.CircleGeometry(2.3, 18));
  emberBedGeo.rotateX(-Math.PI / 2);
  const emberBedMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xff5a1f,
    })
  );
  const emberBed = new THREE.Mesh(emberBedGeo, emberBedMat);
  emberBed.position.y = 0.14;
  fireGroup.add(emberBed);

  // Stacked wooden bonfire logs (teepee)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + (i % 2) * 0.18;
    const log = new THREE.Mesh(cylGeo, woodMat);
    log.scale.set(0.42, 3.8, 0.42);
    log.position.set(Math.cos(a) * 1.15, 1.35, Math.sin(a) * 1.15);
    log.rotation.order = 'YXZ';
    log.rotation.y = -a + Math.PI / 2;
    log.rotation.x = 0.46;
    fireGroup.add(log);
  }

  // Pulsing bright inner core cone
  const coreFlameMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const coreFlame = new THREE.Mesh(coneGeo, coreFlameMat);
  coreFlame.scale.set(2.4, 4.4, 2.4);
  coreFlame.position.y = 2.4;
  fireGroup.add(coreFlame);

  // Multi-layered flickering flame sprites for volumetric warmth
  const flameSpriteMat = track(
    new THREE.SpriteMaterial({
      map: flameTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  for (let i = 0; i < 9; i++) {
    const sp = new THREE.Sprite(flameSpriteMat);
    const ring = i === 0 ? 0 : 0.45 + (i % 3) * 0.42;
    const a = (i / 8) * Math.PI * 2;
    const bx = Math.cos(a) * ring;
    const bz = Math.sin(a) * ring;
    const bw = i === 0 ? 4.8 : 2.9 + (i % 3) * 0.7;
    const bh = i === 0 ? 7.6 : 4.8 + (i % 2) * 1.6;
    const by = bh * 0.42 + 0.5;
    sp.position.set(bx, by, bz);
    sp.scale.set(bw, bh, 1);
    fireGroup.add(sp);
    animatedFlames.push({
      sprite: sp,
      baseX: bx,
      baseY: by,
      baseZ: bz,
      baseW: bw,
      baseH: bh,
      phase: i * 1.37,
      speed: 5.5 + (i % 4) * 1.4,
    });
  }

  // Real warm bonfire PointLight illuminating courtyard, Pongal pots, animals & lower walls
  const fireLight = new THREE.PointLight(0xff9436, 18, 48, 1.35);
  fireLight.position.set(0, 4.8, 0);
  group.add(fireLight);

  // Rising bonfire embers / sparks
  const EMBER_COUNT = 54;
  const emberPos = new Float32Array(EMBER_COUNT * 3);
  const emberSeeds = new Float32Array(EMBER_COUNT);
  for (let i = 0; i < EMBER_COUNT; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * 2.4;
    emberPos[i * 3] = Math.cos(a) * r;
    emberPos[i * 3 + 1] = 1.5 + Math.random() * 14;
    emberPos[i * 3 + 2] = Math.sin(a) * r;
    emberSeeds[i] = 0.6 + Math.random() * 1.2;
  }
  const emberGeo = track(new THREE.BufferGeometry());
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  const emberMat = track(
    new THREE.PointsMaterial({
      map: glowTex,
      color: 0xffb347,
      size: 1.05,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const embers = new THREE.Points(emberGeo, emberMat);
  group.add(embers);

  // Soft warm steam/smoke material shared by bonfire & Pongal pots
  const steamMat = track(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffe8d6,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    })
  );
  for (let i = 0; i < 4; i++) {
    const sp = new THREE.Sprite(steamMat);
    sp.scale.set(4.5, 4.5, 1);
    group.add(sp);
    animatedSteams.push({
      sprite: sp,
      originX: (i - 1.5) * 0.6,
      originY: 6.2,
      originZ: (i % 2 === 0 ? 1 : -1) * 0.5,
      phase: i * 0.78,
      riseHeight: 10.5,
      speed: 0.22,
      baseSize: 5.5,
    });
  }

  // 3. PONGAL COOKING STATIONS (boiling earthen/brass pots + overflowing sweet rice + sugarcane teepees)
  const buildSugarcaneBundle = (x: number, z: number, scale = 1): THREE.Group => {
    const bundle = new THREE.Group();
    bundle.position.set(x, 0, z);
    bundle.scale.setScalar(scale);

    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const stalk = new THREE.Mesh(cylGeo, i % 2 === 0 ? caneMat : caneBandMat);
      stalk.scale.set(0.22, 5.2, 0.22);
      stalk.position.set(Math.cos(a) * 0.55, 2.45, Math.sin(a) * 0.55);
      stalk.rotation.z = Math.cos(a) * 0.19;
      stalk.rotation.x = -Math.sin(a) * 0.19;
      bundle.add(stalk);

      // Sweeping sugarcane leaves at top
      const leaf = new THREE.Mesh(coneGeo, leafMat);
      leaf.scale.set(0.45, 2.0, 0.14);
      leaf.position.set(Math.cos(a) * 0.18, 5.3, Math.sin(a) * 0.18);
      leaf.rotation.z = Math.cos(a) * 0.55;
      leaf.rotation.x = -Math.sin(a) * 0.55;
      bundle.add(leaf);
    }
    // Red festive ribbon binding waist
    const band = new THREE.Mesh(torusGeo, ribbonMat);
    band.rotation.x = Math.PI / 2;
    band.scale.set(0.58, 0.58, 0.8);
    band.position.y = 3.2;
    bundle.add(band);
    animatedFoliage.push({ obj: bundle, phase: x * 0.4 + z * 0.3, amp: 0.045 });
    return bundle;
  };

  const buildPongalPot = (scale = 1, isBrass = false): THREE.Group => {
    const pot = new THREE.Group();
    pot.scale.setScalar(scale);

    // 3-brick earthen hearth stove (chulha)
    for (let b = 0; b < 3; b++) {
      const a = (b / 3) * Math.PI * 2;
      const brick = new THREE.Mesh(boxGeo, stoneMat);
      brick.scale.set(0.55, 0.52, 0.42);
      brick.position.set(Math.cos(a) * 0.72, 0.26, Math.sin(a) * 0.72);
      brick.rotation.y = -a;
      pot.add(brick);
    }

    // Hearth ember glow underneath
    const hearthGlow = new THREE.Sprite(flameSpriteMat);
    hearthGlow.position.set(0, 0.45, 0);
    hearthGlow.scale.set(1.5, 1.3, 1);
    pot.add(hearthGlow);
    animatedFlames.push({
      sprite: hearthGlow,
      baseX: 0,
      baseY: 0.45,
      baseZ: 0,
      baseW: 1.5,
      baseH: 1.3,
      phase: Math.random() * 6,
      speed: 7.2,
    });

    // Rounded clay/brass matka belly
    const body = new THREE.Mesh(sphereGeo, isBrass ? brassMat : clayMat);
    body.scale.set(1.85, 1.55, 1.85);
    body.position.y = 1.2;
    body.castShadow = true;
    pot.add(body);

    // Festive marigold garland collar around pot neck
    const garland = new THREE.Mesh(torusGeo, marigoldMat);
    garland.rotation.x = Math.PI / 2;
    garland.scale.set(1.22, 1.22, 1.1);
    garland.position.y = 1.72;
    pot.add(garland);

    // Flared rim lip
    const rim = new THREE.Mesh(torusGeo, isBrass ? brassMat : clayMat);
    rim.rotation.x = Math.PI / 2;
    rim.scale.set(1.05, 1.05, 0.85);
    rim.position.y = 1.98;
    pot.add(rim);

    // Overflowing white sweet Pongal rice foam spilling across the rim!
    const foamTop = new THREE.Mesh(sphereGeo, foamMat);
    foamTop.scale.set(1.18, 0.52, 1.18);
    foamTop.position.y = 2.02;
    pot.add(foamTop);

    for (let f = 0; f < 5; f++) {
      const fa = (f / 5) * Math.PI * 2;
      const drip = new THREE.Mesh(sphereGeo, foamMat);
      drip.scale.set(0.36, 0.52, 0.36);
      drip.position.set(Math.cos(fa) * 0.68, 1.8 - (f % 2) * 0.22, Math.sin(fa) * 0.68);
      pot.add(drip);
    }

    return pot;
  };

  const pongalSpots = [
    { x: 0, z: -9.8, brass: true },
    { x: 8.8, z: 5.4, brass: false },
    { x: -8.8, z: 5.4, brass: false },
  ];
  pongalSpots.forEach((ps, idx) => {
    const station = new THREE.Group();
    station.position.set(ps.x, 0, ps.z);

    // Small circular white rice-flour kolam base under hearth
    const subCol = new THREE.Mesh(
      track(new THREE.CircleGeometry(2.8, 16)).rotateX(-Math.PI / 2),
      whiteMat
    );
    subCol.position.y = 0.09;
    station.add(subCol);

    const pot = buildPongalPot(1.18, ps.brass);
    station.add(pot);

    // Twin flanking sugarcane bundles (*karumbu*)
    station.add(buildSugarcaneBundle(-2.1, -0.7, 0.95));
    station.add(buildSugarcaneBundle(2.1, -0.7, 0.95));
    group.add(station);

    // Rising boiling sweet-rice steam plumes
    for (let st = 0; st < 2; st++) {
      const sp = new THREE.Sprite(steamMat);
      sp.scale.set(2.2, 2.2, 1);
      group.add(sp);
      animatedSteams.push({
        sprite: sp,
        originX: ps.x,
        originY: 2.8,
        originZ: ps.z,
        phase: idx * 1.1 + st * 0.5,
        riseHeight: 4.5,
        speed: 0.36,
        baseSize: 2.4,
      });
    }
  });

  // 4. DECORATED MATTU PONGAL COWS & BULLS (visible chunky silhouettes with painted horns & blankets!)
  const blanketColors = [0xdb2777, 0xf97316, 0x0d9488, 0x4338ca];
  const buildDecoratedCow = (
    x: number,
    z: number,
    rotY: number,
    idx: number
  ): THREE.Group => {
    const cow = new THREE.Group();
    cow.position.set(x, 0, z);
    cow.rotation.y = rotY;
    cow.scale.setScalar(1.42); // slightly heroic scale so players spot them effortlessly from the sky

    const coatMat = idx % 3 === 0 ? whiteMat : idx % 3 === 1 ? brownCowMat : darkCowMat;
    const blanketMat = track(
      new THREE.MeshStandardMaterial({
        color: blanketColors[idx % blanketColors.length],
        roughness: 0.72,
      })
    );

    // Torso
    const body = new THREE.Mesh(boxGeo, coatMat);
    body.scale.set(1.15, 1.05, 2.25);
    body.position.set(0, 1.38, 0);
    body.castShadow = true;
    cow.add(body);

    // Classic Indian Zebu hump
    const hump = new THREE.Mesh(sphereGeo, coatMat);
    hump.scale.set(0.75, 0.72, 0.78);
    hump.position.set(0, 1.98, 0.58);
    cow.add(hump);

    // Festive embroidered saddle blanket + gold trim border
    const blanket = new THREE.Mesh(boxGeo, blanketMat);
    blanket.scale.set(1.24, 0.76, 1.38);
    blanket.position.set(0, 1.56, -0.15);
    cow.add(blanket);

    const trim = new THREE.Mesh(boxGeo, yellowMarigoldMat);
    trim.scale.set(1.26, 0.14, 1.4);
    trim.position.set(0, 1.24, -0.15);
    cow.add(trim);

    // 4 Legs
    const legOffsets = [
      [-0.38, 0.78],
      [0.38, 0.78],
      [-0.38, -0.78],
      [0.38, -0.78],
    ];
    legOffsets.forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(cylGeo, coatMat);
      leg.scale.set(0.24, 1.0, 0.24);
      leg.position.set(lx, 0.5, lz);
      cow.add(leg);
    });

    // Articulated head group (gentle bobbing animation)
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.62, 1.15);
    cow.add(headGroup);

    const head = new THREE.Mesh(boxGeo, coatMat);
    head.scale.set(0.66, 0.64, 0.88);
    head.position.set(0, 0.1, 0.35);
    headGroup.add(head);

    const snout = new THREE.Mesh(boxGeo, coatMat);
    snout.scale.set(0.48, 0.42, 0.44);
    snout.position.set(0, -0.02, 0.86);
    headGroup.add(snout);

    // Painted curved horns (gold & red festive Pongal tradition!)
    [-1, 1].forEach((side) => {
      const horn = new THREE.Mesh(coneGeo, side < 0 ? goldHornMat : redHornMat);
      horn.scale.set(0.16, 0.88, 0.16);
      horn.position.set(side * 0.36, 0.58, 0.25);
      horn.rotation.z = -side * 0.48;
      horn.rotation.x = 0.22;
      headGroup.add(horn);

      // Tip brass bell/bead
      const tip = new THREE.Mesh(sphereGeo, goldHornMat);
      tip.scale.setScalar(0.16);
      tip.position.set(side * 0.54, 0.92, 0.33);
      headGroup.add(tip);

      // Ear
      const ear = new THREE.Mesh(boxGeo, coatMat);
      ear.scale.set(0.42, 0.14, 0.2);
      ear.position.set(side * 0.45, 0.2, 0.1);
      ear.rotation.z = -side * 0.3;
      headGroup.add(ear);
    });

    // Marigold neck garland
    const neckGarland = new THREE.Mesh(torusGeo, marigoldMat);
    neckGarland.scale.set(0.76, 0.84, 0.9);
    neckGarland.position.set(0, 1.38, 1.02);
    cow.add(neckGarland);

    // Animated tail
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 1.55, -1.12);
    const tail = new THREE.Mesh(cylGeo, coatMat);
    tail.scale.set(0.1, 0.88, 0.1);
    tail.position.set(0, -0.44, -0.05);
    tail.rotation.x = 0.2;
    tailPivot.add(tail);
    const tuft = new THREE.Mesh(sphereGeo, marigoldMat);
    tuft.scale.setScalar(0.2);
    tuft.position.set(0, -0.88, -0.14);
    tailPivot.add(tuft);
    cow.add(tailPivot);

    animatedCows.push({ headGroup, tailPivot, phase: idx * 1.9 });
    return cow;
  };

  group.add(buildDecoratedCow(-12.2, -7.8, Math.PI * 0.32, 0));
  group.add(buildDecoratedCow(12.2, -7.8, -Math.PI * 0.32, 1));
  group.add(buildDecoratedCow(-13.8, 10.6, Math.PI * 0.72, 2));
  group.add(buildDecoratedCow(13.8, 10.6, -Math.PI * 0.72, 3));

  // 5. FESTIVE PEACOCKS WITH FANNED PLUMES
  const buildPeacock = (x: number, z: number, rotY: number): THREE.Group => {
    const bird = new THREE.Group();
    bird.position.set(x, 0, z);
    bird.rotation.y = rotY;
    bird.scale.setScalar(1.35);

    const body = new THREE.Mesh(sphereGeo, royalBlueMat);
    body.scale.set(0.65, 0.56, 1.05);
    body.position.set(0, 0.65, 0);
    bird.add(body);

    const neck = new THREE.Mesh(cylGeo, royalBlueMat);
    neck.scale.set(0.22, 0.8, 0.22);
    neck.position.set(0, 1.12, 0.42);
    neck.rotation.x = 0.25;
    bird.add(neck);

    const head = new THREE.Mesh(sphereGeo, tealMat);
    head.scale.setScalar(0.28);
    head.position.set(0, 1.52, 0.56);
    bird.add(head);

    // Fanned jewel tail plume
    const plume = new THREE.Mesh(track(new THREE.CircleGeometry(1.15, 14, 0, Math.PI)), tealMat);
    plume.position.set(0, 1.0, -0.58);
    plume.rotation.x = -0.35;
    bird.add(plume);

    for (let e = -2; e <= 2; e++) {
      const a = Math.PI / 2 + e * 0.48;
      const eye = new THREE.Mesh(sphereGeo, goldHornMat);
      eye.scale.set(0.22, 0.22, 0.1);
      eye.position.set(Math.cos(a) * 0.78, 1.0 + Math.sin(a) * 0.72, -0.45);
      bird.add(eye);
    }
    return bird;
  };
  group.add(buildPeacock(5.8, -13.6, -0.4));
  group.add(buildPeacock(-5.8, -13.6, 0.4));

  // 6. FRESH BANANA PLANTAIN TREES AT PLAZA CORNERS
  const buildBananaTree = (x: number, z: number, scale = 1): THREE.Group => {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);
    tree.scale.setScalar(scale);

    const trunk = new THREE.Mesh(cylGeo, caneMat);
    trunk.scale.set(0.55, 4.2, 0.55);
    trunk.position.y = 2.1;
    tree.add(trunk);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const leaf = new THREE.Mesh(boxGeo, leafMat);
      leaf.scale.set(0.95, 0.08, 3.6);
      leaf.position.set(Math.cos(a) * 1.45, 4.25 + (i % 2) * 0.3, Math.sin(a) * 1.45);
      leaf.rotation.order = 'YXZ';
      leaf.rotation.y = -a + Math.PI / 2;
      leaf.rotation.x = 0.46;
      tree.add(leaf);
    }
    animatedFoliage.push({ obj: tree, phase: x * 0.27 + z * 0.22, amp: 0.055 });
    return tree;
  };
  [
    [-9.4, -12.4, 1.05],
    [9.4, -12.4, 1.15],
    [-16.2, -0.4, 0.98],
    [16.2, -0.4, 1.02],
    [-7.8, 16.2, 1.05],
    [7.8, 16.2, 1.0],
  ].forEach(([tx, tz, sc]) => group.add(buildBananaTree(tx, tz, sc)));

  // 7. MARIGOLD & MANGO-LEAF TORAN ENTRANCE ARCHES (4 cardinal approaches)
  const buildToranArch = (x: number, z: number, rotY: number) => {
    const arch = new THREE.Group();
    arch.position.set(x, 0, z);
    arch.rotation.y = rotY;

    [-4.2, 4.2].forEach((px) => {
      const post = new THREE.Mesh(cylGeo, brassMat);
      post.scale.set(0.32, 6.2, 0.32);
      post.position.set(px, 3.1, 0);
      arch.add(post);

      // Decorative banana/sugarcane lash on arch pillars
      const basePillar = new THREE.Mesh(cylGeo, caneMat);
      basePillar.scale.set(0.45, 2.2, 0.45);
      basePillar.position.set(px, 1.1, 0);
      arch.add(basePillar);
    });

    const crossbar = new THREE.Mesh(boxGeo, marigoldMat);
    crossbar.scale.set(8.8, 0.48, 0.42);
    crossbar.position.set(0, 6.0, 0);
    arch.add(crossbar);

    for (let i = -3; i <= 3; i++) {
      const drop = new THREE.Mesh(
        sphereGeo,
        Math.abs(i) % 2 === 0 ? yellowMarigoldMat : marigoldMat
      );
      drop.scale.set(0.46, 0.92, 0.46);
      drop.position.set(i * 1.15, 5.45, 0);
      arch.add(drop);
    }
    group.add(arch);
  };
  buildToranArch(0, 19.8, 0);
  buildToranArch(0, -19.8, 0);
  buildToranArch(19.8, 0, Math.PI / 2);
  buildToranArch(-19.8, 0, Math.PI / 2);

  // 8. CELEBRATING VILLAGERS GATHERED AROUND BONFIRE & PONGAL POTS
  const outfitColors = [0xf97316, 0xec4899, 0x0d9488, 0xeab308, 0x3b82f6, 0xdc2626, 0xa855f7];
  const outfitMats = outfitColors.map((c) =>
    track(new THREE.MeshStandardMaterial({ color: c, roughness: 0.78 }))
  );

  const buildVillager = (
    x: number,
    y: number,
    z: number,
    rotY: number,
    colorIdx: number,
    raisingArm: boolean
  ): THREE.Group => {
    const v = new THREE.Group();
    v.position.set(x, y, z);
    v.rotation.y = rotY;
    v.scale.setScalar(1.18);

    const oMat = outfitMats[colorIdx % outfitMats.length];

    const torso = new THREE.Mesh(coneGeo, oMat);
    torso.scale.set(0.75, 1.4, 0.65);
    torso.position.y = 0.72;
    v.add(torso);

    const head = new THREE.Mesh(sphereGeo, skinMat);
    head.scale.setScalar(0.44);
    head.position.y = 1.62;
    v.add(head);

    if (raisingArm) {
      const arm = new THREE.Mesh(cylGeo, oMat);
      arm.scale.set(0.14, 0.78, 0.14);
      arm.position.set(0.32, 1.48, 0.18);
      arm.rotation.z = -0.58;
      arm.rotation.x = 0.45;
      v.add(arm);
    }

    animatedVillagers.push({
      mesh: v,
      baseY: y,
      phase: colorIdx * 1.15 + x * 0.3,
      swayAmp: raisingArm ? 0.08 : 0.04,
    });
    return v;
  };

  // Ring of happy spectators around the Bhogi bonfire
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.12;
    const r = 5.4 + (i % 2) * 1.35;
    const vx = Math.cos(a) * r;
    const vz = Math.sin(a) * r;
    group.add(buildVillager(vx, 0, vz, Math.atan2(-vx, -vz), i, i % 3 === 0));
  }

  // Reusable rooftop festival detail pack for the 4 foreground anchor terraces
  const createRooftopFestivalProps = (
    w: number,
    d: number,
    seed: number,
    parentY: number
  ): THREE.Group => {
    const rg = new THREE.Group();
    rg.position.y = parentY;

    // Mini rooftop Rangoli mat right in the center
    const miniRangoli = new THREE.Mesh(
      track(new THREE.PlaneGeometry(Math.min(w, d) * 0.38, Math.min(w, d) * 0.38)).rotateX(
        -Math.PI / 2
      ),
      rangoliMat
    );
    miniRangoli.position.set(0, 0.05, 0);
    rg.add(miniRangoli);

    // Colorful rooftop canopy umbrella (*pandal*)
    const ux = (seed % 2 === 0 ? -1 : 1) * w * 0.24;
    const uz = (seed % 3 === 0 ? 1 : -1) * d * 0.22;
    const pole = new THREE.Mesh(cylGeo, brassMat);
    pole.scale.set(0.14, 3.0, 0.14);
    pole.position.set(ux, 1.5, uz);
    rg.add(pole);

    const canopy = new THREE.Mesh(
      coneGeo,
      outfitMats[(seed + 1) % outfitMats.length]
    );
    canopy.scale.set(4.2, 1.35, 4.2);
    canopy.position.set(ux, 3.2, uz);
    rg.add(canopy);

    // Small rooftop Pongal pot celebration
    const miniPot = buildPongalPot(0.72, seed % 2 === 0);
    miniPot.position.set(-ux * 0.5, 0, uz * 0.45);
    rg.add(miniPot);

    // 2 tiny villagers flying kites on this rooftop
    rg.add(buildVillager(-w * 0.18, 0, d * 0.18, seed, seed + 2, true));
    rg.add(buildVillager(w * 0.18, 0, -d * 0.12, seed + 1, seed + 4, true));

    // Parapet glowing diya lamps along the rooftop edges
    const roofDiyaPos: number[] = [];
    for (let i = -2; i <= 2; i++) {
      const fx = (i / 2.2) * (w * 0.45);
      roofDiyaPos.push(fx, 1.68, d * 0.49);
      roofDiyaPos.push(fx, 1.68, -d * 0.49);
    }
    const rDiyaGeo = track(new THREE.BufferGeometry());
    rDiyaGeo.setAttribute('position', new THREE.Float32BufferAttribute(roofDiyaPos, 3));
    rg.add(new THREE.Points(rDiyaGeo, diyaPointsMat));

    return rg;
  };

  const update = (
    elapsed: number,
    dt: number,
    sunsetProgress: number,
    windAngle: number,
    windStrength: number
  ) => {
    const wx = Math.cos(windAngle);
    const wz = Math.sin(windAngle);
    const gust = 1 + Math.sin(elapsed * 1.9) * 0.25 + Math.sin(elapsed * 4.3) * 0.1;
    const lean = Math.min(1.8, 0.35 * windStrength * gust);

    // Flicker bonfire flame tongues & core with realistic wind-lean
    const flicker = 0.88 + Math.sin(elapsed * 11.3) * 0.08 + Math.sin(elapsed * 19.7) * 0.05;
    fireLight.intensity = (16 + sunsetProgress * 12) * flicker;
    coreFlame.scale.set(2.3 * flicker, 4.5 * (0.9 + Math.sin(elapsed * 9.1) * 0.15), 2.3 * flicker);
    coreFlame.rotation.z = -wx * lean * 0.18;
    coreFlame.rotation.x = wz * lean * 0.18;

    for (let i = 0; i < animatedFlames.length; i++) {
      const f = animatedFlames[i];
      const wMod = 0.88 + Math.sin(elapsed * f.speed + f.phase) * 0.14;
      const hMod = 0.82 + Math.sin(elapsed * (f.speed * 1.18) + f.phase) * 0.24;
      f.sprite.scale.set(f.baseW * wMod, f.baseH * hMod, 1);
      f.sprite.position.x =
        f.baseX + wx * lean * 0.35 + Math.sin(elapsed * f.speed * 0.8 + f.phase) * 0.2;
      f.sprite.position.z =
        f.baseZ + wz * lean * 0.35 + Math.cos(elapsed * f.speed * 0.72 + f.phase) * 0.16;
      f.sprite.position.y = f.baseY * (0.92 + hMod * 0.08);
    }

    // Rising embers swirling & drifting downwind above the Bhogi fire
    const eAttr = emberGeo.attributes.position as THREE.BufferAttribute;
    const arr = eAttr.array as Float32Array;
    for (let i = 0; i < EMBER_COUNT; i++) {
      const i3 = i * 3;
      const sp = emberSeeds[i];
      arr[i3 + 1] += (2.4 + sp * 2.1) * dt;
      arr[i3] += (wx * windStrength * 1.45 * gust + Math.sin(elapsed * 2.5 + i) * 0.85) * dt;
      arr[i3 + 2] += (wz * windStrength * 1.45 * gust + Math.cos(elapsed * 2.1 + i) * 0.85) * dt;
      if (arr[i3 + 1] > 18 + sp * 5) {
        const a = (i * 2.399 + elapsed * 3.1) % (Math.PI * 2);
        const r = ((i * 19) % 18) * 0.1;
        arr[i3] = Math.cos(a) * r;
        arr[i3 + 1] = 1.4;
        arr[i3 + 2] = Math.sin(a) * r;
      }
    }
    eAttr.needsUpdate = true;

    // Animated rising steam wisps drifting downwind above Pongal pots & bonfire
    for (let i = 0; i < animatedSteams.length; i++) {
      const s = animatedSteams[i];
      const t = (elapsed * s.speed + s.phase) % 1;
      const drift = t * 2.8 * windStrength;
      s.sprite.position.set(
        s.originX + wx * drift + Math.sin(elapsed * 1.3 + s.phase) * (0.35 + t * 0.55),
        s.originY + t * s.riseHeight,
        s.originZ + wz * drift + Math.cos(elapsed * 1.1 + s.phase) * (0.25 + t * 0.45)
      );
      const sc = s.baseSize * (0.55 + t * 1.25);
      s.sprite.scale.set(sc, sc, 1);
    }

    // Gentle wind sway on banana plantain trees & sugarcane bundles
    for (let i = 0; i < animatedFoliage.length; i++) {
      const fol = animatedFoliage[i];
      const sway = (Math.sin(elapsed * 2.3 + fol.phase) * 0.65 + 0.35) * fol.amp * windStrength * gust;
      fol.obj.rotation.z = -wx * sway;
      fol.obj.rotation.x = wz * sway;
    }

    // Gentle Mattu Pongal cow head bobs & tail wags
    for (let i = 0; i < animatedCows.length; i++) {
      const c = animatedCows[i];
      c.headGroup.rotation.x = Math.sin(elapsed * 1.35 + c.phase) * 0.11 + Math.sin(elapsed * 0.5 + c.phase) * 0.05;
      c.headGroup.rotation.y = Math.sin(elapsed * 0.78 + c.phase) * 0.2;
      c.tailPivot.rotation.z = Math.sin(elapsed * 3.8 + c.phase) * 0.38;
    }

    // Festive villagers gentle swaying / celebrating bounce
    for (let i = 0; i < animatedVillagers.length; i++) {
      const v = animatedVillagers[i];
      v.mesh.position.y = v.baseY + Math.abs(Math.sin(elapsed * 2.6 + v.phase)) * 0.14;
      v.mesh.rotation.z = Math.sin(elapsed * 1.9 + v.phase) * v.swayAmp;
    }

    // Soft organic candle-flicker on courtyard & rooftop diyas
    diyaPointsMat.size = (2.0 + sunsetProgress * 1.25) * (0.94 + Math.sin(elapsed * 8.4) * 0.06);
  };

  const dispose = () => {
    for (const d of disposables) {
      d.dispose();
    }
  };

  return {
    group,
    update,
    createRooftopFestivalProps,
    dispose,
  };
}
