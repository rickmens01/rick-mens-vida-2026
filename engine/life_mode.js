import * as THREE from 'three';

/**
 * Optional, self-contained life/economy layer for the Rick Vida world.
 * It owns only its own scene objects and the isolated rick_vida_life_mode_v1
 * localStorage key; it never edits the world, player, or another save.
 */
export function createLifeMode({ scene, world, player = null, storage = undefined, onUI = null, onStateChange = null, onMapUpdate = null } = {}) {
  if (!scene || typeof scene.add !== 'function') throw new TypeError('createLifeMode requires a THREE.Scene.');
  if (!world) throw new TypeError('createLifeMode requires the world instance.');

  const SAVE_KEY = 'rick_vida_life_mode_v1';
  const SCHEMA = 1;
  const CASH_MAX = 10000000;
  const REP_MAX = 100000;
  const INV_MAX = 99;
  const VALID_ITEMS = new Set(['delivery_package', 'snack', 'toolkit']);
  const NPC_SPECS = [
    { id: 'courier', type: 'delivery', name: 'Entregador', x: 14, z: 18, color: 0xf0a833, action: 'accept_delivery' },
    { id: 'merchant', type: 'merchant', name: 'Comerciante', x: -30, z: -29, color: 0x4fa68c, action: 'buy_snack' },
    { id: 'mechanic', type: 'mechanic', name: 'Mecânico', x: 52, z: -29, color: 0x4297bd, action: 'service_vehicle' },
    { id: 'resident', type: 'resident', name: 'Morador', x: -120, z: 26, color: 0xbc78a8, action: 'deliver_or_greet' },
    { id: 'tour-guide', type: 'tourism', name: 'Guia turístico', x: 276, z: 120, color: 0x53b9c0, action: 'start_tour_job' },
    { id: 'transport-clerk', type: 'transport', name: 'Despachante', x: 40, z: 46, color: 0xd66c47, action: 'start_transport_job' },
  ];
  const OBJECTIVE_ROTATION = [
    { id: 'delivery', title: 'Faça uma entrega', description: 'Pegue o pacote com o Entregador e leve ao Morador.', kind: 'delivery', target: 'courier', stage: 'pickup' },
    { id: 'photo-overlook', title: 'Visite o Mirante', description: 'Chegue ao Mirante fotográfico para conhecer a cidade.', kind: 'visit', target: 'photo-overlook' },
    { id: 'vehicle-service', title: 'Cuide do veículo', description: 'Faça uma revisão na Oficina Turbo.', kind: 'service', target: 'mechanic' },
    { id: 'shop-purchase', title: 'Passe na loja', description: 'Compre um lanche na Loja de bairro.', kind: 'purchase', target: 'merchant' },
    { id: 'beach-visit', title: 'Curta a orla', description: 'Visite a Praia.', kind: 'visit', target: 'beach' },
    { id: 'pier-tour', title: 'Trabalho: passeio ao Pier', description: 'Leve os visitantes do Mirante até o Pier.', kind: 'visit', target: 'pier', reward: { cash: 180, reputation: 20 } },
    { id: 'nightlife-run', title: 'Trabalho: Festa Neon', description: 'Faça uma corrida até a Festa Neon.', kind: 'visit', target: 'neon-party', reward: { cash: 155, reputation: 18 } },
    { id: 'photo-run', title: 'Trabalho: foto no Pier', description: 'Leve um visitante ao ponto de fotos no Pier.', kind: 'visit', target: 'photo-pier', reward: { cash: 135, reputation: 16 } },
  ];
  const JOB_OFFERS = {
    'tour-guide': { id: 'tour-guide-job', title: 'Trabalho: passeio ao Pier', description: 'Leve os visitantes do Mirante até o Pier.', target: 'pier', reward: { cash: 180, reputation: 20 } },
    'transport-clerk': { id: 'transport-job', title: 'Trabalho: transporte para a Praia', description: 'Faça a corrida do Posto Rick até a Praia.', target: 'beach', reward: { cash: 130, reputation: 15 } },
  };
  const npcById = new Map(NPC_SPECS.map(npc => [npc.id, npc]));
  const poiList = getPointsOfInterest(world);
  const poiById = new Map(poiList.filter(p => p && typeof p.id === 'string').map(p => [p.id, p]));

  let disposed = false;
  let elapsed = 0;
  let greetCooldown = 0;
  let lastPosition = readPosition(player?.position || player) || { x: 0, y: 0, z: 0 };
  let objectiveIndex = 0;
  let currentObjective = null;
  let activeJob = null;
  let uiMessage = '';
  let uiMessageUntil = 0;
  let state = defaultState();
  const ownedGeometries = new Set();
  const ownedMaterials = new Set();
  const npcObjects = new Map();

  function makeGeometry(geometry) { ownedGeometries.add(geometry); return geometry; }
  function makeMaterial(material) { ownedMaterials.add(material); return material; }
  const npcBodyGeometry = makeGeometry(new THREE.CylinderGeometry(.31, .36, 1.15, 8));
  const npcHeadGeometry = makeGeometry(new THREE.SphereGeometry(.23, 10, 8));
  const objectiveOrbGeometry = makeGeometry(new THREE.SphereGeometry(.22, 12, 8));
  const objectiveRingGeometry = makeGeometry(new THREE.TorusGeometry(.85, .09, 8, 28));
  const objectiveBeamGeometry = makeGeometry(new THREE.CylinderGeometry(.13, .34, 1.75, 10, 1, true));
  const npcHeadMaterial = makeMaterial(new THREE.MeshStandardMaterial({ color: 0xf0c6a0, roughness: .88 }));
  const markerMaterials = {
    orb: makeMaterial(new THREE.MeshBasicMaterial({ color: 0xffd54f, toneMapped: false })),
    ring: makeMaterial(new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: .9, side: THREE.DoubleSide, toneMapped: false })),
    beam: makeMaterial(new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: .2, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })),
  };
  const npcBodyMaterials = new Map();
  const root = new THREE.Group(); root.name = 'rick-vida-life-mode'; scene.add(root);
  const npcRoot = new THREE.Group(); npcRoot.name = 'life-mode-npcs'; root.add(npcRoot);
  const objectiveMarker = new THREE.Group(); objectiveMarker.name = 'life-mode-objective-marker'; root.add(objectiveMarker);
  const beam = new THREE.Mesh(objectiveBeamGeometry, markerMaterials.beam); beam.position.y = 1.03;
  const orb = new THREE.Mesh(objectiveOrbGeometry, markerMaterials.orb); orb.position.y = 1.85;
  const ring = new THREE.Mesh(objectiveRingGeometry, markerMaterials.ring); ring.rotation.x = -Math.PI / 2; ring.position.y = .16;
  objectiveMarker.add(beam, orb, ring);

  function defaultState() {
    return {
      cash: 500, reputation: 0, level: 1,
      home: { id: 'safehouse', owned: true },
      garage: { slots: 1, vehicleIds: ['rick-compact'] },
      vehicle: { id: 'rick-compact', model: 'Rick Compact', condition: 74 },
      inventory: {}, wanted: 0, bankShiftAt: 0,
    };
  }
  function clampInt(value, min, max, fallback = min) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.floor(n))) : fallback;
  }
  function validateState(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    if (!Number.isFinite(Number(raw.cash)) || !Number.isFinite(Number(raw.reputation))) return null;
    const base = defaultState();
    const safe = {
      cash: clampInt(raw.cash, 0, CASH_MAX), reputation: clampInt(raw.reputation, 0, REP_MAX), level: 1,
      home: base.home, garage: base.garage, vehicle: base.vehicle, inventory: {}, wanted: clampInt(raw.wanted, 0, 5), bankShiftAt: clampInt(raw.bankShiftAt, 0, Number.MAX_SAFE_INTEGER, 0),
    };
    safe.level = Math.min(1001, 1 + Math.floor(safe.reputation / 100));
    if (raw.home && typeof raw.home === 'object' && raw.home.id === 'safehouse') safe.home = { id: 'safehouse', owned: raw.home.owned === true };
    if (raw.garage && typeof raw.garage === 'object') {
      const ids = Array.isArray(raw.garage.vehicleIds)
        ? raw.garage.vehicleIds.filter(id => typeof id === 'string' && /^[a-z0-9-]{1,32}$/i.test(id)).slice(0, 8)
        : base.garage.vehicleIds;
      safe.garage = { slots: clampInt(raw.garage.slots, 0, 8, 1), vehicleIds: [...new Set(ids)] };
    }
    if (raw.vehicle && typeof raw.vehicle === 'object') {
      const id = typeof raw.vehicle.id === 'string' && /^[a-z0-9-]{1,32}$/i.test(raw.vehicle.id) ? raw.vehicle.id : base.vehicle.id;
      const model = typeof raw.vehicle.model === 'string' ? raw.vehicle.model.slice(0, 40) : base.vehicle.model;
      safe.vehicle = { id, model, condition: clampInt(raw.vehicle.condition, 0, 100, 74) };
    }
    if (raw.inventory && typeof raw.inventory === 'object' && !Array.isArray(raw.inventory)) {
      for (const [item, amount] of Object.entries(raw.inventory)) {
        if (VALID_ITEMS.has(item)) { const count = clampInt(amount, 0, INV_MAX, 0); if (count) safe.inventory[item] = count; }
      }
    }
    return safe;
  }
  function safeStorage() { try { return storage === undefined ? globalThis.localStorage : storage; } catch (_) { return null; } }
  function loadSave() {
    const store = safeStorage();
    if (!store || typeof store.getItem !== 'function') return;
    try {
      const text = store.getItem(SAVE_KEY);
      if (!text || text.length > 12000) return;
      const parsed = JSON.parse(text);
      if (!parsed || parsed.schema !== SCHEMA || typeof parsed !== 'object') return;
      const loaded = validateState(parsed.state);
      if (!loaded) return;
      state = loaded;
      objectiveIndex = clampInt(parsed.objectiveIndex, 0, 1000000, 0);
      const def = getObjectiveDefinition(), saved = parsed.objective;
      if (saved && saved.id === def.id) {
        if (def.kind === 'delivery' && ['pickup', 'deliver'].includes(saved.stage)) {
          currentObjective = { ...def, stage: saved.stage };
          if (currentObjective.stage === 'deliver' && (state.inventory.delivery_package || 0) < 1) currentObjective.stage = 'pickup';
        } else if (def.kind !== 'delivery') currentObjective = { ...def };
      }
    } catch (_) { /* A blocked or malformed save safely falls back to defaults. */ }
  }
  function persist() {
    const store = safeStorage();
    if (!store || typeof store.setItem !== 'function') return false;
    try { store.setItem(SAVE_KEY, JSON.stringify({ schema: SCHEMA, state, objectiveIndex, objective: currentObjective ? { id: currentObjective.id, stage: currentObjective.stage } : null })); return true; }
    catch (_) { return false; }
  }
  function getObjectiveDefinition() { return OBJECTIVE_ROTATION[objectiveIndex % OBJECTIVE_ROTATION.length]; }
  function getObjectiveTarget(def = currentObjective) {
    if (!def) return null;
    if (def.kind === 'delivery') return npcById.get(def.stage === 'deliver' ? 'resident' : 'courier');
    if (def.kind === 'service' || def.kind === 'purchase') return npcById.get(def.target);
    if (def.kind === 'visit') {
      const poi = poiById.get(def.target);
      if (poi && Number.isFinite(Number(poi.x)) && Number.isFinite(Number(poi.z))) return { id: poi.id, name: poi.label || poi.id, x: Number(poi.x), z: Number(poi.z), y: Number(poi.y) || 0, radius: Number(poi.radius) || 10, type: poi.type || 'location' };
      const fallback = def.target === 'photo-overlook' ? { x: 280, z: 120, label: 'Mirante fotográfico' } : { x: 320, z: 40, label: 'Praia' };
      return { id: def.target, name: fallback.label, x: fallback.x, z: fallback.z, y: 0, radius: 12, type: 'location' };
    }
    return null;
  }
  function getObjective() {
    if (!currentObjective) return null;
    const target = getObjectiveTarget();
    const reward = currentObjective.kind === 'delivery' ? { cash: 140, reputation: 20 } : currentObjective.kind === 'service' ? { cash: 150, reputation: 18 } : currentObjective.kind === 'purchase' ? { cash: 85, reputation: 14 } : { cash: 100, reputation: 16 };
    return { id: currentObjective.id, title: currentObjective.title, description: currentObjective.description, kind: currentObjective.kind, stage: currentObjective.stage,
      target: target ? { id: target.id, name: target.name || target.label, x: target.x, y: target.y || 0, z: target.z, type: target.type || null } : null, reward };
  }
  function getState() {
    return { cash: state.cash, reputation: state.reputation, level: state.level, home: { ...state.home },
      garage: { slots: state.garage.slots, vehicleIds: [...state.garage.vehicleIds] }, vehicle: { ...state.vehicle },
      inventory: { ...state.inventory }, wanted: state.wanted, objectiveIndex, saveKey: SAVE_KEY };
  }
  function callSafely(fn, payload) { if (typeof fn === 'function') { try { fn(payload); } catch (_) { /* UI hooks cannot break simulation ticks. */ } } }
  function mapData() {
    const markers = NPC_SPECS.map(n => ({ id: n.id, type: 'npc', category: n.type, label: n.name, x: n.x, y: 0, z: n.z }));
    const objective = getObjective();
    if (objective?.target) markers.push({ ...objective.target, type: 'objective', label: objective.target.name });
    return { markers, objective };
  }
  function emitMap() { callSafely(onMapUpdate, mapData()); }
  function emitState(message = '', result = null) {
    const payload = { message, state: getState(), objective: getObjective(), result };
    callSafely(onStateChange, payload); callSafely(onUI, payload);
  }
  function objectivePosition() {
    const target = getObjectiveTarget();
    return target ? { x: Number(target.x) || 0, z: Number(target.z) || 0, y: Number(target.y) || 0 } : { x: 0, z: 0, y: 0 };
  }
  function setObjectiveMarker() { const p = objectivePosition(); objectiveMarker.position.set(p.x, p.y, p.z); objectiveMarker.visible = true; }
  function addNpcMeshes() {
    for (const spec of NPC_SPECS) {
      const group = new THREE.Group(); group.name = `life-npc-${spec.id}`; group.position.set(spec.x, 0, spec.z);
      const bodyMat = makeMaterial(new THREE.MeshStandardMaterial({ color: spec.color, roughness: .82 })); npcBodyMaterials.set(spec.id, bodyMat);
      const body = new THREE.Mesh(npcBodyGeometry, bodyMat); body.position.y = .7; body.castShadow = false; body.receiveShadow = false;
      const head = new THREE.Mesh(npcHeadGeometry, npcHeadMaterial); head.position.y = 1.43; head.castShadow = false;
      group.add(body, head); group.userData = { lifeModeNpcId: spec.id, forward: '+Z' };
      npcRoot.add(group); npcObjects.set(spec.id, group);
    }
  }
  function readPosition(value) {
    const p = value?.position && value.position !== value ? value.position : value;
    const x = Number(p?.x), z = Number(p?.z);
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    return { x, y: Number.isFinite(Number(p?.y)) ? Number(p.y) : 0, z };
  }
  function updatePosition(pos) {
    const resolved = readPosition(pos) || readPosition(player?.position || player);
    if (resolved) lastPosition = resolved;
    return lastPosition;
  }

  function setReputation(value) {
    state.reputation = clampInt(value, 0, REP_MAX, state.reputation);
    state.level = Math.min(1001, 1 + Math.floor(state.reputation / 100));
  }
  function addInventory(item, count = 1) {
    if (!VALID_ITEMS.has(item)) return false;
    const current = state.inventory[item] || 0;
    if (current + count > INV_MAX) return false;
    state.inventory[item] = current + count;
    return true;
  }
  function removeInventory(item, count = 1) {
    const current = state.inventory[item] || 0;
    if (current < count) return false;
    if (current === count) delete state.inventory[item]; else state.inventory[item] = current - count;
    return true;
  }
  function completeObjective() {
    if (!currentObjective) return null;
    const finished = currentObjective;
    const reward = finished.kind === 'delivery' ? { cash: 140, reputation: 20 } : finished.kind === 'service' ? { cash: 150, reputation: 18 } : finished.kind === 'purchase' ? { cash: 85, reputation: 14 } : { cash: 100, reputation: 16 };
    state.cash = Math.min(CASH_MAX, state.cash + reward.cash);
    setReputation(state.reputation + reward.reputation);
    objectiveIndex += 1;
    currentObjective = { ...getObjectiveDefinition() };
    setObjectiveMarker();
    persist(); emitMap();
    emitState(`Objetivo concluído: ${finished.title}. +$${reward.cash} e +${reward.reputation} de reputação.`, { completed: finished.id, reward });
    return { completed: finished.id, reward };
  }
  function result(ok, message, npc = null, extra = {}) {
    return { ok, message, npc: npc ? { id: npc.id, name: npc.name, type: npc.type } : null, action: npc?.action || null,
      state: getState(), objective: getObjective(), ...extra };
  }
  function interact(position = null) {
    if (disposed) return result(false, 'O Modo Vida já foi encerrado.');
    if (position) updatePosition(position);
    const p = lastPosition;
    let nearest = null, nearestDistance = Infinity;
    for (const npc of NPC_SPECS) {
      const d = Math.hypot(p.x - npc.x, p.z - npc.z);
      if (d < nearestDistance) { nearest = npc; nearestDistance = d; }
    }
    if (!nearest || nearestDistance > 3.6) return result(false, 'Chegue mais perto de um personagem para interagir.', null, { nearest: nearest ? { id: nearest.id, name: nearest.name, distance: Number(nearestDistance.toFixed(1)) } : null });

    if (nearest.id === 'courier') {
      if (currentObjective?.kind !== 'delivery' || currentObjective.stage !== 'pickup') return result(false, 'O Entregador não tem uma encomenda para você agora.', nearest);
      if (!addInventory('delivery_package')) return result(false, 'Seu inventário está cheio.', nearest);
      currentObjective.stage = 'deliver'; setObjectiveMarker(); persist(); emitMap();
      const out = result(true, 'Pacote recebido. Leve-o ao Morador.', nearest, { pickedUp: 'delivery_package' });
      emitState(out.message, out); return out;
    }
    if (nearest.id === 'resident') {
      if (currentObjective?.kind === 'delivery' && currentObjective.stage === 'deliver') {
        if (!removeInventory('delivery_package')) return result(false, 'Você precisa pegar o pacote com o Entregador primeiro.', nearest);
        const done = completeObjective();
        return result(true, 'Entrega concluída. O Morador agradece!', nearest, done || {});
      }
      if (greetCooldown > 0) return result(false, 'O Morador já conversou com você há pouco; volte mais tarde.', nearest, { cooldown: Number(greetCooldown.toFixed(1)) });
      greetCooldown = 30;
      setReputation(state.reputation + 2); persist();
      const out = result(true, 'Você conversou com o Morador. +2 de reputação.', nearest, { reputationGained: 2 });
      emitState(out.message, out); return out;
    }
    if (nearest.id === 'merchant') {
      const cost = 30;
      if (state.cash < cost) return result(false, 'O lanche custa $30; falta dinheiro.', nearest, { cost });
      if (!addInventory('snack')) return result(false, 'Seu inventário está cheio.', nearest, { cost });
      state.cash -= cost;
      let done = null;
      if (currentObjective?.kind === 'purchase') done = completeObjective();
      else { persist(); emitState('Lanche comprado por $30.', { item: 'snack', cost }); }
      return result(true, done ? 'Lanche comprado; objetivo concluído.' : 'Lanche comprado por $30.', nearest, { item: 'snack', cost, ...(done || {}) });
    }
    if (nearest.id === 'mechanic') {
      const cost = 60;
      if (state.cash < cost) return result(false, 'A revisão custa $60; falta dinheiro.', nearest, { cost });
      state.cash -= cost;
      state.vehicle.condition = Math.min(100, state.vehicle.condition + 30);
      if (state.wanted > 0) state.wanted = Math.max(0, state.wanted - 1);
      let done = null;
      if (currentObjective?.kind === 'service') done = completeObjective();
      else { persist(); emitState('Revisão concluída por $60; veículo recuperado.', { cost, condition: state.vehicle.condition }); }
      return result(true, done ? 'Revisão concluída; objetivo cumprido.' : 'Revisão concluída por $60.', nearest,
        { cost, condition: state.vehicle.condition, ...(done || {}) });
    }
    return result(false, 'Essa interação não está disponível.', nearest);
  }
  function update(dt, playerPosition = null) {
    if (disposed) return;
    const raw = Number.isFinite(dt) ? dt : 0;
    const frame = Math.max(0, Math.min(raw, .05));
    elapsed += frame;
    greetCooldown = Math.max(0, greetCooldown - frame);
    const p = updatePosition(playerPosition);
    orb.position.y = 1.85 + Math.sin(elapsed * 2.5) * .12;
    ring.rotation.z = elapsed * .55;
    const target = getObjectiveTarget();
    if (currentObjective?.kind === 'visit' && target) {
      const radius = Math.max(7, Math.min(18, Number(target.radius) || 12));
      if (Math.hypot(p.x - Number(target.x), p.z - Number(target.z)) <= radius) completeObjective();
    }
  }
  function getMapData() { return mapData(); }
  function getNPCs() { return NPC_SPECS.map(n => ({ id: n.id, type: n.type, name: n.name, x: n.x, y: 0, z: n.z, action: n.action, interactionRadius: 3.6 })); }
  function dispose() {
    if (disposed) return;
    disposed = true;
    scene.remove(root); root.clear(); npcObjects.clear(); npcBodyMaterials.clear();
    for (const geometry of ownedGeometries) geometry.dispose();
    for (const material of ownedMaterials) material.dispose();
    ownedGeometries.clear(); ownedMaterials.clear();
  }

  loadSave();
  if (!currentObjective) currentObjective = { ...getObjectiveDefinition() };
  addNpcMeshes(); setObjectiveMarker(); emitMap(); emitState('Modo Vida iniciado.');
  return { update, interact, getState, getObjective, getMapData, getNPCs, dispose };
}

function getPointsOfInterest(world) {
  try {
    if (typeof world?.getPointsOfInterest === 'function') {
      const points = world.getPointsOfInterest();
      return Array.isArray(points) ? points : [];
    }
    if (Array.isArray(world?.pointsOfInterest)) return world.pointsOfInterest;
    const mini = typeof world?.getMinimapData === 'function' ? world.getMinimapData() : null;
    return Array.isArray(mini?.pointsOfInterest) ? mini.pointsOfInterest : [];
  } catch (_) { return []; }
}
