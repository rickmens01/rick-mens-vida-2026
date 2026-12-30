import * as THREE from 'three';

const CAMERA_MODES = [
  {
    name: 'perto',
    position: new THREE.Vector3(0, 2.65, -5.9),
    target: new THREE.Vector3(0, 1.05, 8.0),
    fov: 68,
  },
  {
    name: 'longe',
    position: new THREE.Vector3(0, 5.1, -11.2),
    target: new THREE.Vector3(0, 1.2, 9.5),
    fov: 64,
  },
  {
    name: 'capô',
    // Above and just ahead of the vehicle origin: an over-dash / driver's view.
    position: new THREE.Vector3(0, 1.42, 0.72),
    target: new THREE.Vector3(0, 1.28, 28),
    fov: 72,
  },
];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// Render cost is intentionally bounded, especially on phones. The mobile
// pixel budget below is a ceiling, not a promise that every device will be hitch-free.
const QUALITY_PRESETS = {
  low:    { pixelRatio: 0.85, mobilePixelRatio: 0.75, exposure: 0.9,  shadowSize: 512, shadowReach: 24, shadowFar: 85,  shadowRadius: 1.5 },
  normal: { pixelRatio: 1.25, mobilePixelRatio: 1.0,  exposure: 0.96, shadowSize: 768, shadowReach: 34, shadowFar: 125, shadowRadius: 2.5 },
  super:  { pixelRatio: 1.5,  mobilePixelRatio: 1.15, exposure: 1.0,  shadowSize: 1024, shadowReach: 44, shadowFar: 160, shadowRadius: 3.5 },
};

// Accept previous names so existing callers keep working while the UI can use
// the requested low / normal / super labels.
const QUALITY_ALIASES = { medium: 'normal', high: 'super' };

function createSunsetSky() {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 512;
  const context = canvas.getContext('2d');
  const gradient = context.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, '#344b75');
  gradient.addColorStop(0.38, '#65718d');
  gradient.addColorStop(0.72, '#bf8069');
  gradient.addColorStop(1, '#f0ba8b');
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);

  const haze = context.createLinearGradient(0, canvas.height * 0.62, 0, canvas.height);
  haze.addColorStop(0, 'rgba(232, 158, 119, 0)');
  haze.addColorStop(1, 'rgba(232, 158, 119, 0.24)');
  context.fillStyle = haze;
  context.fillRect(0, canvas.height * 0.62, canvas.width, canvas.height * 0.38);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Creates the shared scene, renderer and driving camera.
 * Vehicle convention: local +Z is forward; negative Y rotation turns right.
 */
