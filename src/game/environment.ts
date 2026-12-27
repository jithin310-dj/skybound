import * as THREE from 'three';
import {
  createBuildingFacadeTexture,
  createCloudPuffTexture,
  createGlowSpriteTexture,
  createRooftopTexture,
} from './textures.ts';
import { buildFestivalVillage } from './festivalVillage.ts';
import { buildSkylineAtmosphere } from './skylineAtmosphere.ts';
import type { QualityLevel } from '../shared/protocol.ts';

export interface FestivalEnvironment {
  group: THREE.Group;
  skyUniforms: {
    uTime: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uSunsetProgress: { value: number };
  };
  update: (
    dt: number,
    elapsed: number,
    windAngle: number,
    windStrength: number,
    sunsetProgress: number,
    boostFactor: number,
    playerPos: THREE.Vector3
  ) => void;
  setQuality: (q: QualityLevel) => void;
  dispose: () => void;
}

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();
const _color = new THREE.Color();

export function buildFestivalEnvironment(
  scene: THREE.Scene,
  anisotropy: number,
  initialQuality: QualityLevel
): FestivalEnvironment {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  const glowTex = track(createGlowSpriteTexture());
  const cloudTex = track(createCloudPuffTexture());
  const roofTex = track(createRooftopTexture(anisotropy));

  // Central Makar Sankranti / Pongal / Bhogi festival courtyard (bonfire, Pongal pots, cows, peacocks, villagers)
  const village = buildFestivalVillage(anisotropy);
  group.add(village.group);

  // 1. BLUE-TO-GOLDEN SUNSET SKY DOME (custom GLSL Rayleigh + Mie sun halo + high wisps)
  const sunDir = new THREE.Vector3(0.48, 0.24, -0.84).normalize();
  const skyUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: sunDir.clone() },
    uSunsetProgress: { value: 0 },
  };

  const skyGeo = track(new THREE.SphereGeometry(520, 32, 20));
  const skyMat = track(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: skyUniforms,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform float uSunsetProgress;
        varying vec3 vWorldDir;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, -0.25, 1.0);
          float horizonT = pow(1.0 - max(h, 0.0), 2.35);

          // Day-to-golden-sunset palette shifting smoothly as match progresses
          vec3 zenithEarly = vec3(0.11, 0.34, 0.72);
          vec3 midEarly    = vec3(0.42, 0.56, 0.78);
          vec3 horEarly    = vec3(0.99, 0.68, 0.38);

          vec3 zenithLate  = vec3(0.08, 0.11, 0.28);
          vec3 midLate     = vec3(0.42, 0.22, 0.38);
          vec3 horLate     = vec3(0.97, 0.44, 0.22);

          vec3 zenith = mix(zenithEarly, zenithLate, uSunsetProgress);
          vec3 mid    = mix(midEarly, midLate, uSunsetProgress);
          vec3 horiz  = mix(horEarly, horLate, uSunsetProgress);

          vec3 col = mix(zenith, mid, smoothstep(0.65, 0.12, max(h, 0.0)));
          col = mix(col, horiz, horizonT);

          // Below horizon blends into warm dusk haze
          col = mix(col, horiz * 0.55, smoothstep(0.0, -0.18, h));

          // Sun disk & warm Mie atmospheric scattering halo
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          float sunHalo = pow(sunDot, 10.0) * 0.55 + pow(sunDot, 64.0) * 0.85;
          float sunCore = smoothstep(0.9968, 0.9991, sunDot) * 2.2;
          vec3 sunCol = mix(vec3(1.0, 0.85, 0.52), vec3(1.0, 0.56, 0.24), uSunsetProgress);
          col += sunCol * (sunHalo + sunCore);

          // Subtle sweeping golden high-altitude cirrus wisps
          if (h > 0.03) {
            vec2 skyUv = dir.xz / (h + 0.22) * 1.45 + vec2(uTime * 0.008, -uTime * 0.005);
            float n = noise(skyUv * 1.8) * 0.6 + noise(skyUv * 3.9 + 4.1) * 0.4;
            float wisp = smoothstep(0.56, 0.86, n) * smoothstep(0.03, 0.24, h) * 0.22;
            vec3 wispCol = mix(vec3(1.0, 0.92, 0.82), vec3(1.0, 0.62, 0.42), horizonT);
            col = mix(col, wispCol, wisp);
          }

          // Twinkling evening stars fade in near match end / victory fireworks
          if (uSunsetProgress > 0.45 && h > 0.16) {
            vec2 starCell = floor(dir.xz / (h + 0.1) * 58.0);
            float sh = hash(starCell);
            if (sh > 0.986) {
              float tw = 0.6 + 0.4 * sin(uTime * 3.5 + sh * 100.0);
              float starAlpha = smoothstep(0.45, 0.95, uSunsetProgress) * smoothstep(0.16, 0.48, h) * tw;
              col += vec3(1.0, 0.96, 0.88) * starAlpha * 0.85;
            }
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.frustumCulled = false;
  group.add(skyMesh);

  // Subtle horizon ground plane extending far into the sunset fog
  const groundGeo = track(new THREE.CircleGeometry(520, 48));
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x452c2d,
      roughness: 0.96,
      metalness: 0.0,
    })
  );
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.y = -0.2;
  ground.receiveShadow = true;
  group.add(ground);

  // Distant low hills ring framing the horizon naturally
  const hillGeo = track(new THREE.ConeGeometry(42, 26, 7));
  const hillMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x6b4550,
      roughness: 0.95,
      metalness: 0.0,
    })
  );
  const hillCount = 28;
  const hills = new THREE.InstancedMesh(hillGeo, hillMat, hillCount);
  for (let i = 0; i < hillCount; i++) {
    const a = (i / hillCount) * Math.PI * 2 + (Math.sin(i * 5.2) * 0.08);
    const r = 270 + (i % 3) * 38;
    _pos.set(Math.cos(a) * r, 6, Math.sin(a) * r);
    _euler.set(0, a * 1.7, 0);
    _quat.setFromEuler(_euler);
    const sx = 1.6 + ((i * 37) % 10) * 0.16;
    const sy = 0.7 + ((i * 19) % 10) * 0.14;
    _scale.set(sx, sy, sx * 0.75);
    _mat4.compose(_pos, _quat, _scale);
    hills.setMatrixAt(i, _mat4);
  }
  hills.instanceMatrix.needsUpdate = true;
  hills.computeBoundingSphere();
  group.add(hills);

  // 2. DETAILED INDIAN ROOFTOPS, HAVELIS, TERRACES & DISTANT SKYLINE
  const facadePalette: Array<{ wall: string; trim: string }> = [
    { wall: '#d67a63', trim: '#f8e6d0' }, // Jaipur terracotta rose
    { wall: '#e2b274', trim: '#fbf0dc' }, // Golden Jaisalmer sandstone
    { wall: '#c95c5a', trim: '#f5d9b8' }, // Festive vermilion stucco
    { wall: '#7ea2a8', trim: '#f2eadc' }, // Coastal teal-blue
    { wall: '#d9a48f', trim: '#fff4e3' }, // Warm peach haveli
    { wall: '#9a7aa0', trim: '#f4dfd0' }, // Sunset lavender-plum
  ];

  const buildingMaterials = facadePalette.map((p, idx) =>
    track(
      new THREE.MeshStandardMaterial({
        map: track(createBuildingFacadeTexture(p.wall, p.trim, idx + 1, anisotropy)),
        roughness: 0.88,
        metalness: 0.02,
      })
    )
  );
  const parapetMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf0dcc4,
      roughness: 0.86,
      metalness: 0.02,
    })
  );
  const roofMat = track(
    new THREE.MeshStandardMaterial({
      map: roofTex,
      roughness: 0.92,
      metalness: 0.0,
    })
  );
  const tankMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2c4257,
      roughness: 0.55,
      metalness: 0.18,
    })
  );
  const brassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd9a441,
      roughness: 0.34,
      metalness: 0.78,
    })
  );
  const awningMats = [0xea580c, 0x0d9488, 0xdb2777, 0xd97706].map((c) =>
    track(
      new THREE.MeshStandardMaterial({
        color: c,
        roughness: 0.74,
        side: THREE.DoubleSide,
      })
    )
  );

  // Seeded deterministic PRNG so skyline layout stays consistent across clients
  let seed = 4207;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  interface RooftopPos {
    x: number;
    y: number;
    z: number;
    w: number;
    d: number;
  }
  const coreRooftops: RooftopPos[] = [];

  // Shared unit geometries for efficiency
  const boxGeo = track(new THREE.BoxGeometry(1, 1, 1));
  const cylGeo = track(new THREE.CylinderGeometry(0.5, 0.5, 1, 12));
  const domeGeo = track(new THREE.SphereGeometry(1, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58));

  // Hero central festival courtyard & detailed anchor rooftops (where players' kite strings tether!)
  const anchorPads = [
    { x: -18, z: 20, h: 12.5, w: 14, d: 14, matIdx: 0 },
    { x: 18, z: 20, h: 13.5, w: 14, d: 14, matIdx: 1 },
    { x: -18, z: -20, h: 12.0, w: 14, d: 14, matIdx: 3 },
    { x: 18, z: -20, h: 13.0, w: 14, d: 14, matIdx: 2 },
  ];

  const stringLightPositions: THREE.Vector3[] = [];
  const flagAnchors: Array<{ pos: THREE.Vector3; phase: number; color: number }> = [];
  const animatedAwnings: Array<{ obj: THREE.Object3D; baseRotX: number; side: number; phase: number }> = [];
  const animatedBanners: Array<{ obj: THREE.Object3D; side: number; phase: number }> = [];
  const animatedSpinners: Array<{ obj: THREE.Object3D; phase: number; speedMul: number }> = [];
  const animatedLanterns: Array<{ obj: THREE.Object3D; phase: number }> = [];
  const lanternGlowMat = track(
    new THREE.MeshBasicMaterial({ color: 0xffd166 })
  );
  const bannerGeo = track(new THREE.BoxGeometry(1.05, 4.8, 0.08));
  bannerGeo.translate(0, -2.4, 0);
  const bannerMats = [0xff6b2b, 0xfacc15, 0xdb2777, 0x0d9488, 0xe11d48, 0x38bdf8].map((c) =>
    track(
      new THREE.MeshStandardMaterial({
        color: c,
        roughness: 0.68,
        side: THREE.DoubleSide,
      })
    )
  );
  const spinnerBladeGeo = track(new THREE.BoxGeometry(1.85, 0.24, 0.08));

  const addDetailedBuilding = (
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    matIdx: number,
    withDetails: boolean
  ) => {
    const bGroup = new THREE.Group();
    bGroup.position.set(x, 0, z);

    // Main body
    const body = new THREE.Mesh(boxGeo, buildingMaterials[matIdx % buildingMaterials.length]);
    body.scale.set(w, h, d);
    body.position.y = h / 2;
    body.castShadow = withDetails;
    body.receiveShadow = true;
    bGroup.add(body);

    // Rooftop terrace slab (slightly offset on Y so no z-fighting)
    const roof = new THREE.Mesh(boxGeo, roofMat);
    roof.scale.set(w + 0.35, 0.45, d + 0.35);
    roof.position.y = h + 0.22;
    roof.receiveShadow = true;
    bGroup.add(roof);

    if (withDetails) {
      // Parapet wall rails around all 4 sides
      const ph = 1.05;
      const pt = 0.48;
      const front = new THREE.Mesh(boxGeo, parapetMat);
      front.scale.set(w + 0.4, ph, pt);
      front.position.set(0, h + 0.44 + ph / 2, d / 2 - pt / 2 + 0.15);
      bGroup.add(front);

      const back = front.clone();
      back.position.z = -(d / 2 - pt / 2 + 0.15);
      bGroup.add(back);

      const left = new THREE.Mesh(boxGeo, parapetMat);
      left.scale.set(pt, ph, d + 0.4);
      left.position.set(-(w / 2 - pt / 2 + 0.15), h + 0.44 + ph / 2, 0);
      bGroup.add(left);

      const right = left.clone();
      right.position.x = w / 2 - pt / 2 + 0.15;
      bGroup.add(right);

      // Ornate projecting upper cornice trim wrapping all 4 sides
      const cornice = new THREE.Mesh(boxGeo, parapetMat);
      cornice.scale.set(w + 1.15, 0.55, d + 1.15);
      cornice.position.y = h - 0.12;
      bGroup.add(cornice);

      // Carved corner parapet merlon pillars with brass finials
      [
        [-w / 2, -d / 2],
        [w / 2, -d / 2],
        [-w / 2, d / 2],
        [w / 2, d / 2],
      ].forEach(([cx, cz]) => {
        const pillar = new THREE.Mesh(boxGeo, parapetMat);
        pillar.scale.set(0.95, ph + 0.75, 0.95);
        pillar.position.set(cx, h + 0.44 + (ph + 0.75) / 2, cz);
        bGroup.add(pillar);
        const cap = new THREE.Mesh(domeGeo, brassMat);
        cap.scale.set(0.46, 0.46, 0.46);
        cap.position.set(cx, h + 0.44 + ph + 0.78, cz);
        bGroup.add(cap);
      });

      // Projecting arched jharokha balconies on 2 opposite facades for true Indian haveli depth
      if (h > 9.5) {
        const balconyY = h * 0.62;
        [-1, 1].forEach((side) => {
          const jh = new THREE.Group();
          jh.position.set(0, balconyY, side * (d / 2 + 0.75));
          const base = new THREE.Mesh(boxGeo, parapetMat);
          base.scale.set(w * 0.34, 0.48, 1.5);
          jh.add(base);

          const rail = new THREE.Mesh(boxGeo, buildingMaterials[(matIdx + 1) % buildingMaterials.length]);
          rail.scale.set(w * 0.34, 1.05, 0.25);
          rail.position.set(0, 0.72, side * 0.62);
          jh.add(rail);

          [-1, 1].forEach((px) => {
            const col = new THREE.Mesh(cylGeo, brassMat);
            col.scale.set(0.22, 2.7, 0.22);
            col.position.set(px * w * 0.14, 1.55, side * 0.56);
            jh.add(col);
          });

          const chhajja = new THREE.Mesh(boxGeo, parapetMat);
          chhajja.scale.set(w * 0.4, 0.32, 1.85);
          chhajja.position.set(0, 2.95, 0);
          chhajja.rotation.x = side * 0.2;
          jh.add(chhajja);

          // Swinging hanging paper lantern (*kandil*) under each jharokha balcony eave
          const lPivot = new THREE.Group();
          lPivot.position.set(0, 2.7, side * 0.72);
          const lBulb = new THREE.Mesh(domeGeo, lanternGlowMat);
          lBulb.scale.set(0.32, 0.56, 0.32);
          lBulb.position.set(0, -0.5, 0);
          lPivot.add(lBulb);
          jh.add(lPivot);
          animatedLanterns.push({ obj: lPivot, phase: x * 0.2 + z * 0.17 + side });
          stringLightPositions.push(new THREE.Vector3(x, balconyY + 2.15, z + side * (d / 2 + 1.45)));

          bGroup.add(jh);
        });
      }

      // Colorful ground-floor festival market awnings (shamiyanas) gently billowing in the wind
      const awningMat = awningMats[matIdx % awningMats.length];
      [-1, 1].forEach((side) => {
        const aw = new THREE.Mesh(boxGeo, awningMat);
        aw.scale.set(w * 0.72, 0.16, 2.1);
        aw.position.set(0, 3.85, side * (d / 2 + 0.95));
        aw.rotation.x = side * 0.36;
        bGroup.add(aw);
        animatedAwnings.push({
          obj: aw,
          baseRotX: side * 0.36,
          side,
          phase: x * 0.18 + z * 0.21 + side * 1.4,
        });
      });

      // Flowing vertical festival silk drapes / banners hanging down 2 facade walls on EVERY core building
      [-1, 1].forEach((side, si) => {
        const bPivot = new THREE.Group();
        bPivot.position.set(side * (w * 0.34), h - 0.18, d / 2 + 0.24);
        const banner = new THREE.Mesh(bannerGeo, bannerMats[(matIdx + si * 2) % bannerMats.length]);
        banner.scale.set(0.95, 0.85 + ((matIdx + si) % 3) * 0.24, 1);
        bPivot.add(banner);
        bGroup.add(bPivot);
        animatedBanners.push({ obj: bPivot, side: 1, phase: x * 0.25 + z * 0.19 + si * 2.1 });
      });

      // Spinning brass rooftop wind pinwheel on EVERY core building (speed driven by windStrength!)
      const spX = (matIdx % 2 === 0 ? 1 : -1) * (w * 0.28);
      const spZ = (matIdx % 3 === 0 ? -1 : 1) * (d * 0.26);
      const spPole = new THREE.Mesh(cylGeo, brassMat);
      spPole.scale.set(0.11, 2.55, 0.11);
      spPole.position.set(spX, h + 1.65, spZ);
      bGroup.add(spPole);

      const spHub = new THREE.Group();
      spHub.position.set(spX, h + 2.95, spZ);
      for (let bl = 0; bl < 4; bl++) {
        const blade = new THREE.Mesh(
          spinnerBladeGeo,
          bannerMats[(matIdx + bl) % bannerMats.length]
        );
        blade.rotation.z = (bl * Math.PI) / 4;
        spHub.add(blade);
      }
      bGroup.add(spHub);
      animatedSpinners.push({
        obj: spHub,
        phase: x * 0.3 + z * 0.2,
        speedMul: 0.85 + ((matIdx * 7) % 5) * 0.14,
      });

      // Rooftop staircase room (mumty)
      const mw = w * 0.28;
      const md = d * 0.26;
      const mh = 2.6;
      const mumty = new THREE.Mesh(boxGeo, buildingMaterials[(matIdx + 2) % buildingMaterials.length]);
      mumty.scale.set(mw, mh, md);
      mumty.position.set((rand() > 0.5 ? 1 : -1) * w * 0.24, h + 0.44 + mh / 2, (rand() > 0.5 ? 1 : -1) * d * 0.22);
      bGroup.add(mumty);

      // Rooftop water tank (classic Indian skyline silhouette)
      if (rand() > 0.35) {
        const tank = new THREE.Mesh(cylGeo, tankMat);
        tank.scale.set(1.6, 1.9, 1.6);
        tank.position.set(mumty.position.x, h + 0.44 + mh + 0.95, mumty.position.z);
        bGroup.add(tank);
      }

      // Traditional decorative rooftop chhatri dome on select taller havelis
      if (h > 11.5 && rand() > 0.42) {
        const dome = new THREE.Mesh(domeGeo, parapetMat);
        dome.scale.set(2.1, 1.9, 2.1);
        dome.position.set(-mumty.position.x * 0.65, h + 1.9, -mumty.position.z * 0.6);
        bGroup.add(dome);
        const finial = new THREE.Mesh(cylGeo, brassMat);
        finial.scale.set(0.18, 1.2, 0.18);
        finial.position.set(dome.position.x, dome.position.y + 2.1, dome.position.z);
        bGroup.add(finial);
      }

      // Corner festival bamboo flag poles
      const poleColors = [0xff6b2b, 0xfacc15, 0xec4899, 0x14b8a6];
      const corners = [
        new THREE.Vector3(w / 2 - 0.5, h + 1.5, d / 2 - 0.5),
        new THREE.Vector3(-w / 2 + 0.5, h + 1.5, -d / 2 + 0.5),
      ];
      corners.forEach((c, ci) => {
        const pole = new THREE.Mesh(cylGeo, brassMat);
        pole.scale.set(0.1, 3.2, 0.1);
        pole.position.set(c.x, c.y + 1.6, c.z);
        bGroup.add(pole);

        const worldTop = new THREE.Vector3(x + c.x, c.y + 3.0, z + c.z);
        flagAnchors.push({
          pos: worldTop,
          phase: rand() * Math.PI * 2,
          color: poleColors[(matIdx + ci) % poleColors.length],
        });
        stringLightPositions.push(worldTop);
      });
    }

    group.add(bGroup);
    if (withDetails) {
      coreRooftops.push({ x, y: h + 0.45, z, w, d });
    }
  };

  for (const pad of anchorPads) {
    addDetailedBuilding(pad.x, pad.z, pad.w, pad.d, pad.h, pad.matIdx, true);
    // Brass spool stand on each player rooftop anchor
    const stand = new THREE.Mesh(cylGeo, brassMat);
    stand.scale.set(0.9, 1.3, 0.9);
    stand.position.set(pad.x, pad.h + 1.1, pad.z);
    group.add(stand);

    // Rich Makar Sankranti rooftop props on the 4 player anchor terraces
    const roofProps = village.createRooftopFestivalProps(pad.w, pad.d, pad.matIdx + 1, pad.h + 0.46);
    roofProps.position.x = pad.x;
    roofProps.position.z = pad.z;
    group.add(roofProps);
  }

  // Mid-ring colorful detailed terraces surrounding the central plaza
  for (let i = 0; i < 26; i++) {
    const angle = (i / 26) * Math.PI * 2 + (rand() - 0.5) * 0.18;
    const dist = 42 + rand() * 36;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    const w = 11 + rand() * 9;
    const d = 11 + rand() * 9;
    const h = 8 + rand() * 11;
    addDetailedBuilding(x, z, w, d, h, Math.floor(rand() * facadePalette.length), true);
  }

  // Rooftop Lohri/Sankranti bonfires, embers, flickering lights, street market stalls & crowds
  const skylineAtmosphere = buildSkylineAtmosphere(anisotropy, coreRooftops);
  group.add(skylineAtmosphere.group);

  // Outer skyline — instanced city blocks extending to horizon (fast draw calls!)
  const outerCount = 240;
  const outerBuildings = new THREE.InstancedMesh(boxGeo, buildingMaterials[0], outerCount);
  const outerMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.02,
    })
  );
  outerBuildings.material = outerMat;
  const outerColors = [0xc97b63, 0xd8a878, 0xb86d6b, 0x7b969c, 0x8d6e7c, 0xb99482];
  for (let i = 0; i < outerCount; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = 88 + rand() * 165;
    const w = 10 + rand() * 14;
    const d = 10 + rand() * 14;
    const h = 6 + rand() * (dist < 145 ? 18 : 26);
    _pos.set(Math.cos(angle) * dist, h / 2, Math.sin(angle) * dist);
    _euler.set(0, rand() * Math.PI, 0);
    _quat.setFromEuler(_euler);
    _scale.set(w, h, d);
    _mat4.compose(_pos, _quat, _scale);
    outerBuildings.setMatrixAt(i, _mat4);
    _color.setHex(outerColors[i % outerColors.length]);
    // Subtle sunlit tint jitter
    _color.offsetHSL((rand() - 0.5) * 0.02, (rand() - 0.5) * 0.08, (rand() - 0.5) * 0.08);
    outerBuildings.setColorAt(i, _color);
  }
  outerBuildings.instanceMatrix.needsUpdate = true;
  if (outerBuildings.instanceColor) outerBuildings.instanceColor.needsUpdate = true;
  outerBuildings.computeBoundingSphere();
  group.add(outerBuildings);

  // Rooftop heritage temple spires / domes silhouette on the outer ring
  const domeInst = new THREE.InstancedMesh(domeGeo, parapetMat, 14);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.2;
    const r = 115 + (i % 3) * 28;
    const h = 19 + (i % 4) * 5;
    _pos.set(Math.cos(a) * r, h, Math.sin(a) * r);
    _euler.set(0, 0, 0);
    _quat.setFromEuler(_euler);
    const sc = 4.2 + (i % 3) * 1.4;
    _scale.set(sc, sc * 1.15, sc);
    _mat4.compose(_pos, _quat, _scale);
    domeInst.setMatrixAt(i, _mat4);
  }
  domeInst.instanceMatrix.needsUpdate = true;
  domeInst.computeBoundingSphere();
  group.add(domeInst);

  // 3. FESTIVAL DECORATIONS: BUNTING GARLANDS, HANGING LIGHTS & FLUTTERING FLAGS
  const flagGeo = track(new THREE.ConeGeometry(0.95, 2.2, 3));
  flagGeo.rotateZ(-Math.PI / 2);
  flagGeo.translate(1.0, 0, 0);
  const flagMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      side: THREE.DoubleSide,
    })
  );
  const flagsMesh = new THREE.InstancedMesh(flagGeo, flagMat, flagAnchors.length);
  flagAnchors.forEach((f, i) => {
    _color.setHex(f.color);
    flagsMesh.setColorAt(i, _color);
  });
  if (flagsMesh.instanceColor) flagsMesh.instanceColor.needsUpdate = true;
  flagsMesh.frustumCulled = false;
  group.add(flagsMesh);

  // Draped festival bunting wires + colorful triangular flags + glowing bulb lights
  const buntingGeo = track(new THREE.ConeGeometry(0.45, 0.9, 3));
  buntingGeo.rotateX(Math.PI);
  const buntingColors = [0xff6b2b, 0xfacc15, 0xec4899, 0x22c55e, 0x38bdf8, 0xf97316];
  const buntingPoints: Array<{
    basePos: THREE.Vector3;
    rotY: number;
    color: number;
    sagWeight: number;
    swayPhase: number;
  }> = [];
  const buntingBulbsMeta: Array<{
    basePos: THREE.Vector3;
    sagWeight: number;
    swayPhase: number;
  }> = [];
  const animatedCords: Array<{
    line: THREE.Line;
    start: THREE.Vector3;
    end: THREE.Vector3;
    phase: number;
    steps: number;
  }> = [];
  const bulbPositions: number[] = [];

  for (let i = 0; i < coreRooftops.length; i++) {
    const a = coreRooftops[i];
    for (let j = i + 1; j < coreRooftops.length; j++) {
      const b = coreRooftops[j];
      const dist = Math.hypot(a.x - b.x, a.z - b.z);
      if (dist < 42 && dist > 16 && (i + j) % 2 === 0) {
        const start = new THREE.Vector3(a.x, a.y + 3.2, a.z);
        const end = new THREE.Vector3(b.x, b.y + 3.2, b.z);
        const rotY = Math.atan2(end.x - start.x, end.z - start.z);
        const swayPhase = (i * 1.7 + j * 0.9);
        const steps = 10;
        const pts: THREE.Vector3[] = [];
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const sagWeight = Math.sin(t * Math.PI);
          const p = new THREE.Vector3().lerpVectors(start, end, t);
          p.y -= sagWeight * 3.2;
          pts.push(p);
          if (s > 0 && s < steps) {
            buntingPoints.push({
              basePos: p.clone(),
              rotY,
              color: buntingColors[(i + j + s) % buntingColors.length],
              sagWeight,
              swayPhase,
            });
            if (s % 2 === 0) {
              bulbPositions.push(p.x, p.y + 0.18, p.z);
              buntingBulbsMeta.push({
                basePos: new THREE.Vector3(p.x, p.y + 0.18, p.z),
                sagWeight,
                swayPhase,
              });
            }
          }
        }
        const cordGeo = track(new THREE.BufferGeometry().setFromPoints(pts));
        const cordMat = track(
          new THREE.LineBasicMaterial({ color: 0x3f2c2b, transparent: true, opacity: 0.62 })
        );
        const line = new THREE.Line(cordGeo, cordMat);
        group.add(line);
        animatedCords.push({ line, start, end, phase: swayPhase, steps });
      }
    }
  }

  let buntingMesh: THREE.InstancedMesh | null = null;
  if (buntingPoints.length > 0) {
    buntingMesh = new THREE.InstancedMesh(
      buntingGeo,
      track(new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })),
      buntingPoints.length
    );
    buntingMesh.frustumCulled = false;
    buntingPoints.forEach((bp, idx) => {
      _pos.copy(bp.basePos);
      _pos.y -= 0.42;
      _euler.set(0, bp.rotY, 0);
      _quat.setFromEuler(_euler);
      _scale.set(1, 1, 1);
      _mat4.compose(_pos, _quat, _scale);
      buntingMesh!.setMatrixAt(idx, _mat4);
      _color.setHex(bp.color);
      buntingMesh!.setColorAt(idx, _color);
    });
    buntingMesh.instanceMatrix.needsUpdate = true;
    if (buntingMesh.instanceColor) buntingMesh.instanceColor.needsUpdate = true;
    group.add(buntingMesh);
  }

  let bulbPointsGeo: THREE.BufferGeometry | null = null;
  let bulbMatRef: THREE.PointsMaterial | null = null;
  if (bulbPositions.length > 0) {
    bulbPointsGeo = track(new THREE.BufferGeometry());
    bulbPointsGeo.setAttribute('position', new THREE.Float32BufferAttribute(bulbPositions, 3));
    bulbMatRef = track(
      new THREE.PointsMaterial({
        map: glowTex,
        color: 0xffd573,
        size: 1.9,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    group.add(new THREE.Points(bulbPointsGeo, bulbMatRef));
  }

  // Add subtle warm rooftop string-light glows at flag poles & jharokha lanterns
  let poleLightsMat: THREE.PointsMaterial | null = null;
  if (stringLightPositions.length > 0) {
    const pArr = new Float32Array(stringLightPositions.length * 3);
    stringLightPositions.forEach((p, i) => {
      pArr[i * 3] = p.x;
      pArr[i * 3 + 1] = p.y - 0.8;
      pArr[i * 3 + 2] = p.z;
    });
    const lpGeo = track(new THREE.BufferGeometry());
    lpGeo.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
    poleLightsMat = track(
      new THREE.PointsMaterial({
        map: glowTex,
        color: 0xffb84d,
        size: 3.1,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    group.add(new THREE.Points(lpGeo, poleLightsMat));
  }

  // 4. SUNLIT VOLUMETRIC CLOUDS WITH DEPTH & MOVEMENT
  interface CloudData {
    group: THREE.Group;
    baseX: number;
    baseZ: number;
    y: number;
    speed: number;
    scale: number;
  }
  const clouds: CloudData[] = [];
  const cloudMat = track(
    new THREE.SpriteMaterial({
      map: cloudTex,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      color: 0xffe4c4,
    })
  );
  const cloudCount = 24;
  for (let i = 0; i < cloudCount; i++) {
    const cg = new THREE.Group();
    const angle = (i / cloudCount) * Math.PI * 2 + (rand() - 0.5) * 0.25;
    const dist = 70 + rand() * 190;
    const y = 62 + rand() * 58;
    const scale = 1.0 + rand() * 1.4;

    const puffs = 3 + Math.floor(rand() * 3);
    for (let p = 0; p < puffs; p++) {
      const sp = new THREE.Sprite(cloudMat);
      sp.position.set((p - puffs / 2) * 14 * scale, (rand() - 0.5) * 5, (rand() - 0.5) * 10);
      const sw = (28 + rand() * 20) * scale;
      sp.scale.set(sw, sw * 0.52, 1);
      cg.add(sp);
    }
    const bx = Math.cos(angle) * dist;
    const bz = Math.sin(angle) * dist;
    cg.position.set(bx, y, bz);
    group.add(cg);
    clouds.push({
      group: cg,
      baseX: bx,
      baseZ: bz,
      y,
      speed: 2.2 + rand() * 2.8,
      scale,
    });
  }

  // 5. HUNDREDS OF DISTANT KITES (InstancedMesh for crisp 60fps mobile performance!)
  const MAX_BG_KITES = 180;
  const bgKiteGeo = track(new THREE.BufferGeometry());
  // Diamond kite silhouette + tiny tail skirt triangle
  const kiteVerts = new Float32Array([
    0, 1.35, 0,   -1.0, 0.12, 0.08,   0, -1.25, 0,
    0, 1.35, 0,    0, -1.25, 0,       1.0, 0.12, 0.08,
    0, -1.18, 0,  -0.36, -1.85, 0,    0.36, -1.85, 0,
  ]);
  bgKiteGeo.setAttribute('position', new THREE.BufferAttribute(kiteVerts, 3));
  bgKiteGeo.computeVertexNormals();

  const bgKiteMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
    })
  );
  const bgKitesMesh = new THREE.InstancedMesh(bgKiteGeo, bgKiteMat, MAX_BG_KITES);
  const bgKitePalette = [
    0xf97316, 0xfacc15, 0xec4899, 0x14b8a6, 0xef4444, 0x38bdf8, 0xa855f7, 0xf59e0b,
  ];
  interface BgKiteData {
    angle: number;
    dist: number;
    y: number;
    phase: number;
    speed: number;
    scale: number;
    bobAmp: number;
  }
  const bgKiteData: BgKiteData[] = [];
  for (let i = 0; i < MAX_BG_KITES; i++) {
    const data: BgKiteData = {
      angle: rand() * Math.PI * 2,
      dist: 68 + rand() * 195,
      y: 22 + rand() * 88,
      phase: rand() * Math.PI * 2,
      speed: 0.02 + rand() * 0.04,
      scale: 1.0 + rand() * 1.35,
      bobAmp: 1.6 + rand() * 3.0,
    };
    bgKiteData.push(data);
    _color.setHex(bgKitePalette[i % bgKitePalette.length]);
    bgKitesMesh.setColorAt(i, _color);
  }
  if (bgKitesMesh.instanceColor) bgKitesMesh.instanceColor.needsUpdate = true;
  bgKitesMesh.frustumCulled = false;
  group.add(bgKitesMesh);

  // 6. FLYING BIRDS FLOCKS IN THE DISTANCE
  const BIRD_COUNT = 34;
  const birdGeo = track(new THREE.BufferGeometry());
  const birdVerts = new Float32Array([
    0, 0, 0.25,  -0.9, 0.1, -0.2,   0, 0, -0.22,
    0, 0, 0.25,   0, 0, -0.22,      0.9, 0.1, -0.2,
  ]);
  birdGeo.setAttribute('position', new THREE.BufferAttribute(birdVerts, 3));
  birdGeo.computeVertexNormals();
  const birdMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x261a24,
      side: THREE.DoubleSide,
    })
  );
  const birdsMesh = new THREE.InstancedMesh(birdGeo, birdMat, BIRD_COUNT);
  birdsMesh.frustumCulled = false;
  interface BirdData {
    orbitR: number;
    angle: number;
    y: number;
    speed: number;
    flapPhase: number;
    scale: number;
    flockOffset: number;
  }
  const birds: BirdData[] = [];
  for (let i = 0; i < BIRD_COUNT; i++) {
    const flock = Math.floor(i / 11);
    birds.push({
      orbitR: 85 + flock * 42 + (rand() - 0.5) * 16,
      angle: flock * 2.1 + rand() * 0.45,
      y: 44 + flock * 15 + (rand() - 0.5) * 7,
      speed: 0.14 + flock * 0.025 + rand() * 0.02,
      flapPhase: rand() * Math.PI * 2,
      scale: 0.95 + rand() * 0.55,
      flockOffset: (rand() - 0.5) * 10,
    });
  }
  group.add(birdsMesh);

  // 7. ATMOSPHERIC WIND PARTICLES & GOLDEN POLLEN MOTES
  const MAX_PARTICLES = 420;
  const particlePositions = new Float32Array(MAX_PARTICLES * 3);
  const particleSeeds = new Float32Array(MAX_PARTICLES);
  for (let i = 0; i < MAX_PARTICLES; i++) {
    particlePositions[i * 3] = (Math.random() - 0.5) * 180;
    particlePositions[i * 3 + 1] = 10 + Math.random() * 75;
    particlePositions[i * 3 + 2] = (Math.random() - 0.5) * 180;
    particleSeeds[i] = 0.5 + Math.random() * 1.4;
  }
  const particleGeo = track(new THREE.BufferGeometry());
  particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
  const particleMat = track(
    new THREE.PointsMaterial({
      map: glowTex,
      color: 0xffdf9e,
      size: 0.95,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const windParticles = new THREE.Points(particleGeo, particleMat);
  windParticles.frustumCulled = false;
  group.add(windParticles);

  // Soft warm glow sprite seated at the sun direction
  const sunGlowMat = track(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffcc70,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const sunSprite = new THREE.Sprite(sunGlowMat);
  sunSprite.position.copy(sunDir).multiplyScalar(430);
  sunSprite.scale.set(170, 170, 1);
  group.add(sunSprite);

  // Quality scaling hook
  let activeKiteCount = MAX_BG_KITES;
  let activeParticleCount = MAX_PARTICLES;

  const setQuality = (q: QualityLevel) => {
    if (q === 'low') {
      activeKiteCount = 70;
      activeParticleCount = 140;
      cloudMat.opacity = 0.52;
    } else if (q === 'medium') {
      activeKiteCount = 125;
      activeParticleCount = 260;
      cloudMat.opacity = 0.62;
    } else {
      activeKiteCount = MAX_BG_KITES;
      activeParticleCount = MAX_PARTICLES;
      cloudMat.opacity = 0.68;
    }
    bgKitesMesh.count = activeKiteCount;
    particleGeo.setDrawRange(0, activeParticleCount);
  };
  setQuality(initialQuality);

  // Match scene fog to warm horizon
  const fogColorEarly = new THREE.Color(0xdc8d64);
  const fogColorLate = new THREE.Color(0x5d3247);
  const cloudEarly = new THREE.Color(0xffe4c4);
  const cloudLate = new THREE.Color(0xd6897f);
  scene.fog = new THREE.FogExp2(fogColorEarly.getHex(), 0.0029);
  scene.background = fogColorEarly.clone();

  scene.add(group);

  const update = (
    dt: number,
    elapsed: number,
    windAngle: number,
    windStrength: number,
    sunsetProgress: number,
    boostFactor: number,
    playerPos: THREE.Vector3
  ) => {
    skyUniforms.uTime.value = elapsed;
    skyUniforms.uSunsetProgress.value = sunsetProgress;

    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.lerpColors(fogColorEarly, fogColorLate, sunsetProgress);
      scene.fog.density = 0.0027 + sunsetProgress * 0.0007;
    }
    cloudMat.color.lerpColors(cloudEarly, cloudLate, sunsetProgress);

    const wx = Math.cos(windAngle);
    const wz = Math.sin(windAngle);
    const gust = 1 + Math.sin(elapsed * 1.85) * 0.24 + Math.sin(elapsed * 4.2) * 0.1;

    // 1. Dynamic warm dusk illumination & gentle room-light shimmer across ALL buildings
    for (let i = 0; i < buildingMaterials.length; i++) {
      const bm = buildingMaterials[i];
      const shimmer = 0.88 + Math.sin(elapsed * (1.8 + i * 0.35) + i * 2.1) * 0.12;
      const eLevel = (0.04 + sunsetProgress * 0.22) * shimmer;
      bm.emissive.setRGB(eLevel * 1.0, eLevel * 0.56, eLevel * 0.22);
    }
    const outerEm = 0.02 + sunsetProgress * 0.16;
    outerMat.emissive.setRGB(outerEm * 0.95, outerEm * 0.45, outerEm * 0.32);

    // 2. Street-level awnings billowing softly in wind gusts across all 30 core buildings
    for (let i = 0; i < animatedAwnings.length; i++) {
      const aw = animatedAwnings[i];
      const flap = (Math.sin(elapsed * 3.4 + aw.phase) * 0.65 + 0.35) * 0.055 * windStrength * gust;
      aw.obj.rotation.x = aw.baseRotX + aw.side * flap;
    }

    // 3. Flowing vertical festival silk banners rippling off every building parapet
    for (let i = 0; i < animatedBanners.length; i++) {
      const b = animatedBanners[i];
      const waveX = (0.14 + Math.sin(elapsed * 3.1 + b.phase) * 0.16) * Math.min(1.8, windStrength * gust);
      const waveZ = Math.sin(elapsed * 2.5 + b.phase * 1.3) * 0.08 * windStrength;
      b.obj.rotation.x = waveX * b.side;
      b.obj.rotation.z = waveZ;
    }

    // 4. Brass rooftop wind pinwheels spinning smoothly with windStrength
    for (let i = 0; i < animatedSpinners.length; i++) {
      const sp = animatedSpinners[i];
      sp.obj.rotation.z += dt * (2.6 + windStrength * 2.8) * sp.speedMul * gust;
      sp.obj.rotation.y = -windAngle + Math.PI * 0.5 + Math.sin(elapsed * 1.4 + sp.phase) * 0.12;
    }

    // 5. Swinging jharokha & balcony hanging paper lanterns (*kandils*)
    for (let i = 0; i < animatedLanterns.length; i++) {
      const ln = animatedLanterns[i];
      const sw = (0.12 + Math.sin(elapsed * 2.6 + ln.phase) * 0.12) * Math.min(1.8, windStrength);
      ln.obj.rotation.z = Math.sin(elapsed * 2.2 + ln.phase) * sw;
      ln.obj.rotation.x = Math.cos(elapsed * 1.9 + ln.phase) * sw * 0.6;
    }

    // 6. Catenary pendulum wind-sway on draped bunting cords, triangles & hanging bulbs
    for (let i = 0; i < animatedCords.length; i++) {
      const c = animatedCords[i];
      const posAttr = c.line.geometry.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const swayAmt = (Math.sin(elapsed * 2.3 + c.phase) * 0.72 + 0.28) * 0.85 * windStrength * gust;
      for (let s = 0; s <= c.steps; s++) {
        const t = s / c.steps;
        const wgt = Math.sin(t * Math.PI);
        arr[s * 3] = c.start.x + (c.end.x - c.start.x) * t + wx * swayAmt * wgt;
        arr[s * 3 + 1] = c.start.y + (c.end.y - c.start.y) * t - wgt * 3.2;
        arr[s * 3 + 2] = c.start.z + (c.end.z - c.start.z) * t + wz * swayAmt * wgt;
      }
      posAttr.needsUpdate = true;
    }

    if (buntingMesh) {
      for (let i = 0; i < buntingPoints.length; i++) {
        const bp = buntingPoints[i];
        const swayAmt = (Math.sin(elapsed * 2.3 + bp.swayPhase) * 0.72 + 0.28) * 0.85 * windStrength * gust;
        _pos.set(
          bp.basePos.x + wx * swayAmt * bp.sagWeight,
          bp.basePos.y - 0.42,
          bp.basePos.z + wz * swayAmt * bp.sagWeight
        );
        const tilt = Math.sin(elapsed * 3.4 + bp.swayPhase + i * 0.25) * 0.24 * Math.min(1.8, windStrength);
        _euler.set(tilt * wz, bp.rotY, tilt * wx);
        _quat.setFromEuler(_euler);
        _scale.set(1, 1, 1);
        _mat4.compose(_pos, _quat, _scale);
        buntingMesh.setMatrixAt(i, _mat4);
      }
      buntingMesh.instanceMatrix.needsUpdate = true;
    }

    if (bulbPointsGeo && bulbMatRef) {
      const bAttr = bulbPointsGeo.attributes.position as THREE.BufferAttribute;
      const bArr = bAttr.array as Float32Array;
      for (let i = 0; i < buntingBulbsMeta.length; i++) {
        const bm = buntingBulbsMeta[i];
        const swayAmt = (Math.sin(elapsed * 2.3 + bm.swayPhase) * 0.72 + 0.28) * 0.85 * windStrength * gust;
        bArr[i * 3] = bm.basePos.x + wx * swayAmt * bm.sagWeight;
        bArr[i * 3 + 1] = bm.basePos.y;
        bArr[i * 3 + 2] = bm.basePos.z + wz * swayAmt * bm.sagWeight;
      }
      bAttr.needsUpdate = true;
      bulbMatRef.size = (1.85 + sunsetProgress * 0.95) * (0.93 + Math.sin(elapsed * 6.8) * 0.07);
    }

    if (poleLightsMat) {
      poleLightsMat.size = (2.9 + sunsetProgress * 1.15) * (0.94 + Math.sin(elapsed * 7.6) * 0.06);
    }

    // 7. Drift clouds gently across the sunset sky
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      c.group.position.x += wx * c.speed * windStrength * dt;
      c.group.position.z += wz * c.speed * windStrength * dt;
      if (c.group.position.x > 290) c.group.position.x = -290;
      if (c.group.position.x < -290) c.group.position.x = 290;
      if (c.group.position.z > 290) c.group.position.z = -290;
      if (c.group.position.z < -290) c.group.position.z = 290;
    }

    // 8. Flutter rooftop flags with realistic multi-frequency wind gusts & snap
    for (let i = 0; i < flagAnchors.length; i++) {
      const fa = flagAnchors[i];
      _pos.copy(fa.pos);
      const flutter =
        (Math.sin(elapsed * (8.5 + windStrength * 3.5) + fa.phase) * 0.24 +
          Math.sin(elapsed * 16.5 + fa.phase * 1.7) * 0.09) *
        Math.min(1.6, windStrength);
      _euler.set(
        Math.sin(elapsed * 6.2 + fa.phase) * 0.12,
        -windAngle + flutter,
        Math.sin(elapsed * 11.4 + fa.phase) * 0.14
      );
      _quat.setFromEuler(_euler);
      _scale.set(0.95 + Math.sin(elapsed * 12 + fa.phase) * 0.12, 1, 1);
      _mat4.compose(_pos, _quat, _scale);
      flagsMesh.setMatrixAt(i, _mat4);
    }
    flagsMesh.instanceMatrix.needsUpdate = true;

    // 9. Animate distant festival kites with realistic wind-tug surges & banking
    for (let i = 0; i < activeKiteCount; i++) {
      const k = bgKiteData[i];
      const tug = Math.sin(elapsed * 0.85 + k.phase) * 0.18 + Math.sin(elapsed * 2.1 + k.phase * 1.6) * 0.08;
      const ang = k.angle + Math.sin(elapsed * k.speed + k.phase) * 0.16 * windStrength;
      _pos.set(
        Math.cos(ang) * k.dist + wx * tug * 3.0,
        k.y + (Math.sin(elapsed * 1.05 + k.phase) + Math.sin(elapsed * 2.4 + k.phase) * 0.35) * k.bobAmp,
        Math.sin(ang) * k.dist + wz * tug * 3.0
      );
      _euler.set(
        0.2 + Math.sin(elapsed * 1.9 + k.phase) * 0.18 * windStrength,
        -windAngle + Math.PI * 0.5 + Math.sin(elapsed * 1.3 + k.phase) * 0.38,
        Math.sin(elapsed * 2.6 + k.phase) * 0.32 * windStrength
      );
      _quat.setFromEuler(_euler);
      _scale.setScalar(k.scale);
      _mat4.compose(_pos, _quat, _scale);
      bgKitesMesh.setMatrixAt(i, _mat4);
    }
    bgKitesMesh.instanceMatrix.needsUpdate = true;

    // 10. Realistic bird soaring: quick flap bursts alternating with outstretched glides!
    for (let i = 0; i < BIRD_COUNT; i++) {
      const b = birds[i];
      const ang = b.angle + elapsed * b.speed;
      const r = b.orbitR + b.flockOffset;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      const glideCycle = Math.sin(elapsed * 0.85 + b.flapPhase);
      const isFlapping = glideCycle > -0.15;
      const flap = isFlapping
        ? 0.6 + Math.sin(elapsed * 11.2 + b.flapPhase) * 0.62
        : 0.92 + Math.sin(elapsed * 1.8 + b.flapPhase) * 0.08;
      const y = b.y + Math.sin(elapsed * 0.65 + b.flapPhase) * 2.6 + (isFlapping ? 0.25 : 0);
      _pos.set(x, y, z);
      _euler.set(0, -ang, 0.22 + Math.sin(elapsed * 1.6 + b.flapPhase) * 0.12);
      _quat.setFromEuler(_euler);
      _scale.set(b.scale, b.scale * flap, b.scale);
      _mat4.compose(_pos, _quat, _scale);
      birdsMesh.setMatrixAt(i, _mat4);
    }
    birdsMesh.instanceMatrix.needsUpdate = true;

    // 11. Atmospheric wind motes streaming past player
    const speed = (14 + boostFactor * 26) * windStrength;
    const posAttr = particleGeo.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    for (let i = 0; i < activeParticleCount; i++) {
      const i3 = i * 3;
      const sp = speed * particleSeeds[i];
      arr[i3] += wx * sp * dt;
      arr[i3 + 1] += Math.sin(elapsed * 1.4 + i) * 1.2 * dt;
      arr[i3 + 2] += wz * sp * dt;

      // Wrap smoothly around the active player position so particles always surround the viewport
      if (arr[i3] - playerPos.x > 90) arr[i3] -= 180;
      if (arr[i3] - playerPos.x < -90) arr[i3] += 180;
      if (arr[i3 + 2] - playerPos.z > 90) arr[i3 + 2] -= 180;
      if (arr[i3 + 2] - playerPos.z < -90) arr[i3 + 2] += 180;
      if (arr[i3 + 1] < 10) arr[i3 + 1] = 80;
      if (arr[i3 + 1] > 85) arr[i3 + 1] = 14;
    }
    posAttr.needsUpdate = true;
    particleMat.size = 0.88 + boostFactor * 0.65;
    particleMat.opacity = 0.45 + boostFactor * 0.35;

    // Animate central Bhogi bonfire, steam from Pongal pots, foliage, cows & villagers with wind physics
    village.update(elapsed, dt, sunsetProgress, windAngle, windStrength);

    // Animate rooftop Lohri bonfires, embers, lanterns, market canopies & crowds with wind physics
    skylineAtmosphere.update(elapsed, dt, sunsetProgress, windAngle, windStrength);
  };

  const dispose = () => {
    village.dispose();
    skylineAtmosphere.dispose();
    for (const d of disposables) {
      d.dispose();
    }
    scene.remove(group);
  };

  return {
    group,
    skyUniforms,
    update,
    setQuality,
    dispose,
  };
}
