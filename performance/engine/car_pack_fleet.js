import * as THREE from 'three';

export const CAR_ARCHETYPES = [
  { id: 'vermillion_f40', name: 'Vermillion V12', inspiration: 'Ferrari', tier: 'hyper', maxSpeed: 340, accel: 34, grip: 0.96, bodyW: 2.04, bodyH: 0.62, bodyL: 4.55, cabinL: 1.85, cabinH: 0.46, spoiler: true, scoop: true, clearcoat: 1.0, defaultColor: '#d90429', price: 480000 },
  { id: 'chiron_veyra', name: 'Veyra W16', inspiration: 'Bugatti', tier: 'hyper', maxSpeed: 380, accel: 38, grip: 0.98, bodyW: 2.12, bodyH: 0.66, bodyL: 4.65, cabinL: 2.05, cabinH: 0.48, spoiler: true, scoop: true, clearcoat: 1.0, defaultColor: '#0077b6', price: 1200000 },
  { id: 'stuttgart_911', name: 'Stuttgart GT3', inspiration: 'Porsche', tier: 'sport', maxSpeed: 315, accel: 31, grip: 0.97, bodyW: 1.96, bodyH: 0.64, bodyL: 4.45, cabinL: 2.0, cabinH: 0.48, spoiler: true, scoop: false, clearcoat: 0.95, defaultColor: '#f8f9fa', price: 360000 },
  { id: 'taurus_svj', name: 'Taurus Aventor', inspiration: 'Lamborghini', tier: 'hyper', maxSpeed: 350, accel: 36, grip: 0.95, bodyW: 2.10, bodyH: 0.58, bodyL: 4.70, cabinL: 1.80, cabinH: 0.42, spoiler: true, scoop: true, clearcoat: 1.0, defaultColor: '#ff9e00', price: 650000 },
  { id: 'woking_720', name: 'Woking Spyder', inspiration: 'McLaren', tier: 'hyper', maxSpeed: 345, accel: 35, grip: 0.97, bodyW: 2.02, bodyH: 0.60, bodyL: 4.50, cabinL: 1.85, cabinH: 0.44, spoiler: true, scoop: true, clearcoat: 1.0, defaultColor: '#ff5400', price: 590000 },
  { id: 'nippon_rz', name: 'Nippon RZ Turbo', inspiration: 'Supra / JDM', tier: 'sport', maxSpeed: 295, accel: 29, grip: 0.92, bodyW: 1.92, bodyH: 0.68, bodyL: 4.40, cabinL: 1.95, cabinH: 0.50, spoiler: true, scoop: false, clearcoat: 0.9, defaultColor: '#ff006e', price: 185000 },
  { id: 'stallion_gt', name: 'Stallion V8 GT', inspiration: 'Mustang', tier: 'muscle', maxSpeed: 285, accel: 30, grip: 0.86, bodyW: 1.98, bodyH: 0.74, bodyL: 4.75, cabinL: 2.10, cabinH: 0.52, spoiler: true, scoop: true, clearcoat: 0.85, defaultColor: '#3a86ff', price: 145000 },
  { id: 'leonida_sedan', name: 'Leonida Executive', inspiration: 'Sedã Luxo', tier: 'street', maxSpeed: 225, accel: 21, grip: 0.88, bodyW: 1.90, bodyH: 0.76, bodyL: 4.65, cabinL: 2.45, cabinH: 0.56, spoiler: false, scoop: false, clearcoat: 0.75, defaultColor: '#adb5bd', price: 55000 },
  { id: 'metro_hatch', name: 'Metro Compact', inspiration: 'Hatch Urbano', tier: 'street', maxSpeed: 195, accel: 19, grip: 0.89, bodyW: 1.80, bodyH: 0.78, bodyL: 4.05, cabinL: 2.35, cabinH: 0.60, spoiler: false, scoop: false, clearcoat: 0.65, defaultColor: '#ffd166', price: 28000 },
  { id: 'monarch_suv', name: 'Monarch Escalade', inspiration: 'SUV Luxo', tier: 'suv', maxSpeed: 235, accel: 22, grip: 0.85, bodyW: 2.08, bodyH: 0.96, bodyL: 5.05, cabinL: 3.15, cabinH: 0.72, spoiler: false, scoop: false, clearcoat: 0.8, defaultColor: '#1b1d24', price: 130000 },
  { id: 'canyon_4x4', name: 'Canyon Raptor 4x4', inspiration: 'Picape', tier: 'suv', maxSpeed: 220, accel: 23, grip: 0.84, bodyW: 2.12, bodyH: 0.98, bodyL: 5.25, cabinL: 2.15, cabinH: 0.70, spoiler: false, scoop: true, clearcoat: 0.7, defaultColor: '#e63946', price: 115000 },
  { id: 'vcpd_interceptor', name: 'Polícia Interceptor', inspiration: 'Viatura', tier: 'police', maxSpeed: 290, accel: 31, grip: 0.93, bodyW: 1.94, bodyH: 0.76, bodyL: 4.70, cabinL: 2.40, cabinH: 0.56, spoiler: false, scoop: false, clearcoat: 0.85, defaultColor: '#111827', price: 0 },
];
const PAINT_PALETTE = ['#d90429', '#0077b6', '#ff9e00', '#f8f9fa', '#14171f', '#ff006e', '#00f5d4', '#8338ec', '#ffd166', '#2ec4b6', '#e63946', '#3a86ff', '#fb5607', '#6c757d', '#10b981'];

