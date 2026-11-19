import * as THREE from 'three';

export interface ProceduralTextureSet {
  woodPlanks: THREE.CanvasTexture;
  skyRoad: THREE.CanvasTexture;
  boostPad: THREE.CanvasTexture;
  rampArrow: THREE.CanvasTexture;
  finishChecker: THREE.CanvasTexture;
  tireTread: THREE.CanvasTexture;
  grassTop: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureColorTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextureSet {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  // 1. Weathered Alpine Timber Bridge Planks with Painted Edge Stripes & Bolts
  const [woodCanvas, wCtx] = makeCanvas(512, 512);
  wCtx.fillStyle = '#8F582C';
  wCtx.fillRect(0, 0, 512, 512);

  const plankCount = 8;
  const plankH = 512 / plankCount;
  const woodPalette = ['#A56734', '#9A5F2F', '#B1733E', '#8F5628', '#A96B37'];
  for (let i = 0; i < plankCount; i++) {
    const y = i * plankH;
    wCtx.fillStyle = woodPalette[i % woodPalette.length];
    wCtx.fillRect(0, y + 2, 512, plankH - 4);

    // Subtle wood grain fibers
    wCtx.strokeStyle = 'rgba(55, 28, 10, 0.24)';
    wCtx.lineWidth = 2;
    for (let g = 0; g < 6; g++) {
      wCtx.beginPath();
      const gy = y + 8 + g * 9;
      wCtx.moveTo(0, gy);
      wCtx.bezierCurveTo(170, gy + ((i + g) % 2 === 0 ? 4 : -4), 340, gy - 3, 512, gy + 1);
      wCtx.stroke();
    }

    // Plank dark gap seam
    wCtx.fillStyle = '#42240E';
    wCtx.fillRect(0, y, 512, 4);

    // Metal bolt heads on sides
    wCtx.fillStyle = '#334155';
    for (const bx of [32, 480]) {
      wCtx.beginPath();
      wCtx.arc(bx, y + plankH * 0.5, 5, 0, Math.PI * 2);
      wCtx.fill();
    }
  }
  // Subtle racing edge warning curbs
  for (let i = 0; i < 8; i++) {
    wCtx.fillStyle = i % 2 === 0 ? '#EAB308' : '#1E293B';
    wCtx.fillRect(0, i * 64, 16, 64);
    wCtx.fillRect(496, i * 64, 16, 64);
  }
  const woodPlanks = configureColorTexture(woodCanvas, maxAniso, 1, 2);

  // 2. Colorful High-Altitude Sky Road (vibrant slate-blue asphalt with orange/white racing borders)
  const [skyCanvas, sCtx] = makeCanvas(512, 512);
  sCtx.fillStyle = '#2B3A4E';
  sCtx.fillRect(0, 0, 512, 512);
  // Subtle aggregate grain
  for (let i = 0; i < 1600; i++) {
    const px = (i * 197) % 512;
    const py = (i * 353) % 512;
    sCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
    sCtx.fillRect(px, py, 3, 3);
  }
  // Crisp center dashed racing line
  sCtx.fillStyle = '#FACC15';
  sCtx.fillRect(248, 32, 16, 176);
  sCtx.fillRect(248, 288, 16, 176);
  // Side curbs (orange/white racing stripe)
  for (let i = 0; i < 8; i++) {
    sCtx.fillStyle = i % 2 === 0 ? '#F97316' : '#F8FAFC';
    sCtx.fillRect(0, i * 64, 24, 64);
    sCtx.fillRect(488, i * 64, 24, 64);
  }
  const skyRoad = configureColorTexture(skyCanvas, maxAniso, 1, 2);

  // 3. Boost Pad Texture (electric cyan & amber chevrons)
  const [boostCanvas, bCtx] = makeCanvas(512, 512);
  bCtx.fillStyle = '#0F172A';
  bCtx.fillRect(0, 0, 512, 512);
  // Glowing cyan edges
  bCtx.fillStyle = '#06B6D4';
  bCtx.fillRect(0, 0, 26, 512);
  bCtx.fillRect(486, 0, 26, 512);
  // Three forward chevrons pointing -Z (upward in UV)
  for (let c = 0; c < 3; c++) {
    const baseY = 120 + c * 155;
    bCtx.strokeStyle = c % 2 === 0 ? '#22D3EE' : '#F59E0B';
    bCtx.lineWidth = 34;
    bCtx.lineCap = 'round';
    bCtx.lineJoin = 'round';
    bCtx.beginPath();
    bCtx.moveTo(96, baseY + 55);
    bCtx.lineTo(256, baseY - 45);
    bCtx.lineTo(416, baseY + 55);
    bCtx.stroke();
  }
  const boostPad = configureColorTexture(boostCanvas, maxAniso, 1, 1);

  // 4. Stunt Ramp Launch Texture (warm timber + bright yellow launch chevrons)
  const [rampCanvas, rCtx] = makeCanvas(512, 512);
  rCtx.drawImage(woodCanvas, 0, 0);
  rCtx.fillStyle = 'rgba(245, 158, 11, 0.16)';
  rCtx.fillRect(0, 0, 512, 512);
  for (let c = 0; c < 2; c++) {
    const baseY = 180 + c * 200;
    rCtx.strokeStyle = '#FACC15';
    rCtx.lineWidth = 28;
    rCtx.lineCap = 'round';
    rCtx.lineJoin = 'round';
    rCtx.beginPath();
    rCtx.moveTo(116, baseY + 46);
    rCtx.lineTo(256, baseY - 42);
    rCtx.lineTo(396, baseY + 46);
    rCtx.stroke();
  }
  const rampArrow = configureColorTexture(rampCanvas, maxAniso, 1, 1);

  // 5. Finish Line Checkered Strip
  const [finCanvas, fCtx] = makeCanvas(256, 256);
  const sq = 32;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      fCtx.fillStyle = (x + y) % 2 === 0 ? '#F8FAFC' : '#0F172A';
      fCtx.fillRect(x * sq, y * sq, sq, sq);
    }
  }
  const finishChecker = configureColorTexture(finCanvas, maxAniso, 2, 1);

  // 6. Monster Truck Deep Off-Road Tire Tread
  const [tireCanvas, tCtx] = makeCanvas(256, 256);
  tCtx.fillStyle = '#1A1D22';
  tCtx.fillRect(0, 0, 256, 256);
  tCtx.fillStyle = '#2B3038';
  for (let i = 0; i < 8; i++) {
    const y = i * 32;
    // Left angled lug
    tCtx.beginPath();
    tCtx.moveTo(14, y + 4);
    tCtx.lineTo(118, y + 14);
    tCtx.lineTo(118, y + 26);
    tCtx.lineTo(14, y + 18);
    tCtx.closePath();
    tCtx.fill();
    // Right staggered lug
    tCtx.beginPath();
    tCtx.moveTo(242, y + 16);
    tCtx.lineTo(138, y + 26);
    tCtx.lineTo(138, y + 38);
    tCtx.lineTo(242, y + 28);
    tCtx.closePath();
    tCtx.fill();
  }
  const tireTread = configureColorTexture(tireCanvas, maxAniso, 1, 3);

  // 7. Alpine Floating Island Grass Texture
  const [grassCanvas, gCtx] = makeCanvas(256, 256);
  gCtx.fillStyle = '#4B9443';
  gCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const gx = (i * 89) % 256;
    const gy = (i * 173) % 256;
    gCtx.fillStyle = i % 3 === 0 ? '#5FA94E' : i % 3 === 1 ? '#3A7D37' : '#6DB65B';
    gCtx.fillRect(gx, gy, 5, 5);
  }
  const grassTop = configureColorTexture(grassCanvas, maxAniso, 2, 2);

  // 8. Soft Radial Contact Shadow under Vehicle
  const [shadCanvas, shCtx] = makeCanvas(256, 256);
  const grad = shCtx.createRadialGradient(128, 128, 18, 128, 128, 122);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.36)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 256, 256);
  const contactShadow = new THREE.CanvasTexture(shadCanvas);
  contactShadow.needsUpdate = true;

  return {
    woodPlanks,
    skyRoad,
    boostPad,
    rampArrow,
    finishChecker,
    tireTread,
    grassTop,
    contactShadow,
    dispose: () => {
      woodPlanks.dispose();
      skyRoad.dispose();
      boostPad.dispose();
      rampArrow.dispose();
      finishChecker.dispose();
      tireTread.dispose();
      grassTop.dispose();
      contactShadow.dispose();
    },
  };
}
