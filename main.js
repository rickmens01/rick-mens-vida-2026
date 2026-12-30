import * as THREE from 'three';
import { createCore } from './engine/core.js';
import { createVehicle, getVehicleCatalog } from './engine/vehicles.js';
import { generate360CarCatalog, CAR_ARCHETYPES, buildDetailedCarMesh, updateDetailedCarVisuals } from './engine/car_pack_fleet.js';
import { createPlayer } from './engine/player.js';
import { createWorld } from './engine/world.js';
import { createInteractions } from './engine/interactions.js';
import { createAudioSystem } from './engine/audio.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { Water } from 'three/addons/objects/Water.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createAssetPackLoader } from './engine/asset_pack_loader.js';
import { createLifeMode } from './engine/life_mode.js';
import { createMinimap } from './engine/minimap.js';

// +Z is forward; the existing car, turbo and camera controls remain intact.
const canvas = document.querySelector('#game');
const core = createCore(canvas);
const { scene, renderer, camera } = core;
const car = createVehicle(scene);
const fleetCatalog = generate360CarCatalog();
let activeFleetEntry = fleetCatalog[0];
car.setFleetVisual(activeFleetEntry);
const isMobile = matchMedia('(max-width: 700px), (pointer: coarse)').matches;
const coreSun = scene.children.find(object => object.isDirectionalLight);
if (isMobile) {
  if (coreSun) coreSun.castShadow = false;
  renderer.shadowMap.enabled = false;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.15));
}
const SETTINGS_KEY = 'rickMensApkSettingsV1';
const PROFILE_KEY = 'rickMensApkLifeProfileV1';
let savedSettings = {};
try { savedSettings = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') || {}; } catch (_) { savedSettings = {}; }
let qualityPreset = ['low', 'medium', 'high'].includes(savedSettings.quality) ? savedSettings.quality : (isMobile ? 'low' : 'medium');

// Sunset atmosphere: generated locally (no network dependency) and baked into PMREM.
let skyEnvironmentTarget = null;
try {
  const sky = new Sky();
  sky.scale.setScalar(450000);
  sky.material.uniforms.turbidity.value = 10;
  sky.material.uniforms.rayleigh.value = 2.1;
  sky.material.uniforms.mieCoefficient.value = 0.006;
  sky.material.uniforms.mieDirectionalG.value = 0.82;
  sky.material.uniforms.sunPosition.value.set(-0.86, 0.18, 0.46).normalize();
  sky.frustumCulled = false;
  scene.add(sky);
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  skyEnvironmentTarget = pmrem.fromScene(sky);
  scene.environment = skyEnvironmentTarget.texture;
  pmrem.dispose();
} catch (error) {
  console.warn('Sky/PMREM indisponível; mantendo o céu original.', error);
}

let composer = null;
try {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), isMobile ? 0.34 : 0.46, 0.32, 0.84);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
} catch (error) {
  composer?.dispose?.();
  composer = null;
  console.warn('Pós-processamento indisponível; usando renderização direta.', error);
}

const world = createWorld(scene, {}, { qualityPreset, seed: 84017 });

