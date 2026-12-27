import * as THREE from 'three';
import { createFlameTexture, createGlowSpriteTexture } from './textures.ts';

export interface RooftopFootprint {
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
}

export interface SkylineAtmosphereSystem {
  group: THREE.Group;
  update: (
    elapsed: number,
    dt: number,
    sunsetProgress: number,
    windAngle: number,
    windStrength: number
  ) => void;
  dispose: () => void;
}

interface RooftopFlame {
  sprite: THREE.Sprite;
  baseX: number;
  baseY: number;
  baseZ: number;
  baseW: number;
  baseH: number;
  phase: number;
  speed: number;
}

interface RooftopCore {
  mesh: THREE.Mesh;
  halo: THREE.Sprite;
  light?: THREE.PointLight;
  baseScale: number;
  baseIntensity: number;
  phase: number;
}

interface StreetWalker {
  baseX: number;
  baseZ: number;
  dirX: number;
  dirZ: number;
  range: number;
  speed: number;
  phase: number;
  rotY: number;
  scale: number;
  isStroller: boolean;
}

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();
const _color = new THREE.Color();

/**
 * Adds animated Lohri/Makar Sankranti rooftop bonfires with glowing ember particles
 * and flickering orange lights across the 3D skyline, plus colorful street-level market
 * stalls with hanging lanterns and instanced low-poly festival goers below the rooftops.
 */
