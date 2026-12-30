import * as THREE from 'three';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from '../vendor/addons/loaders/DRACOLoader.js';
import { RGBELoader } from '../vendor/addons/loaders/RGBELoader.js';

const MODEL_KINDS = new Set(['cars', 'buildings', 'characters']);
const MODULE_URL = import.meta.url;
const MODEL_ROOT = new URL('../assets/models/', MODULE_URL);
const TEXTURE_ROOT = new URL('../assets/textures/', MODULE_URL);
const DRACO_ROOT = new URL('../vendor/addons/libs/draco/gltf/', MODULE_URL);

function safeAssetURL(root, file) {
  if (typeof file !== 'string' || !file.trim()) return null;
  const input = file.trim();
  if (input.startsWith('/') || input.startsWith('\\') || /^[a-z][a-z\d+.-]*:/i.test(input)) return null;
  const segments = input.split('/');
  for (const segment of segments) {
    if (!segment) return null;
    let decoded;
    try { decoded = decodeURIComponent(segment); } catch { return null; }
    if (decoded === '.' || decoded === '..' || decoded.includes('/') || decoded.includes('\\') || decoded.includes('\0')) return null;
  }
  try {
    const url = new URL(input, root);
    if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname) || url.search || url.hash) return null;
    return url;
  } catch {
    return null;
  }
}

