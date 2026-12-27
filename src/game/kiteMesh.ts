import * as THREE from 'three';
import {
  defaultCustomizationForStyle,
  type KiteCustomization,
  type KiteStyleId,
} from '../shared/protocol.ts';
import { createKiteFabricTexture, createNameplateTexture } from './textures.ts';

export interface KiteActor {
  root: THREE.Group;
  body: THREE.Group;
  stringLine: THREE.Line;
  tailLine: THREE.Mesh;
  nameplate?: THREE.Sprite;
  boostGlow: THREE.Sprite;
  styleId: KiteStyleId;
  setStyle: (styleId: KiteStyleId) => void;
  setCustomization: (custom: KiteCustomization) => void;
  updateVisuals: (
    dt: number,
    elapsed: number,
    worldPos: THREE.Vector3,
    yaw: number,
    pitch: number,
    roll: number,
    speedNorm: number,
    windAngle: number,
    anchorX: number,
    anchorZ: number,
    boosting: boolean,
    combo: number
  ) => void;
  updateNameplate: (name: string, score: number) => void;
  dispose: () => void;
}

const TAIL_SEGMENTS = 14;
const STREAMER_SEGMENTS = 10;
const STRING_SEGMENTS = 18;
const _tmpV = new THREE.Vector3();
const _tmpV2 = new THREE.Vector3();

/**
 * Creates a subdivided diamond patang sail BufferGeometry whose vertices can flex in the wind.
 */
