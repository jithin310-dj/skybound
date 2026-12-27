import * as THREE from 'three';
import {
  defaultCustomizationForStyle,
  type KiteCustomization,
  type KiteStyleId,
} from '../shared/protocol.ts';

function configureColorTexture(tex: THREE.CanvasTexture, anisotropy: number): THREE.CanvasTexture {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

function drawEmblem(
  ctx: CanvasRenderingContext2D,
  emblem: KiteCustomization['emblem'],
  cx: number,
  cy: number,
  primary: string,
  secondary: string
) {
  if (emblem === 'none') return;
  ctx.save();
  ctx.translate(cx, cy);

  if (emblem === 'sun') {
    ctx.fillStyle = '#fef08a';
    for (let i = 0; i < 12; i++) {
      ctx.rotate((Math.PI * 2) / 12);
      ctx.beginPath();
      ctx.moveTo(0, -44);
      ctx.lineTo(10, -78);
      ctx.lineTo(-10, -78);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(0, 0, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fffbeb';
    ctx.lineWidth = 6;
    ctx.stroke();
  } else if (emblem === 'peacock') {
    // Stylized peacock feather eye
    ctx.fillStyle = '#0f766e';
    ctx.beginPath();
    ctx.ellipse(0, -4, 46, 62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.ellipse(0, 4, 32, 42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.ellipse(0, 10, 20, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath();
    ctx.arc(0, 12, 12, 0, Math.PI * 2);
    ctx.fill();
  } else if (emblem === 'lotus') {
    for (let i = -3; i <= 3; i++) {
      ctx.save();
      ctx.rotate(i * 0.36);
      ctx.fillStyle = Math.abs(i) % 2 === 0 ? '#fff1f2' : secondary;
      ctx.beginPath();
      ctx.moveTo(0, 28);
      ctx.quadraticCurveTo(22, -14, 0, -68 + Math.abs(i) * 8);
      ctx.quadraticCurveTo(-22, -14, 0, 28);
      ctx.fill();
      ctx.strokeStyle = primary;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.ellipse(0, 30, 36, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (emblem === 'star') {
    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 5;
    ctx.beginPath();
    const spikes = 8;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? 64 : 26;
      const a = (i * Math.PI) / spikes - Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (emblem === 'crown') {
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-52, 34);
    ctx.lineTo(-60, -28);
    ctx.lineTo(-24, 4);
    ctx.lineTo(0, -48);
    ctx.lineTo(24, 4);
    ctx.lineTo(60, -28);
    ctx.lineTo(52, 34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(0, 14, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(-28, 18, 6, 0, Math.PI * 2);
    ctx.arc(28, 18, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Generates an authentic vibrant Indian Makar Sankranti patang (diamond kite) fabric texture
 * supporting custom patterns, emblems, and user-chosen primary/secondary colors.
 */
export function createKiteFabricTexture(
  styleOrCustom: KiteStyleId | KiteCustomization,
  anisotropy: number
): THREE.CanvasTexture {
  const custom: KiteCustomization =
    typeof styleOrCustom === 'string'
      ? defaultCustomizationForStyle(styleOrCustom)
      : styleOrCustom;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const primary = custom.primaryColor;
  const secondary = custom.secondaryColor;
  const cx = size / 2;
  const cy = size * 0.48;

  // Base gradient silk background
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, primary);
  grad.addColorStop(0.52, secondary);
  grad.addColorStop(1, primary);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size, size / 2);
  ctx.lineTo(size / 2, size);
  ctx.lineTo(0, size / 2);
  ctx.closePath();
  ctx.clip();

  // Pattern layer
  if (custom.pattern === 'sunburst') {
    ctx.save();
    ctx.translate(cx, cy);
    const rays = 16;
    for (let i = 0; i < rays; i++) {
      ctx.rotate((Math.PI * 2) / rays);
      ctx.fillStyle = i % 2 === 0 ? primary : secondary;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-42, -320);
      ctx.lineTo(42, -320);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  } else if (custom.pattern === 'bandhani') {
    ctx.fillStyle = primary;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = secondary;
    ctx.fillStyle = '#fffbeb';
    for (let row = 0; row < 10; row++) {
      for (let col = 0; col < 10; col++) {
        const dx = col * 58 + (row % 2) * 29;
        const dy = row * 54;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(dx, dy, 16, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(dx, dy, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (custom.pattern === 'stripes') {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-Math.PI / 6);
    for (let x = -420; x <= 420; x += 48) {
      ctx.fillStyle = Math.abs(Math.floor(x / 48)) % 2 === 0 ? primary : secondary;
      ctx.fillRect(x, -420, 48, 840);
    }
    ctx.restore();
  } else if (custom.pattern === 'patchwork') {
    // Classic 4-quadrant Indian patang patchwork
    ctx.fillStyle = primary;
    ctx.fillRect(0, 0, cx, cy);
    ctx.fillRect(cx, cy, cx, size - cy);
    ctx.fillStyle = secondary;
    ctx.fillRect(cx, 0, size - cx, cy);
    ctx.fillRect(0, cy, cx, size - cy);
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, size);
    ctx.moveTo(0, cy);
    ctx.lineTo(size, cy);
    ctx.stroke();
  } else if (custom.pattern === 'lotus') {
    ctx.fillStyle = primary;
    ctx.fillRect(0, 0, size, size);
    ctx.save();
    ctx.translate(cx, cy);
    for (let ring = 2; ring >= 1; ring--) {
      const petals = ring === 2 ? 12 : 8;
      const len = ring === 2 ? 235 : 145;
      for (let i = 0; i < petals; i++) {
        ctx.rotate((Math.PI * 2) / petals);
        ctx.fillStyle = i % 2 === 0 ? secondary : '#fff7ed';
        ctx.globalAlpha = ring === 2 ? 0.6 : 0.85;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(44, -len * 0.5, 0, -len);
        ctx.quadraticCurveTo(-44, -len * 0.5, 0, 0);
        ctx.fill();
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  } else if (custom.pattern === 'waves') {
    ctx.fillStyle = primary;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = secondary;
    ctx.lineWidth = 18;
    for (let y = 30; y < size + 40; y += 54) {
      ctx.beginPath();
      for (let x = 0; x <= size; x += 16) {
        const wy = y + Math.sin((x / size) * Math.PI * 4) * 20;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
  }

  // Center emblem medallion backing when emblem is selected
  if (custom.emblem !== 'none') {
    ctx.fillStyle = 'rgba(22, 14, 34, 0.34)';
    ctx.beginPath();
    ctx.arc(cx, cy, 86, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 5;
    ctx.stroke();
    drawEmblem(ctx, custom.emblem, cx, cy, primary, secondary);
  }

  // Gold zari diamond border trim
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.moveTo(size / 2, 6);
  ctx.lineTo(size - 6, size / 2);
  ctx.lineTo(size / 2, size - 6);
  ctx.lineTo(6, size / 2);
  ctx.closePath();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(60, 28, 12, 0.55)';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Subtle woven silk / handmade paper fiber texture
  ctx.globalAlpha = 0.08;
  for (let y = 0; y < size; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? '#ffffff' : '#000000';
    ctx.fillRect(0, y, size, 1.5);
  }
  for (let x = 0; x < size; x += 6) {
    ctx.fillStyle = x % 12 === 0 ? '#ffffff' : '#000000';
    ctx.fillRect(x, 0, 1.5, size);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  return configureColorTexture(new THREE.CanvasTexture(canvas), anisotropy);
}

/**
 * Generates rich Indian haveli facade textures with cusped arches, painted shutters,
 * carved stone brackets, balcony railings, marigold torans, shop awnings, and warm glow.
 */
export function createBuildingFacadeTexture(
  wallHex: string,
  trimHex: string,
  seed: number,
  anisotropy: number
): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, w, h);

  let s = seed * 9301 + 49297;
  const rand = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };

  // Subtle hand-plastered stucco weathering and limewash texture
  for (let i = 0; i < 650; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const rw = 8 + rand() * 38;
    const rh = 4 + rand() * 20;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,246,230,0.065)' : 'rgba(55,24,12,0.075)';
    ctx.fillRect(x, y, rw, rh);
  }

  // Painted shutter palette for authentic Jaipur/Varanasi/Madurai vibrancy
  const shutterColors = ['#0f766e', '#991b1b', '#1d4ed8', '#b45309', '#6d28d9'];
  const shutterColor = shutterColors[seed % shutterColors.length];
  const accentColor = seed % 2 === 0 ? '#f59e0b' : '#ec4899';

  const floors = 5;
  const floorH = h / floors;
  const cols = 4;
  const colW = w / cols;

  for (let f = 0; f < floors; f++) {
    const fy = f * floorH;
    const isGround = f === floors - 1;

    // Carved cornice ledge & decorative bracket frieze
    ctx.fillStyle = trimHex;
    ctx.fillRect(0, fy, w, 10);
    ctx.fillStyle = 'rgba(42, 18, 12, 0.28)';
    ctx.fillRect(0, fy + 10, w, 6);

    // Repeating stone dentil brackets under each cornice
    ctx.fillStyle = trimHex;
    for (let bx = 8; bx < w; bx += 22) {
      ctx.fillRect(bx, fy + 11, 8, 9);
    }

    // Festive marigold toran stripe on alternate upper ledges
    if (f === 1 || f === 3) {
      ctx.fillStyle = accentColor;
      ctx.globalAlpha = 0.72;
      for (let tx = 14; tx < w; tx += 28) {
        ctx.beginPath();
        ctx.arc(tx, fy + 19, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // Subtle colored decorative dado band separating floors
    ctx.fillStyle = shutterColor;
    ctx.globalAlpha = 0.18;
    ctx.fillRect(0, fy + floorH - 12, w, 12);
    ctx.globalAlpha = 1;

    for (let c = 0; c < cols; c++) {
      const cx = c * colW + colW / 2;
      const wy = fy + floorH * (isGround ? 0.26 : 0.30);
      const winW = colW * (isGround ? 0.56 : 0.44);
      const winH = floorH * (isGround ? 0.64 : 0.48);

      // Painted pilasters flanking each arch
      ctx.fillStyle = trimHex;
      ctx.fillRect(cx - winW / 2 - 12, wy - 2, 7, winH + 10);
      ctx.fillRect(cx + winW / 2 + 5, wy - 2, 7, winH + 10);

      // Ornate scalloped Rajasthani arch surround
      ctx.fillStyle = trimHex;
      ctx.beginPath();
      ctx.moveTo(cx - winW / 2 - 6, wy + winH + 4);
      ctx.lineTo(cx - winW / 2 - 6, wy + winH * 0.28);
      ctx.quadraticCurveTo(cx - winW / 2 - 6, wy - 8, cx, wy - 14);
      ctx.quadraticCurveTo(cx + winW / 2 + 6, wy - 8, cx + winW / 2 + 6, wy + winH * 0.28);
      ctx.lineTo(cx + winW / 2 + 6, wy + winH + 4);
      ctx.closePath();
      ctx.fill();

      // Open painted wooden shutters on upper floors
      if (!isGround) {
        ctx.fillStyle = shutterColor;
        ctx.fillRect(cx - winW / 2 - 20, wy + 6, 13, winH - 6);
        ctx.fillRect(cx + winW / 2 + 7, wy + 6, 13, winH - 6);
        ctx.strokeStyle = 'rgba(255,245,220,0.45)';
        ctx.lineWidth = 1.5;
        for (let ly = wy + 12; ly < wy + winH - 4; ly += 8) {
          ctx.beginPath();
          ctx.moveTo(cx - winW / 2 - 18, ly);
          ctx.lineTo(cx - winW / 2 - 9, ly);
          ctx.moveTo(cx + winW / 2 + 9, ly);
          ctx.lineTo(cx + winW / 2 + 18, ly);
          ctx.stroke();
        }
      }

      // Warm lit interior vs cool twilight blue pane
      const isLit = isGround ? rand() > 0.25 : rand() > 0.42;
      if (isLit) {
        const wg = ctx.createLinearGradient(0, wy, 0, wy + winH);
        wg.addColorStop(0, '#fff3b0');
        wg.addColorStop(0.45, '#f59e0b');
        wg.addColorStop(1, '#9a3412');
        ctx.fillStyle = wg;
      } else {
        const wg = ctx.createLinearGradient(0, wy, 0, wy + winH);
        wg.addColorStop(0, '#362d4e');
        wg.addColorStop(1, '#191426');
        ctx.fillStyle = wg;
      }
      ctx.beginPath();
      ctx.moveTo(cx - winW / 2, wy + winH);
      ctx.lineTo(cx - winW / 2, wy + winH * 0.30);
      ctx.quadraticCurveTo(cx - winW / 2, wy, cx, wy - 7);
      ctx.quadraticCurveTo(cx + winW / 2, wy, cx + winW / 2, wy + winH * 0.30);
      ctx.lineTo(cx + winW / 2, wy + winH);
      ctx.closePath();
      ctx.fill();

      // Delicate arched jaali lattice & mullion grid
      ctx.strokeStyle = 'rgba(48, 22, 14, 0.52)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx, wy - 4);
      ctx.lineTo(cx, wy + winH);
      ctx.moveTo(cx - winW / 2, wy + winH * 0.48);
      ctx.lineTo(cx + winW / 2, wy + winH * 0.48);
      ctx.moveTo(cx - winW / 2, wy + winH * 0.74);
      ctx.lineTo(cx + winW / 2, wy + winH * 0.74);
      ctx.stroke();

      // Tiny carved balcony railing on upper windows
      if (!isGround) {
        ctx.fillStyle = trimHex;
        ctx.fillRect(cx - winW / 2 - 14, wy + winH + 2, winW + 28, 7);
        ctx.fillStyle = 'rgba(40,18,12,0.35)';
        for (let rx = cx - winW / 2 - 8; rx <= cx + winW / 2 + 6; rx += 9) {
          ctx.fillRect(rx, wy + winH - 5, 4, 7);
        }
      } else {
        // Festive hanging marigold garland over street-level doorways/arches
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(cx - winW / 2 - 6, wy + 2);
        ctx.quadraticCurveTo(cx, wy + 18, cx + winW / 2 + 6, wy + 2);
        ctx.stroke();
        ctx.fillStyle = '#facc15';
        for (let t = 0.2; t <= 0.85; t += 0.2) {
          const mx = cx - winW / 2 - 6 + (winW + 12) * t;
          const my = wy + 2 + Math.sin(t * Math.PI) * 10;
          ctx.beginPath();
          ctx.arc(mx, my, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  // Slight ambient occlusion darkening near the street base
  const baseAo = ctx.createLinearGradient(0, h * 0.78, 0, h);
  baseAo.addColorStop(0, 'rgba(0,0,0,0)');
  baseAo.addColorStop(1, 'rgba(28,16,24,0.44)');
  ctx.fillStyle = baseAo;
  ctx.fillRect(0, h * 0.78, w, h * 0.22);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return configureColorTexture(tex, anisotropy);
}

/**
 * Generates weathered sun-baked terracotta rooftop texture with subtle tile grid.
 */
export function createRooftopTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c88c68';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(92, 49, 32, 0.24)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= size; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  for (let i = 0; i < 300; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,235,210,0.08)' : 'rgba(85,42,26,0.08)';
    ctx.fillRect(Math.random() * size, Math.random() * size, 12, 12);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return configureColorTexture(tex, anisotropy);
}

/**
 * Generates a soft radial glow texture used for stars, lanterns, sun halo, and fireworks.
 */
export function createGlowSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.22, 'rgba(255, 244, 200, 0.85)');
  g.addColorStop(0.55, 'rgba(255, 185, 85, 0.26)');
  g.addColorStop(1, 'rgba(255, 140, 40, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a painterly soft cloud puff alpha sprite.
 */
export function createCloudPuffTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const puffs = [
    [128, 134, 72, 0.82],
    [84, 142, 54, 0.68],
    [176, 144, 56, 0.68],
    [116, 102, 52, 0.62],
    [152, 108, 46, 0.56],
  ];

  for (const [x, y, r, alpha] of puffs) {
    const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
    g.addColorStop(0, `rgba(255, 250, 242, ${alpha})`);
    g.addColorStop(0.55, `rgba(255, 232, 206, ${alpha * 0.62})`);
    g.addColorStop(1, 'rgba(255, 210, 175, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a crisp floating nameplate sprite texture displayed above remote kites.
 */
export function createNameplateTexture(
  name: string,
  colorHex: string,
  score: number
): THREE.CanvasTexture {
  const w = 320;
  const h = 86;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  // Dark translucent rounded badge
  ctx.fillStyle = 'rgba(17, 12, 29, 0.82)';
  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(12, 14, w - 24, h - 28, 28);
  ctx.fill();
  ctx.stroke();

  // Color dot swatch
  ctx.fillStyle = colorHex;
  ctx.beginPath();
  ctx.arc(40, h / 2, 10, 0, Math.PI * 2);
  ctx.fill();

  // Name
  ctx.fillStyle = '#fffbeb';
  ctx.font = '700 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(name.slice(0, 12), 62, h / 2 + 1);

  // Score
  ctx.fillStyle = '#fcd34d';
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`${score}`, w - 32, h / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an intricate Makar Sankranti / Pongal Rangoli-Kolam circular mandala texture.
 */
export function createRangoliTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const cx = size / 2;
  const cy = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  // Outer scalloped rice-flour Kolam ring
  ctx.save();
  ctx.translate(cx, cy);

  ctx.fillStyle = '#fffbeb';
  ctx.beginPath();
  ctx.arc(0, 0, 240, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#9a3412';
  ctx.beginPath();
  ctx.arc(0, 0, 224, 0, Math.PI * 2);
  ctx.fill();

  // Outer marigold & vermilion lotus petals
  const outerPetals = 16;
  for (let i = 0; i < outerPetals; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / outerPetals);
    ctx.fillStyle = i % 2 === 0 ? '#f97316' : '#facc15';
    ctx.beginPath();
    ctx.moveTo(0, -110);
    ctx.quadraticCurveTo(38, -172, 0, -218);
    ctx.quadraticCurveTo(-38, -172, 0, -110);
    ctx.fill();
    ctx.strokeStyle = '#fffbeb';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Small white kolam dot at petal tip
    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.arc(0, -206, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Vibrant magenta-teal ring
  ctx.fillStyle = '#be185d';
  ctx.beginPath();
  ctx.arc(0, 0, 146, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 8;
  ctx.stroke();

  // Inner peacock teal petals
  const midPetals = 12;
  for (let i = 0; i < midPetals; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / midPetals);
    ctx.fillStyle = i % 2 === 0 ? '#14b8a6' : '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(0, -48);
    ctx.quadraticCurveTo(28, -98, 0, -138);
    ctx.quadraticCurveTo(-28, -98, 0, -48);
    ctx.fill();
    ctx.strokeStyle = '#fffbeb';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  // Central Surya (Sun) motif
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(0, 0, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ea580c';
  ctx.beginPath();
  ctx.arc(0, 0, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fffbeb';
  ctx.beginPath();
  ctx.arc(0, 0, 20, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  return configureColorTexture(new THREE.CanvasTexture(canvas), anisotropy);
}

/**
 * Generates warm sandstone courtyard paving tiles scattered with festive marigold petals.
 */
export function createCourtyardTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#7d5242';
  ctx.fillRect(0, 0, size, size);

  const tiles = 8;
  const step = size / tiles;
  let s = 1337;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  for (let r = 0; r < tiles; r++) {
    for (let c = 0; c < tiles; c++) {
      const shade = Math.floor((rand() - 0.5) * 20);
      ctx.fillStyle = `rgb(${156 + shade}, ${106 + shade}, ${82 + shade})`;
      ctx.fillRect(c * step + 3, r * step + 3, step - 6, step - 6);
    }
  }

  // Scatter marigold & rose petals softly over stones
  const petals = ['#f97316', '#facc15', '#fb7185', '#fde047'];
  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = petals[i % petals.length];
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.ellipse(rand() * size, rand() * size, 3 + rand() * 3, 1.5 + rand() * 2, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return configureColorTexture(tex, anisotropy);
}

/**
 * Generates an organic flickering flame tongue sprite for the Bhogi/Lohri festival bonfire.
 */
export function createFlameTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  const g = ctx.createRadialGradient(size * 0.5, size * 0.72, 4, size * 0.5, size * 0.56, size * 0.46);
  g.addColorStop(0.0, 'rgba(255, 255, 224, 1.0)');
  g.addColorStop(0.28, 'rgba(255, 212, 71, 0.96)');
  g.addColorStop(0.58, 'rgba(249, 102, 22, 0.85)');
  g.addColorStop(0.84, 'rgba(200, 38, 18, 0.35)');
  g.addColorStop(1.0, 'rgba(120, 12, 8, 0.0)');

  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.06);
  ctx.bezierCurveTo(size * 0.82, size * 0.42, size * 0.92, size * 0.86, size * 0.5, size * 0.94);
  ctx.bezierCurveTo(size * 0.08, size * 0.86, size * 0.18, size * 0.42, size * 0.5, size * 0.06);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
