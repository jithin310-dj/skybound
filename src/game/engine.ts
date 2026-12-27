import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ARENA_RADIUS,
  MAX_ALTITUDE,
  MATCH_DURATION_SEC,
  MIN_ALTITUDE,
  type KiteCustomization,
  type KiteStyleId,
  type MatchPhase,
  type PlayerInputUpdate,
  type QualityLevel,
  type RoomSnapshot,
} from '../shared/protocol.ts';
import { buildFestivalEnvironment, type FestivalEnvironment } from './environment.ts';
import { createKiteActor, type KiteActor } from './kiteMesh.ts';
import { createCloudPuffTexture, createGlowSpriteTexture } from './textures.ts';
import { FestivalAudio } from './audio.ts';

export interface ControlInputState {
  moveX: number; // -1..1 (turn left/right)
  moveY: number; // -1..1 (dive/climb)
  forward: number; // 0..1 (throttle/thrust)
  boosting: boolean;
  cameraYawOffset: number;
  cameraPitchOffset: number;
}

export interface EngineCallbacks {
  onSendUpdate: (update: PlayerInputUpdate) => void;
  onLocalHudTick: (boostEnergy: number, speedKmh: number, altitudeM: number) => void;
  onFireworkBurst?: () => void;
  onWebGLContextLost?: () => void;
}

interface RemoteKiteInterp {
  actor: KiteActor;
  targetPos: THREE.Vector3;
  currPos: THREE.Vector3;
  targetYaw: number;
  targetPitch: number;
  targetRoll: number;
  currYaw: number;
  currPitch: number;
  currRoll: number;
  speedNorm: number;
  anchorX: number;
  anchorZ: number;
  boosting: boolean;
  combo: number;
  name: string;
  score: number;
  styleId: KiteStyleId;
  customSig: string;
}

interface FireworkBurst {
  points: THREE.Points;
  velocities: Float32Array;
  life: number;
  maxLife: number;
}

interface PulseWave {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

// Pre-allocated math helpers for zero GC inside render loop
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function angleLerp(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  return a + diff * t;
}

export class SkyboundEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private env: FestivalEnvironment;
  private glowTex: THREE.CanvasTexture;
  private cloudTex: THREE.CanvasTexture;
  private isSoftwareGl: boolean;
  private quality: QualityLevel;
  private audio: FestivalAudio;
  private callbacks: EngineCallbacks;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;

  private localKite: KiteActor;
  private remoteKites = new Map<string, RemoteKiteInterp>();

  private starMeshes = new Map<string, THREE.Group>();
  private windZoneMeshes = new Map<string, THREE.Group>();
  private stormCloudMeshes = new Map<string, THREE.Group>();
  private fireworks: FireworkBurst[] = [];
  private pulseWaves: PulseWave[] = [];

  // Shared geometries & materials for gameplay entities
  private starGeo: THREE.BufferGeometry;
  private normalStarMat: THREE.MeshStandardMaterial;
  private showerStarMat: THREE.MeshStandardMaterial;
  private goldenKiteMat: THREE.MeshStandardMaterial;
  private ringGeo: THREE.TorusGeometry;
  private ringMat: THREE.MeshBasicMaterial;
  private goldenBeamGeo: THREE.CylinderGeometry;
  private goldenBeamMat: THREE.MeshBasicMaterial;
  private windRingGeo: THREE.TorusGeometry;
  private windRingMat: THREE.MeshBasicMaterial;
  private windInnerMat: THREE.MeshBasicMaterial;
  private pulseRingGeo: THREE.TorusGeometry;
  private stormSpriteMat: THREE.SpriteMaterial;
  private stormFlashMat: THREE.SpriteMaterial;
  private starGlowMat: THREE.SpriteMaterial;
  private goldenGlowMat: THREE.SpriteMaterial;

  // Player flight state
  private pos = new THREE.Vector3(0, 34, 24);
  private vel = new THREE.Vector3(0, 0, -14);
  private yaw = 0;
  private pitch = 0.08;
  private roll = 0;
  private boostEnergy = 1.0; // 0..1
  private boostActive = false;
  private anchorX = -18;
  private anchorZ = 20;
  private localCombo = 0;
  private stormShake = 0;
  private showcaseMode = false;

  // External synced state
  private phase: MatchPhase = 'lobby';
  private localPlayerId = '';
  private snapshot: RoomSnapshot | null = null;
  private paused = false;
  private windAngle = 0.45;
  private windStrength = 1.0;
  private timeRemainingSec = MATCH_DURATION_SEC;

