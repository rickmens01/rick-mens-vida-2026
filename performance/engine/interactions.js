import * as THREE from 'three';

/** Small, self-contained city-life layer. All moving entities are cosmetic and
 * intentionally excluded from world collision data. +Z is each vehicle's nose. */
export function createInteractions(scene) {
  if (!scene?.add) throw new TypeError('createInteractions requires a THREE.Scene.');
  const ownedGeometries = new Set(), ownedMaterials = new Set();
  const geo = value => (ownedGeometries.add(value), value);
  const mat = value => (ownedMaterials.add(value), value);
  const boxGeo = geo(new THREE.BoxGeometry(1, 1, 1));
  const sphereGeo = geo(new THREE.SphereGeometry(.5, 7, 5));
  const limbGeo = geo(new THREE.CylinderGeometry(.07, .065, .48, 6));
  const tireGeo = geo(new THREE.CylinderGeometry(.22, .22, .16, 8));
  const materials = {
    skin: mat(new THREE.MeshStandardMaterial({ color: 0xb9825c, roughness: .9 })),
    dark: mat(new THREE.MeshStandardMaterial({ color: 0x20262c, roughness: .9 })),
    clothes: [0x276c9f, 0xb84d3d, 0x60804d, 0x8a5c9d, 0xc08a31].map(c => mat(new THREE.MeshStandardMaterial({ color: c, roughness: .9 }))),
    car: [0x9b4c40, 0x4c7b8d, 0x9b8a4a].map(c => mat(new THREE.MeshStandardMaterial({ color: c, roughness: .7, metalness: .12 }))),
    glass: mat(new THREE.MeshStandardMaterial({ color: 0x274454, roughness: .45, metalness: .08 })),
    tire: mat(new THREE.MeshStandardMaterial({ color: 0x1c2023, roughness: 1 })),
    police: mat(new THREE.MeshStandardMaterial({ color: 0xe7edf0, roughness: .62 })),
    blue: mat(new THREE.MeshBasicMaterial({ color: 0x268aff })),
    red: mat(new THREE.MeshBasicMaterial({ color: 0xff3434 })),
    marker: mat(new THREE.MeshBasicMaterial({ color: 0x4bf0c1, transparent: true, opacity: .72, side: THREE.DoubleSide })),
  };
  const people = [];
  function makePerson(index, x, z, route) {
    const root = new THREE.Group(); root.name = `city-pedestrian-${index}`; root.position.set(x, 0, z); scene.add(root);
    const shirt = materials.clothes[index % materials.clothes.length];
    const torso = new THREE.Mesh(boxGeo, shirt); torso.position.y = 1.04; torso.scale.set(.36, .55, .23); root.add(torso);
    const head = new THREE.Mesh(sphereGeo, materials.skin); head.position.y = 1.47; head.scale.set(.19, .22, .18); root.add(head);
    const legs = [];
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(limbGeo, materials.dark); leg.position.set(side * .105, .49, 0); root.add(leg); legs.push(leg);
    }
    const segments = route.map((from, segmentIndex) => {
      const to = route[(segmentIndex + 1) % route.length];
      const dx = to[0] - from[0], dz = to[1] - from[1];
      return { length: Math.hypot(dx, dz), yaw: Math.atan2(dx, dz) };
    });
    const segment = index % route.length;
    root.rotation.y = segments[segment].yaw;
    people.push({ root, legs, route, segments, segment, progress: (index * 7) % 12, phase: index * 1.7 });
  }
  const walkLoop = [[-16,-16],[16,-16],[16,16],[-16,16]];
  for (let i = 0; i < 5; i++) {
    const p = walkLoop[i % 4]; makePerson(i, p[0], p[1], walkLoop);
  }

  function makeCar(name, material, police = false) {
    const root = new THREE.Group(); root.name = name;
    const body = new THREE.Mesh(boxGeo, material); body.position.y = .69; body.scale.set(1.75, .72, 3.45); root.add(body);
    const cabin = new THREE.Mesh(boxGeo, materials.glass); cabin.position.set(0, 1.23, -.08); cabin.scale.set(1.3, .5, 1.68); root.add(cabin);
    for (const side of [-1, 1]) for (const front of [-1, 1]) {
      const wheel = new THREE.Mesh(tireGeo, materials.tire); wheel.rotation.z = Math.PI / 2; wheel.position.set(side * .89, .36, front * 1.12); root.add(wheel);
    }
    let lamps = null;
    if (police) {
      const bar = new THREE.Mesh(boxGeo, materials.dark); bar.position.set(0, 1.55, -.1); bar.scale.set(.75, .08, .18); root.add(bar);
      const b = new THREE.Mesh(boxGeo, materials.blue); b.position.set(-.27, 1.62, -.1); b.scale.set(.27, .11, .2); root.add(b);
      const r = new THREE.Mesh(boxGeo, materials.red); r.position.set(.27, 1.62, -.1); r.scale.set(.27, .11, .2); root.add(r); lamps = [b, r];
    }
    scene.add(root); return { root, lamps };
  }
  // Low-speed, straight-line traffic stays on the spawn district's road grid.
  const traffic = [-5.5, 0, 5.5].map((z, i) => {
    const car = makeCar(`city-traffic-${i + 1}`, materials.car[i]);
    car.root.position.set(-70 + i * 44, 0, z); car.root.rotation.y = Math.PI / 2;
    return { ...car, z, speed: 5.2 + i * .65 };
  });
  const police = makeCar('city-police', materials.police, true); police.root.visible = false;

  const pickup = new THREE.Vector3(16, .08, 0), dropoff = new THREE.Vector3(16, .08, 80);
  function makeMarker(point) {
    const mesh = new THREE.Mesh(geo(new THREE.RingGeometry(1.5, 2.05, 14)), materials.marker);
    mesh.rotation.x = -Math.PI / 2; mesh.position.copy(point); mesh.position.y = .09; scene.add(mesh); return mesh;
  }
  const pickupMarker = makeMarker(pickup), dropoffMarker = makeMarker(dropoff); dropoffMarker.visible = false;
  let mission = 'available', wanted = 0, wantedUntil = 0, simTime = 0, alertCount = 0;
  let lastCrime = -Infinity;
  function distance(a, b) { return Math.hypot(a.x - b.x, a.z - b.z); }
  function getPrompt(position, inVehicle = false, inInterior = false) {
    if (!position || inInterior) return null;
    if (mission === 'active' && distance(position, dropoff) < 4.2) return { kind: 'mission-finish', label: 'ENTREGAR PACOTE' };
    if (mission === 'available' && !inVehicle && distance(position, pickup) < 4.2) return { kind: 'mission-start', label: 'ACEITAR ENTREGA' };
    if (!inVehicle) {
      let nearest = null, d = 2.65;
      for (const person of people) { const next = distance(position, person.root.position); if (next < d) { d = next; nearest = person; } }
      if (nearest) return { kind: 'incident', label: 'ASSUSTAR PEDESTRE' };
    }
    return null;
  }
  function interact(kind, position) {
    if (kind === 'mission-start' && mission === 'available' && distance(position, pickup) < 4.2) {
      mission = 'active'; pickupMarker.visible = false; dropoffMarker.visible = true;
      return { ok: true, message: 'Entrega iniciada: vá até o marcador verde em Z=80.' };
    }
    if (kind === 'mission-finish' && mission === 'active' && distance(position, dropoff) < 4.2) {
      mission = 'done'; dropoffMarker.visible = false;
      return { ok: true, message: 'Pacote entregue! Missão concluída.' };
    }
    if (kind === 'incident' && simTime - lastCrime > 2.5) {
      lastCrime = simTime; wanted = Math.min(3, Math.max(1, wanted + (alertCount > 0 ? 1 : 0)));
      alertCount++; wantedUntil = simTime + 28;
      police.root.position.set(position.x - 24, 0, position.z - 22); police.root.rotation.y = 0; police.root.visible = true;
      return { ok: true, message: `Ação registrada. Nível de procurado: ${wanted}.` };
    }
    return { ok: false, message: 'Aproxime-se do marcador ou de um pedestre.' };
  }
  function movePeople(dt) {
    for (const person of people) {
      person.progress += dt * 1.05;
      if (person.progress >= person.segments[person.segment].length) {
        person.progress -= person.segments[person.segment].length;
        person.segment = (person.segment + 1) % person.route.length;
      }
      const a = person.route[person.segment], b = person.route[(person.segment + 1) % person.route.length];
      const segment = person.segments[person.segment], t = person.progress / segment.length;
      person.root.position.set(a[0] + (b[0] - a[0]) * t, 0, a[1] + (b[1] - a[1]) * t);
      person.root.rotation.y = segment.yaw;
      const stride = Math.sin(simTime * 7 + person.phase) * .38;
      person.legs[0].rotation.x = stride; person.legs[1].rotation.x = -stride;
    }
  }
  function update(dt, target, inVehicle = false, inInterior = false) {
    const frame = Math.min(.05, Math.max(0, Number(dt) || 0)); simTime += frame;
    movePeople(frame);
    for (const car of traffic) { car.root.position.x += car.speed * frame; if (car.root.position.x > 82) car.root.position.x = -82; }
    pickupMarker.rotation.z += frame * .55; dropoffMarker.rotation.z -= frame * .55;
    if (wanted > 0 && simTime > wantedUntil) { wanted = 0; police.root.visible = false; alertCount = 0; }
    if (wanted && target && !inInterior) {
      const p = police.root.position, dx = target.x - p.x, dz = target.z - p.z, d = Math.hypot(dx, dz);
      if (d > 100) { p.set(target.x - 24, 0, target.z - 22); }
      else if (d > 3.8) {
        const step = Math.min(d - 3.8, (7.5 + wanted * 1.3) * frame);
        p.x += dx / d * step; p.z += dz / d * step;
      }
      police.root.rotation.y = Math.atan2(dx, dz);
      const blink = Math.floor(simTime * 7) % 2 === 0; police.lamps[0].visible = blink; police.lamps[1].visible = !blink;
    }
  }
  function getState() {
    return { mission, wanted, missionText: mission === 'available' ? 'Missão: entrega disponível' : mission === 'active' ? 'Missão: leve o pacote ao marcador verde' : 'Missão: entrega concluída' };
  }
  function dispose() {
    for (const object of [...people.map(p => p.root), ...traffic.map(c => c.root), police.root, pickupMarker, dropoffMarker]) object.removeFromParent();
    for (const value of ownedGeometries) value.dispose(); for (const value of ownedMaterials) value.dispose();
    ownedGeometries.clear(); ownedMaterials.clear();
  }
  return { update, getPrompt, interact, getState, dispose };
}