export function generate360CarCatalog() {
  const editions = ['Base', 'Sport', 'Turbo', 'GT', 'RS', 'Black Edition', 'Neon', 'Carbon', 'Track', 'Gold', 'Vice', 'Spec-R', 'Pro', 'Drift', 'Apex', 'Ultra', 'Evo', 'S', 'GTS', 'Spyder', 'SV', 'Superveloce', 'Coupe', 'Stradale', 'Competizione', 'Final', 'Icona', 'Heritage', 'Clubsport', 'Mythos'];
  const list = [];
  let idx = 1;
  for (const ed of editions) {
    for (const arch of CAR_ARCHETYPES) {
      const mult = 1 + (idx % 10) * 0.018;
      list.push({ catalogId: `RM-${String(idx).padStart(3, '0')}`, archetypeId: arch.id, name: `${arch.name} ${ed}`, inspiration: arch.inspiration, tier: arch.tier, maxSpeed: Math.round(arch.maxSpeed * mult), accel: Number((arch.accel * mult).toFixed(1)), grip: Math.min(0.99, Number((arch.grip + (idx % 5) * 0.005).toFixed(3))), color: idx <= 12 ? arch.defaultColor : PAINT_PALETTE[(idx * 7) % PAINT_PALETTE.length], underglow: arch.tier === 'hyper' || arch.tier === 'sport' ? (idx % 2 === 0 ? '#00f5d4' : '#ff006e') : null, price: Math.round(arch.price * mult) });
      idx++;
    }
  }
  return list;
}

