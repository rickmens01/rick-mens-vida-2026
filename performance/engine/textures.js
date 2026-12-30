import * as THREE from 'three';

const SIZE = 512;

function makeCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  return canvas;
}

function seededRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 0x100000000;
  };
}

function addNoise(ctx, { count = 11500, alpha = 0.12, seed = 1, colors = ['#ffffff', '#111111'] } = {}) {
  const random = seededRandom(seed);
  for (let i = 0; i < count; i += 1) {
    const color = colors[(random() * colors.length) | 0];
    const size = random() > 0.92 ? 2 : 1;
    ctx.globalAlpha = alpha * (0.35 + random() * 0.65);
    ctx.fillStyle = color;
    ctx.fillRect((random() * SIZE) | 0, (random() * SIZE) | 0, size, size);
  }
  ctx.globalAlpha = 1;
}

function canvasTexture(canvas, repeatX = 1, repeatY = 1) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Create a readable, front-facing sign texture without external image assets.
 * `border` may be a CSS color, a pixel width, or { color, width }.
 */
export function createSignTexture(text, options = {}) {
  const width = Number.isFinite(options.width) && options.width > 0 ? Math.max(1, Math.round(options.width)) : 1024;
  const height = Number.isFinite(options.height) && options.height > 0 ? Math.max(1, Math.round(options.height)) : 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to create a 2D canvas context for sign texture.');

  const background = options.background ?? '#183b56';
  const color = options.color ?? '#ffffff';
  let borderColor = '#ffffff';
  let borderWidth = Math.max(1, Math.round(Math.min(width, height) * 0.018));
  if (typeof options.border === 'string') {
    borderColor = options.border;
  } else if (typeof options.border === 'number' && Number.isFinite(options.border)) {
    borderWidth = Math.max(0, options.border);
  } else if (options.border && typeof options.border === 'object') {
    if (options.border.color != null) borderColor = options.border.color;
    if (Number.isFinite(options.border.width)) borderWidth = Math.max(0, options.border.width);
  }
  const padding = Number.isFinite(options.padding)
    ? Math.max(0, options.padding)
    : Math.round(Math.min(width, height) * 0.09);

  // Draw the border first, then inset the sign face so all edges stay clean.
  ctx.fillStyle = borderColor;
  ctx.fillRect(0, 0, width, height);
  const inset = Math.min(borderWidth, Math.floor((Math.min(width, height) - 1) / 2));
  ctx.fillStyle = background;
  ctx.fillRect(inset, inset, width - inset * 2, height - inset * 2);

  const innerPadding = Math.min(padding, Math.max(0, (Math.min(width, height) - inset * 2) / 2 - 1));
  const contentWidth = Math.max(1, width - inset * 2 - innerPadding * 2);
  const contentHeight = Math.max(1, height - inset * 2 - innerPadding * 2);
  const sourceLines = String(text ?? '').split(/\r?\n/);

  // Wrap long phrases (including a single long word), then find the largest
  // font size for which every line fits both the available width and height.
  const fit = (fontSize) => {
    ctx.font = `700 ${fontSize}px Arial, Helvetica, sans-serif`;
    const lines = [];
    for (const sourceLine of sourceLines) {
      const words = sourceLine.trim().split(/\s+/).filter(Boolean);
      if (!words.length) {
        lines.push('');
        continue;
      }
      let line = '';
      for (const word of words) {
        const candidate = line ? `${line} ${word}` : word;
        if (ctx.measureText(candidate).width <= contentWidth) {
          line = candidate;
          continue;
        }
        if (line) lines.push(line);
        line = '';
        let chunk = '';
        for (const character of Array.from(word)) {
          const next = chunk + character;
          if (chunk && ctx.measureText(next).width > contentWidth) {
            lines.push(chunk);
            chunk = character;
          } else {
            chunk = next;
          }
        }
        line = chunk;
      }
      if (line) lines.push(line);
    }
    const lineHeight = fontSize * 1.18;
    return { lines, lineHeight, fits: lines.length * lineHeight <= contentHeight && lines.every((line) => ctx.measureText(line).width <= contentWidth) };
  };

  let low = 1;
  let high = Math.max(1, Math.floor(Math.min(contentWidth, contentHeight) * 0.8));
  let chosen = fit(low);
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const candidate = fit(middle);
    if (candidate.fits) {
      chosen = candidate;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }

  if (chosen.lines.some((line) => line.length)) {
    const fontSize = Math.max(1, high);
    ctx.font = `700 ${fontSize}px Arial, Helvetica, sans-serif`;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const firstY = (height - (chosen.lines.length - 1) * chosen.lineHeight) / 2;
    chosen.lines.forEach((line, index) => ctx.fillText(line, width / 2, firstY + index * chosen.lineHeight, contentWidth));
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  // Keep sign canvases one-to-one: no tiling, cropping, or UV mirroring.
  texture.repeat.set(1, 1);
  // Standard PlaneGeometry faces +Z; flipY=true puts the canvas top at the
  // top of that visible face while keeping the lettering in normal reading order.
  texture.flipY = true;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Fine asphalt grain with restrained, repeating lane/edge paint. */
export function createAsphaltTexture() {
  const canvas = makeCanvas();
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#34383b';
  ctx.fillRect(0, 0, SIZE, SIZE);

  // Very low-contrast aggregate flecks keep the road from reading as a flat slab.
  addNoise(ctx, { count: 16500, alpha: 0.19, seed: 711, colors: ['#aeb3b4', '#16191b', '#707679'] });

  // Narrow edge guides and a dashed center divider. The longitudinal direction
  // follows canvas Y so the standard road UV layout can repeat along its length.
  ctx.globalAlpha = 0.78;
  ctx.fillStyle = '#d8d6c9';
  ctx.fillRect(17, 0, 4, SIZE);
  ctx.fillRect(SIZE - 21, 0, 4, SIZE);
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = '#e6bd47';
  for (let y = 12; y < SIZE; y += 112) {
    ctx.fillRect(SIZE / 2 - 3, y, 6, 54);
  }
  ctx.globalAlpha = 1;
  return canvasTexture(canvas, 1, 1);
}

/** Concrete sidewalk slabs with subtle seams and worn surface variation. */
export function createSidewalkTexture() {
  const canvas = makeCanvas();
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#858b8d';
  ctx.fillRect(0, 0, SIZE, SIZE);
  addNoise(ctx, { count: 13000, alpha: 0.13, seed: 292, colors: ['#ffffff', '#343a3c', '#b9bdbd'] });

  ctx.globalAlpha = 0.38;
  ctx.strokeStyle = '#4e5557';
  ctx.lineWidth = 3;
  // Repeating square paving joints, softened so they do not dominate at distance.
  for (let p = 0; p <= SIZE; p += 128) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, SIZE);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(SIZE, p);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.22;
  ctx.strokeStyle = '#e5e8e7';
  ctx.lineWidth = 1;
  for (let p = 8; p < SIZE; p += 128) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, SIZE);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return canvasTexture(canvas, 2, 2);
}