function createDiamondSailGeometry(gridN = 6): {
  geo: THREE.BufferGeometry;
  basePositions: Float32Array;
} {
  const cols = gridN + 1;
  const rows = gridN + 1;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices: number[] = [];

  const halfW = 1.95;
  const topH = 2.05;
  const botH = 2.45;

  let vi = 0;
  for (let r = 0; r < rows; r++) {
    const v = r / gridN;
    for (let c = 0; c < cols; c++) {
      const u = c / gridN;
      const su = u - 0.5;
      const sv = v - 0.5;
      const rx = su - sv;
      const ry = su + sv;

      const x = rx * halfW;
      const y = ry >= 0 ? ry * topH : ry * botH;
      const z = -0.18 * (rx * rx) - 0.08 * (ry * ry) + 0.14;

      positions[vi * 3] = x;
      positions[vi * 3 + 1] = y;
      positions[vi * 3 + 2] = z;

      uvs[vi * 2] = 0.5 + rx * 0.5;
      uvs[vi * 2 + 1] = 0.5 + ry * 0.5;
      vi++;
    }
  }

  for (let r = 0; r < gridN; r++) {
    for (let c = 0; c < gridN; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      indices.push(a, b, d, b, e, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  return {
    geo,
    basePositions: positions.slice(),
  };
}

function createRibbonStrip(segments: number): {
  geo: THREE.BufferGeometry;
  nodes: THREE.Vector3[];
} {
  const nodes = Array.from({ length: segments }, () => new THREE.Vector3());
  const positions = new Float32Array(segments * 2 * 3);
  const indices: number[] = [];
  for (let i = 0; i < segments - 1; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  return { geo, nodes };
}

export function createKiteActor(
  scene: THREE.Scene,
  styleOrCustom: KiteStyleId | KiteCustomization,
  anisotropy: number,
  glowTexture: THREE.CanvasTexture,
  isLocalPlayer: boolean
): KiteActor {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const sailPivot = new THREE.Group();
  sailPivot.rotation.x = -Math.PI * 0.28;
  body.add(sailPivot);

  let currentCustom: KiteCustomization =
    typeof styleOrCustom === 'string'
      ? defaultCustomizationForStyle(styleOrCustom)
      : { ...styleOrCustom };
  let activeSailTex: THREE.CanvasTexture = createKiteFabricTexture(currentCustom, anisotropy);

  // 1. Subdivided bowing diamond fabric sail
  const { geo: sailGeo, basePositions } = createDiamondSailGeometry(6);
  disposables.push(sailGeo);
  const sailMat = new THREE.MeshPhysicalMaterial({
    map: activeSailTex,
    roughness: 0.46,
    metalness: 0.04,
    sheen: 0.55,
    sheenRoughness: 0.5,
    sheenColor: new THREE.Color(0xfff1c9),
    side: THREE.DoubleSide,
  });
  disposables.push(sailMat);
  const sailMesh = new THREE.Mesh(sailGeo, sailMat);
  sailMesh.castShadow = isLocalPlayer;
  sailPivot.add(sailMesh);

  // 2. Bamboo spine (tadda)
  const bambooMat = new THREE.MeshStandardMaterial({
    color: 0xa47449,
    roughness: 0.78,
    metalness: 0.02,
  });
  disposables.push(bambooMat);

  const spineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -2.42, 0.08),
    new THREE.Vector3(0, 0, 0.16),
    new THREE.Vector3(0, 2.02, 0.08),
  ]);
  const spineGeo = new THREE.TubeGeometry(spineCurve, 8, 0.042, 6, false);
  disposables.push(spineGeo);
  sailPivot.add(new THREE.Mesh(spineGeo, bambooMat));

  // 3. Curved bamboo bow cross-spar (kaman)
  const bowCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.92, -0.05, -0.02),
    new THREE.Vector3(-0.98, 0.85, 0.14),
    new THREE.Vector3(0, 1.12, 0.18),
    new THREE.Vector3(0.98, 0.85, 0.14),
    new THREE.Vector3(1.92, -0.05, -0.02),
  ]);
  const bowGeo = new THREE.TubeGeometry(bowCurve, 12, 0.036, 6, false);
  disposables.push(bowGeo);
  sailPivot.add(new THREE.Mesh(bowGeo, bambooMat));

  // 4. Brass bridle tie knot on front side
  const knotMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.25,
    metalness: 0.85,
  });
  disposables.push(knotMat);
  const knotGeo = new THREE.SphereGeometry(0.11, 8, 8);
  disposables.push(knotGeo);
  const knotMesh = new THREE.Mesh(knotGeo, knotMat);
  knotMesh.position.set(0, 0.52, -0.25);
  sailPivot.add(knotMesh);

  // 5. Lower triangular stabilizer skirt (funda)
  const skirtShape = new THREE.Shape();
  skirtShape.moveTo(0, 0);
  skirtShape.lineTo(-0.56, -0.92);
  skirtShape.lineTo(0.56, -0.92);
  skirtShape.closePath();
  const skirtGeo = new THREE.ShapeGeometry(skirtShape);
  disposables.push(skirtGeo);
  const skirtMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(currentCustom.streamerColor),
    roughness: 0.56,
    side: THREE.DoubleSide,
  });
  disposables.push(skirtMat);
  const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
  skirtMesh.position.set(0, -2.35, 0.05);
  sailPivot.add(skirtMesh);

  // 6. Dual decorative side corner tassels
  const tasselGeo = new THREE.ConeGeometry(0.12, 0.52, 6);
  tasselGeo.rotateX(Math.PI);
  disposables.push(tasselGeo);
  const tasselLeft = new THREE.Mesh(tasselGeo, skirtMat);
  tasselLeft.position.set(-1.92, -0.28, -0.02);
  const tasselRight = new THREE.Mesh(tasselGeo, skirtMat);
  tasselRight.position.set(1.92, -0.28, -0.02);
  sailPivot.add(tasselLeft, tasselRight);

  // 7. Boost / Combo aura sprite behind the kite
  const boostGlowMat = new THREE.SpriteMaterial({
    map: glowTexture,
    color: new THREE.Color(currentCustom.streamerColor),
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  disposables.push(boostGlowMat);
  const boostGlow = new THREE.Sprite(boostGlowMat);
  boostGlow.scale.set(7.5, 7.5, 1);
  body.add(boostGlow);

  // 8. Dynamic flowing tail & dual side streamer ribbons in player's chosen streamer color
  const tailMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(currentCustom.streamerColor),
    emissive: new THREE.Color(currentCustom.primaryColor),
    emissiveIntensity: 0.22,
    roughness: 0.44,
    side: THREE.DoubleSide,
  });
  disposables.push(tailMat);

  const mainTail = createRibbonStrip(TAIL_SEGMENTS);
  const leftStreamer = createRibbonStrip(STREAMER_SEGMENTS);
  const rightStreamer = createRibbonStrip(STREAMER_SEGMENTS);
  disposables.push(mainTail.geo, leftStreamer.geo, rightStreamer.geo);

  const tailLine = new THREE.Mesh(mainTail.geo, tailMat);
  const leftStreamerMesh = new THREE.Mesh(leftStreamer.geo, tailMat);
  const rightStreamerMesh = new THREE.Mesh(rightStreamer.geo, tailMat);
  tailLine.frustumCulled = false;
  leftStreamerMesh.frustumCulled = false;
  rightStreamerMesh.frustumCulled = false;

  // 9. Realistic catenary manjha string connecting rooftop anchor spool -> kite knot
  const stringPts = new Float32Array((STRING_SEGMENTS + 1) * 3);
  const stringGeo = new THREE.BufferGeometry();
  stringGeo.setAttribute('position', new THREE.BufferAttribute(stringPts, 3));
  disposables.push(stringGeo);
  const stringMat = new THREE.LineBasicMaterial({
    color: 0xfff5db,
    transparent: true,
    opacity: isLocalPlayer ? 0.58 : 0.36,
  });
  disposables.push(stringMat);
  const stringLine = new THREE.Line(stringGeo, stringMat);
  stringLine.frustumCulled = false;

  // 10. Optional floating nameplate sprite for remote players
  let nameplate: THREE.Sprite | undefined;
  let lastPlateKey = '';
  let lastPlateTex: THREE.CanvasTexture | null = null;
  if (!isLocalPlayer) {
    const plateMat = new THREE.SpriteMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    disposables.push(plateMat);
    nameplate = new THREE.Sprite(plateMat);
    nameplate.scale.set(7.4, 2.0, 1);
    nameplate.position.set(0, 3.85, 0);
    nameplate.renderOrder = 10;
    root.add(nameplate);
  }

  let ribbonsInitialized = false;
  let lastCustomSig = JSON.stringify(currentCustom);

  scene.add(root);
  scene.add(tailLine);
  scene.add(leftStreamerMesh);
  scene.add(rightStreamerMesh);
  scene.add(stringLine);

  const setCustomization = (custom: KiteCustomization) => {
    const sig = JSON.stringify(custom);
    if (sig === lastCustomSig) return;
    lastCustomSig = sig;
    currentCustom = { ...custom };

    const nextTex = createKiteFabricTexture(currentCustom, anisotropy);
    sailMat.map = nextTex;
    sailMat.needsUpdate = true;
    activeSailTex.dispose();
    activeSailTex = nextTex;

    skirtMat.color.set(currentCustom.streamerColor);
    tailMat.color.set(currentCustom.streamerColor);
    tailMat.emissive.set(currentCustom.primaryColor);
    boostGlowMat.color.set(currentCustom.streamerColor);
    lastPlateKey = '';
  };

  const setStyle = (newStyleId: KiteStyleId) => {
    setCustomization(defaultCustomizationForStyle(newStyleId));
  };

  const updateNameplate = (name: string, score: number) => {
    if (!nameplate) return;
    const key = `${name}|${currentCustom.primaryColor}|${score}`;
    if (key === lastPlateKey) return;
    lastPlateKey = key;
    const tex = createNameplateTexture(name, currentCustom.primaryColor, score);
    if (lastPlateTex) lastPlateTex.dispose();
    lastPlateTex = tex;
    const mat = nameplate.material as THREE.SpriteMaterial;
    mat.map = tex;
    mat.needsUpdate = true;
  };

  const simulateRibbon = (
    ribbon: { geo: THREE.BufferGeometry; nodes: THREE.Vector3[] },
    localAnchor: THREE.Vector3,
    dt: number,
    elapsed: number,
    yaw: number,
    windX: number,
    windZ: number,
    speedNorm: number,
    segLen: number,
    baseWidth: number,
    phaseOffset: number
  ) => {
    _tmpV.copy(localAnchor);
    sailPivot.localToWorld(_tmpV);
    const { nodes, geo } = ribbon;
    const segCount = nodes.length;

    if (!ribbonsInitialized) {
      for (let i = 0; i < segCount; i++) {
        nodes[i].set(_tmpV.x, _tmpV.y - i * segLen * 0.72, _tmpV.z + i * segLen * 0.52);
      }
    }

    nodes[0].copy(_tmpV);
    const follow = Math.min(1, dt * 16);

    for (let i = 1; i < segCount; i++) {
      const prev = nodes[i - 1];
      const curr = nodes[i];
      const ripple = Math.sin(elapsed * 10.5 - i * 0.68 + phaseOffset) * (0.28 + speedNorm * 0.32);
      curr.x += (windX + ripple) * dt;
      curr.y -= (1.1 - speedNorm * 0.45) * dt;
      curr.z += (windZ + Math.cos(elapsed * 8.2 - i * 0.55 + phaseOffset) * 0.24) * dt;

      _tmpV2.subVectors(curr, prev);
      const len = _tmpV2.length();
      if (len > 0.001) {
        _tmpV2.multiplyScalar(segLen / len);
        curr.lerp(prev.clone().add(_tmpV2), Math.max(0.55, follow));
      }
    }

    const posAttr = geo.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    for (let i = 0; i < segCount; i++) {
      const p = nodes[i];
      const w = (1 - i / segCount) * baseWidth + 0.04;
      const sideX = Math.cos(yaw) * w;
      const sideZ = -Math.sin(yaw) * w;
      const i6 = i * 6;
      arr[i6] = p.x - sideX;
      arr[i6 + 1] = p.y;
      arr[i6 + 2] = p.z - sideZ;
      arr[i6 + 3] = p.x + sideX;
      arr[i6 + 4] = p.y;
      arr[i6 + 5] = p.z + sideZ;
    }
    posAttr.needsUpdate = true;
  };

  const _tailAnchor = new THREE.Vector3(0, -2.95, 0.08);
  const _leftAnchor = new THREE.Vector3(-1.92, -0.5, -0.02);
  const _rightAnchor = new THREE.Vector3(1.92, -0.5, -0.02);

  const updateVisuals = (
    dt: number,
    elapsed: number,
    worldPos: THREE.Vector3,
    yaw: number,
    pitch: number,
    roll: number,
    speedNorm: number,
    windAngle: number,
    anchorX: number,
    anchorZ: number,
    boosting: boolean,
    combo: number
  ) => {
    root.position.copy(worldPos);
    body.rotation.order = 'YXZ';
    const swayZ = Math.sin(elapsed * 3.1 + anchorX) * 0.045;
    const swayX = Math.cos(elapsed * 2.4 + anchorZ) * 0.035;
    body.rotation.set(pitch + swayX, yaw, roll + swayZ);

    // Subtle real-time kite fabric billowing/flutter vertex animation
    const posAttr = sailGeo.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const flutterAmp = 0.045 + speedNorm * 0.065 + (boosting ? 0.055 : 0);
    const flutterFreq = 7.5 + speedNorm * 8.0;
    for (let i = 0; i < posAttr.count; i++) {
      const i3 = i * 3;
      const bx = basePositions[i3];
      const by = basePositions[i3 + 1];
      const bz = basePositions[i3 + 2];
      const edgeWeight = Math.min(1, Math.abs(bx) * 0.45 + Math.max(0, -by) * 0.35);
      arr[i3 + 2] =
        bz + Math.sin(elapsed * flutterFreq + bx * 2.4 + by * 1.9) * flutterAmp * edgeWeight;
    }
    posAttr.needsUpdate = true;

    const tasselSwing = Math.sin(elapsed * 8.5 + speedNorm * 4) * 0.25;
    tasselLeft.rotation.z = tasselSwing - roll * 0.4;
    tasselRight.rotation.z = -tasselSwing - roll * 0.4;

    const targetOpacity = boosting ? 0.52 : combo >= 3 ? 0.24 + (combo - 3) * 0.08 : 0.0;
    boostGlowMat.opacity = THREE.MathUtils.damp(boostGlowMat.opacity, targetOpacity, 6, dt);
    const glowScale = boosting ? 8.8 + Math.sin(elapsed * 18) * 0.6 : 6.4;
    boostGlow.scale.set(glowScale, glowScale, 1);

    const windX = Math.cos(windAngle) * (2.6 + speedNorm * 3.5);
    const windZ = Math.sin(windAngle) * (2.6 + speedNorm * 3.5);

    simulateRibbon(mainTail, _tailAnchor, dt, elapsed, yaw, windX, windZ, speedNorm, 0.62, 0.34, 0);
    simulateRibbon(leftStreamer, _leftAnchor, dt, elapsed, yaw, windX, windZ, speedNorm, 0.46, 0.16, 1.4);
    simulateRibbon(rightStreamer, _rightAnchor, dt, elapsed, yaw, windX, windZ, speedNorm, 0.46, 0.16, 2.8);
    ribbonsInitialized = true;

    // Update realistic catenary string from rooftop anchor to bridle knot
    _tmpV.set(0, 0.52, -0.25);
    sailPivot.localToWorld(_tmpV);
    const sPos = stringGeo.attributes.position as THREE.BufferAttribute;
    const sArr = sPos.array as Float32Array;
    const anchorY = 13.8;
    const sagAmount = Math.max(1.2, (1 - speedNorm * 0.55) * 5.2);
    for (let i = 0; i <= STRING_SEGMENTS; i++) {
      const t = i / STRING_SEGMENTS;
      const x = THREE.MathUtils.lerp(anchorX, _tmpV.x, t);
      const y = THREE.MathUtils.lerp(anchorY, _tmpV.y, t) - Math.sin(t * Math.PI) * sagAmount;
      const z = THREE.MathUtils.lerp(anchorZ, _tmpV.z, t);
      sArr[i * 3] = x;
      sArr[i * 3 + 1] = y;
      sArr[i * 3 + 2] = z;
    }
    sPos.needsUpdate = true;
  };

  const dispose = () => {
    activeSailTex.dispose();
    if (lastPlateTex) lastPlateTex.dispose();
    for (const d of disposables) d.dispose();
    scene.remove(root);
    scene.remove(tailLine);
    scene.remove(leftStreamerMesh);
    scene.remove(rightStreamerMesh);
    scene.remove(stringLine);
  };

  return {
    root,
    body,
    stringLine,
    tailLine,
    nameplate,
    boostGlow,
    styleId: currentCustom.styleId,
    setStyle,
    setCustomization,
    updateVisuals,
    updateNameplate,
    dispose,
  };
}