// Procedural, tileable normal map keeps Water fully offline and affordable on phones.
function makeWaterNormalTexture() {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const heightAt = (x, y) => {
    const u = (x / size) * Math.PI * 2;
    const v = (y / size) * Math.PI * 2;
    return Math.sin(3 * u + Math.sin(2 * v) * 1.4) * 0.48 +
      Math.cos(4 * v - 2 * u) * 0.34 + Math.sin(2 * (u + v)) * 0.18;
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const left = heightAt((x - 1 + size) % size, y), right = heightAt((x + 1) % size, y);
    const up = heightAt(x, (y - 1 + size) % size), down = heightAt(x, (y + 1) % size);
    const nx = -(right - left) * 2.4, ny = -(down - up) * 2.4;
    const invLength = 1 / Math.hypot(nx, ny, 1);
    const i = (y * size + x) * 4;
    data[i] = Math.round((nx * invLength * 0.5 + 0.5) * 255);
    data[i + 1] = Math.round((ny * invLength * 0.5 + 0.5) * 255);
    data[i + 2] = Math.round((invLength * 0.5 + 0.5) * 255);
    data[i + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 6);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

let water = null;
try {
  const waterGeometry = new THREE.PlaneGeometry(150, 420, 1, 1);
  water = new Water(waterGeometry, {
    textureWidth: isMobile ? 256 : 512,
    textureHeight: isMobile ? 256 : 512,
    waterNormals: makeWaterNormalTexture(),
    sunDirection: (coreSun?.position || new THREE.Vector3(-38, 58, 24)).clone().normalize(),
    sunColor: 0xffc98f,
    waterColor: 0x146778,
    distortionScale: isMobile ? 2.7 : 3.4,
    fog: true,
  });
  water.name = 'rick-sunset-water';
  water.rotation.x = -Math.PI / 2;
  water.position.set(515, -0.08, 0);
  water.renderOrder = 1;
  scene.add(water);
  scene.traverse(object => {
    if (object.isMesh && object.name === 'rick-sea-surface') object.visible = false;
  });
} catch (error) {
  water = null;
  console.warn('Water.js indisponível; mantendo o mar original.', error);
}

const player = createPlayer(scene, { vehicle: car });
const interactions = createInteractions(scene);
const audio = createAudioSystem();

// Optional packs are strictly best-effort: a missing file never holds up the game.
let assetPack = null;
const assetMixers = [];
try {
  assetPack = createAssetPackLoader(renderer, { basePath: './assets' });
} catch (error) {
  console.warn('Pacote opcional de assets indisponível; usando recursos locais.', error);
}
function textureFromResult(result) {
  if (result?.isTexture) return result;
  if (result?.texture?.isTexture) return result.texture;
  if (result?.object?.isTexture) return result.object;
  return null;
}
async function loadOptionalAssets() {
  if (!assetPack) return;
  const safeLoad = async (method, ...args) => {
    const file = method === 'loadModel' ? args[1] : args[0];
    try { return await assetPack[method](...args); }
    catch (error) { console.info(`Asset opcional ausente (${file}).`, error); return null; }
  };
  const [hdrResult, asphaltResult, sidewalkResult] = await Promise.all([
    safeLoad('loadHDR', 'sunset.hdr'),
    safeLoad('loadTexture', 'asphalt.jpg'),
    safeLoad('loadTexture', 'sidewalk.jpg'),
  ]);
  const hdr = textureFromResult(hdrResult);
  if (hdr) {
    try {
      const previousTarget = skyEnvironmentTarget;
      if (hdr.mapping === THREE.CubeUVReflectionMapping) {
        // The asset loader has already PMREM-filtered HDR files and owns this texture.
        scene.environment = hdr;
        skyEnvironmentTarget = null;
      } else {
        hdr.mapping = THREE.EquirectangularReflectionMapping;
        const pmrem = new THREE.PMREMGenerator(renderer);
        const nextEnvironment = pmrem.fromEquirectangular(hdr);
        pmrem.dispose();
        skyEnvironmentTarget = nextEnvironment;
        scene.environment = nextEnvironment.texture;
        hdr.dispose?.();
      }
      previousTarget?.dispose?.();
    } catch (error) {
      console.warn('sunset.hdr não pôde ser aplicado; mantendo o céu gerado.', error);
    }
  }
  const asphalt = textureFromResult(asphaltResult);
  const sidewalk = textureFromResult(sidewalkResult);
  for (const texture of [asphalt, sidewalk]) if (texture) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
  }
  if (asphalt || sidewalk) scene.traverse(object => {
    if (!object.isMesh) return;
    const name = `${object.name || ''} ${object.material?.name || ''}`.toLowerCase();
    const texture = /sidewalk|side-walk|pavement|calçada/.test(name) ? sidewalk
      : /asphalt|road|street|rua/.test(name) ? asphalt : null;
    if (!texture || !object.material) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      material.map = texture.clone();
      material.map.wrapS = material.map.wrapT = THREE.RepeatWrapping;
      material.map.repeat.set(8, 8);
      material.map.needsUpdate = true;
      material.needsUpdate = true;
    }
  });

}
void loadOptionalAssets();

