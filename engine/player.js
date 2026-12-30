import * as THREE from 'three';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const number = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;

/**
 * Lightweight articulated on-foot controller for rick_mens_expandido.
 * Coordinate convention: local/world +Z is forward; negative Y yaw turns right.
 * `options.vehicle` (or `options.startInVehicle`) can start the player in a
 * vehicle returned by createVehicle(). The world is queried through its public
 * getColliders() and getGroundInfo() methods; no world internals are modified.
 */
export function createPlayer(scene, options = {}) {
  if (!scene || typeof scene.add !== 'function') {
    throw new TypeError('createPlayer(scene) requires a THREE.Scene.');
  }
  if (options == null || typeof options !== 'object') {
    throw new TypeError('createPlayer options must be an object.');
  }

  const ownedGeometries = new Set();
  const ownedMaterials = new Set();
  const geometry = (value) => (ownedGeometries.add(value), value);
  const material = (value) => (ownedMaterials.add(value), value);
  const root = new THREE.Group();
  root.name = 'rick-mens-player';
  // The root origin is the player's foot-level ground anchor; all body parts sit above it.
  const spawn = options.position && typeof options.position === 'object' ? options.position : {};
  root.position.set(number(spawn.x), number(spawn.y), number(spawn.z));
  root.rotation.y = number(options.rotationY);
  scene.add(root);

  const skin = material(new THREE.MeshStandardMaterial({ color: 0xb9825c, roughness: 0.88 }));
  const clothes = material(new THREE.MeshStandardMaterial({ color: options.clothesColor ?? 0x2366a8, roughness: 0.8 }));
  const pants = material(new THREE.MeshStandardMaterial({ color: 0x26394c, roughness: 0.92 }));
  const shoes = material(new THREE.MeshStandardMaterial({ color: 0x202326, roughness: 0.96 }));
  const hair = material(new THREE.MeshStandardMaterial({ color: 0x24201d, roughness: 1 }));
  const eye = material(new THREE.MeshBasicMaterial({ color: 0x171717 }));

  function mesh(parent, name, shape, mat, position, scale = null) {
    const object = new THREE.Mesh(geometry(shape), mat);
    object.name = name;
    object.position.set(position[0], position[1], position[2]);
    if (scale) object.scale.set(scale[0], scale[1], scale[2]);
    object.castShadow = true;
    object.receiveShadow = true;
    parent.add(object);
    return object;
  }

  // Simple low-poly silhouette. Limb pivots are animated rather than swapping meshes.
  const torso = mesh(root, 'player-torso', new THREE.BoxGeometry(0.54, 0.66, 0.30), clothes, [0, 1.08, 0]);
  torso.geometry.computeVertexNormals();
  mesh(root, 'player-neck', new THREE.CylinderGeometry(0.09, 0.10, 0.16, 7), skin, [0, 1.48, 0]);
  mesh(root, 'player-head', new THREE.SphereGeometry(0.205, 9, 7), skin, [0, 1.70, 0]);
  mesh(root, 'player-hair', new THREE.SphereGeometry(0.211, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.58), hair, [0, 1.735, -0.012]);
  for (const side of [-1, 1]) {
    mesh(root, `player-eye-${side}`, new THREE.SphereGeometry(0.018, 5, 4), eye, [side * 0.075, 1.72, 0.185]);
    mesh(root, `player-ear-${side}`, new THREE.SphereGeometry(0.045, 6, 5), skin, [side * 0.207, 1.69, 0]);
  }

  const armPivots = [];
  const legPivots = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.name = `player-arm-pivot-${side}`;
    arm.position.set(side * 0.34, 1.34, 0);
    root.add(arm);
    armPivots.push(arm);
    mesh(arm, 'player-upper-arm', new THREE.CylinderGeometry(0.075, 0.065, 0.43, 7), clothes, [0, -0.215, 0]);
    mesh(arm, 'player-hand', new THREE.SphereGeometry(0.075, 6, 5), skin, [0, -0.47, 0]);

    const leg = new THREE.Group();
    leg.name = `player-leg-pivot-${side}`;
    leg.position.set(side * 0.15, 0.78, 0);
    root.add(leg);
    legPivots.push(leg);
    mesh(leg, 'player-leg', new THREE.CylinderGeometry(0.095, 0.075, 0.69, 7), pants, [0, -0.345, 0]);
    mesh(leg, 'player-shoe', new THREE.BoxGeometry(0.18, 0.12, 0.29), shoes, [0, -0.70, 0.055]);
  }

  const velocity = new THREE.Vector3();
  let verticalVelocity = 0;
  let grounded = true;
  let swimming = false;
  let dancing = false;
  let disposed = false;
  let currentVehicle = null;
  let animationTime = 0;
  let interactWasDown = false;
  let jumpWasDown = false;
  const knownVehicles = new Set();
  if (vehicleUsable(options.vehicle)) knownVehicles.add(options.vehicle);
  if (Array.isArray(options.vehicles)) {
    for (const vehicle of options.vehicles) if (vehicleUsable(vehicle)) knownVehicles.add(vehicle);
  }
  const startVehicle = vehicleUsable(options.vehicle) ? options.vehicle :
    (vehicleUsable(options.startInVehicle) ? options.startInVehicle : null);
  if (startVehicle) {
    currentVehicle = startVehicle;
    knownVehicles.add(startVehicle);
    root.visible = false;
  }

  function getColliders(world) {
    try {
      const colliders = typeof world?.getColliders === 'function' ? world.getColliders() : null;
      return Array.isArray(colliders) ? colliders : [];
    } catch (_) { return []; }
  }
  function groundInfoAt(world, x, z) {
    if (typeof world?.getGroundInfo !== 'function') return null;
    const hasHeight = info => info && typeof info === 'object' && Number.isFinite(Number(info.height ?? info.y));
    try {
      const info = world.getGroundInfo(x, z);
      if (hasHeight(info)) return info;
    } catch (_) { /* Try the object-form compatibility contract below. */ }
    try {
      const info = world.getGroundInfo({ x, z });
      return hasHeight(info) ? info : null;
    } catch (_) { return null; }
  }
  function groundAt(world, x, z) {
    return groundInfoAt(world, x, z) || { height: 0, inWater: false };
  }
  function colliderIsSolid(box) {
    return !!box && (box.type === 'building' || box.type === 'solid' || box.type === 'obb' || box.shape === 'obb');
  }
  function verticalOverlap(box, y, height) {
    const centerY = Number(box.y ?? box.center?.y ?? box.position?.y);
    const boxHeight = Number(box.height ?? box.size?.y);
    const inferredMin = Number.isFinite(centerY) && Number.isFinite(boxHeight) ? centerY - boxHeight / 2 : centerY;
    const inferredMax = Number.isFinite(centerY) && Number.isFinite(boxHeight) ? centerY + boxHeight / 2 : centerY;
    const minY = Number(box.minY ?? box.bottom ?? inferredMin);
    const maxY = Number(box.maxY ?? box.top ?? inferredMax);
    if (Number.isFinite(maxY) && maxY < y - 0.05) return false;
    if (Number.isFinite(minY) && minY > y + height) return false;
    return true;
  }
  function circleOverlapsBox(x, z, radius, box) {
    const minX = Number(box.minX), maxX = Number(box.maxX);
    const minZ = Number(box.minZ), maxZ = Number(box.maxZ);
    const center = box.center || box.position || box;
    const centerX = Number(box.x ?? center.x ?? ((minX + maxX) / 2));
    const centerZ = Number(box.z ?? center.z ?? ((minZ + maxZ) / 2));
    const angle = number(box.rotationY ?? box.yaw ?? box.rotation?.y, 0);
    const halfExtents = box.halfExtents || box.halfSize || {};
    let halfX = Number(box.halfWidth ?? box.halfX ?? halfExtents.x);
    let halfZ = Number(box.halfDepth ?? box.halfZ ?? halfExtents.z);
    if (!Number.isFinite(halfX)) halfX = Number(box.width) / 2;
    if (!Number.isFinite(halfZ)) halfZ = Number(box.depth) / 2;
    if (!Number.isFinite(halfX) && Number.isFinite(minX) && Number.isFinite(maxX)) halfX = (maxX - minX) / 2;
    if (!Number.isFinite(halfZ) && Number.isFinite(minZ) && Number.isFinite(maxZ)) halfZ = (maxZ - minZ) / 2;
    if (![centerX, centerZ, halfX, halfZ].every(Number.isFinite) || halfX < 0 || halfZ < 0) return false;
    const dx = x - centerX, dz = z - centerZ;
    const c = Math.cos(angle), s = Math.sin(angle);
    // Inverse yaw transform: test the player circle against local OBB axes.
    const localX = dx * c - dz * s;
    const localZ = dx * s + dz * c;
    const nearestX = clamp(localX, -halfX, halfX);
    const nearestZ = clamp(localZ, -halfZ, halfZ);
    const ox = localX - nearestX, oz = localZ - nearestZ;
    return ox * ox + oz * oz < radius * radius;
  }
  function collidesAt(x, z, y, world, radius = 0.31, height = 1.82) {
    for (const box of getColliders(world)) {
      if (!colliderIsSolid(box) || !verticalOverlap(box, y, height)) continue;
      if (circleOverlapsBox(x, z, radius, box)) return true;
    }
    return false;
  }
  function isWater(world, x, z) {
    const info = groundAt(world, x, z);
    return !!info.inWater || info.type === 'water' || info.surface === 'water';
  }
  function getGroundHeight(world, x, z) {
    const info = groundAt(world, x, z);
    const h = Number(info.height ?? info.y);
    return Number.isFinite(h) ? Math.max(-0.2, h) : 0;
  }
  function hasSafeSurface(world, x, z, referenceY = null, maxStep = 0.8) {
    const info = groundInfoAt(world, x, z);
    if (!info) return false;
    const height = Number(info.height ?? info.y);
    if (!Number.isFinite(height) || info.walkable === false || info.blocked === true) return false;
    if (info.inWater || info.type === 'water' || info.surface === 'water') return false;
    if (referenceY != null && Math.abs(height - referenceY) > maxStep) return false;
    return true;
  }
  function vehicleUsable(vehicle) {
    return !!vehicle && vehicle.root?.isObject3D && !!vehicle.root.position &&
      typeof vehicle.root.localToWorld === 'function' && typeof vehicle.update === 'function';
  }
  function findNearbyVehicle(input, world) {
    if (vehicleUsable(input?.vehicle)) knownVehicles.add(input.vehicle);
    try {
      const fromWorld = typeof world?.getVehicles === 'function' ? world.getVehicles() : world?.vehicles;
      if (Array.isArray(fromWorld)) for (const vehicle of fromWorld) if (vehicleUsable(vehicle)) knownVehicles.add(vehicle);
    } catch (_) { /* Optional discovery hook. */ }
    let nearest = null;
    let nearestDistance = 4.2;
    for (const vehicle of knownVehicles) {
      if (!vehicleUsable(vehicle)) continue;
      const dx = vehicle.root.position.x - root.position.x;
      const dz = vehicle.root.position.z - root.position.z;
      const distance = Math.hypot(dx, dz);
      const speed = Math.abs(number(vehicle.speed));
      if (distance <= nearestDistance && speed <= 2.2) {
        nearest = vehicle;
        nearestDistance = distance;
      }
    }
    return nearest;
  }
  function setClothesColor(color) {
    let parsed;
    try { parsed = color?.isColor ? color : new THREE.Color(color); }
    catch (_) { return false; }
    if (!Number.isFinite(parsed.r) || !Number.isFinite(parsed.g) || !Number.isFinite(parsed.b)) return false;
    clothes.color.copy(parsed);
    return true;
  }
  function setDancing(value) {
    dancing = !!value;
    if (!dancing) {
      for (const pivot of armPivots) pivot.rotation.set(0, 0, 0);
    }
    return dancing;
  }
  let lastWorld = null;
  function vehicleSidePoints(vehicle) {
    const points = [];
    if (typeof vehicle?.root?.updateWorldMatrix === 'function') vehicle.root.updateWorldMatrix(true, false);
    else vehicle?.root?.updateMatrixWorld?.(true);
    for (const [lx, lz] of [[1.48, 0], [-1.48, 0], [1.55, 1.15], [-1.55, 1.15], [1.55, -1.15], [-1.55, -1.15]]) {
      const point = new THREE.Vector3(lx, 0, lz);
      vehicle.root.localToWorld(point);
      points.push(point);
    }
    return points;
  }
  function safeFootPoint(x, z, world, referenceY = null) {
    if (!hasSafeSurface(world, x, z, referenceY) ) return null;
    const y = getGroundHeight(world, x, z);
    if (collidesAt(x, z, y, world, 0.32, 1.82)) return null;
    return y;
  }
  function enterVehicle(vehicle, world = lastWorld) {
    if (disposed || currentVehicle || swimming || !grounded || !vehicleUsable(vehicle)) return false;
    if (Math.abs(number(vehicle.speed)) > 2.2 || !world) return false;
    const playerY = getGroundHeight(world, root.position.x, root.position.z);
    if (Math.abs(root.position.y - playerY) > 0.8 ||
        !hasSafeSurface(world, root.position.x, root.position.z, playerY) ||
        collidesAt(root.position.x, root.position.z, playerY, world)) return false;
    const vehicleY = number(vehicle.root.position.y, 0);
    const sidePoints = vehicleSidePoints(vehicle);
    const hasReachableClearSide = sidePoints.some(point => {
      const sideY = safeFootPoint(point.x, point.z, world, vehicleY);
      return sideY != null && Math.hypot(point.x - root.position.x, point.z - root.position.z) <= 2.45;
    });
    if (!hasReachableClearSide) return false;
    currentVehicle = vehicle;
    knownVehicles.add(vehicle);
    root.visible = false;
    velocity.set(0, 0, 0);
    verticalVelocity = 0;
    return true;
  }
  function exitVehicle(vehicle, world = lastWorld) {
    if (disposed || !currentVehicle || (vehicle && vehicle !== currentVehicle) || !world) return false;
    const active = currentVehicle;
    if (!vehicleUsable(active) || Math.abs(number(active.speed)) > 2.2) return false;
    const candidates = [
      [1.55, 0], [-1.55, 0], [1.65, 1.2], [-1.65, 1.2],
      [1.65, -1.2], [-1.65, -1.2],
    ];
    if (typeof active.root.updateWorldMatrix === 'function') active.root.updateWorldMatrix(true, false);
    else active.root.updateMatrixWorld?.(true);
    const point = new THREE.Vector3();
    for (const [lx, lz] of candidates) {
      point.set(lx, 0, lz);
      active.root.localToWorld(point);
      const y = safeFootPoint(point.x, point.z, world, number(active.root.position.y, 0));
      if (y == null) continue;
      root.position.set(point.x, y, point.z);
      root.rotation.y = active.root.rotation.y;
      root.visible = true;
      currentVehicle = null;
      grounded = true;
      swimming = false;
      verticalVelocity = 0;
      return true;
    }
    return false;
  }

  function update(dt, input = {}, world = null) {
    if (disposed) return;
    const frame = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.05);
    if (world) lastWorld = world;
    const controls = input && typeof input === 'object' ? input : {};
    const interact = !!(controls.interact || controls.enterExit || controls.use);
    if (interact && !interactWasDown) {
      if (currentVehicle) exitVehicle(currentVehicle, world);
      else {
        const nearby = findNearbyVehicle(controls, world);
        if (nearby) enterVehicle(nearby);
      }
    }
    interactWasDown = interact;

    if (currentVehicle) {
      const vehicle = currentVehicle;
      const blocked = (x, z) => collidesAt(x, z, vehicle.root.position.y, world, 1.18, 1.65);
      const groundHeight = (x, z) => getGroundHeight(world, x, z);
      vehicle.update(frame, controls, blocked, groundHeight);
      return;
    }

    const moveXRaw = controls.moveX ?? controls.x ?? controls.steer ??
      (Number(!!controls.right) - Number(!!controls.left));
    const moveZRaw = controls.moveZ ?? controls.z ??
      (Number(!!(controls.forward ?? controls.throttle)) - Number(!!(controls.backward ?? controls.reverse ?? controls.brake)));
    let moveX = clamp(number(moveXRaw), -1, 1);
    let moveZ = clamp(number(moveZRaw), -1, 1);
    const magnitude = Math.hypot(moveX, moveZ);
    if (magnitude > 1) { moveX /= magnitude; moveZ /= magnitude; }
    const hasMovement = Math.hypot(moveX, moveZ) > 0.08;
    const nowSwimming = isWater(world, root.position.x, root.position.z);
    swimming = nowSwimming;
    const jump = !!controls.jump;
    if (jump && !jumpWasDown && grounded && !nowSwimming) {
      verticalVelocity = 5.6;
      grounded = false;
    }
    jumpWasDown = jump;

    // main.js camera modes are transformed from the followed root, so its yaw is
    // the live camera heading unless a caller explicitly supplies cameraYaw.
    const cameraYaw = controls.cameraYaw != null && Number.isFinite(Number(controls.cameraYaw))
      ? Number(controls.cameraYaw) : root.rotation.y;
    const cameraSin = Math.sin(cameraYaw);
    const cameraCos = Math.cos(cameraYaw);
    const worldMoveX = moveX * cameraCos + moveZ * cameraSin;
    const worldMoveZ = -moveX * cameraSin + moveZ * cameraCos;
    if (hasMovement) {
      // Keep the movement vector anchored to this frame's camera basis while the
      // avatar turns toward it; recomputing from the new yaw caused axis drift.
      const desiredYaw = Math.atan2(worldMoveX, worldMoveZ);
      const turnDelta = Math.atan2(Math.sin(desiredYaw - root.rotation.y), Math.cos(desiredYaw - root.rotation.y));
      root.rotation.y += clamp(turnDelta, -6.8 * frame, 6.8 * frame);
    }

    const run = !!(controls.sprint || controls.run || controls.turbo);
    const speed = swimming ? 2.05 : (run ? 5.4 : 3.25);
    const wantedX = worldMoveX * speed;
    const wantedZ = worldMoveZ * speed;
    const response = 1 - Math.exp(-frame * (swimming ? 3.0 : 13.0));
    velocity.x += (wantedX - velocity.x) * response;
    velocity.z += (wantedZ - velocity.z) * response;
    if (!hasMovement) {
      const drag = Math.exp(-frame * 10);
      velocity.x *= drag;
      velocity.z *= drag;
    }

    const dx = velocity.x * frame;
    const dz = velocity.z * frame;
    const nextX = root.position.x + dx;
    const nextZ = root.position.z + dz;
    const currentGround = getGroundHeight(world, root.position.x, root.position.z);
    const xGround = getGroundHeight(world, nextX, root.position.z);
    const xBodyY = grounded ? xGround : root.position.y;
    if ((!grounded || xGround - currentGround <= 0.8) && !collidesAt(nextX, root.position.z, xBodyY, world)) root.position.x = nextX;
    else velocity.x = 0;
    const zGround = getGroundHeight(world, root.position.x, nextZ);
    const zBodyY = grounded ? zGround : root.position.y;
    if ((!grounded || zGround - getGroundHeight(world, root.position.x, root.position.z) <= 0.8) && !collidesAt(root.position.x, nextZ, zBodyY, world)) root.position.z = nextZ;
    else velocity.z = 0;

    // Re-evaluate after horizontal movement so water entry/exit takes effect this frame.
    swimming = isWater(world, root.position.x, root.position.z);
    if (swimming) {
      verticalVelocity = 0;
      const waterHeight = getGroundHeight(world, root.position.x, root.position.z);
      root.position.y += (waterHeight + 0.12 - root.position.y) * (1 - Math.exp(-frame * 4));
      grounded = false;
    } else {
      const ground = getGroundHeight(world, root.position.x, root.position.z);
      if (!grounded) {
        verticalVelocity -= 14.5 * frame;
        root.position.y += verticalVelocity * frame;
        if (root.position.y <= ground) {
          root.position.y = ground;
          verticalVelocity = 0;
          grounded = true;
        }
      } else {
        root.position.y = ground;
      }
    }

    animationTime += frame;
    if (controls.dance != null) setDancing(controls.dance);
    const horizontalSpeed = Math.hypot(velocity.x, velocity.z);
    if (dancing && !hasMovement && grounded && !swimming) {
      const beat = Math.sin(animationTime * 8);
      torso.rotation.y = Math.sin(animationTime * 4) * 0.12;
      armPivots[0].rotation.z = 0.75 + beat * 0.32;
      armPivots[1].rotation.z = -0.75 - beat * 0.32;
      legPivots[0].rotation.x = beat * 0.18;
      legPivots[1].rotation.x = -beat * 0.18;
    } else {
      torso.rotation.y = swimming ? Math.sin(animationTime * 3) * 0.035 : 0;
      const stride = swimming ? Math.sin(animationTime * 5) * 0.28 : Math.sin(animationTime * (run ? 11 : 8)) * Math.min(0.72, horizontalSpeed * 0.16);
      legPivots[0].rotation.x = hasMovement ? stride : 0;
      legPivots[1].rotation.x = hasMovement ? -stride : 0;
      armPivots[0].rotation.x = swimming ? Math.sin(animationTime * 5 + Math.PI) * 0.55 : (hasMovement ? -stride * 0.78 : 0);
      armPivots[1].rotation.x = swimming ? Math.sin(animationTime * 5) * 0.55 : (hasMovement ? stride * 0.78 : 0);
      armPivots[0].rotation.z = grounded ? 0 : 0.10;
      armPivots[1].rotation.z = grounded ? 0 : -0.10;
    }
    if (!grounded && !swimming) {
      legPivots[0].rotation.x = -0.18;
      legPivots[1].rotation.x = 0.18;
    }
  }

  function getState() {
    return {
      mode: currentVehicle ? 'vehicle' : (swimming ? 'swimming' : 'on-foot'),
      inVehicle: !!currentVehicle,
      vehicle: currentVehicle,
      grounded,
      swimming,
      dancing,
      position: root.position.clone(),
      velocity: velocity.clone(),
      rotationY: root.rotation.y,
    };
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    root.removeFromParent();
    for (const value of ownedGeometries) value.dispose();
    for (const value of ownedMaterials) value.dispose();
    ownedGeometries.clear();
    ownedMaterials.clear();
    knownVehicles.clear();
    currentVehicle = null;
  }

  return { root, update, enterVehicle, exitVehicle, setClothesColor, setDancing, getState, dispose };
}