/** Varied grass green with fine, non-directional foliage flecks. */
export function createGrassTexture() {
  const canvas = makeCanvas();
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#477a3d';
  ctx.fillRect(0, 0, SIZE, SIZE);
  addNoise(ctx, { count: 20500, alpha: 0.18, seed: 1049, colors: ['#a0bd58', '#244f32', '#6f9b45', '#d0c67a'] });

  const random = seededRandom(9812);
  for (let i = 0; i < 950; i += 1) {
    const x = random() * SIZE;
    const y = random() * SIZE;
    const h = 2 + random() * 7;
    ctx.globalAlpha = 0.12 + random() * 0.16;
    ctx.strokeStyle = random() > 0.5 ? '#c4d977' : '#21452d';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (random() - 0.5) * 3, y - h);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return canvasTexture(canvas, 4, 4);
}

/** Soft daytime sky backdrop, usable directly as scene.background. */
export function createSkyGradient() {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, '#4e9ed8');
  gradient.addColorStop(0.46, '#93c9e8');
  gradient.addColorStop(0.78, '#d5e7e8');
  gradient.addColorStop(1, '#f0e8d5');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // A faint atmospheric band gives the horizon a little depth without adding geometry.
  const haze = ctx.createLinearGradient(0, canvas.height * 0.68, 0, canvas.height);
  haze.addColorStop(0, 'rgba(255,255,255,0)');
  haze.addColorStop(1, 'rgba(255,245,220,0.24)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, canvas.height * 0.68, canvas.width, canvas.height * 0.32);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