// Car GLBs are loaded only from the local assets/models/cars directory. The
// loader callback builds the same offline detailed procedural fallback.
const fleetModelPromises = new Map();
function loadFleetVisual(spec) {
  if (!assetPack || !spec) return;
  const archetype = CAR_ARCHETYPES.find(item => item.id === spec.archetypeId);
  if (!archetype) return;
  let pending = fleetModelPromises.get(archetype.id);
  if (!pending) {
    pending = assetPack.loadModel('cars', `${archetype.id}.glb`, {
      fallback: () => buildDetailedCarMesh(spec),
    }).catch(error => {
      console.info(`Modelo local ausente (${archetype.id}.glb); mantendo modelo procedural.`, error);
      return null;
    });
    fleetModelPromises.set(archetype.id, pending);
  }
  pending.then(result => {
    if (!result?.object || activeFleetEntry?.catalogId !== spec.catalogId) return;
    const model = result.object;
    if (String(result.source).includes('fallback')) model.userData.fleetProcedural = true;
    else {
      const bounds = new THREE.Box3().setFromObject(model);
      const dimensions = bounds.getSize(new THREE.Vector3());
      const longest = Math.max(dimensions.x, dimensions.y, dimensions.z);
      if (longest > 0.001) model.scale.setScalar(archetype.bodyL / longest);
      model.updateMatrixWorld(true);
      const fitted = new THREE.Box3().setFromObject(model);
      const center = fitted.getCenter(new THREE.Vector3());
      model.position.x -= center.x;
      model.position.y -= fitted.min.y;
      model.position.z -= center.z;
    }
    car.setDetailedModel(model);
    car.setColor(vehicleColor.value || spec.color);
    if (result.mixer) assetMixers.push(result.mixer);
  });
}
loadFleetVisual(activeFleetEntry);

const colliders = world.getColliders();
const points = world.getPointsOfInterest();
const collisionRadius = 1.18;

function isBlocked(x, z) {
  for (const box of colliders) {
    if (box.type !== 'building' && box.type !== 'solid') continue;
    const nearestX = THREE.MathUtils.clamp(x, box.minX, box.maxX);
    const nearestZ = THREE.MathUtils.clamp(z, box.minZ, box.maxZ);
    const dx = x - nearestX, dz = z - nearestZ;
    if (dx * dx + dz * dz < collisionRadius * collisionRadius) return true;
  }
  return false;
}

const keys = new Set();
const touch = { steer: 0, moveZ: 0, throttle: false, brake: false, turbo: false, jump: false };
const joystick = document.querySelector('#joystick');
const knob = document.querySelector('#knob');
const slider = document.querySelector('#sensitivity');
const sensitivityValue = document.querySelector('#sensitivityValue');
const speedDisplay = document.querySelector('#speed');
const locationDisplay = document.querySelector('#location');
const actionButton = document.querySelector('#action');
const notice = document.querySelector('#notice');
const cityStatus = document.querySelector('#city-status');
const garagePanel = document.querySelector('#garage-panel');
const vehicleSelect = document.querySelector('#vehicle-select');
const vehicleSearch = document.querySelector('#vehicle-search');
const vehicleColor = document.querySelector('#vehicle-color');
const garageStatus = document.querySelector('#garage-status');
const qualitySelect = document.querySelector('#quality-select');
const introScreen = document.querySelector('#intro');
const introCard = document.querySelector('.intro-card');
const creatorCard = document.querySelector('#life-creator');
const enterGameButton = document.querySelector('#enter-game');
const continueGameButton = document.querySelector('#continue-game');
const lifeForm = document.querySelector('#life-form');
const profileNameInput = document.querySelector('#profile-name');
const profileAgeInput = document.querySelector('#profile-age');
const profileJobInput = document.querySelector('#profile-job');
const profileGoalInput = document.querySelector('#profile-goal');
const lifeToggleButton = document.querySelector('#life-toggle');
const lifePanel = document.querySelector('#life-panel');
const lifeStats = document.querySelector('#life-stats');
const lifeObjective = document.querySelector('#life-objective');
let joystickPointer = null;
let noticeTimer = 0;
let actionKind = null;
let nearbyGarage = null;
let lifeMode = null;
let lifeState = null;
let lifeObjectiveState = null;
let minimap = null;

