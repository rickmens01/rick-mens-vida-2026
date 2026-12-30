// Generated performance-v3 worker; all virtual JS/CSS is route-scoped.
const BUILD_ID = "dcc616ee2079";
const files = {"engine/asset_pack_loader.js":["_parts/engine__asset_pack_loader_js.0.txt","_parts/engine__asset_pack_loader_js.1.txt"],"engine/audio.js":["_parts/engine__audio_js.0.txt"],"engine/car_pack_fleet.js":["_parts/engine__car_pack_fleet_js.0.txt","_parts/engine__car_pack_fleet_js.1.txt"],"engine/core.js":["_parts/engine__core_js.0.txt","_parts/engine__core_js.1.txt"],"engine/interactions.js":["_parts/engine__interactions_js.0.txt","_parts/engine__interactions_js.1.txt"],"engine/life_mode.js":["_parts/engine__life_mode_js.0.txt","_parts/engine__life_mode_js.1.txt","_parts/engine__life_mode_js.2.txt"],"engine/minimap.js":["_parts/engine__minimap_js.0.txt","_parts/engine__minimap_js.1.txt"],"engine/player.js":["_parts/engine__player_js.0.txt","_parts/engine__player_js.1.txt"],"engine/textures.js":["_parts/engine__textures_js.0.txt","_parts/engine__textures_js.1.txt"],"engine/vehicles.js":["_parts/engine__vehicles_js.0.txt","_parts/engine__vehicles_js.1.txt","_parts/engine__vehicles_js.2.txt"],"engine/world.js":["_parts/engine__world_js.0.txt","_parts/engine__world_js.1.txt","_parts/engine__world_js.2.txt","_parts/engine__world_js.3.txt","_parts/engine__world_js.4.txt","_parts/engine__world_js.5.txt","_parts/engine__world_js.6.txt"],"engine/world_city_pro.js":["_parts/engine__world_city_pro_js.0.txt","_parts/engine__world_city_pro_js.1.txt","_parts/engine__world_city_pro_js.2.txt"],"main.js":["_parts/main_js.0.txt","_parts/main_js.1.txt","_parts/main_js.2.txt","_parts/main_js.3.txt"],"styles.css":["_parts/styles_css.0.txt","_parts/styles_css.1.txt"]};
const base = new URL(self.registration.scope);
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
const inflight = new Map();
async function readVirtual(name) {
  if (!inflight.has(name)) inflight.set(name, (async () => {
    const pieces = await Promise.all(files[name].map(async path => {
      const response = await fetch(new URL(path, base), { cache: 'no-store' });
      if (!response.ok) throw new Error('Parte indisponível: ' + path);
      return response.text();
    }));
    const binary = atob(pieces.join(''));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return await new Response(stream).arrayBuffer();
  })().catch(error => { inflight.delete(name); throw error; }));
  return inflight.get(name);
}
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) return;
  const name = url.pathname.slice(base.pathname.length);
  if (!Object.prototype.hasOwnProperty.call(files, name)) return;
  event.respondWith(readVirtual(name).then(data => new Response(data, {
    headers: {
      'Content-Type': name.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  })).catch(error => new Response(String(error), { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })));
});
