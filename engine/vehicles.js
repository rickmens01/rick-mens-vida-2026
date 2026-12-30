import * as THREE from 'three';
import { buildDetailedCarMesh } from './car_pack_fleet.js';

const PALETTES = [
  { id: 'ocean', label: 'Azul oceano', color: 0x2366a8 },
  { id: 'ember', label: 'Vermelho brasa', color: 0xb83b32 },
  { id: 'forest', label: 'Verde floresta', color: 0x36775b },
  { id: 'sun', label: 'Amarelo solar', color: 0xd5a52d },
  { id: 'graphite', label: 'Grafite', color: 0x59636c },
  { id: 'pearl', label: 'Branco perolado', color: 0xd9e0e5 }
];

const CHASSIS = [
  { id: 'compact', label: 'Compacto', category: 'Compacto', body: [0.91, 0.94, 0.88], cabin: [0.95, 0.94, 0.91], track: 0.87, wheelbase: 0.91 },
  { id: 'saloon', label: 'Sedã', category: 'Sedã', body: [1, 1, 1], cabin: [1, 1, 1], track: 0.91, wheelbase: 1 },
  { id: 'coupe', label: 'Cupê', category: 'Cupê', body: [0.98, 0.95, 0.96], cabin: [0.96, 0.84, 0.87], track: 0.92, wheelbase: 0.98 },
  { id: 'wagon', label: 'Perua', category: 'Perua', body: [1.02, 1.02, 1.06], cabin: [1.01, 1.05, 1.10], track: 0.92, wheelbase: 1.02 },
  { id: 'utility', label: 'Utilitário', category: 'Utilitário', body: [1.06, 1.08, 1.04], cabin: [1.03, 1.09, 0.98], track: 0.96, wheelbase: 1.03 },
  { id: 'sport', label: 'Esportivo', category: 'Esportivo', body: [1.01, 0.91, 1.03], cabin: [0.94, 0.82, 0.90], track: 0.96, wheelbase: 1.02 }
];
const WHEELS = [
  { id: 'city', label: 'Urbanas', radius: 0.33, width: 0.21 },
  { id: 'road', label: 'Estrada', radius: 0.37, width: 0.24 },
  { id: 'sport', label: 'Esportivas', radius: 0.39, width: 0.26 },
  { id: 'trail', label: 'Trilha', radius: 0.42, width: 0.28 },
  { id: 'touring', label: 'Turismo', radius: 0.36, width: 0.25 }
];
const SPOILERS = [
  { id: 'none', label: 'Sem aerofólio', height: 0, width: 0, depth: 0 },
  { id: 'low', label: 'Aerofólio baixo', height: 0.08, width: 1.10, depth: 0.16 },
  { id: 'street', label: 'Aerofólio urbano', height: 0.16, width: 1.30, depth: 0.20 },
  { id: 'track', label: 'Aerofólio elevado', height: 0.23, width: 1.48, depth: 0.24 }
];

// Stable, data-only catalog: 6 body styles × 5 wheel sets × 4 spoiler sets × 3 paint choices = 360.
const VEHICLE_CATALOG = (() => {
  const catalog = [];
  for (const chassis of CHASSIS) {
    for (const wheels of WHEELS) {
      for (const spoiler of SPOILERS) {
        for (let paintIndex = 0; paintIndex < 3; paintIndex++) {
          const paint = PALETTES[paintIndex];
          const id = `${chassis.id}-${wheels.id}-${spoiler.id}-${paint.id}`;
          catalog.push({
            id,
            label: `${chassis.label} · ${wheels.label} · ${spoiler.label} · ${paint.label}`,
            category: chassis.category,
            chassis: chassis.id,
            wheels: wheels.id,
            spoiler: spoiler.id,
            color: paint.color
          });
        }
      }
    }
  }
  return Object.freeze(catalog.map(item => Object.freeze(item)));
})();

/** Return the 360 original, data-driven vehicle configurations. */
export function getVehicleCatalog() {
  return VEHICLE_CATALOG;
}