function showNotice(message, duration = 2400) {
  notice.textContent = message;
  notice.classList.add('visible');
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => notice.classList.remove('visible'), duration);
}
let lifeProfile = null;
try { lifeProfile = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null'); } catch (_) { lifeProfile = null; }
function openLifeCreator() {
  if (lifeProfile) {
    profileNameInput.value = lifeProfile.name || '';
    profileAgeInput.value = lifeProfile.age || '';
    profileJobInput.value = lifeProfile.job || '';
    profileGoalInput.value = lifeProfile.goal || 'Construir uma carreira';
  }
  introCard.hidden = true;
  creatorCard.hidden = false;
  profileNameInput.focus({ preventScroll: true });
}
function enterWorld(profile) {
  lifeProfile = profile;
  try { localStorage.setItem(PROFILE_KEY, JSON.stringify(profile)); } catch (error) { console.warn('Perfil não pôde ser salvo localmente.', error); }
  introScreen.hidden = true;
  showNotice(`Boa jornada, ${profile.name}! Sua vida foi salva neste aparelho.`, 4000);
}
enterGameButton.addEventListener('click', openLifeCreator);
document.querySelector('#back-intro').addEventListener('click', () => { creatorCard.hidden = true; introCard.hidden = false; });
lifeForm.addEventListener('submit', event => {
  event.preventDefault();
  const profile = {
    name: profileNameInput.value.trim().slice(0, 24),
    age: Math.max(13, Math.min(99, Number(profileAgeInput.value))),
    job: profileJobInput.value,
    goal: profileGoalInput.value,
    createdAt: lifeProfile?.createdAt || new Date().toISOString(),
  };
  if (!profile.name || !Number.isFinite(profile.age) || !profile.job) return;
  enterWorld(profile);
});
if (lifeProfile?.name) {
  continueGameButton.hidden = false;
  continueGameButton.textContent = `CONTINUAR · ${lifeProfile.name.toLocaleUpperCase('pt-BR')}`;
}
continueGameButton.addEventListener('click', () => enterWorld(lifeProfile));
function updateLifePanel() {
  const active = !!lifeMode && !!lifeState;
  lifeToggleButton.textContent = `MODO VIDA: ${active ? 'ATIVO' : 'DESLIGADO'}`;
  lifeToggleButton.setAttribute('aria-pressed', String(active));
  lifePanel.hidden = !active || !!nearbyGarage;
  if (!active) return;
  lifeStats.textContent = `$${lifeState.cash.toLocaleString('pt-BR')} · Nível ${lifeState.level} · Reputação ${lifeState.reputation}`;
  lifeObjective.textContent = lifeObjectiveState ? `${lifeObjectiveState.title}: ${lifeObjectiveState.description}` : 'Sem objetivo ativo.';
}
function startLifeMode() {
  lifeState = null;
  lifeObjectiveState = null;
  lifeMode = createLifeMode({
    scene, world, player: player.root,
    onStateChange: payload => {
      lifeState = payload?.state || null;
      lifeObjectiveState = payload?.objective || null;
      updateLifePanel();
    },
  });
  updateLifePanel();
}
function applyQuality(level, announce = false) {
  if (!['low', 'medium', 'high'].includes(level)) return;
  qualityPreset = level;
  core.setQuality(level);
  if (isMobile) renderer.shadowMap.enabled = false;
  qualitySelect.value = level;
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...savedSettings, quality: level })); } catch (error) { console.warn('Preferência gráfica não pôde ser salva.', error); }
  resizeRenderPipeline();
  if (announce) showNotice(`Qualidade gráfica: ${level === 'low' ? 'baixa' : level === 'medium' ? 'normal' : 'super'}.`);
}
function moveStick(event) {
  const rect = joystick.getBoundingClientRect();
  const radius = Math.max(1, rect.width * 0.32);
  let x = event.clientX - (rect.left + rect.width / 2);
  let y = event.clientY - (rect.top + rect.height / 2);
  const distance = Math.hypot(x, y);
  if (distance > radius) { x *= radius / distance; y *= radius / distance; }
  knob.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
  touch.steer = THREE.MathUtils.clamp(x / radius, -1, 1);
  touch.moveZ = THREE.MathUtils.clamp(-y / radius, -1, 1);
}
joystick.addEventListener('pointerdown', event => {
  if (joystickPointer !== null) return;
  event.preventDefault(); joystickPointer = event.pointerId;
  joystick.setPointerCapture(event.pointerId); moveStick(event);
});
joystick.addEventListener('pointermove', event => { if (event.pointerId === joystickPointer) moveStick(event); });
function releaseStick(event) {
  if (event.pointerId !== joystickPointer) return;
  joystickPointer = null; touch.steer = 0; touch.moveZ = 0;
  knob.style.transform = 'translate(-50%, -50%)';
}
joystick.addEventListener('pointerup', releaseStick);
joystick.addEventListener('pointercancel', releaseStick);
joystick.addEventListener('lostpointercapture', releaseStick);
for (const button of document.querySelectorAll('[data-key]')) {
  let pointer = null;
  const name = button.dataset.key;
  button.addEventListener('pointerdown', event => {
    if (pointer !== null) return;
    event.preventDefault(); pointer = event.pointerId;
    button.setPointerCapture(pointer); touch[name] = true; button.classList.add('active');
  });
  const release = event => {
    if (pointer !== event.pointerId) return;
    pointer = null; touch[name] = false; button.classList.remove('active');
  };
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('lostpointercapture', release);
}