function colorFor(kind, file) {
  let hash = 2166136261;
  for (const char of `${kind}/${file || ''}`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  const hue = ((hash >>> 0) % 360) / 360;
  return new THREE.Color().setHSL(hue, kind === 'characters' ? 0.48 : 0.66, kind === 'buildings' ? 0.48 : 0.42);
}

function material(color, roughness = 0.72, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function addMesh(parent, geometry, mat, name, position, scale = null) {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.name = name;
  if (position) mesh.position.set(position[0], position[1], position[2]);
  if (scale) mesh.scale.set(scale[0], scale[1], scale[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function makeCar(color) {
  const root = new THREE.Group();
  root.name = 'Procedural car fallback';
  const paint = material(color, 0.3, 0.28);
  const trim = material(0x202a32, 0.52, 0.18);
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x8cc6db, roughness: 0.16, metalness: 0.08, transparent: true, opacity: 0.7 });
  const rubber = material(0x101317, 0.92, 0);
  const alloy = material(0xb7c4cb, 0.28, 0.82);
  const lamp = new THREE.MeshStandardMaterial({ color: 0xfff0be, emissive: 0xffbd61, emissiveIntensity: 0.55, roughness: 0.24 });
  const tail = new THREE.MeshStandardMaterial({ color: 0xa91f20, emissive: 0x5d090b, emissiveIntensity: 0.45 });
  addMesh(root, new THREE.BoxGeometry(1.76, 0.38, 4.05), trim, 'underframe', [0, 0.55, 0]);
  addMesh(root, new THREE.BoxGeometry(1.92, 0.48, 4.2), paint, 'sculpted body', [0, 0.83, 0]);
  addMesh(root, new THREE.BoxGeometry(1.78, 0.18, 1.08), paint, 'bonnet', [0, 1.1, 1.43]);
  addMesh(root, new THREE.BoxGeometry(1.62, 0.2, 0.82), paint, 'rear deck', [0, 1.08, -1.52]);
  addMesh(root, new THREE.BoxGeometry(1.48, 0.68, 1.88), trim, 'cabin frame', [0, 1.39, -0.14]);
  addMesh(root, new THREE.BoxGeometry(1.35, 0.56, 1.69), glass, 'window glazing', [0, 1.42, -0.1]);
  addMesh(root, new THREE.BoxGeometry(1.55, 0.09, 1.94), paint, 'cabin roof', [0, 1.77, -0.14]);
  // Opaque pillars and belt strip make the glass and cabin read clearly from any angle.
  for (const x of [-0.72, 0.72]) for (const z of [-0.93, 0.68]) addMesh(root, new THREE.BoxGeometry(0.11, 0.7, 0.12), paint, 'window pillar', [x, 1.39, z]);
  addMesh(root, new THREE.BoxGeometry(1.96, 0.13, 0.16), trim, 'front bumper', [0, 0.61, 2.1]);
  addMesh(root, new THREE.BoxGeometry(1.96, 0.13, 0.16), trim, 'rear bumper', [0, 0.61, -2.1]);
  addMesh(root, new THREE.BoxGeometry(0.55, 0.16, 0.06), trim, 'front grille', [0, 0.84, 2.13]);
  for (const x of [-0.68, 0.68]) {
    addMesh(root, new THREE.BoxGeometry(0.35, 0.16, 0.07), lamp, 'headlamp', [x, 0.95, 2.13]);
    addMesh(root, new THREE.BoxGeometry(0.32, 0.14, 0.07), tail, 'tail lamp', [x, 0.95, -2.13]);
    addMesh(root, new THREE.BoxGeometry(0.12, 0.15, 0.24), paint, 'side mirror', [x * 1.18, 1.43, 0.77]);
    for (const z of [-1.34, 1.34]) {
      const wheel = addMesh(root, new THREE.CylinderGeometry(0.39, 0.39, 0.24, 20), rubber, 'tire', [x * 1.02, 0.54, z]);
      wheel.rotation.z = Math.PI / 2;
      const rim = addMesh(root, new THREE.CylinderGeometry(0.22, 0.22, 0.255, 16), alloy, 'alloy wheel', [x * 1.02, 0.54, z]);
      rim.rotation.z = Math.PI / 2;
      const hub = addMesh(root, new THREE.CylinderGeometry(0.085, 0.085, 0.27, 12), trim, 'wheel hub', [x * 1.02, 0.54, z]);
      hub.rotation.z = Math.PI / 2;
    }
    addMesh(root, new THREE.BoxGeometry(0.035, 0.23, 1.25), trim, 'door seam', [x * 1.01, 0.92, -0.1]);
    addMesh(root, new THREE.BoxGeometry(0.06, 0.045, 0.18), alloy, 'door handle', [x * 1.03, 1.04, -0.46]);
  }
  root.userData.forwardAxis = '+Z';
  return root;
}

function makeBuilding(color) {
  const root = new THREE.Group();
  root.name = 'Procedural building fallback';
  const facade = material(color, 0.86, 0.02);
  const dark = material(0x28343c, 0.72, 0.14);
  const glass = new THREE.MeshStandardMaterial({ color: 0x8bb9c5, roughness: 0.22, metalness: 0.18, emissive: 0x1b333b, emissiveIntensity: 0.12 });
  const lit = new THREE.MeshStandardMaterial({ color: 0xf4cb86, emissive: 0x9a5921, emissiveIntensity: 0.3, roughness: 0.3 });
  const width = 7.2, height = 8.4, depth = 6.4;
  addMesh(root, new THREE.BoxGeometry(width + 0.5, 0.35, depth + 0.5), dark, 'foundation plinth', [0, 0.18, 0]);
  addMesh(root, new THREE.BoxGeometry(width, height, depth), facade, 'main facade', [0, height / 2 + 0.35, 0]);
  addMesh(root, new THREE.BoxGeometry(width + 0.32, 0.35, depth + 0.32), dark, 'roof cornice', [0, height + 0.53, 0]);
  addMesh(root, new THREE.BoxGeometry(width - 0.6, 0.16, depth - 0.6), facade, 'flat rooftop', [0, height + 0.78, 0]);
  const floors = 3, columns = 4, left = -2.45, spacingX = 1.63, floorY = [2.05, 4.45, 6.85];
  for (let row = 0; row < floors; row++) {
    for (let col = 0; col < columns; col++) {
      const x = left + col * spacingX;
      const y = floorY[row];
      const windowMat = ((row * columns + col) % 4 === 1) ? lit : glass;
      addMesh(root, new THREE.BoxGeometry(0.92, 1.26, 0.09), dark, 'window surround', [x, y, depth / 2 + 0.035]);
      addMesh(root, new THREE.BoxGeometry(0.72, 1.04, 0.11), windowMat, 'window glass', [x, y, depth / 2 + 0.08]);
      addMesh(root, new THREE.BoxGeometry(0.76, 0.055, 0.12), dark, 'window sill', [x, y - 0.67, depth / 2 + 0.1]);
      addMesh(root, new THREE.BoxGeometry(0.045, 1.04, 0.13), dark, 'window mullion', [x, y, depth / 2 + 0.145]);
    }
  }
  addMesh(root, new THREE.BoxGeometry(1.2, 1.75, 0.12), dark, 'entry surround', [0, 1.22, depth / 2 + 0.08]);
  addMesh(root, new THREE.BoxGeometry(0.82, 1.42, 0.08), glass, 'entry door', [0, 1.17, depth / 2 + 0.17]);
  addMesh(root, new THREE.BoxGeometry(2.3, 0.16, 1.05), dark, 'entry canopy', [0, 2.22, depth / 2 + 0.48]);
  for (const x of [-3.0, 3.0]) addMesh(root, new THREE.BoxGeometry(0.22, height, 0.28), dark, 'corner pilaster', [x, height / 2 + 0.35, depth / 2 + 0.08]);
  return root;
}

function makeCharacter(color) {
  const root = new THREE.Group();
  root.name = 'Procedural character fallback';
  const clothes = material(color, 0.68, 0.02);
  const pants = material(0x26394e, 0.82, 0.01);
  const shoes = material(0x191b1f, 0.66, 0.04);
  const skin = new THREE.MeshStandardMaterial({ color: 0xb97854, roughness: 0.8 });
  const hair = material(0x241d19, 0.92, 0);
  const limbGeometry = new THREE.CapsuleGeometry(0.105, 0.43, 4, 8);
  addMesh(root, new THREE.SphereGeometry(0.105, 12, 10), shoes, 'left shoe', [-0.13, 0.09, 0.03], [1.2, 0.7, 1.8]);
  addMesh(root, new THREE.SphereGeometry(0.105, 12, 10), shoes, 'right shoe', [0.13, 0.09, 0.03], [1.2, 0.7, 1.8]);
  addMesh(root, limbGeometry, pants, 'left leg', [-0.13, 0.42, 0]);
  addMesh(root, limbGeometry, pants, 'right leg', [0.13, 0.42, 0]);
  addMesh(root, new THREE.CylinderGeometry(0.19, 0.15, 0.42, 14), clothes, 'torso', [0, 1.08, 0]);
  addMesh(root, new THREE.CapsuleGeometry(0.105, 0.38, 4, 8), clothes, 'left arm', [-0.29, 1.05, 0]);
  addMesh(root, new THREE.CapsuleGeometry(0.105, 0.38, 4, 8), clothes, 'right arm', [0.29, 1.05, 0]);
  addMesh(root, new THREE.SphereGeometry(0.085, 12, 10), skin, 'left hand', [-0.3, 0.75, 0]);
  addMesh(root, new THREE.SphereGeometry(0.085, 12, 10), skin, 'right hand', [0.3, 0.75, 0]);
  addMesh(root, new THREE.CylinderGeometry(0.07, 0.08, 0.16, 12), skin, 'neck', [0, 1.4, 0]);
  addMesh(root, new THREE.SphereGeometry(0.24, 18, 14), skin, 'head', [0, 1.66, 0]);
  addMesh(root, new THREE.SphereGeometry(0.245, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.48), hair, 'hair cap', [0, 1.72, -0.015]);
  const eye = new THREE.MeshBasicMaterial({ color: 0x17212a });
  addMesh(root, new THREE.SphereGeometry(0.026, 8, 8), eye, 'left eye', [-0.085, 1.68, 0.214]);
  addMesh(root, new THREE.SphereGeometry(0.026, 8, 8), eye, 'right eye', [0.085, 1.68, 0.214]);
  return root;
}

function makeProceduralModel(kind, file) {
  const color = colorFor(kind, file);
  if (kind === 'cars') return makeCar(color);
  if (kind === 'buildings') return makeBuilding(color);
  return makeCharacter(color);
}

function collectResources(root, geometries, materials, textures) {
  if (!root || typeof root.traverse !== 'function') return;
  root.traverse((node) => {
    if (node.geometry?.dispose) geometries.add(node.geometry);
    const entries = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
    for (const mat of entries) {
      materials.add(mat);
      for (const value of Object.values(mat)) {
        if (value?.isTexture) textures.add(value);
      }
    }
  });
}

/**
 * Create a local-only asset loader. Model files are relative to
 * assets/models/<kind>/; texture and HDR files are relative to assets/textures/.
 * A custom fallback, when provided, is called as fallback(error, { kind, file }).
 */
export function createAssetPackLoader(renderer, options = {}) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  const roots = new Set();
  const mixers = new Set();
  const pmremTargets = new Set();
  let disposed = false;
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath(DRACO_ROOT.href);
  dracoLoader.setDecoderConfig({ type: 'js' });
  const gltfLoader = new GLTFLoader();
  gltfLoader.setDRACOLoader(dracoLoader);
  const textureLoader = new THREE.TextureLoader();
  const rgbeLoader = new RGBELoader();

  const rememberRoot = (object) => {
    if (object?.isObject3D) {
      roots.add(object);
      collectResources(object, geometries, materials, textures);
    }
  };

  function resultFor(object, animations = [], source = 'procedural-fallback', mixer = null) {
    if (!object?.isObject3D) object = new THREE.Group();
    rememberRoot(object);
    const clips = Array.isArray(animations) ? animations : [];
    const animationMixer = mixer || (clips.length ? new THREE.AnimationMixer(object) : null);
    if (animationMixer) mixers.add(animationMixer);
    return { object, animations: clips, mixer: animationMixer, source };
  }

  async function loadModel(kind, file, request = {}) {
    const fallback = request?.fallback;
    const safeKind = MODEL_KINDS.has(kind) ? kind : null;
    const url = safeKind ? safeAssetURL(new URL(`${safeKind}/`, MODEL_ROOT), file) : null;
    let error = null;
    if (!disposed && url) {
      try {
        const gltf = await new Promise((resolve, reject) => gltfLoader.load(url.href, resolve, undefined, reject));
        if (disposed) return resultFor(new THREE.Group(), [], 'disposed');
        const object = gltf?.scene || gltf?.scenes?.[0];
        if (!object?.isObject3D) throw new Error('Modelo GLTF sem uma cena válida.');
        object.traverse((node) => {
          if (node.isMesh) {
            node.castShadow = true;
            node.receiveShadow = true;
            const mats = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
            for (const mat of mats) {
              for (const key of ['map', 'emissiveMap']) {
                if (mat[key]?.isTexture) mat[key].colorSpace = THREE.SRGBColorSpace;
              }
            }
          }
        });
        return resultFor(object, gltf.animations || [], url.href);
      } catch (caught) {
        error = caught;
      }
    } else {
      error = new Error(disposed ? 'Asset loader already disposed.' : 'Invalid model kind or unsafe asset path.');
    }

    if (typeof fallback === 'function') {
      try {
        const custom = await fallback(error, { kind, file });
        if (custom?.isObject3D) return resultFor(custom, [], 'fallback-callback');
        if (custom?.object?.isObject3D) return resultFor(custom.object, custom.animations || [], 'fallback-callback', custom.mixer || null);
      } catch (fallbackError) {
        if (options?.onError) {
          try { options.onError(fallbackError, { kind, file, phase: 'fallback' }); } catch { /* optional diagnostics */ }
        }
      }
    }
    if (!safeKind) return resultFor(new THREE.Group(), [], 'empty-fallback');
    return resultFor(makeProceduralModel(safeKind, file), [], 'procedural-fallback');
  }

  async function loadTexture(file) {
    const url = safeAssetURL(TEXTURE_ROOT, file);
    if (disposed || !url) return null;
    try {
      const texture = await new Promise((resolve, reject) => textureLoader.load(url.href, resolve, undefined, reject));
      if (disposed) {
        texture?.dispose?.();
        return null;
      }
      if (texture) {
        texture.colorSpace = THREE.SRGBColorSpace;
        textures.add(texture);
      }
      return texture || null;
    } catch (error) {
      if (options?.onError) {
        try { options.onError(error, { file, phase: 'texture' }); } catch { /* optional diagnostics */ }
      }
      return null;
    }
  }

  async function loadHDR(file) {
    const url = safeAssetURL(TEXTURE_ROOT, file);
    if (disposed || !url || !renderer || typeof renderer.render !== 'function') return null;
    let sourceTexture = null;
    let generator = null;
    try {
      sourceTexture = await new Promise((resolve, reject) => rgbeLoader.load(url.href, resolve, undefined, reject));
      if (!sourceTexture || disposed) {
        sourceTexture?.dispose?.();
        return null;
      }
      sourceTexture.mapping = THREE.EquirectangularReflectionMapping;
      generator = new THREE.PMREMGenerator(renderer);
      generator.compileEquirectangularShader();
      const target = generator.fromEquirectangular(sourceTexture);
      sourceTexture.dispose();
      sourceTexture = null;
      if (!target?.texture) {
        target?.dispose?.();
        return null;
      }
      if (disposed) {
        target.dispose();
        return null;
      }
      pmremTargets.add(target);
      textures.add(target.texture);
      return target.texture;
    } catch (error) {
      sourceTexture?.dispose?.();
      if (options?.onError) {
        try { options.onError(error, { file, phase: 'hdr' }); } catch { /* optional diagnostics */ }
      }
      return null;
    } finally {
      generator?.dispose?.();
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const mixer of mixers) {
      try { mixer.stopAllAction(); mixer.uncacheRoot(mixer.getRoot()); } catch { /* tolerate partially loaded scenes */ }
    }
    mixers.clear();
    for (const target of pmremTargets) {
      try { target.dispose(); } catch { /* already disposed */ }
    }
    pmremTargets.clear();
    for (const texture of textures) {
      try { texture.dispose(); } catch { /* already disposed */ }
    }
    textures.clear();
    for (const material of materials) {
      try { material.dispose(); } catch { /* already disposed */ }
    }
    materials.clear();
    for (const geometry of geometries) {
      try { geometry.dispose(); } catch { /* already disposed */ }
    }
    geometries.clear();
    roots.clear();
    try { dracoLoader.dispose(); } catch { /* decoder may not have started */ }
  }

  return { loadModel, loadTexture, loadHDR, dispose };
}