// Frente = +Z; dimensões e metadados iguais às especificações do pacote.
export function buildDetailedCarMesh(spec) {
  const arch = CAR_ARCHETYPES.find((a) => a.id === spec.archetypeId) || CAR_ARCHETYPES[0];
  const color = spec.color || arch.defaultColor;
  const root = new THREE.Group();
  root.name = spec.name || arch.name;
  root.userData.forwardAxis = '+Z';
  const paintMat = new THREE.MeshPhysicalMaterial({ color, metalness: 0.65, roughness: 0.22, clearcoat: arch.clearcoat, clearcoatRoughness: 0.12 });
  root.userData.paintMaterial = paintMat;
  const darkTrimMat = new THREE.MeshStandardMaterial({ color: '#14161c', roughness: 0.6, metalness: 0.3 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: '#0b132b', metalness: 0.1, roughness: 0.08, transmission: 0.35, transparent: true, opacity: 0.88 });
  const wheelRadius = arch.tier === 'suv' ? 0.44 : 0.36;
  const rideY = wheelRadius + arch.bodyH * 0.42;
  const lowerChassis = new THREE.Mesh(new THREE.BoxGeometry(arch.bodyW * 1.01, arch.bodyH * 0.35, arch.bodyL * 1.02), darkTrimMat);
  lowerChassis.position.set(0, wheelRadius + 0.08, 0); root.add(lowerChassis);
  const body = new THREE.Mesh(new THREE.BoxGeometry(arch.bodyW, arch.bodyH, arch.bodyL), paintMat);
  body.position.set(0, rideY, 0); body.castShadow = true; body.receiveShadow = true; root.add(body);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(arch.bodyW * 0.94, arch.bodyH * 0.72, arch.bodyL * 0.24), paintMat);
  nose.position.set(0, rideY - arch.bodyH * 0.12, arch.bodyL * 0.42); nose.rotation.x = 0.12; root.add(nose);
  const cabinZ = arch.tier === 'hyper' ? 0.12 : -0.15;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(arch.bodyW * 0.82, arch.cabinH, arch.cabinL), glassMat);
  cabin.position.set(0, rideY + arch.bodyH * 0.48 + arch.cabinH * 0.42, cabinZ); root.add(cabin);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(arch.bodyW * 0.78, 0.07, arch.cabinL * 0.72), paintMat);
  roof.position.set(0, cabin.position.y + arch.cabinH * 0.5, cabinZ - 0.05); root.add(roof);
  if (arch.spoiler) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(arch.bodyW * 0.96, 0.06, 0.28), darkTrimMat);
    wing.position.set(0, rideY + arch.bodyH * 0.72, -arch.bodyL * 0.46); root.add(wing);
    for (const sx of [-0.55, 0.55]) { const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.18), darkTrimMat); strut.position.set(sx, rideY + arch.bodyH * 0.58, -arch.bodyL * 0.45); root.add(strut); }
  }
  const headMat = new THREE.MeshBasicMaterial({ color: '#e0fbfc' });
  const tailMat = new THREE.MeshBasicMaterial({ color: '#ff1e42' });
  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.08), headMat);
    hl.position.set(side * (arch.bodyW * 0.34), rideY, arch.bodyL * 0.51); root.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.08), tailMat);
    tl.position.set(side * (arch.bodyW * 0.32), rideY + 0.04, -arch.bodyL * 0.51); root.add(tl);
  }
  if (arch.tier === 'police') {
    const redBar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 0.22), new THREE.MeshBasicMaterial({ color: '#ff0033' })); redBar.position.set(-0.26, roof.position.y + 0.1, cabinZ);
    const blueBar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 0.22), new THREE.MeshBasicMaterial({ color: '#0088ff' })); blueBar.position.set(0.26, roof.position.y + 0.1, cabinZ);
    root.add(redBar, blueBar); root.userData.sirenLights = [redBar, blueBar];
  }
  if (spec.underglow) {
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(arch.bodyW * 0.9, arch.bodyL * 0.85), new THREE.MeshBasicMaterial({ color: spec.underglow, transparent: true, opacity: 0.45, side: THREE.DoubleSide }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.04; root.add(glow);
  }
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(arch.bodyW * 1.18, arch.bodyL * 1.12), new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.42, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.02; root.add(shadow);
  const tireMat = new THREE.MeshStandardMaterial({ color: '#111111', roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#d8dee9', metalness: 0.85, roughness: 0.2 });
  const tireGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.28, 16); tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(wheelRadius * 0.62, wheelRadius * 0.62, 0.29, 10); rimGeo.rotateZ(Math.PI / 2);
  const wheels = []; const wheelZ = arch.bodyL * 0.31; const wheelX = arch.bodyW * 0.48;
  for (const [wx, wz, isFront] of [[-wheelX, wheelZ, true], [wheelX, wheelZ, true], [-wheelX, -wheelZ, false], [wheelX, -wheelZ, false]]) {
    const pivot = new THREE.Group(); pivot.position.set(wx, wheelRadius, wz);
    const tire = new THREE.Mesh(tireGeo, tireMat); const rim = new THREE.Mesh(rimGeo, rimMat);
    pivot.add(tire, rim); root.add(pivot); wheels.push({ pivot, spinMesh: tire, rimMesh: rim, isFront });
  }
  root.userData.wheels = wheels; root.userData.wheelRadius = wheelRadius; root.userData.spec = { ...arch, ...spec };
  return root;
}
export function updateDetailedCarVisuals(carRoot, speed, steerAngle, rawDt) {
  const dt = Math.min(rawDt || 0, 0.05);
  const wheels = carRoot.userData.wheels || [];
  const radius = carRoot.userData.wheelRadius || 0.36;
  const spinDelta = (speed * dt) / radius;
  for (const w of wheels) {
    if (w.isFront) w.pivot.rotation.y = THREE.MathUtils.clamp(steerAngle, -0.55, 0.55);
    w.spinMesh.rotation.x += spinDelta; w.rimMesh.rotation.x += spinDelta;
  }
  if (carRoot.userData.sirenLights) {
    const t = performance.now() * 0.012; const [red, blue] = carRoot.userData.sirenLights;
    red.visible = Math.sin(t) > 0; blue.visible = Math.sin(t) <= 0;
  }
}