const cameraButton = document.querySelector('#camera');
const soundButton = document.querySelector('#sound');
soundButton.addEventListener('click', () => {
  const nextEnabled = !audio.enabled;
  if (!audio.setEnabled(nextEnabled)) {
    soundButton.textContent = 'SOM: INDISP.';
    soundButton.setAttribute('aria-label', 'Áudio indisponível neste navegador');
    showNotice('Áudio não está disponível neste navegador.');
    return;
  }
  soundButton.textContent = `SOM: ${audio.enabled ? 'LIGADO' : 'DESLIGADO'}`;
  soundButton.setAttribute('aria-pressed', String(audio.enabled));
});
function changeCamera() { cameraButton.textContent = `CÂMERA: ${core.nextCamera().toUpperCase()}`; }
cameraButton.addEventListener('click', changeCamera);
document.querySelector('#fullscreen').addEventListener('click', async () => {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    else await document.exitFullscreen();
  } catch (_) { showNotice('Tela cheia não está disponível neste navegador.'); }
});
slider.addEventListener('input', () => { sensitivityValue.textContent = `${Number(slider.value).toFixed(1)}×`; });
qualitySelect.addEventListener('change', () => applyQuality(qualitySelect.value, true));
applyQuality(qualityPreset);
lifeToggleButton.addEventListener('click', () => {
  if (lifeMode) {
    lifeMode.dispose(); lifeMode = null; lifeState = null; lifeObjectiveState = null;
    updateLifePanel(); showNotice('Modo Vida pausado. Seu progresso continua salvo.');
  } else {
    try { startLifeMode(); showNotice('Modo Vida ativado. Encontre o Entregador para começar.'); }
    catch (error) { lifeMode = null; updateLifePanel(); console.error('Não foi possível iniciar o Modo Vida.', error); showNotice('Modo Vida indisponível neste momento.'); }
  }
});
try { startLifeMode(); } catch (error) { console.error('Não foi possível iniciar o Modo Vida.', error); }
try { minimap = createMinimap({ world, scene, player, vehicle: car, interactions }); }
catch (error) { console.warn('Minimapa indisponível neste navegador.', error); }