export function buildSkylineAtmosphere(
  _anisotropy: number,
  coreRooftops: RooftopFootprint[]
): SkylineAtmosphereSystem {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  const flameTex = track(createFlameTexture());
  const glowTex = track(createGlowSpriteTexture());

  // Seeded PRNG for deterministic layout
  let seed = 8831;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Shared geometries & materials
  const boxGeo = track(new THREE.BoxGeometry(1, 1, 1));
  const cylGeo = track(new THREE.CylinderGeometry(0.5, 0.5, 1, 8));
  const coneGeo = track(new THREE.ConeGeometry(0.5, 1, 8));
  const sphereGeo = track(new THREE.SphereGeometry(0.5, 8, 6));

  const stoneMat = track(new THREE.MeshStandardMaterial({ color: 0x5c504d, roughness: 0.92 }));
  const logMat = track(new THREE.MeshStandardMaterial({ color: 0x3b2114, roughness: 0.96 }));
  const woodMat = track(new THREE.MeshStandardMaterial({ color: 0x6b3e26, roughness: 0.88 }));
  const emberBedMat = track(new THREE.MeshBasicMaterial({ color: 0xff5a1a }));
  const coreFlameMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffdd57,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const flameSpriteMat = track(
    new THREE.SpriteMaterial({
      map: flameTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const fireHaloMat = track(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xff8c2b,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  // Helper: check if (x, z) is clear of all core building footprints
  const isClearOfBuildings = (x: number, z: number, margin: number): boolean => {
    for (let i = 0; i < coreRooftops.length; i++) {
      const b = coreRooftops[i];
      if (
        Math.abs(x - b.x) < b.w * 0.5 + margin &&
        Math.abs(z - b.z) < b.d * 0.5 + margin
      ) {
        return false;
      }
    }
    return true;
  };

  // ============================================================================
  // 1. ROOFTOP LOHRI / SANKRANTI BONFIRES WITH EMBERS & FLICKERING ORANGE LIGHTS
  // ============================================================================
  const rooftopFlames: RooftopFlame[] = [];
  const rooftopCores: RooftopCore[] = [];
  const fireOrigins: THREE.Vector3[] = [];

  // Select all 4 foreground anchor rooftops + every other mid-ring skyline rooftop (17 total!)
  const selectedFireRoofs: Array<{ roof: RooftopFootprint; isAnchor: boolean; index: number }> = [];
  coreRooftops.forEach((roof, idx) => {
    if (idx < 4) {
      selectedFireRoofs.push({ roof, isAnchor: true, index: idx });
    } else if (idx % 2 === 0) {
      selectedFireRoofs.push({ roof, isAnchor: false, index: idx });
    }
  });

  selectedFireRoofs.forEach(({ roof, isAnchor, index }, fireIdx) => {
    // Keep anchor rooftop fire pits tucked cleanly in an open corner clear of umbrella & center spool
    const ox = isAnchor ? (roof.x < 0 ? 1 : -1) * (roof.w * 0.28) : (rand() - 0.5) * roof.w * 0.24;
    const oz = isAnchor ? (roof.z < 0 ? 1 : -1) * (roof.d * 0.26) : (rand() - 0.5) * roof.d * 0.24;
    const fx = roof.x + ox;
    const fy = roof.y + 0.02;
    const fz = roof.z + oz;
    const pitScale = isAnchor ? 0.92 : 1.05 + (fireIdx % 3) * 0.16;

    const pit = new THREE.Group();
    pit.position.set(fx, fy, fz);
    group.add(pit);
    fireOrigins.push(new THREE.Vector3(fx, fy + 1.1 * pitScale, fz));

    // Stone fire ring
    for (let s = 0; s < 8; s++) {
      const a = (s / 8) * Math.PI * 2;
      const stone = new THREE.Mesh(sphereGeo, stoneMat);
      stone.scale.set(0.62 * pitScale, 0.42 * pitScale, 0.5 * pitScale);
      stone.position.set(Math.cos(a) * 1.45 * pitScale, 0.18 * pitScale, Math.sin(a) * 1.45 * pitScale);
      stone.rotation.y = -a;
      pit.add(stone);
    }

    // Glowing hot ash/ember bed
    const bed = new THREE.Mesh(
      track(new THREE.CircleGeometry(1.32 * pitScale, 12)).rotateX(-Math.PI / 2),
      emberBedMat
    );
    bed.position.y = 0.09;
    pit.add(bed);

    // Criss-crossed charred wooden log teepee
    for (let l = 0; l < 6; l++) {
      const a = (l / 6) * Math.PI * 2 + (l % 2) * 0.2;
      const log = new THREE.Mesh(cylGeo, logMat);
      log.scale.set(0.24 * pitScale, 2.35 * pitScale, 0.24 * pitScale);
      log.position.set(
        Math.cos(a) * 0.65 * pitScale,
        0.78 * pitScale,
        Math.sin(a) * 0.65 * pitScale
      );
      log.rotation.order = 'YXZ';
      log.rotation.y = -a + Math.PI / 2;
      log.rotation.x = 0.52;
      pit.add(log);
    }

    // Inner bright flame core
    const core = new THREE.Mesh(coneGeo, coreFlameMat);
    core.scale.set(1.55 * pitScale, 3.1 * pitScale, 1.55 * pitScale);
    core.position.y = 1.55 * pitScale;
    pit.add(core);

    // Warm orange atmospheric halo visible across the whole skyline
    const halo = new THREE.Sprite(fireHaloMat);
    halo.position.set(0, 2.3 * pitScale, 0);
    halo.scale.set(8.5 * pitScale, 8.5 * pitScale, 1);
    pit.add(halo);

    // Layered flickering flame sprites
    const flameCount = isAnchor ? 5 : 4;
    for (let k = 0; k < flameCount; k++) {
      const sp = new THREE.Sprite(flameSpriteMat);
      const r = k === 0 ? 0 : 0.38 * pitScale;
      const a = (k / flameCount) * Math.PI * 2;
      const bx = Math.cos(a) * r;
      const bz = Math.sin(a) * r;
      const bw = (k === 0 ? 3.2 : 2.1) * pitScale;
      const bh = (k === 0 ? 5.2 : 3.4 + (k % 2) * 0.8) * pitScale;
      const by = bh * 0.42 + 0.3;
      sp.position.set(bx, by, bz);
      sp.scale.set(bw, bh, 1);
      pit.add(sp);
      rooftopFlames.push({
        sprite: sp,
        baseX: bx,
        baseY: by,
        baseZ: bz,
        baseW: bw,
        baseH: bh,
        phase: index * 1.13 + k * 1.7,
        speed: 6.2 + (k % 3) * 1.8,
      });
    }

    // Keep real flickering PointLights on the 4 anchor rooftops (total 5 lights with central plaza)
    let light: THREE.PointLight | undefined;
    if (isAnchor) {
      light = new THREE.PointLight(0xff8c2b, 10.5, 28, 1.45);
      light.position.set(0, 3.2 * pitScale, 0);
      pit.add(light);
    }

    rooftopCores.push({
      mesh: core,
      halo,
      light,
      baseScale: pitScale,
      baseIntensity: isAnchor ? 10.5 : 0,
      phase: fireIdx * 2.09,
    });
  });

  // Batched glowing particle embers rising across ALL rooftop bonfires (single draw call!)
  const EMBERS_PER_FIRE = 14;
  const totalEmbers = fireOrigins.length * EMBERS_PER_FIRE;
  const emberPositions = new Float32Array(totalEmbers * 3);
  const emberSeeds = new Float32Array(totalEmbers);
  const emberOriginIdx = new Uint16Array(totalEmbers);

  for (let f = 0; f < fireOrigins.length; f++) {
    const o = fireOrigins[f];
    for (let e = 0; e < EMBERS_PER_FIRE; e++) {
      const idx = f * EMBERS_PER_FIRE + e;
      emberOriginIdx[idx] = f;
      emberSeeds[idx] = 0.55 + rand() * 1.35;
      const a = rand() * Math.PI * 2;
      const r = rand() * 1.4;
      emberPositions[idx * 3] = o.x + Math.cos(a) * r;
      emberPositions[idx * 3 + 1] = o.y + rand() * 11.0;
      emberPositions[idx * 3 + 2] = o.z + Math.sin(a) * r;
    }
  }
  const emberGeo = track(new THREE.BufferGeometry());
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPositions, 3));
  const emberMat = track(
    new THREE.PointsMaterial({
      map: glowTex,
      color: 0xffaa3b,
      size: 1.15,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const rooftopEmbers = new THREE.Points(emberGeo, emberMat);
  rooftopEmbers.frustumCulled = false;
  group.add(rooftopEmbers);

  // ============================================================================
  // 2. COLORFUL STREET MARKET STALLS WITH HANGING LANTERNS BELOW THE ROOFTOPS
  // ============================================================================
  const canopyPalette = [0xea580c, 0xdb2777, 0x0d9488, 0xeab308, 0xdc2626, 0x4338ca];
  const canopyMats = canopyPalette.map((c) =>
    track(
      new THREE.MeshStandardMaterial({
        color: c,
        roughness: 0.72,
        side: THREE.DoubleSide,
      })
    )
  );
  const goodsColors = [0xf97316, 0xfacc15, 0xec4899, 0x22c55e, 0x38bdf8, 0xfde047];
  const goodsMats = goodsColors.map((c) =>
    track(new THREE.MeshStandardMaterial({ color: c, roughness: 0.62 }))
  );
  const lanternPalette = [0xffc857, 0xff7849, 0xf472b6, 0x4ade80, 0x38bdf8];
  const lanternMats = lanternPalette.map((c) =>
    track(
      new THREE.MeshBasicMaterial({
        color: c,
      })
    )
  );

  const lanternGlowPositions: number[] = [];
  const stallCenters: Array<{ x: number; z: number; faceAngle: number }> = [];
  const lanternPivots: Array<{ obj: THREE.Object3D; phase: number }> = [];
  const stallFlaps: Array<{ obj: THREE.Object3D; baseRotX: number; phase: number; amp: number }> = [];

  const addMarketStall = (x: number, z: number, rotY: number, idx: number) => {
    const sg = new THREE.Group();
    sg.position.set(x, 0, z);
    sg.rotation.y = rotY;
    group.add(sg);

    const w = 4.6;
    const d = 2.6;
    const h = 3.15;

    // 4 Wooden posts
    [
      [-w / 2 + 0.2, -d / 2 + 0.2],
      [w / 2 - 0.2, -d / 2 + 0.2],
      [-w / 2 + 0.2, d / 2 - 0.2],
      [w / 2 - 0.2, d / 2 - 0.2],
    ].forEach(([px, pz]) => {
      const post = new THREE.Mesh(cylGeo, woodMat);
      post.scale.set(0.18, h, 0.18);
      post.position.set(px, h / 2, pz);
      sg.add(post);
    });

    // Display counter table + cloth skirt
    const counter = new THREE.Mesh(boxGeo, woodMat);
    counter.scale.set(w - 0.2, 0.2, 1.15);
    counter.position.set(0, 1.05, d / 2 - 0.65);
    sg.add(counter);

    const skirt = new THREE.Mesh(boxGeo, canopyMats[(idx + 2) % canopyMats.length]);
    skirt.scale.set(w - 0.25, 1.0, 1.05);
    skirt.position.set(0, 0.52, d / 2 - 0.65);
    sg.add(skirt);

    // Vibrant sloped fabric canopy roof
    const canopy = new THREE.Mesh(boxGeo, canopyMats[idx % canopyMats.length]);
    canopy.scale.set(w + 0.55, 0.14, d + 0.9);
    canopy.position.set(0, h + 0.22, 0.18);
    canopy.rotation.x = 0.24;
    sg.add(canopy);
    stallFlaps.push({ obj: canopy, baseRotX: 0.24, phase: idx * 0.85, amp: 0.032 });

    // Contrasting decorative valance edge flap across the front
    const valance = new THREE.Mesh(boxGeo, canopyMats[(idx + 3) % canopyMats.length]);
    valance.scale.set(w + 0.56, 0.34, 0.12);
    valance.position.set(0, h - 0.12, d / 2 + 0.55);
    sg.add(valance);
    stallFlaps.push({ obj: valance, baseRotX: 0, phase: idx * 1.12, amp: 0.11 });

    // Stocked Makar Sankranti goods (kite stacks, marigold baskets, sweet boxes)
    for (let g = 0; g < 4; g++) {
      const gx = -1.55 + g * 1.04;
      const itemMat = goodsMats[(idx + g) % goodsMats.length];
      if (g % 2 === 0) {
        // Mini diamond kite stack or sweet pyramid
        const stack = new THREE.Mesh(coneGeo, itemMat);
        stack.scale.set(0.68, 0.65, 0.68);
        stack.position.set(gx, 1.48, d / 2 - 0.65);
        sg.add(stack);
      } else {
        // Basket of bright marigold flowers / laddoos
        const basket = new THREE.Mesh(cylGeo, woodMat);
        basket.scale.set(0.72, 0.32, 0.72);
        basket.position.set(gx, 1.32, d / 2 - 0.65);
        sg.add(basket);
        const mound = new THREE.Mesh(sphereGeo, itemMat);
        mound.scale.set(0.62, 0.42, 0.62);
        mound.position.set(gx, 1.5, d / 2 - 0.65);
        sg.add(mound);
      }
    }

    // 2 Warm Hanging Paper Lanterns (*kandils*) swinging from canopy eaves
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    [-w * 0.4, w * 0.4].forEach((lx, li) => {
      const lz = d / 2 + 0.52;
      const ly = h - 0.22;
      const pivot = new THREE.Group();
      pivot.position.set(lx, ly, lz);
      const lantern = new THREE.Mesh(sphereGeo, lanternMats[(idx + li) % lanternMats.length]);
      lantern.scale.set(0.46, 0.68, 0.46);
      lantern.position.set(0, -0.34, 0);
      pivot.add(lantern);
      sg.add(pivot);
      lanternPivots.push({ obj: pivot, phase: idx * 1.3 + li * 2.1 });

      // Compute world-space lantern glow position for single batched Points draw call
      const wx = x + lx * cosR + lz * sinR;
      const wz = z - lx * sinR + lz * cosR;
      lanternGlowPositions.push(wx, ly - 0.34, wz);
    });

    stallCenters.push({ x, z, faceAngle: rotY });
  };

  // Place colorful bazaar stalls neatly along the 4 cardinal streets radiating from the courtyard
  const candidateStalls: Array<{ x: number; z: number; rotY: number }> = [
    // South street (+Z)
    { x: -6.2, z: 24.5, rotY: Math.PI / 2 },
    { x: 6.2, z: 24.5, rotY: -Math.PI / 2 },
    { x: -6.2, z: 31.5, rotY: Math.PI / 2 },
    { x: 6.2, z: 31.5, rotY: -Math.PI / 2 },
    { x: -6.2, z: 39.5, rotY: Math.PI / 2 },
    { x: 6.2, z: 39.5, rotY: -Math.PI / 2 },
    // North street (-Z)
    { x: -6.2, z: -24.5, rotY: Math.PI / 2 },
    { x: 6.2, z: -24.5, rotY: -Math.PI / 2 },
    { x: -6.2, z: -31.5, rotY: Math.PI / 2 },
    { x: 6.2, z: -31.5, rotY: -Math.PI / 2 },
    { x: -6.2, z: -39.5, rotY: Math.PI / 2 },
    { x: 6.2, z: -39.5, rotY: -Math.PI / 2 },
    // East street (+X)
    { x: 24.5, z: -7.5, rotY: 0 },
    { x: 24.5, z: 7.5, rotY: Math.PI },
    { x: 32.0, z: -7.5, rotY: 0 },
    { x: 32.0, z: 7.5, rotY: Math.PI },
    { x: 40.0, z: -7.5, rotY: 0 },
    { x: 40.0, z: 7.5, rotY: Math.PI },
    // West street (-X)
    { x: -24.5, z: -7.5, rotY: 0 },
    { x: -24.5, z: 7.5, rotY: Math.PI },
    { x: -32.0, z: -7.5, rotY: 0 },
    { x: -32.0, z: 7.5, rotY: Math.PI },
    { x: -40.0, z: -7.5, rotY: 0 },
    { x: -40.0, z: 7.5, rotY: Math.PI },
  ];

  let placedStalls = 0;
  candidateStalls.forEach((st) => {
    if (isClearOfBuildings(st.x, st.z, 2.2)) {
      addMarketStall(st.x, st.z, st.rotY, placedStalls++);
    }
  });

  // Also sprinkle extra festive roadside stalls around the inner ring gaps
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.25;
    const r = 30 + (i % 2) * 5;
    const sx = Math.cos(a) * r;
    const sz = Math.sin(a) * r;
    const tooCloseToStall = stallCenters.some((c) => Math.hypot(c.x - sx, c.z - sz) < 7.5);
    if (!tooCloseToStall && isClearOfBuildings(sx, sz, 2.8)) {
      addMarketStall(sx, sz, Math.atan2(-sx, -sz), placedStalls++);
    }
  }

  // Batched warm glowing halos for all street market lanterns (1 draw call!)
  if (lanternGlowPositions.length > 0) {
    const lGeo = track(new THREE.BufferGeometry());
    lGeo.setAttribute('position', new THREE.Float32BufferAttribute(lanternGlowPositions, 3));
    const lMat = track(
      new THREE.PointsMaterial({
        map: glowTex,
        color: 0xffd275,
        size: 3.1,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    group.add(new THREE.Points(lGeo, lMat));
  }

  // ============================================================================
  // 3. INSTANCED LOW-POLY STREET FESTIVAL GOERS (browsing stalls & strolling!)
  // ============================================================================
  const crowdOutfitPalette = [
    0xf97316, 0xec4899, 0x0d9488, 0xfacc15, 0x3b82f6, 0xdc2626, 0xa855f7, 0x16a34a, 0xfff7ed,
  ];
  const walkers: StreetWalker[] = [];

  // Cluster shoppers in front of every placed stall
  stallCenters.forEach((sc, i) => {
    const count = 2 + (i % 2);
    const fx = Math.sin(sc.faceAngle);
    const fz = Math.cos(sc.faceAngle);
    for (let k = 0; k < count; k++) {
      const px = sc.x + fx * (2.6 + rand() * 1.6) + (rand() - 0.5) * 3.2;
      const pz = sc.z + fz * (2.6 + rand() * 1.6) + (rand() - 0.5) * 3.2;
      if (isClearOfBuildings(px, pz, 0.9)) {
        walkers.push({
          baseX: px,
          baseZ: pz,
          dirX: 0,
          dirZ: 0,
          range: 0,
          speed: 0,
          phase: rand() * Math.PI * 2,
          rotY: Math.atan2(sc.x - px, sc.z - pz),
          scale: 0.96 + rand() * 0.24,
          isStroller: false,
        });
      }
    }
  });

  // Add lively strolling festival goers walking along the 4 cardinal bazaar lanes
  for (let lane = 0; lane < 4; lane++) {
    const isNS = lane < 2;
    const sign = lane % 2 === 0 ? 1 : -1;
    for (let k = 0; k < 10; k++) {
      const along = 22 + k * 2.8 + (rand() - 0.5) * 1.2;
      const across = (rand() - 0.5) * 4.8;
      const wx = isNS ? across : sign * along;
      const wz = isNS ? sign * along : across;
      if (isClearOfBuildings(wx, wz, 0.9)) {
        walkers.push({
          baseX: wx,
          baseZ: wz,
          dirX: isNS ? 0 : sign,
          dirZ: isNS ? sign : 0,
          range: 3.5 + rand() * 4.5,
          speed: 0.45 + rand() * 0.4,
          phase: rand() * Math.PI * 2,
          rotY: isNS ? (sign > 0 ? 0 : Math.PI) : sign > 0 ? Math.PI / 2 : -Math.PI / 2,
          scale: 0.96 + rand() * 0.24,
          isStroller: true,
        });
      }
    }
  }

  const crowdCount = walkers.length;
  const torsoGeo = track(new THREE.ConeGeometry(0.45, 1.55, 7));
  const headGeo = track(new THREE.SphereGeometry(0.28, 7, 6));
  const torsoMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 }));
  const headMat = track(new THREE.MeshStandardMaterial({ color: 0xa66e4e, roughness: 0.85 }));

  const torsoMesh = new THREE.InstancedMesh(torsoGeo, torsoMat, crowdCount);
  const headMesh = new THREE.InstancedMesh(headGeo, headMat, crowdCount);
  torsoMesh.frustumCulled = false;
  headMesh.frustumCulled = false;

  for (let i = 0; i < crowdCount; i++) {
    _color.setHex(crowdOutfitPalette[i % crowdOutfitPalette.length]);
    torsoMesh.setColorAt(i, _color);
    // Alternate dark hair/skin tint subtly or bright festive turbans!
    if (i % 4 === 0) {
      _color.setHex(crowdOutfitPalette[(i + 3) % crowdOutfitPalette.length]);
    } else {
      _color.setHex(i % 2 === 0 ? 0x9c6644 : 0x7a4e32);
    }
    headMesh.setColorAt(i, _color);
  }
  if (torsoMesh.instanceColor) torsoMesh.instanceColor.needsUpdate = true;
  if (headMesh.instanceColor) headMesh.instanceColor.needsUpdate = true;
  group.add(torsoMesh);
  group.add(headMesh);

  // Subtle decorative fairy light strings running overhead down the 4 bazaar lanes
  const bazaarLightPos: number[] = [];
  for (let lane = 0; lane < 4; lane++) {
    const isNS = lane < 2;
    const sign = lane % 2 === 0 ? 1 : -1;
    for (let s = 0; s < 6; s++) {
      const dist = 23 + s * 4.2;
      const sx = isNS ? 0 : sign * dist;
      const sz = isNS ? sign * dist : 0;
      const sag = 6.2 - Math.sin((s / 5) * Math.PI) * 1.1;
      bazaarLightPos.push(sx + (isNS ? -3.2 : 0), sag, sz + (isNS ? 0 : -3.2));
      bazaarLightPos.push(sx, sag - 0.5, sz);
      bazaarLightPos.push(sx + (isNS ? 3.2 : 0), sag, sz + (isNS ? 0 : 3.2));
    }
  }
  const bLightGeo = track(new THREE.BufferGeometry());
  bLightGeo.setAttribute('position', new THREE.Float32BufferAttribute(bazaarLightPos, 3));
  const bLightMat = track(
    new THREE.PointsMaterial({
      map: glowTex,
      color: 0xffd066,
      size: 2.0,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  group.add(new THREE.Points(bLightGeo, bLightMat));

  const update = (
    elapsed: number,
    dt: number,
    sunsetProgress: number,
    windAngle: number,
    windStrength: number
  ) => {
    const wx = Math.cos(windAngle);
    const wz = Math.sin(windAngle);
    const gust = 1 + Math.sin(elapsed * 1.85) * 0.25 + Math.sin(elapsed * 4.4) * 0.1;
    const lean = Math.min(1.85, 0.38 * windStrength * gust);

    // 1. Flicker rooftop fire cores, halos & orange PointLights with wind-lean
    for (let i = 0; i < rooftopCores.length; i++) {
      const rc = rooftopCores[i];
      const f =
        0.88 +
        Math.sin(elapsed * 9.8 + rc.phase) * 0.1 +
        Math.sin(elapsed * 17.3 + rc.phase * 2) * 0.06;
      rc.mesh.scale.set(
        1.5 * rc.baseScale * f,
        3.1 * rc.baseScale * (0.9 + Math.sin(elapsed * 8.1 + rc.phase) * 0.16),
        1.5 * rc.baseScale * f
      );
      rc.mesh.rotation.z = -wx * lean * 0.16;
      rc.mesh.rotation.x = wz * lean * 0.16;
      const hs = (8.0 + sunsetProgress * 3.0) * rc.baseScale * f;
      rc.halo.scale.set(hs, hs, 1);
      if (rc.light) {
        rc.light.intensity = (rc.baseIntensity + sunsetProgress * 8.5) * f;
      }
    }

    // 2. Flicker individual rooftop flame sprites leaning downwind
    for (let i = 0; i < rooftopFlames.length; i++) {
      const rf = rooftopFlames[i];
      const wMod = 0.88 + Math.sin(elapsed * rf.speed + rf.phase) * 0.16;
      const hMod = 0.82 + Math.sin(elapsed * (rf.speed * 1.24) + rf.phase) * 0.24;
      rf.sprite.scale.set(rf.baseW * wMod, rf.baseH * hMod, 1);
      rf.sprite.position.x =
        rf.baseX + wx * lean * 0.28 + Math.sin(elapsed * rf.speed * 0.7 + rf.phase) * 0.16;
      rf.sprite.position.z =
        rf.baseZ + wz * lean * 0.28 + Math.cos(elapsed * rf.speed * 0.65 + rf.phase) * 0.14;
      rf.sprite.position.y = rf.baseY * (0.92 + hMod * 0.08);
    }

    // 3. Rise & drift glowing particle embers downwind above every rooftop bonfire
    const eAttr = emberGeo.attributes.position as THREE.BufferAttribute;
    const arr = eAttr.array as Float32Array;
    for (let i = 0; i < totalEmbers; i++) {
      const i3 = i * 3;
      const sp = emberSeeds[i];
      const origin = fireOrigins[emberOriginIdx[i]];
      arr[i3 + 1] += (2.2 + sp * 2.0) * dt;
      arr[i3] += (wx * windStrength * 1.5 * gust + Math.sin(elapsed * 2.8 + i) * 0.68) * dt;
      arr[i3 + 2] += (wz * windStrength * 1.5 * gust + Math.cos(elapsed * 2.4 + i) * 0.68) * dt;
      if (arr[i3 + 1] > origin.y + 11.5 + sp * 3.5) {
        const a = (i * 2.399 + elapsed) % (Math.PI * 2);
        const r = 0.3 + ((i * 17) % 10) * 0.1;
        arr[i3] = origin.x + Math.cos(a) * r;
        arr[i3 + 1] = origin.y;
        arr[i3 + 2] = origin.z + Math.sin(a) * r;
      }
    }
    eAttr.needsUpdate = true;

    // 4. Breeze ripple on market stall canopies & valances
    for (let i = 0; i < stallFlaps.length; i++) {
      const sf = stallFlaps[i];
      sf.obj.rotation.x =
        sf.baseRotX +
        (Math.sin(elapsed * 3.8 + sf.phase) * 0.65 + 0.35) * sf.amp * windStrength * gust;
    }

    // 5. Pendulum swing on hanging market paper lanterns (*kandils*)
    for (let i = 0; i < lanternPivots.length; i++) {
      const lp = lanternPivots[i];
      const swing = (0.14 + Math.sin(elapsed * 2.9 + lp.phase) * 0.16) * Math.min(1.8, windStrength);
      lp.obj.rotation.z = Math.sin(elapsed * 2.6 + lp.phase) * swing;
      lp.obj.rotation.x = Math.cos(elapsed * 2.1 + lp.phase) * swing * 0.65;
    }

    // 6. Animate low-poly street crowd strolling & swaying organically
    for (let i = 0; i < crowdCount; i++) {
      const w = walkers[i];
      let px = w.baseX;
      let pz = w.baseZ;
      let facing = w.rotY;
      if (w.isStroller) {
        const offset = Math.sin(elapsed * w.speed + w.phase) * w.range;
        px += w.dirX * offset;
        pz += w.dirZ * offset;
        if (Math.cos(elapsed * w.speed + w.phase) < 0) facing += Math.PI;
      }
      const stride = Math.sin(elapsed * (w.isStroller ? 5.2 : 2.4) + w.phase);
      const bounce = Math.abs(stride) * (w.isStroller ? 0.16 : 0.08);
      const sway = stride * (w.isStroller ? 0.065 : 0.038);

      _pos.set(px, 0.78 * w.scale + bounce, pz);
      _euler.set(0, facing, sway);
      _quat.setFromEuler(_euler);
      _scale.setScalar(w.scale);
      _mat4.compose(_pos, _quat, _scale);
      torsoMesh.setMatrixAt(i, _mat4);

      _pos.set(px, 1.72 * w.scale + bounce, pz);
      _scale.setScalar(w.scale);
      _mat4.compose(_pos, _quat, _scale);
      headMesh.setMatrixAt(i, _mat4);
    }
    torsoMesh.instanceMatrix.needsUpdate = true;
    headMesh.instanceMatrix.needsUpdate = true;

    // Soft warm twinkle on hanging bazaar lights as sunset deepens
    bLightMat.size = (1.9 + sunsetProgress * 1.1) * (0.94 + Math.sin(elapsed * 7.2) * 0.06);
  };

  // Run one initial sync so crowds have valid matrices before first frame
  update(0, 0.016, 0, 0.45, 1.0);

  const dispose = () => {
    for (const d of disposables) {
      d.dispose();
    }
  };

  return {
    group,
    update,
    dispose,
  };
}
