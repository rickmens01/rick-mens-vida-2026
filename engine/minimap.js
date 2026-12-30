/**
 * Standalone 2D minimap HUD for the RICK MENS procedural city.
 *
 * createMinimap({ world, scene, player, vehicle, interactions, ... }) creates its own
 * fixed HUD button, canvas and styles; it does not touch game DOM/CSS files.
 * Call update({ position, rotationY, objective, mission, traffic }) from the
 * game loop (about every frame is fine; painting is capped to 8 fps), then
 * dispose() when the game is torn down.
 *
 * Coordinates: world +Z is forward/north. `objective` is {x,z,label} or null.
 */
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const finite = (n, fallback = 0) => Number.isFinite(Number(n)) ? Number(n) : fallback;
const safeCall = (fn, fallback) => { try { return typeof fn === 'function' ? fn() : fallback; } catch (_) { return fallback; } };

function vectorOf(value) {
  const v = value?.position || value?.root?.position || value;
  const x = Number(v?.x), z = Number(v?.z);
  return Number.isFinite(x) && Number.isFinite(z) ? { x, z } : null;
}
function readPoiKind(poi) {
  const key = `${poi?.type || ''} ${poi?.id || ''} ${poi?.label || ''}`.toLowerCase();
  if (/mission|miss[aã]o|pickup|dropoff|entrega/.test(key)) return 'mission';
  if (/house|home|safehouse|casa/.test(key)) return 'house';
  if (/garage|workshop|oficina/.test(key)) return 'workshop';
  if (/shop|mall|store|loja|shopping/.test(key)) return 'shopping';
  if (/bank|finance|atm|banco/.test(key)) return 'bank';
  return null;
}