export function createCore(canvas) {
  if (!canvas) throw new TypeError('createCore(canvas) requires a canvas element.');

  const mobile = !!(window.matchMedia?.('(pointer: coarse), (max-width: 700px)').matches);
  const scene = new THREE.Scene();
  scene.background = createSunsetSky();
  scene.fog = new THREE.FogExp2(0xc2947e, 0.0055);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    // MSAA costs fill-rate on phones; the low quality profile uses a smaller buffer.
    antialias: !mobile,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.94;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const camera = new THREE.PerspectiveCamera(CAMERA_MODES[0].fov, 1, 0.1, 320);
  camera.position.set(0, CAMERA_MODES[0].position.y, -8);
  camera.lookAt(0, 1, 5);

  // Soft static fill only. The world owns the animated sunset key light; keeping
  // this light weak avoids a second full shadow-map pass in the game scene.
  const hemisphere = new THREE.HemisphereLight(0xbcc9e2, 0x665348, 0.28);
  scene.add(hemisphere);

  const sun = new THREE.DirectionalLight(0xffc69b, 0.18);
  sun.position.set(-38, 58, 24);
  sun.castShadow = false;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -34;
  sun.shadow.camera.right = 34;
  sun.shadow.camera.top = 34;
  sun.shadow.camera.bottom = -34;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 125;
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.035;
  sun.shadow.radius = 2.5;
  scene.add(sun);
  scene.add(sun.target);

  const smoothedPosition = new THREE.Vector3();
  const smoothedTarget = new THREE.Vector3();
  const desiredPosition = new THREE.Vector3();
  const desiredTarget = new THREE.Vector3();
  const turboFov = { value: camera.fov };
  const modeState = { index: 0, initialized: false };
  let quality = 'normal';

  /** Change rendering cost and shadow coverage at runtime: low / normal / super. */
  function setQuality(level) {
    const normalizedLevel = QUALITY_ALIASES[level] || level;
    const preset = QUALITY_PRESETS[normalizedLevel];
    if (!preset) throw new RangeError(`Unknown quality "${level}". Use low, normal, or super.`);
    quality = normalizedLevel;
    renderer.toneMappingExposure = preset.exposure;
    renderer.shadowMap.enabled = normalizedLevel !== 'low';
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    sun.shadow.mapSize.set(preset.shadowSize, preset.shadowSize);
    sun.shadow.camera.left = -preset.shadowReach;
    sun.shadow.camera.right = preset.shadowReach;
    sun.shadow.camera.top = preset.shadowReach;
    sun.shadow.camera.bottom = -preset.shadowReach;
    sun.shadow.camera.far = preset.shadowFar;
    sun.shadow.radius = preset.shadowRadius;
    sun.shadow.camera.updateProjectionMatrix();
    resize();
    return quality;
  }

  function toWorld(root, localVector, destination) {
    destination.copy(localVector);
    return root.localToWorld(destination);
  }

  function updateCamera(root, dt = 1 / 60, turbo = false) {
    if (!root || typeof root.localToWorld !== 'function') return;
    if (typeof root.updateWorldMatrix === 'function') root.updateWorldMatrix(true, false);
    else if (typeof root.updateMatrixWorld === 'function') root.updateMatrixWorld(true);

    const mode = CAMERA_MODES[modeState.index];
    toWorld(root, mode.position, desiredPosition);
    toWorld(root, mode.target, desiredTarget);

    const frameSeconds = Number.isFinite(dt) ? clamp(dt, 0, 0.05) : 1 / 60;
    // Exponential damping is stable across different mobile frame rates.
    const follow = 1 - Math.exp(-frameSeconds * 6.2);
    if (!modeState.initialized) {
      smoothedPosition.copy(desiredPosition);
      smoothedTarget.copy(desiredTarget);
      modeState.initialized = true;
    } else {
      smoothedPosition.lerp(desiredPosition, follow);
      smoothedTarget.lerp(desiredTarget, follow);
    }

    const baseFov = mode.fov;
    const targetFov = baseFov + (turbo ? 10 : 0);
    const fovBlend = 1 - Math.exp(-frameSeconds * 4.5);
    turboFov.value += (targetFov - turboFov.value) * fovBlend;
    const fovChanged = Math.abs(camera.fov - turboFov.value) > 0.01;
    if (fovChanged) camera.fov = turboFov.value;
    camera.position.copy(smoothedPosition);
    camera.lookAt(smoothedTarget);
    if (fovChanged) camera.updateProjectionMatrix();
  }

  function nextCamera() {
    modeState.index = (modeState.index + 1) % CAMERA_MODES.length;
    // Keep motion smooth while still allowing the existing position to blend to the new view.
    return CAMERA_MODES[modeState.index].name;
  }

  function resize() {
    const width = Math.max(1, canvas.clientWidth || window.innerWidth || 1);
    const height = Math.max(1, canvas.clientHeight || window.innerHeight || 1);
    const preset = QUALITY_PRESETS[quality];
    const qualityCap = mobile ? preset.mobilePixelRatio : preset.pixelRatio;
    const requestedRatio = Math.min(window.devicePixelRatio || 1, qualityCap, 1.5);
    // Bound framebuffer pixels so high-DPI phones and unusually large canvases
    // do not multiply fill-rate and memory costs without limit.
    const maxFramebufferPixels = mobile ? 1_500_000 : 4_000_000;
    const canvasPixels = width * height * requestedRatio * requestedRatio;
    const pixelRatio = canvasPixels > maxFramebufferPixels
      ? requestedRatio * Math.sqrt(maxFramebufferPixels / canvasPixels)
      : requestedRatio;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    return { width, height, pixelRatio };
  }

  setQuality('medium');
  return { scene, renderer, camera, updateCamera, nextCamera, resize, setQuality, getQuality: () => quality };
}