  // Input ref
  private input: ControlInputState = {
    moveX: 0,
    moveY: 0,
    forward: 0.72,
    boosting: false,
    cameraYawOffset: 0,
    cameraPitchOffset: 0,
  };

  // Loop & timing
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private elapsed = 0;
  private lastSendAt = 0;
  private lastHudAt = 0;
  private fireworkTimer = 0;
  private maxAnisotropy = 4;
  private onResizeBound: () => void;
  private onContextLostBound: (e: Event) => void;
  private onContextRestoredBound: () => void;

  constructor(
    container: HTMLElement,
    initialCustom: KiteCustomization,
    quality: QualityLevel,
    audio: FestivalAudio,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.quality = quality;
    this.audio = audio;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.5, 900);
    this.camera.position.set(0, 42, 68);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(width, height);
    this.maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();

    this.applyPixelRatio();
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    // Mandatory procedural studio environment map for crisp metallic/silk PBR reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Balanced 3-point Makar Sankranti sunset lighting rig
    this.hemiLight = new THREE.HemisphereLight(0x8ec5ff, 0x8f4d36, 0.85);
    this.hemiLight.position.set(0, 120, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffcf86, 2.2);
    this.sunLight.position.set(95, 58, -140);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = quality === 'high' ? 1024 : 512;
    this.sunLight.shadow.mapSize.height = quality === 'high' ? 1024 : 512;
    const d = 75;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 20;
    this.sunLight.shadow.camera.far = 280;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.04;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.58);
    this.rimLight.position.set(-70, 50, 90);
    this.scene.add(this.rimLight);

    // Shared procedural textures
    this.glowTex = createGlowSpriteTexture();
    this.cloudTex = createCloudPuffTexture();

    // Build Makar Sankranti 3D world
    this.env = buildFestivalEnvironment(this.scene, this.maxAnisotropy, quality);

    // Shared collectible star & hazard geometries/materials
    this.starGeo = new THREE.OctahedronGeometry(1.65, 0);
    this.normalStarMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.9,
      roughness: 0.18,
      metalness: 0.72,
    });
    this.showerStarMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfb7185,
      emissiveIntensity: 1.0,
      roughness: 0.14,
      metalness: 0.78,
    });
    this.goldenKiteMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.15,
      roughness: 0.12,
      metalness: 0.95,
    });
    this.ringGeo = new THREE.TorusGeometry(2.55, 0.11, 8, 28);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.75,
    });
    this.goldenBeamGeo = new THREE.CylinderGeometry(0.4, 2.2, 46, 12, 1, true);
    this.goldenBeamMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.windRingGeo = new THREE.TorusGeometry(7.2, 0.42, 10, 32);
    this.windRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.windInnerMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.pulseRingGeo = new THREE.TorusGeometry(1, 0.08, 8, 36);
    this.stormSpriteMat = new THREE.SpriteMaterial({
      map: this.cloudTex,
      color: 0x36324d,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.stormFlashMat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.starGlowMat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color: 0xfcd34d,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.goldenGlowMat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color: 0xffd700,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    // Local player's hero diamond kite
    this.localKite = createKiteActor(
      this.scene,
      initialCustom,
      this.maxAnisotropy,
      this.glowTex,
      true
    );

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Event bindings
    this.onResizeBound = () => this.handleResize();
    window.addEventListener('resize', this.onResizeBound);

    this.onContextLostBound = (e: Event) => {
      e.preventDefault();
      this.callbacks.onWebGLContextLost?.();
    };
    this.onContextRestoredBound = () => {
      this.handleResize();
    };
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestoredBound);

    this.lastTime = performance.now();
    this.startLoop();
  }

  private applyPixelRatio() {
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      return;
    }
    const maxDpr = this.quality === 'high' ? 2 : this.quality === 'medium' ? 1.5 : 1;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  }

  public setQuality(q: QualityLevel) {
    this.quality = q;
    this.applyPixelRatio();
    this.env.setQuality(q);
    if (!this.isSoftwareGl) {
      const sz = q === 'high' ? 1024 : 512;
      if (this.sunLight.shadow.mapSize.width !== sz) {
        this.sunLight.shadow.mapSize.width = sz;
        this.sunLight.shadow.mapSize.height = sz;
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
      this.renderer.shadowMap.enabled = q !== 'low';
    }
  }

  public setLocalStyle(styleId: KiteStyleId) {
    this.localKite.setStyle(styleId);
  }

  public setLocalCustomization(custom: KiteCustomization) {
    this.localKite.setCustomization(custom);
  }

  public setShowcaseMode(enabled: boolean) {
    this.showcaseMode = enabled;
  }

  public setLocalPlayerId(id: string) {
    this.localPlayerId = id;
  }

  public setPaused(paused: boolean) {
    this.paused = paused;
  }

  public setControlInput(next: Partial<ControlInputState>) {
    Object.assign(this.input, next);
  }

  public triggerStormShake() {
    this.stormShake = 1.0;
  }

  public triggerPulseWave(x?: number, y?: number, z?: number, colorHex = 0xfde047) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(this.pulseRingGeo, mat);
    mesh.position.set(x ?? this.pos.x, y ?? this.pos.y, z ?? this.pos.z);
    mesh.rotation.x = Math.PI / 2;
    this.scene.add(mesh);
    this.pulseWaves.push({ mesh, life: 0, maxLife: 0.65 });
  }

  public spawnFirework(x?: number, y?: number, z?: number) {
    const count = this.quality === 'low' ? 42 : this.quality === 'medium' ? 68 : 96;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const ox = x ?? (Math.random() - 0.5) * 110;
    const oy = y ?? 46 + Math.random() * 34;
    const oz = z ?? (Math.random() - 0.5) * 110;

    for (let i = 0; i < count; i++) {
      positions[i * 3] = ox;
      positions[i * 3 + 1] = oy;
      positions[i * 3 + 2] = oz;

      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const speed = 12 + Math.random() * 18;
      velocities[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
      velocities[i * 3 + 1] = Math.cos(phi) * speed;
      velocities[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;
    }

    const palette = [0xffcf40, 0xff5e78, 0x38bdf8, 0xfb923c, 0xc084fc, 0x4ade80];
    const color = palette[Math.floor(Math.random() * palette.length)];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      map: this.glowTex,
      color,
      size: 2.8,
      transparent: true,
      opacity: 1.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    this.scene.add(points);
    this.fireworks.push({ points, velocities, life: 0, maxLife: 1.85 });
    this.callbacks.onFireworkBurst?.();
  }

  public applySnapshot(snap: RoomSnapshot) {
    const prevPhase = this.phase;
    this.snapshot = snap;
    this.phase = snap.phase;
    this.windAngle = snap.windAngle;
    this.windStrength = snap.windStrength;
    this.timeRemainingSec = snap.timeRemainingSec;

    // Reset local kite position smoothly when entering countdown or new lobby
    if (snap.phase === 'countdown' && prevPhase !== 'countdown') {
      const me = snap.players.find((p) => p.id === this.localPlayerId);
      if (me) {
        this.pos.set(me.x, me.y, me.z);
        this.vel.set(0, 0, 0);
        this.yaw = me.yaw;
        this.pitch = 0.08;
        this.roll = 0;
        this.boostEnergy = 1.0;
        this.anchorX = me.anchorX;
        this.anchorZ = me.anchorZ;
      }
    }

    // Celebrate victory with initial fireworks volley
    if (snap.phase === 'ended' && prevPhase !== 'ended') {
      this.spawnFirework(-24, 58, -12);
      this.spawnFirework(22, 62, 10);
      this.spawnFirework(0, 68, -26);
    }

    // Sync local player metadata & remote kites
    const activeIds = new Set<string>();
    for (const p of snap.players) {
      if (p.id === this.localPlayerId) {
        this.localCombo = p.combo;
        this.anchorX = p.anchorX;
        this.anchorZ = p.anchorZ;
        continue;
      }
      activeIds.add(p.id);
      let rem = this.remoteKites.get(p.id);
      if (!rem) {
        const actor = createKiteActor(
          this.scene,
          p.kiteCustom || p.kiteStyle,
          this.maxAnisotropy,
          this.glowTex,
          false
        );
        actor.updateNameplate(p.name, p.score);
        rem = {
          actor,
          targetPos: new THREE.Vector3(p.x, p.y, p.z),
          currPos: new THREE.Vector3(p.x, p.y, p.z),
          targetYaw: p.yaw,
          targetPitch: p.pitch,
          targetRoll: p.roll,
          currYaw: p.yaw,
          currPitch: p.pitch,
          currRoll: p.roll,
          speedNorm: 0.4,
          anchorX: p.anchorX,
          anchorZ: p.anchorZ,
          boosting: p.boosting,
          combo: p.combo,
          name: p.name,
          score: p.score,
          styleId: p.kiteStyle,
          customSig: JSON.stringify(p.kiteCustom || p.kiteStyle),
        };
        this.remoteKites.set(p.id, rem);
      } else {
        rem.targetPos.set(p.x, p.y, p.z);
        rem.targetYaw = p.yaw;
        rem.targetPitch = p.pitch;
        rem.targetRoll = p.roll;
        rem.speedNorm = Math.min(1, Math.hypot(p.vx, p.vy, p.vz) / 36);
        rem.anchorX = p.anchorX;
        rem.anchorZ = p.anchorZ;
        rem.boosting = p.boosting;
        rem.combo = p.combo;
        const nextSig = JSON.stringify(p.kiteCustom || p.kiteStyle);
        if (rem.customSig !== nextSig) {
          rem.customSig = nextSig;
          rem.styleId = p.kiteStyle;
          if (p.kiteCustom) {
            rem.actor.setCustomization(p.kiteCustom);
          } else {
            rem.actor.setStyle(p.kiteStyle);
          }
        }
        if (rem.name !== p.name || rem.score !== p.score) {
          rem.name = p.name;
          rem.score = p.score;
          rem.actor.updateNameplate(p.name, p.score);
        }
      }
    }

    for (const [id, rem] of this.remoteKites.entries()) {
      if (!activeIds.has(id)) {
        rem.actor.dispose();
        this.remoteKites.delete(id);
      }
    }

    // Sync collectible stars
    const seenStars = new Set<string>();
    for (const s of snap.stars) {
      seenStars.add(s.id);
      let meshGroup = this.starMeshes.get(s.id);
      if (!meshGroup) {
        meshGroup = new THREE.Group();
        if (s.kind === 'golden') {
          const core = new THREE.Mesh(this.starGeo, this.goldenKiteMat);
          core.scale.set(1.35, 1.8, 0.55);
          meshGroup.add(core);
          const ring = new THREE.Mesh(this.ringGeo, this.ringMat);
          ring.scale.setScalar(1.35);
          meshGroup.add(ring);
          const glow = new THREE.Sprite(this.goldenGlowMat);
          glow.scale.set(11, 11, 1);
          meshGroup.add(glow);
          const beam = new THREE.Mesh(this.goldenBeamGeo, this.goldenBeamMat);
          meshGroup.add(beam);
        } else {
          const core = new THREE.Mesh(
            this.starGeo,
            s.kind === 'shower' ? this.showerStarMat : this.normalStarMat
          );
          core.scale.setScalar(s.kind === 'shower' ? 1.1 : 0.95);
          meshGroup.add(core);
          const ring = new THREE.Mesh(this.ringGeo, this.ringMat);
          ring.scale.setScalar(s.kind === 'shower' ? 0.9 : 0.78);
          meshGroup.add(ring);
          const glow = new THREE.Sprite(this.starGlowMat);
          glow.scale.set(s.kind === 'shower' ? 7.8 : 6.4, s.kind === 'shower' ? 7.8 : 6.4, 1);
          meshGroup.add(glow);
        }
        meshGroup.position.set(s.x, s.y, s.z);
        meshGroup.userData.kind = s.kind;
        meshGroup.userData.phase = s.phase;
        this.scene.add(meshGroup);
        this.starMeshes.set(s.id, meshGroup);
      } else {
        meshGroup.position.set(s.x, s.y, s.z);
      }
    }
    for (const [id, meshGroup] of this.starMeshes.entries()) {
      if (!seenStars.has(id)) {
        this.scene.remove(meshGroup);
        this.starMeshes.delete(id);
      }
    }

    // Sync wind boost zones
    const seenWinds = new Set<string>();
    for (const wz of snap.windZones) {
      seenWinds.add(wz.id);
      let wg = this.windZoneMeshes.get(wz.id);
      if (!wg) {
        wg = new THREE.Group();
        const outer = new THREE.Mesh(this.windRingGeo, this.windRingMat);
        const inner = new THREE.Mesh(this.windRingGeo, this.windInnerMat);
        inner.scale.setScalar(0.68);
        wg.add(outer, inner);
        this.scene.add(wg);
        this.windZoneMeshes.set(wz.id, wg);
      }
      wg.position.set(wz.x, wz.y, wz.z);
      wg.lookAt(wz.x + wz.dirX * 10, wz.y + wz.dirY * 10, wz.z + wz.dirZ * 10);
    }
    for (const [id, wg] of this.windZoneMeshes.entries()) {
      if (!seenWinds.has(id)) {
        this.scene.remove(wg);
        this.windZoneMeshes.delete(id);
      }
    }

    // Sync moving storm clouds
    const seenStorms = new Set<string>();
    for (const sc of snap.stormClouds) {
      seenStorms.add(sc.id);
      let sg = this.stormCloudMeshes.get(sc.id);
      if (!sg) {
        sg = new THREE.Group();
        for (let i = 0; i < 6; i++) {
          const sp = new THREE.Sprite(this.stormSpriteMat);
          const a = (i / 6) * Math.PI * 2;
          sp.position.set(
            Math.cos(a) * (i % 2 === 0 ? 3.8 : 2.1),
            (i % 3 - 1) * 1.4,
            Math.sin(a) * (i % 2 === 0 ? 3.6 : 2.0)
          );
          const sz = 11.5 + (i % 3) * 2.5;
          sp.scale.set(sz, sz * 0.65, 1);
          sg.add(sp);
        }
        const flashMat = this.stormFlashMat.clone();
        const flash = new THREE.Sprite(flashMat);
        flash.scale.set(14, 14, 1);
        sg.add(flash);
        sg.userData.flashMat = flashMat;
        sg.userData.phase = sc.phase;
        this.scene.add(sg);
        this.stormCloudMeshes.set(sc.id, sg);
      }
      sg.position.set(sc.x, sc.y, sc.z);
    }
    for (const [id, sg] of this.stormCloudMeshes.entries()) {
      if (!seenStorms.has(id)) {
        const fm = sg.userData.flashMat as THREE.SpriteMaterial | undefined;
        fm?.dispose();
        this.scene.remove(sg);
        this.stormCloudMeshes.delete(id);
      }
    }
  }

  public clearMatchEntities() {
    for (const rem of this.remoteKites.values()) rem.actor.dispose();
    this.remoteKites.clear();
    for (const g of this.starMeshes.values()) this.scene.remove(g);
    this.starMeshes.clear();
    for (const g of this.windZoneMeshes.values()) this.scene.remove(g);
    this.windZoneMeshes.clear();
    for (const g of this.stormCloudMeshes.values()) {
      const fm = g.userData.flashMat as THREE.SpriteMaterial | undefined;
      fm?.dispose();
      this.scene.remove(g);
    }
    this.stormCloudMeshes.clear();
    this.snapshot = null;
    this.phase = 'lobby';
    this.timeRemainingSec = MATCH_DURATION_SEC;
    this.localCombo = 0;
  }

  private handleResize() {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.applyPixelRatio();
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 6);
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      this.step(dt, now);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    this.frameId = requestAnimationFrame(tick);
  }

  private step(dt: number, nowMs: number) {
    if (!this.paused) {
      this.elapsed += dt;
    }
    const e = this.elapsed;

    // Sunset progress shifts gracefully from warm afternoon gold -> luminous twilight for fireworks
    const sunsetProgress =
      this.phase === 'ended'
        ? 0.96
        : this.phase === 'playing'
          ? THREE.MathUtils.clamp(1 - this.timeRemainingSec / MATCH_DURATION_SEC, 0, 0.88)
          : 0.14;

    // Lighting warmth transition
    this.sunLight.intensity = THREE.MathUtils.lerp(2.25, 1.05, sunsetProgress);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.88, 0.62, sunsetProgress);

    // Local kite physics
    if (this.phase === 'playing' && !this.paused) {
      const turnInput = this.input.moveX;
      const climbInput = this.input.moveY;

      // Boost energy drain / recharge
      const wantsBoost = this.input.boosting && this.boostEnergy > 0.06;
      this.boostActive = wantsBoost;
      if (wantsBoost) {
        this.boostEnergy = Math.max(0, this.boostEnergy - dt * 0.42);
      } else {
        this.boostEnergy = Math.min(1, this.boostEnergy + dt * 0.2);
      }

      // Smooth aerodynamic yaw turning & bank roll
      const turnRate = wantsBoost ? 2.15 : 1.85;
      this.yaw -= turnInput * turnRate * dt;
      const targetRoll = -turnInput * (wantsBoost ? 0.72 : 0.56);
      this.roll = THREE.MathUtils.damp(this.roll, targetRoll, 7.5, dt);

      // Climb/dive pitch
      const targetPitch = THREE.MathUtils.clamp(climbInput * 0.58, -0.56, 0.62);
      this.pitch = THREE.MathUtils.damp(this.pitch, targetPitch, 6.5, dt);

      // Forward flight direction
      const fwdX = -Math.sin(this.yaw);
      const fwdZ = -Math.cos(this.yaw);
      const cruiseSpeed = 24.5;
      const boostBonus = wantsBoost ? 19.5 : 0;
      const throttle = 0.58 + this.input.forward * 0.42;

      // Check if flying inside a wind boost thermal ring
      let inThermal = false;
      if (this.snapshot) {
        for (const wz of this.snapshot.windZones) {
          const distSq =
            (this.pos.x - wz.x) ** 2 + (this.pos.y - wz.y) ** 2 + (this.pos.z - wz.z) ** 2;
          if (distSq <= wz.radius * wz.radius) {
            inThermal = true;
            this.boostEnergy = Math.min(1, this.boostEnergy + dt * 0.5);
            break;
          }
        }
      }

      const targetSpeed = (cruiseSpeed + boostBonus + (inThermal ? 16 : 0)) * throttle;
      const windPushX = Math.cos(this.windAngle) * 3.8 * this.windStrength;
      const windPushZ = Math.sin(this.windAngle) * 3.8 * this.windStrength;

      _v1.set(
        fwdX * targetSpeed + windPushX,
        climbInput * (wantsBoost ? 24 : 18) + (inThermal ? 5 : 0) + Math.sin(e * 1.9) * 1.2,
        fwdZ * targetSpeed + windPushZ
      );

      // Exponential aerodynamic acceleration / drag
      const accelLambda = wantsBoost ? 4.8 : 3.2;
      this.vel.x = THREE.MathUtils.damp(this.vel.x, _v1.x, accelLambda, dt);
      this.vel.y = THREE.MathUtils.damp(this.vel.y, _v1.y, 4.4, dt);
      this.vel.z = THREE.MathUtils.damp(this.vel.z, _v1.z, accelLambda, dt);

      this.pos.addScaledVector(this.vel, dt);

      // Soft curved arena boundary nudges player inward cleanly
      const distFromCenter = Math.hypot(this.pos.x, this.pos.z);
      if (distFromCenter > ARENA_RADIUS - 3) {
        const pull = (distFromCenter - (ARENA_RADIUS - 3)) * 0.25;
        const nx = this.pos.x / distFromCenter;
        const nz = this.pos.z / distFromCenter;
        this.pos.x -= nx * Math.min(distFromCenter - (ARENA_RADIUS - 3), pull + 0.2);
        this.pos.z -= nz * Math.min(distFromCenter - (ARENA_RADIUS - 3), pull + 0.2);
        this.vel.x -= nx * 12 * dt;
        this.vel.z -= nz * 12 * dt;
      }
      if (this.pos.y < MIN_ALTITUDE) {
        this.pos.y = MIN_ALTITUDE;
        this.vel.y = Math.max(0, this.vel.y);
      } else if (this.pos.y > MAX_ALTITUDE) {
        this.pos.y = MAX_ALTITUDE;
        this.vel.y = Math.min(0, this.vel.y);
      }

      // Send throttled player state to Socket.IO server (~25 Hz)
      if (nowMs - this.lastSendAt >= 40) {
        this.lastSendAt = nowMs;
        this.callbacks.onSendUpdate({
          x: this.pos.x,
          y: this.pos.y,
          z: this.pos.z,
          vx: this.vel.x,
          vy: this.vel.y,
          vz: this.vel.z,
          yaw: this.yaw,
          pitch: this.pitch,
          roll: this.roll,
          boosting: wantsBoost,
        });
      }
    } else {
      // Gentle scenic soaring figure-8 during menu, lobby, countdown, or victory screen
      const orbitA = e * 0.24;
      this.pos.set(
        Math.sin(orbitA) * 28,
        36 + Math.sin(e * 0.65) * 4.2,
        Math.cos(orbitA) * 26
      );
      this.yaw = -orbitA - Math.PI * 0.5;
      this.pitch = Math.cos(e * 0.65) * 0.14;
      this.roll = Math.sin(orbitA) * 0.26;
      this.boostActive = false;
    }

    const speed = this.vel.length();
    const speedNorm = Math.min(1, speed / 42);
    const altNorm = THREE.MathUtils.clamp(
      (this.pos.y - MIN_ALTITUDE) / (MAX_ALTITUDE - MIN_ALTITUDE),
      0,
      1
    );

    // Update hero local kite visuals
    this.localKite.updateVisuals(
      dt,
      e,
      this.pos,
      this.yaw,
      this.pitch,
      this.roll,
      this.phase === 'playing' ? speedNorm : 0.45,
      this.windAngle,
      this.anchorX,
      this.anchorZ,
      this.boostActive,
      this.localCombo
    );

    // Update remote multiplayer kites with smooth exponential interpolation
    for (const rem of this.remoteKites.values()) {
      rem.currPos.x = THREE.MathUtils.damp(rem.currPos.x, rem.targetPos.x, 9, dt);
      rem.currPos.y = THREE.MathUtils.damp(rem.currPos.y, rem.targetPos.y, 9, dt);
      rem.currPos.z = THREE.MathUtils.damp(rem.currPos.z, rem.targetPos.z, 9, dt);
      rem.currYaw = angleLerp(rem.currYaw, rem.targetYaw, Math.min(1, dt * 10));
      rem.currPitch = THREE.MathUtils.damp(rem.currPitch, rem.targetPitch, 9, dt);
      rem.currRoll = THREE.MathUtils.damp(rem.currRoll, rem.targetRoll, 9, dt);
      rem.actor.updateVisuals(
        dt,
        e,
        rem.currPos,
        rem.currYaw,
        rem.currPitch,
        rem.currRoll,
        rem.speedNorm,
        this.windAngle,
        rem.anchorX,
        rem.anchorZ,
        rem.boosting,
        rem.combo
      );
    }

    // Animate collectible festival stars & golden kite rewards
    for (const g of this.starMeshes.values()) {
      const p = (g.userData.phase as number) || 0;
      const isGold = g.userData.kind === 'golden';
      g.rotation.y = e * (isGold ? 2.4 : 1.7) + p;
      const child0 = g.children[0];
      if (child0) child0.rotation.z = Math.sin(e * 2.5 + p) * 0.25;
      const bob = Math.sin(e * 2.2 + p) * 0.015;
      g.position.y += bob;
      const ring = g.children[1];
      if (ring) {
        ring.rotation.x = e * 1.9 + p;
      }
    }

    // Animate wind boost rings
    for (const wg of this.windZoneMeshes.values()) {
      wg.children[0].rotation.z = e * 1.8;
      wg.children[1].rotation.z = -e * 2.9;
    }

    // Animate storm cloud internal lightning flicker
    for (const sg of this.stormCloudMeshes.values()) {
      const fm = sg.userData.flashMat as THREE.SpriteMaterial | undefined;
      if (fm) {
        const ph = (sg.userData.phase as number) || 0;
        const pulse = Math.sin(e * 11 + ph * 9) * Math.sin(e * 3.7 + ph * 3);
        fm.opacity = pulse > 0.72 ? (pulse - 0.72) * 2.8 : 0.04;
      }
    }

    // Animate expanding magnet collect pulse rings
    for (let i = this.pulseWaves.length - 1; i >= 0; i--) {
      const pw = this.pulseWaves[i];
      pw.life += dt;
      const t = pw.life / pw.maxLife;
      if (t >= 1) {
        this.scene.remove(pw.mesh);
        (pw.mesh.material as THREE.Material).dispose();
        this.pulseWaves.splice(i, 1);
      } else {
        pw.mesh.scale.setScalar(1 + t * 18);
        (pw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.8;
      }
    }

    // Victory celebration fireworks
    if (this.phase === 'ended') {
      this.fireworkTimer -= dt;
      if (this.fireworkTimer <= 0) {
        this.fireworkTimer = 0.65 + Math.random() * 0.65;
        this.spawnFirework();
      }
    }

    for (let i = this.fireworks.length - 1; i >= 0; i--) {
      const fw = this.fireworks[i];
      fw.life += dt;
      const t = fw.life / fw.maxLife;
      if (t >= 1) {
        this.scene.remove(fw.points);
        fw.points.geometry.dispose();
        (fw.points.material as THREE.Material).dispose();
        this.fireworks.splice(i, 1);
      } else {
        const posAttr = fw.points.geometry.attributes.position as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const count = posAttr.count;
        for (let p = 0; p < count; p++) {
          const i3 = p * 3;
          fw.velocities[i3] *= 1 - dt * 1.1;
          fw.velocities[i3 + 1] -= 9.8 * dt;
          fw.velocities[i3 + 2] *= 1 - dt * 1.1;
          arr[i3] += fw.velocities[i3] * dt;
          arr[i3 + 1] += fw.velocities[i3 + 1] * dt;
          arr[i3 + 2] += fw.velocities[i3 + 2] * dt;
        }
        posAttr.needsUpdate = true;
        (fw.points.material as THREE.PointsMaterial).opacity = 1 - t * t;
      }
    }

    // Environment update (sky shader, clouds, birds, distant kites, wind motes)
    this.env.update(
      dt,
      e,
      this.windAngle,
      this.windStrength,
      sunsetProgress,
      this.boostActive ? 1 : 0,
      this.pos
    );

    // Dynamic cinematic chase camera
    if (this.phase === 'playing') {
      const camYaw = this.yaw + this.input.cameraYawOffset;
      const camDist = this.boostActive ? 18.8 : 15.6;
      const camHeight = 5.4 + this.input.cameraPitchOffset * 8.5;

      _camDesired.set(
        this.pos.x + Math.sin(camYaw) * camDist,
        Math.max(18, this.pos.y + camHeight),
        this.pos.z + Math.cos(camYaw) * camDist
      );
      _camTarget.set(
        this.pos.x - Math.sin(this.yaw) * 10,
        this.pos.y + 0.8,
        this.pos.z - Math.cos(this.yaw) * 10
      );

      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camDesired.x, 5.2, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camDesired.y, 4.8, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camDesired.z, 5.2, dt);

      if (this.stormShake > 0.01) {
        this.stormShake = Math.max(0, this.stormShake - dt * 2.4);
        this.camera.position.x += (Math.random() - 0.5) * this.stormShake * 1.9;
        this.camera.position.y += (Math.random() - 0.5) * this.stormShake * 1.6;
      }

      const targetFov = this.boostActive ? 72 : 62 + speedNorm * 4;
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5.5, dt);
      this.camera.updateProjectionMatrix();

      this.camera.lookAt(_camTarget);
      this.camera.rotation.z += -this.roll * 0.11;

      this.audio.updateFlight(speedNorm, altNorm, this.boostActive);
    } else if (this.phase === 'ended') {
      // Wide festive skyline camera overlooking fireworks
      const a = e * 0.12;
      _v2.set(Math.sin(a) * 86, 46, Math.cos(a) * 86);
      this.camera.position.lerp(_v2, Math.min(1, dt * 2.2));
      _v3.set(0, 44, 0);
      this.camera.lookAt(_v3);
      this.audio.updateFlight(0.25, 0.5, false);
    } else if (this.showcaseMode) {
      // Close-up showcase framing offset slightly so the customizer panel never obscures the kite
      const fwdX = -Math.sin(this.yaw);
      const fwdZ = -Math.cos(this.yaw);
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);
      _v2.set(
        this.pos.x + fwdX * 8.6 + rightX * 3.8,
        this.pos.y + 3.2,
        this.pos.z + fwdZ * 8.6 + rightZ * 3.8
      );
      this.camera.position.lerp(_v2, Math.min(1, dt * 4.5));
      _v3.set(this.pos.x + rightX * 1.4, this.pos.y - 0.5, this.pos.z + rightZ * 1.4);
      this.camera.lookAt(_v3);
      this.audio.updateFlight(0.24, 0.4, false);
    } else {
      // Sweeping golden sunset festival flyover showcasing the hero kite, havelis & courtyard bonfire below
      const a = e * 0.11;
      _v2.set(
        this.pos.x + Math.sin(a + 0.55) * 44,
        this.pos.y + 12 + Math.sin(e * 0.35) * 3.5,
        this.pos.z + Math.cos(a + 0.55) * 44
      );
      this.camera.position.lerp(_v2, Math.min(1, dt * 1.6));
      this.camera.lookAt(this.pos.x * 0.4, 18, this.pos.z * 0.4);
      this.audio.updateFlight(0.22, 0.4, false);
    }

    // Throttled HUD telemetry callback
    if (nowMs - this.lastHudAt >= 120) {
      this.lastHudAt = nowMs;
      this.callbacks.onLocalHudTick(
        this.boostEnergy,
        Math.round(speed * 1.85),
        Math.round(this.pos.y)
      );
    }
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResizeBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestoredBound);

    this.localKite.dispose();
    this.clearMatchEntities();
    this.env.dispose();
    this.glowTex.dispose();
    this.cloudTex.dispose();
    this.starGeo.dispose();
    this.normalStarMat.dispose();
    this.showerStarMat.dispose();
    this.goldenKiteMat.dispose();
    this.ringGeo.dispose();
    this.ringMat.dispose();
    this.goldenBeamGeo.dispose();
    this.goldenBeamMat.dispose();
    this.windRingGeo.dispose();
    this.windRingMat.dispose();
    this.windInnerMat.dispose();
    this.pulseRingGeo.dispose();
    this.stormSpriteMat.dispose();
    this.stormFlashMat.dispose();
    this.starGlowMat.dispose();
    this.goldenGlowMat.dispose();

    for (const fw of this.fireworks) {
      fw.points.geometry.dispose();
      (fw.points.material as THREE.Material).dispose();
    }
    this.renderer.dispose();
  }
}