export function createMinimap(options = {}) {
  const world = options.world || null;
  const player = options.player || null;
  const vehicle = options.vehicle || options.car || null;
  const interactions = options.interactions || null;
  const doc = options.document || globalThis.document;
  if (!doc?.createElement || !doc.body) throw new Error('createMinimap requires a document with a body.');

  const data = safeCall(() => world?.getMinimapData?.(), null) || {};
  const bounds = data.bounds || { minX: -480, maxX: 480, minZ: -480, maxZ: 480 };
  const roads = Array.isArray(data.roads) ? data.roads : makeFallbackRoads(data);
  const poiSource = Array.isArray(options.pointsOfInterest) ? options.pointsOfInterest :
    (Array.isArray(data.pointsOfInterest) ? data.pointsOfInterest : safeCall(() => world?.getPointsOfInterest?.(), []));
  const pois = (Array.isArray(poiSource) ? poiSource : [])
    .filter(p => Number.isFinite(Number(p?.x)) && Number.isFinite(Number(p?.z)));
  const trafficNodes = safeCall(() => world?.getTrafficNodes?.(), []);
  // Cache moving traffic roots once. This world version does not expose them
  // publicly, but names its scene children; no traverse happens in the draw loop.
  const sceneTraffic = [];
  safeCall(() => options.scene?.traverse?.(object => {
    if (/^(traffic-car-|city-traffic-)/.test(String(object?.name || ''))) sceneTraffic.push(object);
  }), null);
  const initialWidth = Math.max(112, Math.min(146, Math.round((globalThis.innerWidth || 360) * 0.38)));

  const style = doc.createElement('style');
  style.textContent = `
    .rm-minimap-host{position:fixed!important;z-index:2147483000!important;left:max(12px,env(safe-area-inset-left))!important;bottom:calc(max(8px,env(safe-area-inset-bottom)) + clamp(76px,27vw,124px) + 22px)!important;width:min(146px,38vw)!important;aspect-ratio:1/1!important;pointer-events:none!important;contain:layout style paint!important}
    .rm-minimap-button{all:unset;box-sizing:border-box;display:block;width:100%;height:100%;position:relative;border-radius:18px;overflow:hidden;pointer-events:auto;touch-action:manipulation;cursor:pointer;background:#10202be8;border:1px solid #b8f5dc66;box-shadow:0 5px 18px #0008,0 0 18px #4dd9b51c;outline:none;-webkit-tap-highlight-color:transparent}
    .rm-minimap-button:focus-visible{outline:2px solid #a5f4dc;outline-offset:2px}.rm-minimap-button canvas{display:block;width:100%;height:100%}
    @media(max-height:450px) and (orientation:landscape){.rm-minimap-host{width:clamp(96px,24vh,116px)!important;bottom:calc(max(7px,env(safe-area-inset-bottom)) + 88px + 16px)!important}}
    @media(max-width:390px) and (orientation:portrait){.rm-minimap-host{width:min(132px,37vw)!important;bottom:calc(max(14px,env(safe-area-inset-bottom)) + min(27vw,100px) + 22px)!important}}
    @media(prefers-reduced-motion:reduce){.rm-minimap-button{scroll-behavior:auto}}
  `;
  (doc.head || doc.body).appendChild(style);
  const host = doc.createElement('div');
  host.className = 'rm-minimap-host';
  const button = doc.createElement('button');
  button.className = 'rm-minimap-button';
  button.type = 'button';
  button.setAttribute('aria-label', 'Minimapa perto. Toque para ver o mapa geral.');
  button.title = 'Toque para alternar entre mapa perto e geral';
  const canvas = doc.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  button.appendChild(canvas);
  host.appendChild(button);
  doc.body.appendChild(host);
  const ctx = canvas.getContext?.('2d', { alpha: false, desynchronized: true }) || null;

  let mode = options.mode === 'overview' || options.mode === 'general' ? 'overview' : 'near';
  let current = { position: null, rotationY: 0, objective: undefined, mission: undefined, traffic: undefined, inInterior: false };
  let lastDraw = -Infinity, disposed = false, pixelRatio = 1, size = initialWidth;
  const paintInterval = 125; // 8 fps ceiling; the WebGL scene keeps its own cadence.

  function resize() {
    if (disposed) return;
    const boxWidth = Math.round(button.getBoundingClientRect?.().width || initialWidth);
    size = Math.max(96, boxWidth || initialWidth);
    pixelRatio = clamp(Number(globalThis.devicePixelRatio) || 1, 1, 1.35);
    const px = Math.max(1, Math.round(size * pixelRatio));
    if (canvas.width !== px || canvas.height !== px) { canvas.width = px; canvas.height = px; }
    draw(true);
  }
  function getPlayerState() { return safeCall(() => player?.getState?.(), {}) || {}; }
  function getPosition() {
    if (current.position) return vectorOf(current.position);
    const state = getPlayerState();
    const root = state.inVehicle ? (vehicle?.root || vehicle) : (player?.root || player);
    return vectorOf(root) || vectorOf(vehicle?.root || vehicle) || vectorOf(player?.root || player) || { x: 0, z: 0 };
  }
  function getYaw() {
    if (Number.isFinite(current.rotationY)) return current.rotationY;
    const state = getPlayerState();
    const root = state.inVehicle ? (vehicle?.root || vehicle) : (player?.root || player);
    return finite(root?.rotation?.y, 0);
  }
  function getObjective() {
    if (current.objective !== undefined) return current.objective && vectorOf(current.objective) ? current.objective : null;
    const external = safeCall(options.getObjective, null);
    if (external) return external;
    const mission = current.mission ?? safeCall(() => interactions?.getState?.()?.mission, null);
    if (mission === 'available') return { x: 16, z: 0, label: 'Início da missão', kind: 'mission' };
    if (mission === 'active') return { x: 16, z: 80, label: 'Entrega', kind: 'mission' };
    return null;
  }
  function getTraffic() {
    const explicit = current.traffic;
    if (Array.isArray(explicit)) return explicit;
    const external = safeCall(() => world?.getTrafficVehicles?.() ?? world?.getTraffic?.() ?? world?.getTrafficCars?.(), null);
    return Array.isArray(external) ? external : [];
  }
  function projection(pos, range, center) {
    const half = range / 2;
    const x = (pos.x - (center.x - half)) / range * size;
    const y = (center.z + half - pos.z) / range * size;
    return { x, y };
  }
  function draw(force = false) {
    if (!ctx || disposed) return;
    const now = (globalThis.performance?.now?.() ?? Date.now());
    if (!force && now - lastDraw < paintInterval) return;
    lastDraw = now;
    const dpr = pixelRatio, s = size;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, s, s);
    const pos = getPosition();
    const overview = mode === 'overview';
    const range = overview ? Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) : 230;
    const center = overview ? { x: (bounds.minX + bounds.maxX) / 2, z: (bounds.minZ + bounds.maxZ) / 2 } : pos;
    const half = range / 2;

    ctx.fillStyle = '#14242b';
    ctx.fillRect(0, 0, s, s);
    ctx.save();
    roundedPath(ctx, 2, 2, s - 4, s - 4, 15); ctx.clip();
    const water = data.water;
    if (water && [water.minX, water.maxX, water.minZ, water.maxZ].every(v => Number.isFinite(Number(v)))) {
      const a = projection({ x: Number(water.minX), z: Number(water.maxZ) }, range, center);
      const b = projection({ x: Number(water.maxX), z: Number(water.minZ) }, range, center);
      ctx.fillStyle = '#1d6070'; ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
    }
    // Streets are contiguous 80 m segments in this world; draw every stored
    // segment and let canvas clipping handle off-view portions (no per-frame
    // allocation or world/chunk traversal).
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#28353a'; ctx.lineWidth = overview ? 3.4 : 4.8;
    for (const road of roads) {
      if (!road) continue;
      const axis = road.axis === 'x' ? 'x' : 'z';
      const len = finite(road.length, finite(data.chunkSize, 80));
      const x1 = finite(road.x) - (axis === 'x' ? len / 2 : 0), z1 = finite(road.z) - (axis === 'z' ? len / 2 : 0);
      const x2 = finite(road.x) + (axis === 'x' ? len / 2 : 0), z2 = finite(road.z) + (axis === 'z' ? len / 2 : 0);
      const a = projection({ x: x1, z: z1 }, range, center), b = projection({ x: x2, z: z2 }, range, center);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    ctx.strokeStyle = '#829396'; ctx.lineWidth = overview ? 1.35 : 1.8;
    for (const road of roads) {
      if (!road) continue;
      const axis = road.axis === 'x' ? 'x' : 'z';
      const len = finite(road.length, finite(data.chunkSize, 80));
      const a = projection({ x: finite(road.x) - (axis === 'x' ? len / 2 : 0), z: finite(road.z) - (axis === 'z' ? len / 2 : 0) }, range, center);
      const b = projection({ x: finite(road.x) + (axis === 'x' ? len / 2 : 0), z: finite(road.z) + (axis === 'z' ? len / 2 : 0) }, range, center);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }

    // Nearby moving traffic, when supplied by the caller/world. The current
    // world API exposes graph nodes only, so those are a quiet fallback layer.
    const traffic = getTraffic(), trafficLimit = overview ? 14 : 10;
    let shown = 0;
    for (const car of traffic) {
      const p = vectorOf(car); if (!p || Math.hypot(p.x - pos.x, p.z - pos.z) > (overview ? 480 : 210)) continue;
      const q = projection(p, range, center); drawCar(ctx, q.x, q.y, finite(car?.rotationY ?? car?.rotation?.y ?? car?.root?.rotation?.y, 0), overview ? 2.8 : 3.5);
      if (++shown >= trafficLimit) break;
    }
    if (!shown && Array.isArray(trafficNodes)) {
      for (const node of trafficNodes) {
        const p = vectorOf(node); if (!p || Math.hypot(p.x - pos.x, p.z - pos.z) > (overview ? 480 : 180)) continue;
        const q = projection(p, range, center);
        ctx.fillStyle = '#59b8bd88'; ctx.beginPath(); ctx.arc(q.x, q.y, overview ? 1.3 : 1.8, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Required service POIs only; retain the full street grid and avoid clutter.
    for (const poi of pois) {
      const kind = readPoiKind(poi); if (!kind) continue;
      const p = vectorOf(poi); if (!p || (!overview && Math.hypot(p.x - pos.x, p.z - pos.z) > 210)) continue;
      const q = projection(p, range, center);
      drawPoi(ctx, q.x, q.y, kind, kind === 'house' ? 'C' : kind === 'workshop' ? 'O' : kind === 'shopping' ? 'S' : 'B', overview ? 4.2 : 5.2);
    }
    const objective = getObjective();
    if (objective && vectorOf(objective)) {
      const p = vectorOf(objective), q = projection(p, range, center);
      ctx.strokeStyle = '#ffd668'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(q.x, q.y, overview ? 6 : 8, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ffd45c'; ctx.beginPath(); ctx.arc(q.x, q.y, overview ? 2.5 : 3.2, 0, Math.PI * 2); ctx.fill();
      const label = String(objective.label || 'OBJETIVO').toUpperCase();
      ctx.font = '700 7px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 2.5; ctx.strokeStyle = '#101a20'; ctx.strokeText(label, q.x, q.y - 10); ctx.fillStyle = '#fff1ba'; ctx.fillText(label, q.x, q.y - 10);
    }

    // Current player, always facing the +Z map-up direction at yaw zero.
    const pp = projection(pos, range, center);
    drawPlayer(ctx, pp.x, pp.y, getYaw());
    ctx.restore();

    // Compact legible overlay and mode badge, drawn after clipping.
    ctx.fillStyle = '#09141bdc'; roundedPath(ctx, 6, 6, Math.min(70, s - 12), 17, 7); ctx.fill();
    ctx.font = '700 8px system-ui,sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#c6f6e6'; ctx.fillText(overview ? 'CIDADE · GERAL' : 'MAPA · PERTO', 11, 14.5);
    ctx.textAlign = 'right'; ctx.fillStyle = '#d4e1df'; ctx.fillText('↻', s - 10, 14.5);
    if (current.inInterior) {
      ctx.fillStyle = '#07141bdc'; roundedPath(ctx, 7, s - 23, s - 14, 15, 6); ctx.fill();
      ctx.font = '700 7px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#a6f1da'; ctx.fillText('INTERIOR · POSIÇÃO EXTERNA', s / 2, s - 15.5);
    }
    button.setAttribute('aria-label', `Minimapa ${overview ? 'geral' : 'perto'}. Toque para alternar.`);
  }

  function update(next = {}) {
    if (disposed) return;
    if (next && (Number.isFinite(Number(next.x)) && Number.isFinite(Number(next.z))) && !('position' in next)) next = { position: next };
    if (!next || typeof next !== 'object') next = {};
    if (next.position !== undefined) current.position = vectorOf(next.position);
    else current.position = null; // root is the source if caller omitted a transient position
    if (next.rotationY !== undefined) current.rotationY = finite(next.rotationY, 0);
    else current.rotationY = undefined;
    if (Object.prototype.hasOwnProperty.call(next, 'objective')) current.objective = next.objective;
    if (Object.prototype.hasOwnProperty.call(next, 'mission')) current.mission = next.mission;
    if (Object.prototype.hasOwnProperty.call(next, 'traffic')) current.traffic = next.traffic;
    else current.traffic = undefined;
    current.inInterior = !!next.inInterior;
    draw(false);
  }
  function toggleMode() {
    mode = mode === 'near' ? 'overview' : 'near';
    draw(true);
  }
  function onKey(event) {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggleMode(); }
  }
  button.addEventListener('click', toggleMode);
  button.addEventListener('keydown', onKey);
  globalThis.addEventListener?.('resize', resize, { passive: true });
  globalThis.visualViewport?.addEventListener?.('resize', resize, { passive: true });
  resize();

  return {
    update,
    setMode(value) { if (value === 'near' || value === 'overview' || value === 'general') { mode = value === 'general' ? 'overview' : value; draw(true); } },
    toggleMode,
    getMode: () => mode,
    dispose() {
      if (disposed) return;
      disposed = true;
      button.removeEventListener('click', toggleMode);
      button.removeEventListener('keydown', onKey);
      globalThis.removeEventListener?.('resize', resize);
      globalThis.visualViewport?.removeEventListener?.('resize', resize);
      host.remove(); style.remove();
    },
  };
}

function makeFallbackRoads(data) {
  const roads = [], bounds = data.bounds || { minX: -480, maxX: 480, minZ: -480, maxZ: 480 };
  const step = Math.max(20, finite(data.chunkSize, 80));
  const minX = Math.ceil(bounds.minX / step) * step, maxX = Math.floor(bounds.maxX / step) * step;
  const minZ = Math.ceil(bounds.minZ / step) * step, maxZ = Math.floor(bounds.maxZ / step) * step;
  for (let x = minX; x <= maxX; x += step) roads.push({ axis: 'z', x, z: (minZ + maxZ) / 2, length: maxZ - minZ + step });
  for (let z = minZ; z <= maxZ; z += step) roads.push({ axis: 'x', x: (minX + maxX) / 2, z, length: maxX - minX + step });
  return roads;
}
function roundedPath(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath(); ctx.moveTo(x + radius, y); ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius); ctx.arcTo(x, y + h, x, y, radius); ctx.arcTo(x, y, x + w, y, radius); ctx.closePath();
}
function drawPoi(ctx, x, y, kind, letter, radius) {
  const color = kind === 'house' ? '#88d789' : kind === 'workshop' ? '#70d8e5' : kind === 'shopping' ? '#ff9dce' : '#f3d170';
  ctx.fillStyle = '#10202bea'; ctx.strokeStyle = color; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.font = '800 7px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = color; ctx.fillText(letter, x, y + .3);
}
function drawCar(ctx, x, y, yaw, scale) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(-yaw);
  ctx.fillStyle = '#58c5d3'; ctx.beginPath(); ctx.moveTo(0, -scale * 1.45); ctx.lineTo(scale * .85, -scale * .55); ctx.lineTo(scale * .68, scale); ctx.lineTo(-scale * .68, scale); ctx.lineTo(-scale * .85, -scale * .55); ctx.closePath(); ctx.fill(); ctx.restore();
}
function drawPlayer(ctx, x, y, yaw) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(-yaw);
  ctx.fillStyle = '#fcfffe'; ctx.strokeStyle = '#05221e'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(5.8, 5.6); ctx.lineTo(0, 3.3); ctx.lineTo(-5.8, 5.6); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
}