const catalog = fleetCatalog;
function refreshVehicleOptions() {
  const query = vehicleSearch.value.trim().toLocaleLowerCase('pt-BR');
  const selectedId = activeFleetEntry?.catalogId;
  const matches = catalog.filter(item => !query || `${item.catalogId} ${item.name} ${item.inspiration} ${item.tier}`.toLocaleLowerCase('pt-BR').includes(query));
  vehicleSelect.replaceChildren();
  for (const item of matches) {
    const option = document.createElement('option');
    option.value = item.catalogId;
    option.textContent = `${item.catalogId} · ${item.name} · ${item.tier}`;
    vehicleSelect.append(option);
  }
  if (matches.some(item => item.catalogId === selectedId)) vehicleSelect.value = selectedId;
  else if (matches.length) vehicleSelect.value = matches[0].catalogId;
  vehicleSelect.disabled = matches.length === 0;
  if (!matches.length) garageStatus.textContent = 'Nenhum carro corresponde à busca.';
}
function applyFleetEntry(entry) {
  if (!entry) return;
  activeFleetEntry = entry;
  car.setFleetVisual(entry);
  vehicleColor.value = entry.color;
  car.setColor(entry.color);
  garageStatus.textContent = `Aplicado: ${entry.catalogId} · ${entry.name}`;
  loadFleetVisual(entry);
}
refreshVehicleOptions();
vehicleSelect.value = activeFleetEntry.catalogId;
vehicleColor.value = activeFleetEntry.color;
vehicleSearch.addEventListener('input', refreshVehicleOptions);
vehicleSelect.addEventListener('change', () => {
  const selected = catalog.find(item => item.catalogId === vehicleSelect.value);
  if (!selected) {
    garageStatus.textContent = 'Não foi possível aplicar esta configuração.';
    return;
  }
  applyFleetEntry(selected);
});
vehicleColor.addEventListener('input', () => {
  car.setColor(vehicleColor.value);
  garageStatus.textContent = 'Cor aplicada ao veículo.';
});

function activePosition() {
  const state = player.getState();
  return state.inVehicle ? car.root.position : player.root.position;
}
function nearestPoint(type, position, maxDistance = Infinity) {
  let best = null, distance = maxDistance;
  for (const poi of points) {
    if (type && poi.type !== type) continue;
    const d = Math.hypot(position.x - poi.x, position.z - poi.z);
    if (d <= distance) { best = poi; distance = d; }
  }
  return best ? { poi: best, distance } : null;
}
function currentAction() {
  const state = player.getState();
  if (state.inVehicle) return { kind: 'exit-car', label: 'SAIR DO CARRO' };
  const activeInterior = world.getActiveInterior();
  if (activeInterior) return { kind: 'exit-interior', label: 'SAIR DO INTERIOR' };
  const position = player.root.position;
  if (lifeMode) {
    const npc = lifeMode.getNPCs().map(item => ({ item, distance: Math.hypot(position.x - item.x, position.z - item.z) }))
      .filter(entry => entry.distance <= entry.item.interactionRadius).sort((a, b) => a.distance - b.distance)[0];
    if (npc) return { kind: 'life-npc', label: `FALAR: ${npc.item.name}` };
  }
  const cityAction = interactions.getPrompt(position, false, false);
  if (cityAction) return cityAction;
  const portal = nearestPoint('portal', position, 7);
  if (portal) return { kind: 'enter-interior', label: 'ENTRAR: ' + portal.poi.label, poi: portal.poi };
  const dx = car.root.position.x - position.x, dz = car.root.position.z - position.z;
  if (Math.hypot(dx, dz) <= 4.2) return { kind: 'enter-car', label: 'ENTRAR NO CARRO' };
  return null;
}
function triggerAction() {
  const action = currentAction();
  if (!action) { showNotice('Chegue mais perto do carro ou de um portal.'); return false; }
  if (action.kind === 'life-npc') {
    const result = lifeMode?.interact(player.root.position);
    showNotice(result?.message || 'Não foi possível interagir agora.');
    if (result?.ok) audio.playInteraction();
    return !!result?.ok;
  }
  if (action.kind === 'mission-start' || action.kind === 'mission-finish' || action.kind === 'incident') {
    const result = interactions.interact(action.kind, activePosition());
    showNotice(result.message);
    if (result.ok) audio.playInteraction();
    return result.ok;
  }
  if (action.kind === 'exit-car') {
    if (Math.abs(car.speed) > 2.2) { showNotice('Pare o carro para sair com segurança.'); return false; }
    const ok = player.exitVehicle(car, world);
    showNotice(ok ? 'Você saiu do carro. Use o joystick para caminhar.' : 'Não há espaço seguro para sair aqui.');
    if (ok) audio.playInteraction();
    return ok;
  }
  if (action.kind === 'enter-car') {
    const ok = player.enterVehicle(car);
    showNotice(ok ? 'Você entrou no carro.' : 'O carro precisa estar parado e mais perto.');
    if (ok) audio.playInteraction();
    return ok;
  }
  if (action.kind === 'enter-interior') {
    const destination = world.enterInterior(action.poi.interiorType, player.root.position);
    if (!destination) { showNotice('Chegue mais perto da entrada e tente novamente.'); return false; }
    player.root.position.set(destination.x, destination.y, destination.z);
    showNotice(`Você entrou: ${action.poi.label.replace('Entrar no ', '')}.`);
    audio.playInteraction();
    return true;
  }
  const destination = world.exitInterior(player.root.position);
  if (!destination) { showNotice('Não foi possível sair do interior agora.'); return false; }
  player.root.position.set(destination.x, destination.y, destination.z);
  showNotice('Você voltou para a rua.');
  audio.playInteraction();
  return true;
}
actionButton.addEventListener('click', triggerAction);

const gameKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'KeyC', 'KeyE', 'Space']);
window.addEventListener('keydown', event => {
  if (!introScreen.hidden || !gameKeys.has(event.code)) return;
  event.preventDefault();
  if (event.code === 'KeyC' && !event.repeat) changeCamera();
  if (event.code === 'KeyE' && !event.repeat) triggerAction();
  keys.add(event.code);
});
window.addEventListener('keyup', event => keys.delete(event.code));
window.addEventListener('blur', () => {
  keys.clear();
  for (const name of Object.keys(touch)) touch[name] = name === 'steer' || name === 'moveZ' ? 0 : false;
  joystickPointer = null; knob.style.transform = 'translate(-50%, -50%)';
  document.querySelectorAll('.active').forEach(button => button.classList.remove('active'));
});
function resizeRenderPipeline() {
  core.resize();
  const width = Math.max(1, canvas.clientWidth || window.innerWidth || 1);
  const height = Math.max(1, canvas.clientHeight || window.innerHeight || 1);
  const pixelRatio = Math.min(window.devicePixelRatio || 1, isMobile ? 1.15 : 1.5, qualityPreset === 'low' ? 1 : qualityPreset === 'medium' ? 1.25 : 1.5);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(width, height, false);
  if (composer) {
    composer.setPixelRatio(pixelRatio);
    composer.setSize(width, height);
  }
}
resizeRenderPipeline();
window.addEventListener('resize', resizeRenderPipeline);

