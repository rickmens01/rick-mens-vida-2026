const files = {"main.js": ["_parts/main.js.0.txt", "_parts/main.js.1.txt"], "styles.css": ["_parts/styles.css.0.txt"], "engine/asset_pack_loader.js": ["_parts/engine_asset_pack_loader.js.0.txt"], "engine/life_mode.js": ["_parts/engine_life_mode.js.0.txt", "_parts/engine_life_mode.js.1.txt"], "engine/minimap.js": ["_parts/engine_minimap.js.0.txt"], "engine/player.js": ["_parts/engine_player.js.0.txt"], "engine/vehicles.js": ["_parts/engine_vehicles.js.0.txt", "_parts/engine_vehicles.js.1.txt"], "engine/world.js": ["_parts/engine_world.js.0.txt", "_parts/engine_world.js.1.txt", "_parts/engine_world.js.2.txt", "_parts/engine_world.js.3.txt"], "engine/world_city_pro.js": ["_parts/engine_world_city_pro.js.0.txt", "_parts/engine_world_city_pro.js.1.txt"]};
const base = new URL(self.registration.scope);
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
const inflight = new Map();
async function readVirtual(name) {
 if (!inflight.has(name)) inflight.set(name, (async () => {
  const parts = await Promise.all(files[name].map(async p => { const r=await fetch(new URL(p,base)); if(!r.ok) throw new Error('Parte indisponível: '+p); return r.text(); }));
  const binary=atob(parts.join('')); const bytes=new Uint8Array(binary.length); for(let i=0;i<binary.length;i++) bytes[i]=binary.charCodeAt(i);
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return await new Response(stream).arrayBuffer();
 })().catch(e=>{inflight.delete(name);throw e;}));
 return inflight.get(name);
}
self.addEventListener('fetch', event => {
 const u=new URL(event.request.url); if(u.origin!==base.origin || !u.pathname.startsWith(base.pathname)) return;
 const name=u.pathname.slice(base.pathname.length); if(!Object.prototype.hasOwnProperty.call(files,name)) return;
 event.respondWith(readVirtual(name).then(data => new Response(data,{headers:{'Content-Type':name.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8','Cache-Control':'no-store'}})).catch(error=>new Response(String(error),{status:503})));
});