/** Create the player's lightweight arcade vehicle. +Z is forward. */
export function createVehicle(scene) {
  const root = new THREE.Group();
  root.name = 'vehicle';
  root.position.set(0, 0, 0);
  scene.add(root);

  const paint = new THREE.MeshStandardMaterial({ color: 0x2366a8, metalness: 0.62, roughness: 0.27 });
  const darkPaint = new THREE.MeshStandardMaterial({ color: 0x142b40, metalness: 0.48, roughness: 0.35 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x15364a, metalness: 0.25, roughness: 0.16, transparent: true, opacity: 0.74 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x111820, metalness: 0.35, roughness: 0.64 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x17191c, roughness: 0.92 });
  const alloy = new THREE.MeshStandardMaterial({ color: 0xc6d2dc, metalness: 0.82, roughness: 0.24 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff3cf, emissive: 0xffd783, emissiveIntensity: 1.8, roughness: 0.2 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x8f1015, emissive: 0x260000, emissiveIntensity: 0.45, roughness: 0.24 });
  const brakeGlowMat = new THREE.MeshBasicMaterial({ color: 0xff1a12, transparent: true, opacity: 0.0 });

  const named = new Map();
  function box(parent, name, size, position, material) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), material);
    mesh.name = name;
    mesh.position.set(position[0], position[1], position[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    named.set(name, mesh);
    return mesh;
  }
  function lamp(parent, name, size, position, material) {
    return box(parent, name, size, position, material);
  }

  // The same modest, lightweight base meshes are scaled in place for variants.
  box(root, 'chassis', [1.72, 0.34, 4.18], [0, 0.57, -0.02], trim);
  box(root, 'lower_sill', [1.96, 0.24, 3.57], [0, 0.68, -0.02], darkPaint);
  box(root, 'main_body', [1.92, 0.53, 4.25], [0, 0.88, 0], paint);
  box(root, 'hood', [1.78, 0.12, 1.29], [0, 1.18, 1.40], paint);
  box(root, 'trunk_lid', [1.76, 0.10, 0.67], [0, 1.17, -1.76], paint);
  box(root, 'front_bumper', [1.96, 0.19, 0.20], [0, 0.69, 2.14], darkPaint);
  box(root, 'rear_bumper', [1.96, 0.19, 0.20], [0, 0.68, -2.15], darkPaint);
  box(root, 'front_grille', [0.62, 0.18, 0.035], [0, 0.99, 2.143], trim);
  box(root, 'grille_bar', [0.48, 0.025, 0.02], [0, 0.99, 2.17], alloy);

  box(root, 'cabin_base', [1.49, 0.10, 1.82], [0, 1.23, -0.04], darkPaint);
  box(root, 'cabin_shell', [1.42, 0.60, 1.67], [0, 1.55, -0.07], paint);
  box(root, 'roof', [1.32, 0.10, 1.18], [0, 1.88, -0.14], darkPaint);
  box(root, 'windshield', [1.29, 0.43, 0.035], [0, 1.57, 0.80], glass);
  box(root, 'rear_glass', [1.24, 0.39, 0.035], [0, 1.56, -0.93], glass);
  for (const side of [-1, 1]) {
    box(root, `side_window_front_${side}`, [0.035, 0.38, 0.69], [side * 0.727, 1.57, 0.34], glass);
    box(root, `side_window_rear_${side}`, [0.035, 0.35, 0.55], [side * 0.727, 1.56, -0.48], glass);
    box(root, `door_trim_${side}`, [0.035, 0.045, 1.30], [side * 0.968, 0.91, -0.13], darkPaint);
    box(root, `mirror_${side}`, [0.19, 0.12, 0.22], [side * 0.98, 1.30, 0.67], darkPaint);
    box(root, `mirror_glass_${side}`, [0.13, 0.075, 0.14], [side * 1.04, 1.31, 0.68], alloy);
  }
  box(root, 'dashboard', [1.23, 0.12, 0.34], [0, 1.30, 0.54], trim);
  box(root, 'seat_front_l', [0.48, 0.34, 0.39], [-0.38, 1.30, -0.05], trim);
  box(root, 'seat_front_r', [0.48, 0.34, 0.39], [0.38, 1.30, -0.05], trim);

  for (const side of [-1, 1]) {
    lamp(root, `headlamp_${side}`, [0.38, 0.18, 0.055], [side * 0.68, 1.04, 2.14], headMat);
    lamp(root, `tail_lamp_${side}`, [0.36, 0.19, 0.055], [side * 0.68, 1.01, -2.14], tailMat);
    lamp(root, `indicator_${side}`, [0.11, 0.09, 0.045], [side * 0.88, 1.04, 2.14], headMat);
  }

  const wheelRadius = 0.37;
  const wheels = [];
  const frontPivots = [];
  for (const side of [-1, 1]) {
    for (const isFront of [true, false]) {
      const pivot = new THREE.Group();
      pivot.name = isFront ? `front_steer_${side}` : `rear_wheel_mount_${side}`;
      pivot.position.set(side * 0.91, wheelRadius, isFront ? 1.34 : -1.40);
      root.add(pivot);
      if (isFront) frontPivots.push(pivot);
      // Keep steering and wheel roll on separate axes. The roll group spins
      // around the wheel axle (local X); the pivot remains free to steer.
      const roll = new THREE.Group();
      roll.name = `wheel_roll_${side}_${isFront ? 'front' : 'rear'}`;
      pivot.add(roll);
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.24, 16, 1), rubber);
      tire.name = isFront ? `front_tire_${side}` : `rear_tire_${side}`;
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      tire.receiveShadow = true;
      roll.add(tire);
      for (const face of [-1, 1]) {
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.255, 12), alloy);
        hub.name = `wheel_hub_${side}_${isFront}_${face}`;
        hub.rotation.z = Math.PI / 2;
        hub.position.x = face * 0.012;
        roll.add(hub);
        const center = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.265, 10), darkPaint);
        center.rotation.z = Math.PI / 2;
        center.position.x = face * 0.016;
        roll.add(center);
      }
      wheels.push({ pivot, roll, isFront, side, tire });
    }
  }

  const brakeGlows = [];
  for (const side of [-1, 1]) {
    brakeGlows.push(box(root, `brake_glow_${side}`, [0.39, 0.22, 0.025], [side * 0.68, 1.01, -2.18], brakeGlowMat));
  }

  // A three-piece, low-poly spoiler. It is hidden for the no-spoiler preset.
  const spoiler = new THREE.Group();
  spoiler.name = 'variant_spoiler';
  root.add(spoiler);
  const spoilerWing = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.075, 0.20), darkPaint);
  spoilerWing.name = 'spoiler_wing'; spoilerWing.castShadow = true; spoiler.add(spoilerWing);
  for (const x of [-0.45, 0.45]) {
    const support = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.20, 0.08), trim);
    support.position.set(x, -0.12, 0); support.name = 'spoiler_support'; spoiler.add(support);
  }

  const speed = { value: 0, max: 34, reverseMax: 11, get kmh() { return this.value * 3.6; } };
  let lateralVelocity = 0;
  let steerAngle = 0;
  let wheelSpin = 0;
  let activeWheelRadius = 0.37;
  let currentVariant = null;
  const velocity = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const MAX_STEER = 0.58;
  let detailedVisual = null;
  let detailedWheelBindings = [];

  function collectDetailedWheels(model) {
    const bindings = [];
    model.traverse(object => {
      const name = String(object.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!name.startsWith('wheel')) return;
      const code = name.slice(5);
      const isFront = /^(?:fl|fr|frontleft|frontright)/.test(code);
      const isRear = /^(?:rl|rr|rearleft|rearright|backleft|backright)/.test(code);
      if (!isFront && !isRear) return;
      bindings.push({ object, baseX: object.rotation.x, baseY: object.rotation.y, isFront });
    });
    return bindings;
  }

  function releaseProceduralVisual(model) {
    if (!model?.userData?.fleetProcedural) return;
    const geometries = new Set();
    const materials = new Set();
    model.traverse(object => {
      if (object.geometry) geometries.add(object.geometry);
      const entries = Array.isArray(object.material) ? object.material : object.material ? [object.material] : [];
      entries.forEach(material => materials.add(material));
    });
    geometries.forEach(geometry => geometry.dispose());
    materials.forEach(material => material.dispose());
  }

  function setDetailedModel(model) {
    if (!model?.isObject3D) return false;
    if (detailedVisual && detailedVisual !== model) {
      detailedVisual.removeFromParent();
      releaseProceduralVisual(detailedVisual);
    }
    // Preserve the original physics root; only render children are hidden.
    for (const child of root.children) if (child !== model) child.visible = false;
    if (model.parent !== root) root.add(model);
    model.visible = true;
    detailedVisual = model;
    detailedWheelBindings = collectDetailedWheels(model);
    return true;
  }

  function setFleetVisual(spec) {
    const model = buildDetailedCarMesh(spec);
    model.userData.fleetProcedural = true;
    return setDetailedModel(model);
  }

  function setColor(color) {
    const value = color?.isColor ? color : new THREE.Color(color);
    paint.color.copy(value);
    if (detailedVisual) {
      if (detailedVisual.userData.paintMaterial?.color) detailedVisual.userData.paintMaterial.color.copy(value);
      else detailedVisual.traverse(object => {
        if (!object.isMesh) return;
        const entries = Array.isArray(object.material) ? object.material : object.material ? [object.material] : [];
        for (const material of entries) {
          if (!material.color) continue;
          const name = `${material.name || ''} ${object.name || ''}`.toLowerCase();
          if (!/(glass|window|tire|tyre|rubber|wheel|rim|trim|chrome|lamp|light|glow|shadow)/.test(name)) material.color.copy(value);
        }
      });
    }
    return value.getHex();
  }

  function setVariant(id) {
    const variant = VEHICLE_CATALOG.find(item => item.id === id);
    if (!variant) return false;
    const chassis = CHASSIS.find(item => item.id === variant.chassis);
    const wheelSpec = WHEELS.find(item => item.id === variant.wheels);
    const spoilerSpec = SPOILERS.find(item => item.id === variant.spoiler);
    activeWheelRadius = wheelSpec.radius;
    const [sx, sy, sz] = chassis.body;
    const [cx, cy, cz] = chassis.cabin;

    // Scale existing meshes instead of allocating replacement geometry.
    for (const name of ['chassis', 'lower_sill', 'main_body', 'front_bumper', 'rear_bumper']) {
      const mesh = named.get(name);
      mesh.scale.set(sx, sy, sz);
    }
    for (const name of ['hood', 'trunk_lid']) named.get(name).scale.set(sx, sy, sz);
    for (const name of ['cabin_base', 'cabin_shell', 'roof', 'windshield', 'rear_glass', 'side_window_front_-1', 'side_window_front_1', 'side_window_rear_-1', 'side_window_rear_1']) {
      named.get(name).scale.set(cx, cy, cz);
    }
    for (const name of ['front_grille', 'grille_bar', 'headlamp_-1', 'headlamp_1', 'tail_lamp_-1', 'tail_lamp_1', 'indicator_-1', 'indicator_1', 'brake_glow_-1', 'brake_glow_1']) {
      named.get(name).scale.set(sx, sy, sz);
    }
    for (const side of [-1, 1]) {
      named.get(`door_trim_${side}`).scale.set(sx, sy, sz);
      named.get(`mirror_${side}`).position.x = side * 0.98 * cx;
      named.get(`mirror_glass_${side}`).position.x = side * 1.04 * cx;
    }
    for (const wheel of wheels) {
      wheel.pivot.position.set(wheel.side * chassis.track, wheelSpec.radius, wheel.isFront ? 1.34 * chassis.wheelbase : -1.40 * chassis.wheelbase);
      wheel.tire.scale.set(wheelSpec.radius / 0.37, wheelSpec.width / 0.24, wheelSpec.radius / 0.37);
      for (const part of wheel.roll.children) {
        if (part !== wheel.tire) part.scale.setScalar(wheelSpec.radius / 0.37);
      }
    }
    spoiler.visible = spoilerSpec.height > 0;
    spoiler.position.set(0, 1.31 + spoilerSpec.height, -2.00 * sz);
    spoilerWing.scale.set(spoilerSpec.width / 1.3, 1, spoilerSpec.depth / 0.20);
    spoilerWing.position.y = spoilerSpec.height * 0.18;
    paint.color.setHex(variant.color);
    currentVariant = variant;
    return true;
  }

  function update(dt, input = {}, isBlocked = null, groundHeight = null) {
    dt = Math.max(0, Math.min(Number(dt) || 0, 0.05));
    const steer = THREE.MathUtils.clamp(Number(input.steer) || 0, -1, 1);
    const throttle = THREE.MathUtils.clamp(Number(input.throttle) || 0, 0, 1);
    const brake = THREE.MathUtils.clamp(Number(input.brake) || 0, 0, 1);
    const sensitivity = THREE.MathUtils.clamp(Number.isFinite(input.sensitivity) ? input.sensitivity : 1, 0.1, 3);
    const turbo = !!input.turbo;

    const driveAccel = 13.2 * (turbo && throttle > 0 ? 1.38 : 1);
    if (brake > 0) {
      // The mobile pedal is explicitly FREIO / RÉ. It first brakes forward
      // motion to a clean stop, then drives backward on the following frame.
      // Brake wins if both touch pedals are held at once.
      if (speed.value > 0) speed.value = Math.max(0, speed.value - 21 * brake * dt);
      else speed.value -= 8.2 * brake * dt;
    } else if (throttle > 0) {
      // Likewise, switching from reverse to throttle stops at zero before
      // starting forward; this avoids a one-frame direction snap at low speed.
      if (speed.value < 0) speed.value = Math.min(0, speed.value + 18 * throttle * dt);
      else speed.value += driveAccel * throttle * dt;
    }
    if (throttle === 0 && brake === 0) {
      const rollingDrag = 1.35 + Math.abs(speed.value) * 0.035;
      speed.value = THREE.MathUtils.damp(speed.value, 0, rollingDrag, dt);
    }
    speed.value = THREE.MathUtils.clamp(speed.value, -speed.reverseMax, speed.max * (turbo ? 1.28 : 1));

    const wantedSteer = THREE.MathUtils.clamp(steer * sensitivity * MAX_STEER, -MAX_STEER, MAX_STEER);
    steerAngle = THREE.MathUtils.damp(steerAngle, wantedSteer, 8.5, dt);
    const speedFactor = THREE.MathUtils.clamp(Math.abs(speed.value) / 3.0, 0, 1);
    const yawRate = steerAngle * speed.value * 0.32;
    root.rotation.y -= yawRate * dt;
    for (const pivot of frontPivots) pivot.rotation.y = -steerAngle * 0.72;

    forward.set(Math.sin(root.rotation.y), 0, Math.cos(root.rotation.y));
    right.set(-forward.z, 0, forward.x);
    const turnSlip = steerAngle * speed.value * speedFactor * 0.12;
    lateralVelocity += turnSlip * dt;
    lateralVelocity = THREE.MathUtils.damp(lateralVelocity, 0, 2.7 + Math.abs(speed.value) * 0.12, dt);
    velocity.copy(forward).multiplyScalar(speed.value).addScaledVector(right, lateralVelocity);
    const startX = root.position.x, startZ = root.position.z;
    const nextX = startX + velocity.x * dt, nextZ = startZ + velocity.z * dt;
    if (typeof isBlocked === 'function' && isBlocked(nextX, nextZ)) {
      let moved = false;
      if (!isBlocked(nextX, startZ)) { root.position.x = nextX; moved = true; }
      if (!isBlocked(root.position.x, nextZ)) { root.position.z = nextZ; moved = true; }
      if (!moved) { speed.value = 0; lateralVelocity = 0; }
    } else {
      root.position.x = nextX;
      root.position.z = nextZ;
    }
    const ground = typeof groundHeight === 'function' ? Number(groundHeight(root.position.x, root.position.z)) : 0;
    root.position.y = Number.isFinite(ground) ? Math.max(0, ground) : 0;

    wheelSpin += speed.value * dt / activeWheelRadius;
    for (const wheel of wheels) wheel.roll.rotation.x = wheelSpin;
    for (const binding of detailedWheelBindings) {
      binding.object.rotation.x = binding.baseX + wheelSpin;
      if (binding.isFront) binding.object.rotation.y = binding.baseY - steerAngle * 0.72;
    }
    const braking = brake > 0.05;
    tailMat.emissive.setHex(braking ? 0xff1308 : 0x260000);
    tailMat.emissiveIntensity = braking ? 2.8 : 0.45;
    brakeGlowMat.opacity = braking ? 0.8 : 0;
    return speed.value;
  }

  function dispose() {
    root.removeFromParent();
    const geometries = new Set();
    const materials = new Set();
    root.traverse(object => {
      if (object.geometry) geometries.add(object.geometry);
      if (object.material) {
        for (const material of (Array.isArray(object.material) ? object.material : [object.material])) materials.add(material);
      }
    });
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    detailedWheelBindings = [];
  }

  // Default configuration matches the original dimensions and paint.
  setVariant('saloon-road-none-ocean');
  return {
    root,
    get speed() { return speed.value; },
    // Match the existing front pivot's sign and ratio exactly for visual wheels.
    get wheelSteerAngle() { return -steerAngle * 0.72; },
    get variant() { return currentVariant; },
    get detailedVisual() { return detailedVisual; },
    update,
    setVariant,
    setFleetVisual,
    setDetailedModel,
    setColor,
    dispose
  };
}