function updateHud() {
  const state = player.getState();
  const position = activePosition();
  const action = currentAction();
  actionKind = action?.kind || null;
  actionButton.hidden = !action;
  if (action) actionButton.textContent = action.label;
  const garage = !state.inVehicle && !world.getActiveInterior() ? nearestPoint('garage', player.root.position) : null;
  nearbyGarage = garage && garage.distance <= garage.poi.radius ? garage.poi : null;
  garagePanel.hidden = !nearbyGarage;
  updateLifePanel();
  if (nearbyGarage && !garageStatus.textContent) garageStatus.textContent = 'Escolha uma das 360 configurações.';
  if (world.getActiveInterior()) locationDisplay.textContent = `INTERIOR: ${world.getActiveInterior() === 'bank' ? 'BANCO CENTRAL' : 'CASA SEGURA'}`;
  else {
    const nearest = nearestPoint(null, position);
    locationDisplay.textContent = nearest && nearest.distance <= nearest.poi.radius ? `PONTO: ${nearest.poi.label}` : (state.inVehicle ? 'DIRIGINDO' : 'A PÉ · CIDADE ABERTA');
  }
  const city = interactions.getState();
  cityStatus.textContent = `${lifeProfile?.name ? `${lifeProfile.name} · ` : ''}${city.missionText} · Procurado: ${'★'.repeat(city.wanted)}${'☆'.repeat(3 - city.wanted)}`;
  document.body.classList.toggle('on-foot', !state.inVehicle);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(Math.max((now - last) / 1000, 0), 0.05);
  last = now;
  const keyboardSteer = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'));
  const keyboardForward = Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown'));
  const input = {
    steer: THREE.MathUtils.clamp(keyboardSteer + touch.steer, -1, 1),
    throttle: Number(touch.throttle || keys.has('KeyW') || keys.has('ArrowUp')),
    brake: Number(touch.brake || keys.has('KeyS') || keys.has('ArrowDown')),
    turbo: touch.turbo || keys.has('ShiftLeft') || keys.has('ShiftRight'),
    sensitivity: Number(slider.value),
  };
  const state = player.getState();
  if (state.inVehicle) {
    // Delegated to the existing vehicle update through player.update.
    player.update(dt, input, world);
  } else {
    const moveX = THREE.MathUtils.clamp(keyboardSteer + touch.steer, -1, 1);
    const moveZ = THREE.MathUtils.clamp(keyboardForward + touch.moveZ + Number(touch.throttle), -1, 1);
    player.update(dt, {
      moveX, moveZ,
      sprint: touch.throttle || keys.has('ShiftLeft') || keys.has('ShiftRight'),
      jump: touch.jump || keys.has('Space'),
    }, world);
  }
  if (car.detailedVisual) updateDetailedCarVisuals(car.detailedVisual, car.speed, car.wheelSteerAngle, dt);
  const followRoot = player.getState().inVehicle ? car.root : player.root;
  world.update(dt, followRoot.position, qualityPreset);
  interactions.update(dt, followRoot.position, player.getState().inVehicle, !!world.getActiveInterior());
  lifeMode?.update(dt, followRoot.position);
  const audioPlayerState = player.getState();
  audio.update(dt, {
    inVehicle: audioPlayerState.inVehicle,
    vehicleSpeed: car.speed,
    throttle: input.throttle,
    walkX: audioPlayerState.velocity.x,
    walkZ: audioPlayerState.velocity.z,
    running: touch.throttle || keys.has('ShiftLeft') || keys.has('ShiftRight'),
    swimming: audioPlayerState.swimming,
    wanted: interactions.getState().wanted,
  });
  core.updateCamera(followRoot, dt, player.getState().inVehicle && input.turbo && input.throttle > 0);
  for (const mixer of assetMixers) mixer.update(dt);
  if (water?.material?.uniforms?.time) water.material.uniforms.time.value += dt;
  const lifeTarget = lifeMode?.getObjective()?.target;
  minimap?.update({
    position: followRoot.position,
    rotationY: followRoot.rotation.y,
    objective: lifeTarget ? { x: lifeTarget.x, z: lifeTarget.z, label: lifeTarget.name } : null,
    inInterior: !!world.getActiveInterior(),
  });
  speedDisplay.textContent = String(Math.round(Math.abs(car.speed) * 3.6));
  updateHud();
  if (composer) {
    try { composer.render(dt); }
    catch (error) {
      console.warn('Compositor falhou; renderização direta ativada.', error);
      composer.dispose?.();
      composer = null;
      renderer.render(scene, camera);
    }
  } else renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// Small public hooks for later modular integrations and deterministic browser tests.
window.rickMensGame = Object.freeze({
  player, car, world, core,
  lifeMode: () => lifeMode, minimap: () => minimap,
  getVehicleCatalog,
  getFleetCatalog: () => fleetCatalog,
  interact: triggerAction,
  getState: () => ({ player: player.getState(), activeInterior: world.getActiveInterior(), garageVisible: !garagePanel.hidden, selectedFleetCar: activeFleetEntry?.catalogId, city: interactions.getState() }),
});
window.addEventListener('pagehide', () => {
  lifeMode?.dispose();
  minimap?.dispose();
  assetPack?.dispose();
  skyEnvironmentTarget?.dispose?.();
  water?.geometry?.dispose?.();
  water?.material?.dispose?.();
}, { once: true });
requestAnimationFrame(frame);
