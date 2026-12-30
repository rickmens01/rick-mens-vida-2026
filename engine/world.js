import * as THREE from 'three';
import { createSignTexture } from './textures.js';

/**
 * Procedural coastal city. +Z is forward; negative Y rotation turns right.
 * Static render data is grouped into 80 m chunks. getColliders() intentionally
 * returns the complete, preloaded collider set, including hidden render chunks.
 * Textures are borrowed from the caller and are never disposed or mutated here.
 */
export function createWorld(scene, textures = {}, options = {}) {
  if (!scene || typeof scene.add !== 'function') throw new TypeError('createWorld requires a THREE.Scene.');
  const CHUNK = 80, GRID = 80, LIMIT = 480, ROAD_W = 22, SIDE_W = 5;
  const root = new THREE.Group(); root.name = 'rick-mens-world'; scene.add(root);
  const ownedGeometries = new Set(), ownedMaterials = new Set(), ownedTextures = new Set();
  const geom = (g) => (ownedGeometries.add(g), g);
  const mat = (m) => (ownedMaterials.add(m), m);
  const extTex = (keys) => { for (const k of keys) if (textures?.[k]?.isTexture) return textures[k]; return null; };
  const prepareSignTexture = (texture) => {
    texture.wrapS = THREE.ClampToEdgeWrapping; texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.repeat.set(1, 1); texture.offset.set(0, 0); texture.flipY = true;
    texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
    texture.generateMipmaps = true; texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter; texture.needsUpdate = true;
    return texture;
  };
  function addTextSign({ name, text, position, width, height, style, textureKeys, assetFile }) {
    const supplied = textures?.signs?.[textureKeys[0]]?.isTexture ? textures.signs[textureKeys[0]] : extTex(textureKeys);
    const fallback = supplied ? prepareSignTexture(supplied.clone()) : createSignTexture(text, style);
    ownedTextures.add(fallback);
    const material = mat(new THREE.MeshBasicMaterial({ map: fallback, side: THREE.FrontSide, toneMapped: false }));
    const sign = new THREE.Mesh(geom(new THREE.PlaneGeometry(width, height)), material);
    sign.name = name; sign.position.set(position.x, position.y, position.z); root.add(sign);

    // Optional local art lives under assets/textures. Keep the procedural canvas
    // immediately usable, and replace it only after a real image loads cleanly.
    if (!supplied && assetFile) {
      try {
        const url = new URL(`../assets/textures/${assetFile}`, import.meta.url).href;
        new THREE.TextureLoader().load(url, (loaded) => {
          if (disposed) { loaded.dispose(); return; }
          prepareSignTexture(loaded);
          material.map = loaded; material.needsUpdate = true;
          ownedTextures.add(loaded); ownedTextures.delete(fallback); fallback.dispose();
        }, undefined, () => {});
      } catch (_) { /* Procedural fallback remains in place. */ }
    }
    return sign;
  }
  const asphalt = extTex(['asphalt', 'road', 'roadTexture']);
  const sidewalk = extTex(['sidewalk', 'sidewalkTexture']);
  const grass = extTex(['grass', 'grassTexture']);
  const M = {
    road: mat(new THREE.MeshStandardMaterial({ color: asphalt ? 0xffffff : 0x34383b, map: asphalt, roughness: .97 })),
    walk: mat(new THREE.MeshStandardMaterial({ color: 0xbfc0ba, map: sidewalk, roughness: .98 })),
    grass: mat(new THREE.MeshStandardMaterial({ color: grass ? 0xffffff : 0x477a3d, map: grass, roughness: 1 })),
    sand: mat(new THREE.MeshStandardMaterial({ color: 0xd5c28e, roughness: .97 })),
    water: mat(new THREE.MeshStandardMaterial({ color: 0x2c9bb5, roughness: .3, metalness: .08, transparent: true, opacity: .9 })),
    building: mat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .8 })),
    leaves: mat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9 })),
    trunk: mat(new THREE.MeshStandardMaterial({ color: 0x705039, roughness: 1 })),
    metal: mat(new THREE.MeshStandardMaterial({ color: 0x46545b, metalness: .45, roughness: .58 })),
    lamp: mat(new THREE.MeshStandardMaterial({ color: 0xffe9b7, emissive: 0xd8a94c, emissiveIntensity: .4 })),
    cross: mat(new THREE.MeshStandardMaterial({ color: 0xd9d3c2, roughness: .9 })),
    bench: mat(new THREE.MeshStandardMaterial({ color: 0x81543a, roughness: .8 })),
    sign: mat(new THREE.MeshStandardMaterial({ color: 0x20728a, roughness: .55 })),
    neon: mat(new THREE.MeshStandardMaterial({ color: 0xe344be, emissive: 0xb81a89, emissiveIntensity: .28 })),
    palmLeaf: mat(new THREE.MeshStandardMaterial({ color: 0x397d59, roughness: .92, side: THREE.DoubleSide })),
    ramp: mat(new THREE.MeshStandardMaterial({ color: 0x55595c, roughness: .86 })),
    service: mat(new THREE.MeshStandardMaterial({ color: 0xe3e6df, roughness: .76 })),
    wall: mat(new THREE.MeshStandardMaterial({ color: 0xb8b7a9, roughness: .92 })),
    glass: mat(new THREE.MeshStandardMaterial({ color: 0x4a9cad, emissive: 0x123c4a, emissiveIntensity: .55, metalness: .12, roughness: .25 })),
    garageDoor: mat(new THREE.MeshStandardMaterial({ color: 0x344b58, roughness: .55, metalness: .2 })),
    neonCyan: mat(new THREE.MeshStandardMaterial({ color: 0x22f0e7, emissive: 0x00bdc6, emissiveIntensity: 1.6, roughness: .3 })),
    neonAmber: mat(new THREE.MeshStandardMaterial({ color: 0xffc34d, emissive: 0xb96b08, emissiveIntensity: 1.25, roughness: .34 })),
    shop: mat(new THREE.MeshStandardMaterial({ color: 0xb34d3d, roughness: .7 })),
    balcony: mat(new THREE.MeshStandardMaterial({ color: 0x68777a, metalness: .28, roughness: .72 })),
    car: mat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .62, metalness: .18 })),
    tire: mat(new THREE.MeshStandardMaterial({ color: 0x202426, roughness: .95 })),
    partyFloor: mat(new THREE.MeshStandardMaterial({ color: 0x333b48, roughness: .9 })),
    beachShade: mat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .82, side: THREE.DoubleSide })),
    beachLounger: mat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .78 })),
    pierWood: mat(new THREE.MeshStandardMaterial({ color: 0x826044, roughness: .88 })),
    shoreFoam: mat(new THREE.MeshStandardMaterial({ color: 0x8fe4e3, emissive: 0x236f73, emissiveIntensity: .24, roughness: .48 })),
    pierLamp: mat(new THREE.MeshStandardMaterial({ color: 0xffdf9e, emissive: 0xd17b31, emissiveIntensity: .38, roughness: .4 })),
    roadWhite: mat(new THREE.MeshStandardMaterial({ color: 0xf0f0e8, roughness: .86 })),
    roadYellow: mat(new THREE.MeshStandardMaterial({ color: 0xf2c744, emissive: 0x44300a, emissiveIntensity: .16, roughness: .82 })),
    promenade: mat(new THREE.MeshStandardMaterial({ color: 0xb8b6aa, roughness: .96 })),
    deco: mat(new THREE.MeshStandardMaterial({ color: 0xf0c88e, roughness: .82 })),
    pedSkin: mat(new THREE.MeshStandardMaterial({ color: 0xd39b76, roughness: .92 })),
    pedCloth: mat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9 })),
  };
  const G = {
    road: geom(new THREE.BoxGeometry(ROAD_W, .10, CHUNK)), walk: geom(new THREE.BoxGeometry(SIDE_W, .16, CHUNK)),
    lot: geom(new THREE.BoxGeometry(GRID, .12, GRID)), apron: geom(new THREE.BoxGeometry(2.35,.16,CHUNK)), building: geom(new THREE.BoxGeometry(1, 1, 1)),
    trunk: geom(new THREE.CylinderGeometry(.22, .34, 1, 7)), leaves: geom(new THREE.SphereGeometry(.5, 8, 6)),
    pole: geom(new THREE.CylinderGeometry(.10, .15, 1, 6)), head: geom(new THREE.BoxGeometry(1.4, .18, .5)),
    stripe: geom(new THREE.BoxGeometry(2, .035, .62)), bench: geom(new THREE.BoxGeometry(1.8, .16, .55)),
    leg: geom(new THREE.BoxGeometry(.12, .55, .14)), signPole: geom(new THREE.CylinderGeometry(.07, .1, 1, 6)),
    sign: geom(new THREE.BoxGeometry(2.2, 1.05, .16)), wall: geom(new THREE.BoxGeometry(1,1,1)), facade: geom(new THREE.BoxGeometry(1,1,1)), stage: geom(new THREE.BoxGeometry(1,1,1)), glyphH: geom(new THREE.BoxGeometry(.27,.055,.035)), glyphV: geom(new THREE.BoxGeometry(.055,.21,.035)), pump: geom(new THREE.BoxGeometry(.8, 1.55, .7)),
    balcony: geom(new THREE.BoxGeometry(1, .12, .48)), carBody: geom(new THREE.BoxGeometry(1,1,1)), carTop: geom(new THREE.BoxGeometry(1,1,1)), tire: geom(new THREE.CylinderGeometry(.22,.22,.14,8)),
    tentPost: geom(new THREE.BoxGeometry(.12,1,.12)), truss: geom(new THREE.BoxGeometry(1,.18,.18)), stair: geom(new THREE.BoxGeometry(1,.22,1)), speaker: geom(new THREE.BoxGeometry(1,1,1)),
    frond: geom(createPalmFrondGeometry()),
    pedBody: geom(new THREE.CylinderGeometry(.24, .31, 1, 7)), pedHead: geom(new THREE.SphereGeometry(.19, 7, 5)),
    beachUmbrella: geom(new THREE.ConeGeometry(1, .44, 8)), beachPole: geom(new THREE.CylinderGeometry(.045, .055, 1, 6)),
    boardwalk: geom(new THREE.BoxGeometry(10, .16, CHUNK-24)),
    beachLounger: geom(new THREE.BoxGeometry(1, .16, 1.8)), beachPillow: geom(new THREE.BoxGeometry(.76, .11, .32)),
    pierPile: geom(new THREE.CylinderGeometry(.12, .16, 1, 6)), pierRail: geom(new THREE.BoxGeometry(1, 1, 1)),
    shoreFoam: geom(new THREE.BoxGeometry(.72, .035, 12.8)),
  };
  function createPalmFrondGeometry() {
    // A small curved low-poly blade, instanced radially around each palm crown.
    const stations=[[0,0,.06],[.55,.22,.18],[1.25,.26,.16],[1.95,.08,.11],[2.55,-.35,0]];
    const positions=[];
    for(const [x,y,halfWidth] of stations) positions.push(x,y,halfWidth,x,y,-halfWidth);
    const indices=[];
    for(let i=0;i<stations.length-1;i++) {
      const a=i*2,b=a+1,c=a+2,d=a+3;
      indices.push(a,b,c,b,d,c);
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setIndex(indices); geometry.computeVertexNormals();
    return geometry;
  }
  const buckets = new Map(), colliders = [], pois = [], ramps = [], roadSegments = [], trafficNodes = [];
  const signals = [], waterMeshes = [];
  const interiorGroups = new Map(), interiorColliders = new Map();
  let activeInterior = null, interiorReturnPosition = null, interiorUnitGeometry = null;
  let disposed = false, elapsed = 0, lastChunk = '', lastPreset = '', currentPreset = 'medium';
  const seed = Number.isFinite(options.seed) ? options.seed >>> 0 : 84017;
  let rng = seed || 1;
  const rand = () => ((rng = (rng * 1664525 + 1013904223) >>> 0) / 4294967296);
  const ckey = (x, z) => `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
  function bucket(x, z) { const k = ckey(x, z); if (!buckets.has(k)) buckets.set(k, new Map()); return buckets.get(k); }
  function inst(kind, material, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0, color = null) {
    const b = bucket(x, z), key = `${kind}:${Object.keys(M).find(k => M[k] === material) || 'm'}`;
    if (!b.has(key)) b.set(key, { geometry: G[kind], material, entries: [] });
    b.get(key).entries.push({ x, y, z, sx, sy, sz, ry, color });
  }
  const addPoi = (id, type, label, x, y, z, radius, extra = {}) => { const p = { id, type, label, x, y, z, radius, ...extra }; pois.push(p); return p; };
  function addBuilding(x, z, w, h, d, color, label = 'Edifício') {
    inst('building', M.building, x, h / 2 - .02, z, w, h, d, 0, new THREE.Color(color));
    // Repeated facade features are kept in the existing chunk instancing pipeline.
    const floors = Math.max(1, Math.min(7, Math.floor((h - 2) / 3.1)));
    const cols = Math.max(2, Math.min(5, Math.floor(w / 3.2)));
    const front = z + d / 2 + .065;
    for (let row = 0; row < floors; row++) for (let col = 0; col < cols; col++) {
      const wx = x + (col - (cols - 1) / 2) * Math.min(3.1, w / (cols + .5));
      const wy = 2.1 + row * Math.min(3.1, (h - 2) / floors);
      if (wy > h - .65) continue;
      const ww = Math.min(1.55, w / (cols + 1));
      if (!(row === 0 && h >= 7)) inst('facade', M.glass, wx, wy, front, ww, 1.25, .12);
      if (row > 0 && (col + row) % 2 === 0) {
        const balconyWidth = Math.min(2.25, ww + .55);
        inst('balcony', M.balcony, wx, wy - .78, front + .28, balconyWidth, 1, 1);
        inst('balcony', M.balcony, wx, wy - .49, front + .68, balconyWidth, 4, .15);
      }
    }
    if (h >= 7) {
      const storefrontCount = Math.max(1, Math.min(3, Math.floor(w / 5.2)));
      for (let i = 0; i < storefrontCount; i++) {
        const sx = x + (i - (storefrontCount - 1) / 2) * Math.min(4.4, w / storefrontCount);
        inst('facade', M.glass, sx, 1.55, front + .015, Math.min(3.1, w / storefrontCount - .2), 2.25, .14);
      }
    }
    colliders.push({ type: 'building', label, minX: x-w/2, maxX: x+w/2, minY: 0, maxY: h, minZ: z-d/2, maxZ: z+d/2, x, y: h/2, z });
  }
  function district(x, z) {
    if (x >= 280 && Math.abs(z) <= 200) return 'beach';
    if (x >= 80 && z >= -80 && z <= 200) return 'neon';
    if (x <= -80 && z >= -80 && z <= 200) return 'residential';
    if (x > -80 && x < 80 && z >= -80 && z <= 200) return 'financial';
    if (x >= 0 && x < 120 && z < 0) return 'services';
    return 'mixed';
  }
  const colors = {
    financial: [0x8295a5,0xa2afb4,0x667d8b,0x9b9b92], residential: [0xd1ad86,0xb98f78,0xa9b9aa,0xe0d2b1],
    neon: [0x575b72,0x795b82,0x486979,0x98687d], beach: [0xe4d5b4,0xd4c2a2,0xa7c4c5],
    services: [0xa9a59a,0x7e8c8a,0xb8b5a9], mixed: [0x9caaa8,0xb9ad9b,0x72898b,0xc3beb1],
  };

  // Connected road grid. Every segment is exactly one chunk long and shares endpoints.
  for (let line = -400; line <= 400; line += GRID) for (let seg = -440; seg <= 440; seg += CHUNK) {
    const mid = seg + CHUNK / 2;
    inst('road', M.road, line, -.005, mid); inst('road', M.road, mid, -.005, line, 1, 1, 1, Math.PI/2);
    roadSegments.push({ axis: 'z', x: line, z: mid, width: ROAD_W, length: CHUNK }, { axis: 'x', x: mid, z: line, width: ROAD_W, length: CHUNK, bridge: line===0 && mid===480 });
    const sideOffset = ROAD_W/2 + SIDE_W/2 + 2.35;
    for (const s of [-1, 1]) {
      inst('walk', M.walk, line+s*sideOffset, -.045, mid);
      inst('walk', M.walk, mid, -.045, line+s*sideOffset, 1, 1, 1, Math.PI/2);
      const apronOffset=ROAD_W/2+2.35/2;
      inst('apron', M.walk, line+s*apronOffset, -.045, mid);
      inst('apron', M.walk, mid, -.045, line+s*apronOffset, 1, 1, 1, Math.PI/2);
    }
  }

  // Coast avenue (x=400) is explicitly marked as a two-way, two-lane-each-way road.
  // The center pair is double yellow; white lane and edge marks stop at junctions.
  for(let z=-436;z<=436;z+=10) {
    const junction=Math.abs(z-Math.round(z/GRID)*GRID)<12;
    if(junction) continue;
    for(const dx of [-.15,.15]) inst('stripe',M.roadYellow,400+dx,.065,z,.11,1,14);
    for(const x of [394.55,405.45]) inst('stripe',M.roadWhite,x,.064,z,.10,1,14);
  }
  for(let z=-436;z<=436;z+=9) {
    if(Math.abs(z-Math.round(z/GRID)*GRID)<12) continue;
    for(const x of [389.55,410.45]) inst('stripe',M.roadWhite,x,.064,z,.085,1,12.8);
  }

  const reservedSites=[[-40,40,26],[-40,-40,30],[40,40,24],[40,-40,26],[0,120,22],[120,120,38],[-120,40,38],[320,40,52],[360,0,56],[320,-120,38],[42,43,28],[42,-43,28],...Array.from({length:10},(_,i)=>[362,-360+i*80,28])];
  for (let gx = -400; gx <= 400; gx += GRID) for (let gz = -400; gz <= 400; gz += GRID) {
    const x = gx+40, z = gz+40;
    if (Math.abs(x) > LIMIT-8 || Math.abs(z) > LIMIT-8) continue;
    const area = district(x,z);
    if (area === 'beach') {
      if(x<440) inst('lot', M.sand, x, -.10, z);
      if(x<440) for (let i=0; i<2; i++) { const tx=x+(i?1:-1)*(10+rand()*5), tz=z+(rand()-.5)*20;
        inst('trunk',M.trunk,tx,2.0,tz,1,4,1); inst('leaves',M.leaves,tx,4.2,tz,4,3.7,4,0,new THREE.Color(0x397d59)); }
      continue;
    }
    inst('lot', M.grass, x, -.10, z);
    // Extra compact footprints in the core/neon/residential blocks close visible gaps
    // without adding another render call (the chunk instance batches are preserved).
    const palette = colors[area], n = ['financial','neon','residential'].includes(area) ? 4 : 3;
    for(let i=0;i<n;i++) {
      const a=i/n*Math.PI*2+rand()*.2, radius=(area==='residential'?13:10)+rand()*4;
      let bx=x+Math.cos(a)*radius, bz=z+Math.sin(a)*radius;
      const w=area==='residential'?8+rand()*3:area==='financial'?14+rand()*4:10+rand()*4;
      const d=area==='residential'?8+rand()*3:area==='financial'?14+rand()*4:10+rand()*4;
      const sidewalkOuter=ROAD_W/2+SIDE_W/2+2.35+SIDE_W/2;
      const maxX=GRID/2-sidewalkOuter-w/2-1, maxZ=GRID/2-sidewalkOuter-d/2-1;
      bx=THREE.MathUtils.clamp(bx,x-maxX,x+maxX); bz=THREE.MathUtils.clamp(bz,z-maxZ,z+maxZ);
      const h=area==='financial'?30+rand()*38:area==='neon'?20+rand()*35:area==='residential'?6+rand()*7:10+rand()*19;
      const buildingClear=colliders.every(c=>c.type!=='building'||bx+w/2<c.minX-.35||bx-w/2>c.maxX+.35||bz+d/2<c.minZ-.35||bz-d/2>c.maxZ+.35);
      if (buildingClear&&!reservedSites.some(([rx,rz,rr]) => Math.hypot(bx-rx,bz-rz) < rr + Math.max(w,d)*.55)) addBuilding(bx,bz,w,h,d,palette[(rand()*palette.length)|0], `${area} building`);
    }
    if(rand()>.3) { const tx=x+(rand()>.5?1:-1)*20,tz=z+(rand()-.5)*30;
      inst('trunk',M.trunk,tx,1.9,tz,1,3.8,1); inst('leaves',M.leaves,tx,3.9,tz,3.3,3.4,3.3,0,new THREE.Color(area==='neon'?0x4b7753:0x4d8a4c)); }
    if(rand()>.84) { inst('bench',M.bench,x,.72,z+18); for(const dx of [-.65,.65]) inst('leg',M.bench,x+dx,.34,z+18); }
  }
  // Instanced streetlights, with a restrained count for phones.
  for(let line=-400;line<=400;line+=GRID) for(let seg=-400;seg<=400;seg+=CHUNK) {
    const v=seg+40, off=ROAD_W/2+SIDE_W+1.8;
    for(const s of [-1,1]) {
      const x=line+s*off; inst('pole',M.metal,x,3,v,1,6,1); inst('head',M.lamp,x-s*.65,6.05,v);
      const z=line+s*off; inst('pole',M.metal,v,3,z,1,6,1); inst('head',M.lamp,v,6.05,z-s*.65,1,1,1,Math.PI/2);
    }
  }

  // Coastal Art Deco hotel row faces east toward the two-way shore avenue.
  // Restrained stepped crowns, warm stone bands and cyan/amber neon stay instanced.
  const decoColors=[0xe9d1aa,0xc9d1c8,0xdabca9,0xbfc9c6];
  let decoIndex=0;
  for(let z=-360;z<=360;z+=80) {
    const h=16+(decoIndex%3)*3, x=362, w=20, d=32;
    addBuilding(x,z,w,h,d,decoColors[decoIndex%decoColors.length],'Hotel Art Déco da orla');
    const front=x+w/2+.12, tint=decoIndex%2?M.neonAmber:M.neonCyan;
    inst('building',M.building,x,h+.65,z,16,1.3,28,0,new THREE.Color(decoColors[(decoIndex+1)%decoColors.length]));
    inst('building',M.building,x,h+1.55,z,11,.55,22,0,new THREE.Color(decoColors[decoIndex%decoColors.length]));
    for(const y of [3.35,h-1.6]) {
      inst('facade',M.deco,front,y,z,28,.28,.16,Math.PI/2);
      inst('facade',tint,front+.025,y+.24,z,24,.09,.18,Math.PI/2);
    }
    const floors=Math.max(3,Math.floor((h-3)/3));
    for(let row=0;row<floors;row++) for(const dz of [-8,0,8]) {
      const wy=2.1+row*3.05;
      if(wy>h-2) continue;
      inst('facade',M.glass,front+.04,wy,z+dz,2.25,1.75,.14,Math.PI/2);
      inst('facade',M.deco,front+.09,wy-.95,z+dz,2.55,.12,.2,Math.PI/2);
    }
    inst('sign',tint,front+.20,2.45,z,1.9,.72,.4,Math.PI/2);
    decoIndex++;
  }

  // Compact beachfront shopping strip in the clear gap between the x=320
  // sidewalk and the hotel row. Small footprints keep the promenade and roads open.
  const shoreShops=[
    {x:346,z:-120,label:'Galeria da Orla'}, {x:346,z:-40,label:'Mercado da Praia'},
    {x:346,z:40,label:'Boulevard da Praia'}, {x:346,z:120,label:'Shopping da Orla'},
  ];
  const shoreShopColors=[0xe5c792,0xc8d7d3,0xd9a88c,0xb7c6d0];
  for(let i=0;i<shoreShops.length;i++) {
    const shop=shoreShops[i], h=8+(i%2)*2;
    addBuilding(shop.x,shop.z,10,h,12,shoreShopColors[i],shop.label);
    inst('facade',M.glass,shop.x,2.55,shop.z+6.08,7.8,3.2,.16);
    inst('facade',i%2?M.neonAmber:M.neonCyan,shop.x,4.55,shop.z+6.18,8.6,.16,.12);
    inst('sign',M.sign,shop.x,6.15,shop.z+6.2,4.8,.72,.2);
    addPoi(`shore-shop-${i+1}`,'shop',shop.label,shop.x,0,shop.z,14,{district:'beachfront'});
  }

  // A tiled promenade bridges sidewalk to sand but leaves every cross-street clear.
  for(let crossing=-400;crossing<=400;crossing+=GRID) inst('boardwalk',M.promenade,424.5,.025,crossing+GRID/2);
  // Moving visitor groups are materialized as two instanced meshes below.
  const visitorColors=[0xe45b4f,0x2c8190,0xe3b84b,0x574d76,0xf0eee6,0x4f8758];

  // Custom physical ramps. Their collider gives a linear y-height along local +Z.
  function rampGeometry(width, length, height) {
    const x=width/2, z=length/2;
    const vertices=[-x,0,-z, x,0,-z, x,0,z, -x,0,z, -x,height,z, x,height,z];
    const indices=[0,1,2,0,2,3, 0,5,1,0,4,5, 0,3,4, 1,5,2, 3,2,5,3,5,4];
    const g=geom(new THREE.BufferGeometry()); g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3)); g.setIndex(indices); g.computeVertexNormals(); return g;
  }
  currentPreset = ['low','medium','high'].includes(String(options.qualityPreset || '').toLowerCase()) ? String(options.qualityPreset).toLowerCase() : 'medium';
  const rampSpecs=[{x:0,z:120,width:10,length:22,height:2.4,label:'Rampa turbo'},{x:160,z:0,width:9,length:18,height:1.8,label:'Rampa da orla'}];
  for(const r of rampSpecs) {
    const mesh=new THREE.Mesh(rampGeometry(r.width,r.length,r.height),M.ramp); mesh.position.set(r.x,.06,r.z); mesh.castShadow=true; mesh.receiveShadow=true; root.add(mesh);
    const rec={type:'ramp',label:r.label,x:r.x,z:r.z,width:r.width,length:r.length,height:r.height,minX:r.x-r.width/2,maxX:r.x+r.width/2,minY:0,maxY:r.height,minZ:r.z-r.length/2,maxZ:r.z+r.length/2,
      heightAt:(x,z)=>THREE.MathUtils.clamp(((z-(r.z-r.length/2))/r.length)*r.height,0,r.height)};
    ramps.push(rec); colliders.push(rec);
  }

  // Curated services and attractions close to the spawn and along the connected grid.
  const glyphs={P:'abfge',O:'abcdef',S:'afgcd',T:'fge',B:'fgcde',A:'abcefg',N:'abcef',K:'fge',C:'afed',I:'bc',U:'fedcb',R:'abfge',Y:'fgbcd',M:'abcef',L:'fed',H:'febcg',E:'afged',F:'afge'};
  function addReadableSign(text,x,y,z) {
    const clean=text.toUpperCase().replaceAll(' ','').slice(0,6), gap=.34, left=x-(clean.length-1)*gap/2;
    const segs={a:[0,.25,0,'h'],g:[0,0,0,'h'],d:[0,-.25,0,'h'],f:[-.14,.125,0,'v'],b:[.14,.125,0,'v'],e:[-.14,-.125,0,'v'],c:[.14,-.125,0,'v']};
    clean.split('').forEach((ch,i)=>{for(const key of (glyphs[ch]||'abcdef').replaceAll(' ','').split('')) { const [ox,oy,oz,kind]=segs[key]; inst(kind==='h'?'glyphH':'glyphV',M.cross,left+i*gap+ox,y+oy,z+oz,.82,.82,.82); }});
  }

  const services=[
    {id:'finance-plaza',type:'bank',label:'Banco Central',x:-40,z:31,radius:8},
    {id:'atm',type:'atm',label:'Caixa eletrônico',x:-24,z:40,radius:8},
    {id:'corner-shop',type:'shop',label:'Loja de bairro',x:-40,z:-40,radius:16},
    {id:'gas-station',type:'fuel',label:'Posto Rick',x:40,z:40,radius:16},
    {id:'workshop',type:'garage',label:'Oficina Turbo',x:40,z:-40,radius:18},
    {id:'turbo-ramp',type:'ramp',label:'Rampa turbo',x:0,z:120,radius:18},
    {id:'neon-party',type:'party',label:'Festa Neon',x:120,z:120,radius:32},
    {id:'homes',type:'safehouse',label:'Casa segura',x:-120,z:40,radius:30},
    {id:'beach',type:'landmark',label:'Praia',x:320,z:40,radius:40},
    {id:'pier',type:'landmark',label:'Pier',x:360,z:0,radius:46},
    {id:'pier-party',type:'party',label:'Festa no Pier',x:320,z:-120,radius:30},
    {id:'photo-overlook',type:'landmark',label:'Mirante fotográfico',x:280,z:120,radius:20,photoSpot:true},
    {id:'photo-pier',type:'landmark',label:'Foto no Pier',x:400,z:0,radius:18,photoSpot:true},
    {id:'photo-neon',type:'landmark',label:'Foto Neon',x:160,z:120,radius:18,photoSpot:true},
  ];
  for(const p of services) addPoi(p.id,p.type,p.label,p.x,0,p.z,p.radius);
  // Explicit walk-up portals; neither entry point adds an exterior collider.
  addPoi('bank-interior-portal','portal','Entrar no Banco Central',-40,0,53,5,{interiorType:'bank',action:'enterInterior'});
  addPoi('home-interior-portal','portal','Entrar na Casa segura',-120,0,29,5,{interiorType:'house',action:'enterInterior'});
  // A small station, workshop, signboards, pumps and service-building AABBs.
  addBuilding(-40,43,20,10,16,0x8195a0,'Banco Central');
  addBuilding(42,43,17,7,14,0xe4e1d6,'Posto Rick');
  for(const dx of [-5,0,5]) { inst('pump',M.sign,31+dx,1.55,52,1,1,1); colliders.push({type:'solid',label:'Bomba de combustível',minX:30+dx,maxX:32+dx,minY:0,maxY:3.1,minZ:51.6,maxZ:52.4,x:31+dx,y:1.55,z:52}); }
  addBuilding(42,-43,18,8,16,0x7e898b,'Oficina Turbo');
  addBuilding(-40,-43,18,9,16,0xa75f4d,'Loja de bairro');
  addBuilding(-120,43,12,7,12,0xd1ad86,'Casa segura');
  for(const x of [-123,-117]) inst('facade',M.glass,x,3.1,49.1,2.1,1.8,.12);
  inst('facade',M.garageDoor,-108,1.5,44,5.5,3,.18);
  // Low boundary walls and a split front gate enclose the house without occupying its approach.
  for(const x of [-131,-127,-123,-117,-113,-109]) { inst('wall',M.wall,x,.75,31,3.7,1.5,.35); inst('wall',M.wall,x,.75,55,3.7,1.5,.35); }
  for(const z of [35,39,43,47,51]) { inst('wall',M.wall,-132,.75,z,.35,1.5,3.7); inst('wall',M.wall,-108,.75,z,.35,1.5,3.7); }
  inst('wall',M.metal,-120,.95,31,1.6,1.9,.24); inst('wall',M.metal,-120,.95,55,1.6,1.9,.24);
  inst('pump',M.service,-24,1.2,51,1.2,1.2,1.2); inst('sign',M.sign,-24,3.25,51, .9,.8,1); addReadableSign('ATM',-24,3.25,51.1); colliders.push({type:'solid',label:'Caixa eletrônico',minX:-24.8,maxX:-23.2,minY:0,maxY:2.4,minZ:50.5,maxZ:51.5,x:-24,y:1.2,z:51});
  for(const x of [33,51]) { inst('signPole',M.metal,x,2,-33,1,4,1); inst('sign',M.sign,x,4,-33); }
  inst('sign',M.sign,40,7,53,1.15,1,1); addReadableSign('POSTO',40,7,53.1);
  // Bank and shop use illuminated storefront panes on their avenue-facing (+Z) façades.
  for(const x of [-47,-40,-33]) inst('facade',M.glass,x,5.6,51.15,2.7,2.4,.12);
  inst('facade',M.garageDoor,-40,2.1,51.2,2.0,3.8,.14);
  for(const x of [-46,-40,-34]) inst('facade',M.glass,x,5.4,-34.75,2.8,2.2,.12);
  inst('facade',M.garageDoor,-40,2.0,-34.7,2.0,3.5,.14); inst('sign',M.shop,-40,8,-34.5,1.5,.7,1); addReadableSign('SHOP',-40,8,-34.35);
  // Front-facing +Z business signs use one padded, non-tiled texture each.
  inst('facade',M.garageDoor,42,2.1,-34.75,7.8,3.8,.18);
  addTextSign({
    name:'workshop-readable-sign', text:'OFICINA TURBO', position:{x:42,y:6.4,z:-34.47}, width:5.8, height:1.25,
    style:{width:1488,height:320,background:'#12252d',color:'#fff7df',border:'#22f0e7',padding:42},
    textureKeys:['workshopSign','oficinaTurbo','workshop'], assetFile:'oficina-turbo.png',
  });
  inst('facade',M.neon,42,4.3,-34.55,8.5,.18,.12); inst('facade',M.neonAmber,42,1.05,-34.53,8.5,.16,.12);
  inst('signPole',M.metal,-40,2,52,1,4,1); inst('sign',M.sign,-40,4,52,1.72,1.2,1);
  addTextSign({
    name:'bank-readable-sign', text:'BANCO', position:{x:-40,y:4,z:52.09}, width:3.78, height:1.26,
    style:{width:960,height:320,background:'#154b70',color:'#ffffff',border:'#f5e4a6',padding:42},
    textureKeys:['bankSign','banco','bank'], assetFile:'banco.png',
  });
  inst('sign',M.neon,120,10,119,2.4,1.4,1);
  addTextSign({
    name:'neon-party-readable-sign', text:'FESTA NEON', position:{x:120,y:10,z:119.09}, width:5.28, height:1.47,
    style:{width:1152,height:320,background:'#21132d',color:'#fff6ff',border:'#ff55d8',padding:42},
    textureKeys:['partySign','festaNeon','party'], assetFile:'festa-neon.png',
  });
  // Raised stage, four broad steps, paired trusses and a restrained emissive light rig.
  inst('stage',M.metal,120,.45,134,14,.8,9);
  for(let i=0;i<4;i++) inst('stair',M.metal,120,.11+i*.22,126.35+i*.82,4.8,1,1);
  for(const x of [114,126]) { inst('pole',M.neonCyan,x,3.3,130,1,6.4,1); inst('pole',M.neonCyan,x,3.3,138,1,6.4,1); }
  inst('truss',M.metal,120,6.48,130,12,.9,1); inst('truss',M.metal,120,6.48,138,12,.9,1);
  inst('head',M.neonCyan,120,6.35,134,12,1,1);
  for(const x of [116,120,124]) { inst('head',x===120?M.neon:M.neonAmber,x,5.95,134,1.4,.75,.7); inst('head',M.neonCyan,x,2.1,129.4,1.15,.35,.6); }
  inst('head',M.neon,120,5.7,129.8,10,.65,1); inst('head',M.neonAmber,120,2.4,129.5,11,.45,1);
  inst('head',M.neonCyan,114,2.1,134,1.2,.35,6); inst('head',M.neonAmber,126,2.1,134,1.2,.35,6);
  // Stage monitors and tall PA stacks, grouped with the local 80 m chunk.
  for(const x of [113.2,126.8]) {
    inst('speaker',M.metal,x,1.6,132,1.25,2.5,.9); inst('speaker',M.tire,x,1.6,131.48,.58,1.45,.08);
    inst('speaker',M.metal,x,2.9,136,1.5,4.2,1.05); inst('speaker',M.tire,x,2.9,135.43,.68,2.6,.08);
  }
  colliders.push({type:'solid',label:'Palco Festa Neon',minX:113,maxX:127,minY:0,maxY:.9,minZ:129.5,maxZ:138.5,x:120,y:.45,z:134});
  // Demarcated dance floor; colored bars are deliberately low so they do not snag vehicles.
  inst('stage',M.partyFloor,120,.025,119,15,.08,12);
  for(let i=-3;i<=3;i++) { inst('stripe',M.neonCyan,120+i*1.8,.09,119,1,.65,8); }
  for(const z of [113.5,124.5]) inst('head',M.neonAmber,120,.1,z,15,.45,.3);
  // Two compact market stalls with counters, canopy frames and colored roofs.
  for(const [sx,roof] of [[99,M.neonCyan],[141,M.neonAmber]]) {
    for(const dx of [-2.2,2.2]) for(const dz of [-1.5,1.5]) inst('tentPost',M.metal,sx+dx,1.15,119+dz,1,2.3,1);
    inst('stage',roof,sx,2.38,119,5,.35,4); inst('stage',M.shop,sx,1.05,120.1,4.1,1.15,.65);
    inst('head',M.neon,sx,1.9,119,4.5,.15,.16);
  }
  // Seating, parked cars, and small tree clusters frame the plaza without closing its approaches.
  for(const z of [106,127]) for(const x of [108,132]) { inst('bench',M.bench,x,.72,z); for(const dx of [-.65,.65]) inst('leg',M.bench,x+dx,.34,z); }
  function addParkedCar(cx,cz,color,rot=0) {
    const c=new THREE.Color(color), carLength=rot===0?4.2:2.1, carWidth=rot===0?2.1:4.2;
    inst('carBody',M.car,cx,.72,cz,4.2,1.05,2.1,rot,c);
    inst('carTop',M.glass,cx,.1+1.35,cz,2.25,.55,1.62,rot);
    for(const a of [-1,1]) for(const b of [-1,1]) {
      const wx=cx+(rot===0?a*1.35:b*.72), wz=cz+(rot===0?b*.72:a*1.35);
      inst('carBody',M.tire,wx,.38,wz,.5,.38,.25,rot);
    }
    colliders.push({type:'solid',label:'Carro estacionado',minX:cx-carLength/2,maxX:cx+carLength/2,minY:0,maxY:1.65,minZ:cz-carWidth/2,maxZ:cz+carWidth/2,x:cx,y:.7,z:cz});
  }
  addParkedCar(96,108,0xb53e37); addParkedCar(144,108,0x2d7789); addParkedCar(96,143,0xd8b047,Math.PI/2); addParkedCar(144,143,0x52645c,Math.PI/2);
  for(const [tx,tz] of [[93,151],[147,151],[93,102],[147,102]]) {
    inst('trunk',M.trunk,tx,1.8,tz,1,3.6,1); inst('leaves',M.leaves,tx,3.8,tz,3.2,3.3,3.2,0,new THREE.Color(0x397d59));
  }
  for(const [px,pz] of [[280,120],[400,0],[160,120]]) {
    inst('pole',M.neon,px-1.7,1.5,pz,1,3,1); inst('pole',M.neon,px+1.7,1.5,pz,1,3,1);
    inst('head',M.neon,px,3.05,pz,2.7,1,1); addReadableSign('FOTO',px,3.7,pz+.3);
  }
  // Neon marker; a material pulse is tied to the night cycle below.
  inst('signPole',M.neon,116,5,118,1,10,1); inst('sign',M.neon,116,10,118,1,1,1);
  // Beach sand promenade, connected pier deck and sea to the east.
  const promenade=new THREE.Mesh(geom(new THREE.BoxGeometry(80,.18,18)),M.sand); promenade.position.set(320,.02,0); promenade.receiveShadow=true; root.add(promenade);
  // Broken pale surf marks the sand/water boundary without adding a shoreline collider.
  for(let z=-204;z<=204;z+=16) inst('shoreFoam',M.shoreFoam,439.72,.025,z,1,1,.9,0);
  // Small, low-poly shade and lounger clusters make the wide beach read as a usable resort.
  const shadeColors=[0xe65b52,0xf2d56b,0x40a9a9,0xf3eee1];
  const loungerColors=[0xf1e7d4,0xb8d9d3,0xf1e7d4,0xb8d9d3];
  let beachSet=0;
  for(const x of [300,340]) for(const z of [-52,-34,34,52]) {
    inst('beachPole',M.metal,x,1.08,z,1,2.16,1);
    inst('beachUmbrella',M.beachShade,x,2.35,z,1.55,.88,1.55,0,new THREE.Color(shadeColors[beachSet%shadeColors.length]));
    inst('beachLounger',M.beachLounger,x,.30,z,1,1,1,Math.PI/2,new THREE.Color(loungerColors[beachSet%loungerColors.length]));
    inst('beachPillow',M.service,x-.58,.42,z,1,1,1,Math.PI/2);
    beachSet++;
  }
  // A sparse palm row sits on the open sand strip east of the x=400 road.
  // x=426 clears that road's sidewalk (ending at x=418.85), the pier (x=415),
  // and the sea (starting at x=440). Z offsets clear cross streets/sidewalks.
  for(const z of [-185,-130,-105,-50,-25,25,50,105,130,185]) {
    const x=426;
    inst('trunk',M.trunk,x,3.1,z,1,6.2,1);
    inst('leaves',M.leaves,x,6.0,z,1.05,.72,1.05,0,new THREE.Color(0x477d4d));
    for(let i=0;i<8;i++) inst('frond',M.palmLeaf,x,6.05,z,1,1,1,i*Math.PI/4);
    colliders.push({type:'solid',label:'Palmeira da orla',minX:x-.42,maxX:x+.42,minY:0,maxY:6.2,minZ:z-.42,maxZ:z+.42,x,y:3.1,z});
  }
  const pier=new THREE.Mesh(geom(new THREE.BoxGeometry(100,.45,12)),M.metal); pier.position.set(365,.18,0); pier.receiveShadow=true; pier.castShadow=true; root.add(pier);
  // Low-poly pilings, warm deck-edge rails and emissive bollards enrich the pier at low draw-call cost.
  for(let x=320;x<=410;x+=10) {
    for(const side of [-1,1]) {
      const z=side*4.85;
      inst('pierPile',M.pierWood,x,-.62,z,1,2.05,1);
      inst('pole',M.pierWood,x,.88,z,1,1,1);
      if(x<410) inst('pierRail',M.pierWood,x+5,1.27,z,10,.12,.14);
    }
  }
  for(let x=325;x<=405;x+=20) for(const side of [-1,1]) inst('head',M.pierLamp,x,.52,side*5.55,.5,.75,.55);
  colliders.push({type:'solid',label:'Pier',minX:315,maxX:415,minY:0,maxY:.4,minZ:-6,maxZ:6,x:365,y:.2,z:0});
  const sea=new THREE.Mesh(geom(new THREE.BoxGeometry(150,.12,420)),M.water); sea.name='rick-sea-surface'; sea.position.set(515,-.15,0); sea.receiveShadow=true; root.add(sea); waterMeshes.push(sea);
  // Bridge viaduct on the z=0 avenue: deck stays at road grade, with barriers/piers over water.
  // The existing avenue forms the bridge deck; do not overlay a coplanar mesh.
  for(const side of [-1,1]) {
    const rail=new THREE.Mesh(geom(new THREE.BoxGeometry(80,1.25,.28)),M.metal); rail.position.set(480,.66,side*(ROAD_W/2-.05)); rail.castShadow=true; root.add(rail);
    colliders.push({type:'solid',label:'Proteção lateral da ponte',minX:440,maxX:520,minY:0,maxY:1.3,minZ:side>0?10.7:-11.0,maxZ:side>0?11.0:-10.7,x:480,y:.65,z:side*10.85});
    for(const px of [444,480,516]) { const pierLeg=new THREE.Mesh(geom(new THREE.BoxGeometry(2,3.2,1.4)),M.metal); pierLeg.position.set(px,-1.65,side*9.2); pierLeg.receiveShadow=true; root.add(pierLeg); }
  }
  // Attraction and services have explicit walk-up space; only actual building/pier solids block.

  // Traffic graph on every grid intersection; links are connected 80 m segments.
  for(let x=-400;x<=400;x+=GRID) for(let z=-400;z<=400;z+=GRID) {
    const node={id:`n${x}_${z}`,x,y:0,z,links:[],kind:(x===0&&z===0)?'spawn':'intersection'}; trafficNodes.push(node);
  }
  // East terminal node sits on the bridge and connects the existing avenue graph.
  trafficNodes.push({id:'bridge-480-0',x:480,y:0,z:0,links:[],kind:'bridge'});
  const nodeBy=(x,z)=>trafficNodes.find(n=>n.x===x&&n.z===z);
  for(const n of trafficNodes) for(const [dx,dz] of [[GRID,0],[-GRID,0],[0,GRID],[0,-GRID]]) { const next=nodeBy(n.x+dx,n.z+dz); if(next)n.links.push(next.id); }
  // Keep legacy links intact while exposing two-way, right-hand lane guidance per edge.
  for(const n of trafficNodes) n.lanes=n.links.map(id=>{
    const next=trafficNodes.find(candidate=>candidate.id===id), dx=(next.x-n.x)/GRID, dz=(next.z-n.z)/GRID;
    return {to:id,bidirectional:true,direction:{x:dx,z:dz},right:{x:dz,z:-dx},laneOffsets:[2.75,8.0]};
  });

  // Lightweight continuous traffic uses the existing graph's right-hand lanes.
  const trafficCircuits=[
    [[-160,-160],[-80,-160],[0,-160],[0,-80],[0,0],[-80,0],[-160,0],[-160,-80]],
    [[160,-160],[240,-160],[320,-160],[320,-80],[320,0],[240,0],[160,0],[160,-80]],
    [[-160,160],[-80,160],[0,160],[0,240],[0,320],[-80,320],[-160,320],[-160,240]],
    [[160,160],[240,160],[320,160],[320,240],[320,320],[240,320],[160,320],[160,240]],
    [[-80,80],[0,80],[80,80],[80,160],[0,160],[-80,160]],
    [[-320,-160],[-240,-160],[-240,-80],[-320,-80]],
    [[160,-80],[240,-80],[320,-80],[320,0],[240,0],[160,0]],
  ];
  function makeLanePath(points) {
    const path=[];
    for(let i=0;i<points.length;i++) {
      const [x,z]=points[i], [nx,nz]=points[(i+1)%points.length];
      const from=nodeBy(x,z), to=nodeBy(nx,nz), lane=from?.lanes.find(item=>item.to===to?.id);
      if(!from||!to||!lane) continue;
      const offset=lane.laneOffsets[0];
      const start={x:from.x+lane.right.x*offset,z:from.z+lane.right.z*offset};
      const end={x:to.x+lane.right.x*offset,z:to.z+lane.right.z*offset};
      if(!path.length||Math.hypot(path[path.length-1].x-start.x,path[path.length-1].z-start.z)>.001)path.push(start);
      path.push(end);
    }
    if(path.length>1&&Math.hypot(path[path.length-1].x-path[0].x,path[path.length-1].z-path[0].z)<.001)path.pop();
    let length=0;
    for(let i=0;i<path.length;i++) { const a=path[i],b=path[(i+1)%path.length]; a.toNext=Math.hypot(b.x-a.x,b.z-a.z); length+=a.toNext; }
    return {points:path,length};
  }
  function sampleLanePath(path,distance) {
    let remaining=((distance%path.length)+path.length)%path.length;
    for(let i=0;i<path.points.length;i++) {
      const a=path.points[i], b=path.points[(i+1)%path.points.length];
      if(remaining<=a.toNext||i===path.points.length-1) {
        const t=a.toNext>0?THREE.MathUtils.clamp(remaining/a.toNext,0,1):0;
        return {x:THREE.MathUtils.lerp(a.x,b.x,t),z:THREE.MathUtils.lerp(a.z,b.z,t),dx:b.x-a.x,dz:b.z-a.z};
      }
      remaining-=a.toNext;
    }
    return {x:path.points[0]?.x||0,z:path.points[0]?.z||0,dx:0,dz:1};
  }
  const trafficBatches=[];
  const trafficColors=[0x2879a5,0xc95842,0xe3bd55,0x566c61,0xddd9cf,0x664d8a,0x3a444a,0xa7b6b2];
  const trafficDummy=new THREE.Object3D();
  const trafficWheelPositions=[[-1.02,-1.28],[1.02,-1.28],[-1.02,1.28],[1.02,1.28]];
  const trafficUp=new THREE.Vector3(0,1,0), trafficYaw=new THREE.Quaternion(), wheelRoll=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),Math.PI/2);
  trafficCircuits.forEach((circuit,routeIndex)=>{
    const routeCars=[];
    for(const reverse of [false,true]) {
      const ordered=reverse?[circuit[0],...circuit.slice(1).reverse()]:circuit;
      const lanePath=makeLanePath(ordered);
      if(lanePath.points.length<4||lanePath.length<100)continue;
      for(let member=0;member<2;member++) routeCars.push({lanePath,routeIndex,distance:(routeIndex*53+member*lanePath.length*.28+(reverse?lanePath.length*.43:lanePath.length*.08))%lanePath.length,speed:6.2+routeIndex*.35+(reverse?.45:0)+member*.22});
    }
    if(!routeCars.length) return;
    const bodies=new THREE.InstancedMesh(G.carBody,M.car,routeCars.length);
    const cabins=new THREE.InstancedMesh(G.carTop,M.glass,routeCars.length);
    const wheels=new THREE.InstancedMesh(G.tire,M.tire,routeCars.length*4);
    bodies.name=`traffic-instanced-bodies-${routeIndex}`; cabins.name=`traffic-instanced-cabins-${routeIndex}`; wheels.name=`traffic-instanced-wheels-${routeIndex}`;
    for(const mesh of [bodies,cabins,wheels]) { mesh.castShadow=false; mesh.receiveShadow=false; mesh.frustumCulled=false; root.add(mesh); }
    routeCars.forEach((car,index)=>bodies.setColorAt(index,new THREE.Color(trafficColors[(routeIndex*3+index)%trafficColors.length])));
    if(bodies.instanceColor) bodies.instanceColor.needsUpdate=true;
    trafficBatches.push({cars:routeCars,bodies,cabins,wheels});
  });

  // Background walkers use two instanced meshes. Four boardwalk groups and two
  // beachfront-shopping groups stay outside vehicle lanes and remain noninteractive.
  const pedestrianRoutes=[
    {x:421.2,z:-180},{x:421.2,z:-60},{x:421.2,z:60},{x:421.2,z:180},
    {x:343.5,z:-120},{x:343.5,z:120},
  ];
  const pedestriansPerRoute=4, pedestrianCount=pedestrianRoutes.length*pedestriansPerRoute;
  const pedestrians=Array.from({length:pedestrianCount},(_,index)=>({group:index/pedestriansPerRoute|0,member:index%pedestriansPerRoute,phase:(index%pedestriansPerRoute)*.73+(index/pedestriansPerRoute|0)*1.21,speed:.48+(index%3)*.06}));
  const pedestrianBodies=new THREE.InstancedMesh(G.pedBody,M.pedCloth,pedestrianCount);
  const pedestrianHeads=new THREE.InstancedMesh(G.pedHead,M.pedSkin,pedestrianCount);
  pedestrianBodies.name='moving-boardwalk-and-shopping-visitors-bodies'; pedestrianHeads.name='moving-boardwalk-and-shopping-visitors-heads';
  pedestrianBodies.castShadow=false; pedestrianHeads.castShadow=false; pedestrianBodies.frustumCulled=false; pedestrianHeads.frustumCulled=false;
  pedestrians.forEach((ped,index)=>{
    pedestrianBodies.setColorAt(index,new THREE.Color(visitorColors[(index+Math.floor(index/pedestriansPerRoute))%visitorColors.length]));
    const route=pedestrianRoutes[ped.group], side=ped.member-1.5;
    trafficDummy.position.set(route.x+side*.72,.86,route.z+side*1.15); trafficDummy.rotation.set(0,0,0); trafficDummy.scale.set(.56,1.08,.48); trafficDummy.updateMatrix(); pedestrianBodies.setMatrixAt(index,trafficDummy.matrix);
    trafficDummy.position.set(route.x+side*.72,1.55,route.z+side*1.15); trafficDummy.scale.set(.92,.92,.92); trafficDummy.updateMatrix(); pedestrianHeads.setMatrixAt(index,trafficDummy.matrix);
  });
  pedestrianBodies.instanceMatrix.needsUpdate=true; pedestrianHeads.instanceMatrix.needsUpdate=true;
  if(pedestrianBodies.instanceColor) pedestrianBodies.instanceColor.needsUpdate=true;
  root.add(pedestrianBodies,pedestrianHeads);
  const pedestrianVisibilityRadius={low:175,medium:245,high:300};

  // Procedural crosswalks at spawn and major POI junctions.
  for(const [x,z] of [[0,0],[0,80],[80,80],[-80,0],[320,0]]) for(const side of [-1,1]) {
    for(let i=0;i<4;i++) {
      const p=(i-1.5)*2.8;
      inst('stripe',M.cross,x+side*(ROAD_W/2-1),.065,z+p,1,1,1,Math.PI/2);
      inst('stripe',M.cross,x+p,.065,z+side*(ROAD_W/2-1));
    }
  }

  // Actual compact signal heads at the spawn intersection and the neon junction.
  const redMat=mat(new THREE.MeshBasicMaterial({color:0xff2520}));
  const yellowMat=mat(new THREE.MeshBasicMaterial({color:0xffc928}));
  const greenMat=mat(new THREE.MeshBasicMaterial({color:0x31e977}));
  const signalGeo=geom(new THREE.SphereGeometry(.24,8,6));
  for(const [sx,sz] of [[0,0],[80,80]]) for(const side of [-1,1]) {
    const housing=new THREE.Mesh(geom(new THREE.BoxGeometry(.68,1.9,.52)),M.metal); housing.position.set(sx+side*13,4.1,sz-13); root.add(housing);
    const bulbs=[];
    for(let i=0;i<3;i++) { const bulb=new THREE.Mesh(signalGeo,[redMat,yellowMat,greenMat][i]); bulb.position.set(sx+side*13,4.72-i*.62,sz-12.7); root.add(bulb); bulbs.push(bulb); }
    signals.push(bulbs);
  }

  // Materialize each bucket as one InstancedMesh per geometry/material pair.
  const chunks=new Map();
  const dummy=new THREE.Object3D();
  for(const [key,items] of buckets) {
    const group=new THREE.Group(); group.name=`world-chunk-${key}`; group.visible=false; root.add(group); chunks.set(key,group);
    for(const item of items.values()) {
      if(!item.entries.length)continue;
      const mesh=new THREE.InstancedMesh(item.geometry,item.material,item.entries.length);
      mesh.name=`${key}-${item.geometry.type}`; mesh.castShadow=true; mesh.receiveShadow=true;
      mesh.userData.detail=[G.leaves,G.bench,G.leg,G.stripe,G.head].includes(item.geometry);
      item.entries.forEach((e,i)=>{ dummy.position.set(e.x,e.y,e.z); dummy.rotation.set(0,e.ry,0); dummy.scale.set(e.sx,e.sy,e.sz); dummy.updateMatrix(); mesh.setMatrixAt(i,dummy.matrix); if(e.color&&mesh.setColorAt)mesh.setColorAt(i,e.color); });
      mesh.instanceMatrix.needsUpdate=true; if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true; group.add(mesh);
    }
  }

  // One animated key light and one ambient fill; no per-object point-light load.
  const hemi=new THREE.HemisphereLight(0xd8edff,0x665b4c,1.15); root.add(hemi);
  const sun=new THREE.DirectionalLight(0xffc99c,1.55); sun.position.set(-60,90,35); sun.castShadow=true; sun.shadow.mapSize.set(768,768); sun.shadow.camera.left=-85; sun.shadow.camera.right=85; sun.shadow.camera.top=85; sun.shadow.camera.bottom=-85; sun.shadow.camera.far=220; root.add(sun); root.add(sun.target);
  const sunsetKey=new THREE.Color(0xff9b63), daytimeKey=new THREE.Color(0xffefd3);
  const sunsetSky=new THREE.Color(0xffb27c), daytimeSky=new THREE.Color(0xd8edff);
  const sunsetGround=new THREE.Color(0x665248), daytimeGround=new THREE.Color(0x665b4c);
  const fog=scene.fog;
  if(!fog) scene.fog=new THREE.FogExp2(0xbcd8e0,.0038);
  const worldFog=scene.fog;
  const originalFogColor=worldFog?.color?.clone?.() || null;
  const initialBackground=scene.background;
  const originalBackground=initialBackground?.isColor ? initialBackground.clone() : null;

  function refreshChunks(pos,preset) {
    const cx=Math.floor((Number(pos?.x)||0)/CHUNK), cz=Math.floor((Number(pos?.z)||0)/CHUNK);
    const state=`${cx},${cz}:${preset}`; if(state===lastChunk)return; lastChunk=state;
    const radius={low:1,medium:2,high:3}[preset]||2;
    for(const [key,group] of chunks) { const [x,z]=key.split(',').map(Number); group.visible=Math.abs(x-cx)<=radius&&Math.abs(z-cz)<=radius;
      const distance=Math.max(Math.abs(x-cx),Math.abs(z-cz));
      for(const mesh of group.children) mesh.visible=group.visible&&!(preset==='low'&&mesh.userData.detail)&&!(preset==='medium'&&mesh.userData.detail&&distance>1); }
  }
  const interiorSpecs = {
    bank: { label:'Banco Central', entry:{x:-40,y:0,z:53}, spawn:{x:0,y:0,z:-2.8}, exit:{x:0,y:0,z:3.35} },
    house: { label:'Casa segura', entry:{x:-120,y:0,z:29}, spawn:{x:0,y:0,z:-2.8}, exit:{x:0,y:0,z:3.35} },
  };
  function createInterior(type) {
    if(interiorGroups.has(type)) return interiorGroups.get(type);
    const spec=interiorSpecs[type];
    if(!spec) return null;
    if(!interiorUnitGeometry) interiorUnitGeometry=geom(new THREE.BoxGeometry(1,1,1));
    const group=new THREE.Group(); group.name=`world-interior-${type}`; group.visible=false;
    const solids=[];
    const addBox=(label,x,y,z,w,h,d,material,solid=true)=>{
      const mesh=new THREE.Mesh(interiorUnitGeometry,material); mesh.name=`interior-${type}-${label}`;
      mesh.position.set(x,y,z); mesh.scale.set(w,h,d); mesh.castShadow=false; mesh.receiveShadow=true; group.add(mesh);
      if(solid) solids.push({type:'solid',label,minX:x-w/2,maxX:x+w/2,minY:y-h/2,maxY:y+h/2,minZ:z-d/2,maxZ:z+d/2,x,y,z});
      return mesh;
    };
    addBox('floor',0,-.09,0,10,.18,8,M.service,false);
    addBox('back-wall',0,1.7,-4.12,10.2,3.4,.24,M.wall);
    addBox('left-wall',-5.02,1.7,0,.24,3.4,8.2,M.wall);
    addBox('right-wall',5.02,1.7,0,.24,3.4,8.2,M.wall);
    // Leave a 2.4 m doorway at the +Z end so walking in/out stays clear.
    addBox('front-wall-left',-3.1,1.7,4.12,3.8,3.4,.24,M.wall);
    addBox('front-wall-right',3.1,1.7,4.12,3.8,3.4,.24,M.wall);
    addBox('door-lintel',0,3.12,4.12,2.4,.56,.24,M.wall,false);
    addBox('exit-marker',0,.035,3.42,1.7,.07,.12,M.neonCyan,false);
    if(type==='bank') {
      addBox('service-counter',-2.15,.55,.65,3.1,1.1,.78,M.metal);
      addBox('counter-top',-2.15,1.13,.65,3.25,.12,.9,M.service,false);
      addBox('back-desk',2.6,.45,-2.25,2.3,.9,.85,M.bench);
      addBox('bank-window',0,2.25,-3.96,3.8,1.05,.12,M.glass,false);
    } else {
      addBox('bed-base',-2.9,.38,-1.05,2.2,.76,2.8,M.bench);
      addBox('bed-headboard',-2.9,.85,-2.38,2.25,.95,.18,M.wall);
      addBox('table',2.55,.42,-.85,1.45,.84,1.15,M.bench);
      addBox('cabinet',2.8,.9,-3.25,1.25,1.8,.8,M.metal);
    }
    const light=new THREE.HemisphereLight(0xe5f4ff,0x635748,1.25); light.name=`interior-${type}-ambient`; group.add(light);
    const lamp=new THREE.PointLight(type==='bank'?0xffe6b4:0xffd6a0,24,12,2); lamp.position.set(0,3.05,0); lamp.castShadow=false; group.add(lamp);
    scene.add(group); interiorGroups.set(type,group); interiorColliders.set(type,solids);
    return group;
  }
  function enterInterior(type,playerPosition) {
    if(disposed||activeInterior) return null;
    const normalized=String(type||'').toLowerCase();
    const spec=interiorSpecs[normalized];
    if(!spec) return null;
    const px=Number(playerPosition?.x), pz=Number(playerPosition?.z);
    if(!Number.isFinite(px)||!Number.isFinite(pz)||Math.hypot(px-spec.entry.x,pz-spec.entry.z)>7) return null;
    const group=createInterior(normalized);
    if(!group) return null;
    interiorReturnPosition={...spec.entry};
    activeInterior=normalized;
    root.visible=false;
    for(const [key,other] of interiorGroups) other.visible=key===normalized;
    return {...spec.spawn};
  }
  function exitInterior(playerPosition) {
    if(disposed||!activeInterior) return null;
    const type=activeInterior, group=interiorGroups.get(type);
    if(group) group.visible=false;
    root.visible=true;
    activeInterior=null;
    const destination=interiorReturnPosition||{...interiorSpecs[type].entry};
    interiorReturnPosition=null;
    return {...destination};
  }
  function getActiveInterior() { return activeInterior; }

  function update(dt,playerPos={x:0,z:0},qualityPreset=currentPreset) {
    if(disposed)return;
    const raw=Number.isFinite(dt)?dt:0; const frame=Math.max(0,Math.min(raw,.05));
    elapsed+=frame; currentPreset=String(qualityPreset||'medium').toLowerCase();
    if(!['low','medium','high'].includes(currentPreset))currentPreset='medium';
    refreshChunks(playerPos,currentPreset);
    if(lastPreset!==currentPreset) {
      lastPreset=currentPreset; sun.castShadow=currentPreset!=='low';
      const shadowSize=currentPreset==='high'?1024:currentPreset==='medium'?768:512;
      sun.shadow.mapSize.set(shadowSize,shadowSize);
      for(const group of chunks.values()) for(const mesh of group.children) mesh.castShadow=currentPreset==='high';
    }
    // Traffic stays on graph lanes and is updated as route-local instanced batches.
    const px=Number(playerPos?.x)||0, pz=Number(playerPos?.z)||0;
    const trafficRadius={low:160,medium:230,high:290}[currentPreset]||230;
    let anyTrafficNear=false;
    for(const batch of trafficBatches) {
      let routeVisible=false;
      batch.cars.forEach((car,index)=>{
        car.distance=(car.distance+car.speed*frame)%car.lanePath.length;
        const point=sampleLanePath(car.lanePath,car.distance), heading=Math.atan2(point.dx,point.dz);
        const near=Math.hypot(point.x-px,point.z-pz)<trafficRadius;
        if(near) routeVisible=anyTrafficNear=true;
        trafficDummy.position.set(point.x,near?.69:0,point.z); trafficDummy.rotation.set(0,heading,0); trafficDummy.scale.set(near?1.95:0,near?.72:0,near?4:0); trafficDummy.updateMatrix(); batch.bodies.setMatrixAt(index,trafficDummy.matrix);
        trafficDummy.position.set(near?point.x-Math.sin(heading)*.06:0,near?1.31:0,near?point.z-Math.cos(heading)*.06:0); trafficDummy.rotation.set(0,heading,0); trafficDummy.scale.set(near?1.42:0,near?.56:0,near?2.08:0); trafficDummy.updateMatrix(); batch.cabins.setMatrixAt(index,trafficDummy.matrix);
        trafficYaw.setFromAxisAngle(trafficUp,heading);
        for(let wheel=0;wheel<4;wheel++) {
          const [wx,wz]=trafficWheelPositions[wheel], instanceIndex=index*4+wheel;
          trafficDummy.position.set(near?point.x+wx*Math.cos(heading)+wz*Math.sin(heading):0,near?.39:0,near?point.z-wx*Math.sin(heading)+wz*Math.cos(heading):0);
          trafficDummy.quaternion.copy(trafficYaw).multiply(wheelRoll); trafficDummy.scale.set(near?1.4:0,near?1.4:0,near?1.4:0); trafficDummy.updateMatrix(); batch.wheels.setMatrixAt(instanceIndex,trafficDummy.matrix);
        }
      });
      batch.bodies.visible=batch.cabins.visible=batch.wheels.visible=routeVisible;
      batch.bodies.instanceMatrix.needsUpdate=true; batch.cabins.instanceMatrix.needsUpdate=true; batch.wheels.instanceMatrix.needsUpdate=true;
    }
    const walkerRadius=pedestrianVisibilityRadius[currentPreset]||245;
    let anyWalkerNear=false;
    pedestrians.forEach((ped,index)=>{
      const route=pedestrianRoutes[ped.group], side=ped.member-1.5;
      const angle=elapsed*ped.speed/14+ped.phase, walkZ=route.z+Math.sin(angle)*13+side*1.15;
      const walkX=route.x+side*.72, near=Math.hypot(walkX-px,walkZ-pz)<walkerRadius;
      if(near) anyWalkerNear=true;
      const direction=Math.cos(angle)>=0?0:Math.PI, bob=near?Math.abs(Math.sin(elapsed*4+ped.phase))*.045:0;
      trafficDummy.position.set(near?walkX:0,near?.86+bob:0,near?walkZ:0); trafficDummy.rotation.set(0,direction,0); trafficDummy.scale.set(near?.56:0,near?1.08:0,near?.48:0); trafficDummy.updateMatrix(); pedestrianBodies.setMatrixAt(index,trafficDummy.matrix);
      trafficDummy.position.set(near?walkX:0,near?1.55+bob:0,near?walkZ:0); trafficDummy.scale.set(near?.92:0,near?.92:0,near?.92:0); trafficDummy.updateMatrix(); pedestrianHeads.setMatrixAt(index,trafficDummy.matrix);
    });
    pedestrianBodies.visible=pedestrianHeads.visible=anyWalkerNear;
    pedestrianBodies.instanceMatrix.needsUpdate=true; pedestrianHeads.instanceMatrix.needsUpdate=true;
    // Slow 180 s day/night loop, leaving enough ambient light for mobile driving.
    const phase=(elapsed/180)*Math.PI*2-Math.PI/2, daylight=.18+.82*(.5+.5*Math.sin(phase));
    const dayMix=THREE.MathUtils.smoothstep(daylight,.18,.82);
    sun.intensity=.2+1.45*daylight; hemi.intensity=.38+.95*daylight;
    sun.color.copy(sunsetKey).lerp(daytimeKey,dayMix);
    hemi.color.copy(sunsetSky).lerp(daytimeSky,dayMix);
    hemi.groundColor.copy(sunsetGround).lerp(daytimeGround,dayMix);
    // Keep the key low and warm at dusk, while retaining enough vertical reach for shadows.
    sun.position.set(-60,14+92*daylight,35); sun.target.position.set(Number(playerPos?.x)||0,0,Number(playerPos?.z)||0);
    if(worldFog?.color) worldFog.color.setRGB(.34+.42*daylight,.22+.5*daylight,.19+.62*daylight);
    if(initialBackground?.isColor && scene.background===initialBackground) initialBackground.setRGB(.035+.18*daylight,.055+.28*daylight,.11+.38*daylight);
    M.lamp.emissiveIntensity=.18+(1-daylight)*1.4; M.neon.emissiveIntensity=.15+(1-daylight)*2.25;
    M.pierLamp.emissiveIntensity=.12+(1-daylight)*1.15;
    for(const mesh of waterMeshes) mesh.position.y=-.15+Math.sin(elapsed*1.25)*.018;
    const phaseSec=elapsed%18, state=phaseSec<8?0:phaseSec<9?1:phaseSec<17?2:1;
    for(const bulbs of signals) bulbs.forEach((b,i)=>{ b.visible=i===state; });
  }

  const waterBounds={minX:440,maxX:590,minZ:-210,maxZ:210,height:-.09};
  function getGroundInfo(a=0,b=0) {
    const x=typeof a==='object'?(Number(a?.x)||0):(Number(a)||0);
    const z=typeof a==='object'?(Number(a?.z)||0):(Number(b)||0);
    const info=(type,surface,height,traction,speedFactor,inWater=false)=>({height,y:height,type,surface,traction,grip:traction,speedFactor,inWater});
    if(activeInterior) return info('interior',activeInterior==='bank'?'bank-floor':'home-floor',0,.82,.72);
    for(const r of ramps) if(x>=r.minX&&x<=r.maxX&&z>=r.minZ&&z<=r.maxZ) return info('ramp','asphalt',r.heightAt(x,z)+.06,.9,.94);
    const dx=Math.abs(x/GRID-Math.round(x/GRID))*GRID, dz=Math.abs(z/GRID-Math.round(z/GRID))*GRID;
    const sidewalkOuter=ROAD_W/2+SIDE_W/2+2.35+SIDE_W/2;
    const sidewalkInner=ROAD_W/2;
    const alongZ=z>=-440&&z<=520&&Math.abs(x)<=GRID*5+sidewalkOuter;
    const alongX=x>=-440&&x<=520&&Math.abs(z)<=GRID*5+sidewalkOuter;
    const roadAlongZ=alongZ&&dx<=ROAD_W/2, roadAlongX=alongX&&dz<=ROAD_W/2;
    if(roadAlongZ||roadAlongX) return info('road','asphalt',0,1,1);
    if((alongZ&&dx>=sidewalkInner&&dx<=sidewalkOuter)||(alongX&&dz>=sidewalkInner&&dz<=sidewalkOuter)) return info('sidewalk','sidewalk',0,.88,.82);
    if(x>=419&&x<440&&Math.abs(z)<=440) return info('sidewalk','sidewalk',0,.88,.82);
    if(x>=waterBounds.minX&&x<=waterBounds.maxX&&z>=waterBounds.minZ&&z<=waterBounds.maxZ) return info('water','water',waterBounds.height+Math.sin(elapsed*1.25)*.018,.22,.38,true);
    if(x>=280&&x<440&&Math.abs(z)<210) return info('sand','sand',0,.72,.70);
    return x>280?info('sand','sand',0,.72,.70):info('grass','grass',0,.76,.74);
  }

  const minimap={bounds:{minX:-LIMIT,maxX:LIMIT,minZ:-LIMIT,maxZ:LIMIT},chunkSize:CHUNK,roads:roadSegments,pointsOfInterest:pois,ramps:ramps.map(r=>({x:r.x,z:r.z,width:r.width,length:r.length})),water:{...waterBounds},avenue:{x:0,axis:'z',forward:'+Z'}};
  function dispose() {
    if(disposed)return; disposed=true;
    scene.remove(root);
    for(const group of interiorGroups.values()) scene.remove(group);
    interiorGroups.clear(); interiorColliders.clear(); activeInterior=null; interiorReturnPosition=null;
    for(const g of ownedGeometries)g.dispose();
    for(const m of ownedMaterials)m.dispose();
    for(const t of ownedTextures)t.dispose();
    // MeshStandardMaterial.dispose() does not dispose its map; external textures stay caller-owned.
    if(scene.fog===worldFog) { if(!fog) scene.fog=null; else if(originalFogColor&&worldFog.color) worldFog.color.copy(originalFogColor); }
    if(originalBackground&&scene.background===initialBackground) scene.background.copy(originalBackground);
    chunks.clear(); ownedGeometries.clear(); ownedMaterials.clear(); ownedTextures.clear();
  }
  refreshChunks({x:0,z:0},currentPreset);
  return { update, getColliders:()=>activeInterior?(interiorColliders.get(activeInterior)||[]):colliders, getPointsOfInterest:()=>pois, getGroundInfo, getTrafficNodes:()=>trafficNodes, getMinimapData:()=>minimap, enterInterior, exitInterior, getActiveInterior, dispose };
}
