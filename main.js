import * as THREE from 'three';
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.158.0/examples/jsm/controls/OrbitControls.js';

const canvasWrapper = document.getElementById('canvas-wrapper');
const canvasFallback = document.getElementById('canvas-fallback');
const playPauseBtn = document.getElementById('playPauseBtn');
const resetBtn = document.getElementById('resetBtn');
const generateBtn = document.getElementById('generateBtn');
const speedRange = document.getElementById('speedRange');
const speedValue = document.getElementById('speedValue');
const planetCountInput = document.getElementById('planetCount');
const randomSeedInput = document.getElementById('randomSeed');
const nBodyToggle = document.getElementById('nBodyToggle');
const velocityHint = document.getElementById('velocityHint');

const selectedBodyName = document.getElementById('selectedBodyName');
const selectedBodyType = document.getElementById('selectedBodyType');
const selectedBodyMass = document.getElementById('selectedBodyMass');
const selectedBodySpeed = document.getElementById('selectedBodySpeed');
const selectedBodyVelocity = document.getElementById('selectedBodyVelocity');
const selectedBodyPosition = document.getElementById('selectedBodyPosition');

const velocityXInput = document.getElementById('velocityXInput');
const velocityYInput = document.getElementById('velocityYInput');
const velocityZInput = document.getElementById('velocityZInput');
const positionXInput = document.getElementById('positionXInput');
const positionYInput = document.getElementById('positionYInput');
const positionZInput = document.getElementById('positionZInput');
const applyVelocityBtn = document.getElementById('applyVelocityBtn');
const setOrbitVelocityBtn = document.getElementById('setOrbitVelocityBtn');
const moveBodyBtn = document.getElementById('moveBodyBtn');
const regenerateOrbitBtn = document.getElementById('regenerateOrbitBtn');
const nudgeButtons = Array.from(document.querySelectorAll('.nudge-grid button'));

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 2000);
const renderer = new THREE.WebGLRenderer({ antialias: true });
const controls = new OrbitControls(camera, renderer.domElement);
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

const G = 0.12;
const sunMass = 2000;
const worldScale = 20;
const nBodyG = 0.001;
const bodies = [];
let running = true;
let timeSpeed = parseFloat(speedRange.value);
let lastTime = 0;
let rng = Math.random;
let selectedBody = null;
let previousSelection = null;
let initialSystemState = null;
let explosions = [];
const collisionThreshold = 8;

const tabButtons = document.querySelectorAll('.tab-button');
const tabPanels = document.querySelectorAll('.tab-panel');
let activeTab = 'velocity';

function createCanvas() {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(canvasWrapper.clientWidth, canvasWrapper.clientHeight, false);
  canvasWrapper.appendChild(renderer.domElement);
  if (canvasFallback) {
    canvasFallback.style.display = 'none';
  }
}

function createLights() {
  const ambient = new THREE.AmbientLight(0xffffff, 0.25);
  scene.add(ambient);
  const point = new THREE.PointLight(0xffffff, 2, 0, 2);
  point.position.set(0, 0, 0);
  scene.add(point);
}

function createStars() {
  const starGeometry = new THREE.BufferGeometry();
  const starCount = 1200;
  const positions = new Float32Array(starCount * 3);

  for (let i = 0; i < starCount; i++) {
    const r = 500 + rng() * 500;
    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(2 * rng() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    positions[i * 3 + 2] = r * Math.cos(phi);
  }

  starGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const starMaterial = new THREE.PointsMaterial({ color: 0xffffff, size: 1.2 });
  scene.add(new THREE.Points(starGeometry, starMaterial));
}

function createSun() {
  const sunGeometry = new THREE.SphereGeometry(10, 32, 32);
  const sunMaterial = new THREE.MeshBasicMaterial({ color: 0xffdd44 });
  const sunMesh = new THREE.Mesh(sunGeometry, sunMaterial);
  scene.add(sunMesh);

  // Multiple glow layers for dramatic effect
  const glowLayers = [
    { radius: 12, opacity: 0.3, color: 0xffaa00 },
    { radius: 15, opacity: 0.15, color: 0xff8800 },
    { radius: 20, opacity: 0.08, color: 0xff6600 },
    { radius: 28, opacity: 0.04, color: 0xff4400 },
  ];

  glowLayers.forEach(layer => {
    const glowGeometry = new THREE.SphereGeometry(layer.radius, 32, 32);
    const glowMaterial = new THREE.MeshBasicMaterial({ 
      color: layer.color, 
      transparent: true, 
      opacity: layer.opacity,
      side: THREE.BackSide
    });
    const glowMesh = new THREE.Mesh(glowGeometry, glowMaterial);
    scene.add(glowMesh);
  });

  // Corona effect with particles
  const coronaGeometry = new THREE.BufferGeometry();
  const coronaCount = 200;
  const coronaPositions = new Float32Array(coronaCount * 3);
  const coronaSizes = new Float32Array(coronaCount);

  for (let i = 0; i < coronaCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const r = 10 + Math.random() * 8;
    coronaPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    coronaPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    coronaPositions[i * 3 + 2] = r * Math.cos(phi);
    coronaSizes[i] = Math.random() * 2 + 1;
  }

  coronaGeometry.setAttribute('position', new THREE.BufferAttribute(coronaPositions, 3));
  coronaGeometry.setAttribute('size', new THREE.BufferAttribute(coronaSizes, 1));
  const coronaMaterial = new THREE.PointsMaterial({ 
    color: 0xffaa33, 
    size: 2,
    transparent: true, 
    opacity: 0.6,
    blending: THREE.AdditiveBlending
  });
  const corona = new THREE.Points(coronaGeometry, coronaMaterial);
  scene.add(corona);
}

function createExplosion(position, color, size = 1) {
  const particleCount = 80;
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(particleCount * 3);
  const velocities = [];
  const lifetimes = new Float32Array(particleCount);

  for (let i = 0; i < particleCount; i++) {
    positions[i * 3] = position.x;
    positions[i * 3 + 1] = position.y;
    positions[i * 3 + 2] = position.z;

    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const speed = (Math.random() * 0.5 + 0.3) * size;
    velocities.push({
      x: Math.sin(phi) * Math.cos(theta) * speed,
      y: Math.sin(phi) * Math.sin(theta) * speed,
      z: Math.cos(phi) * speed
    });
    lifetimes[i] = Math.random() * 0.5 + 0.5;
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: color,
    size: 3 * size,
    transparent: true,
    opacity: 1,
    blending: THREE.AdditiveBlending
  });

  const particles = new THREE.Points(geometry, material);
  scene.add(particles);

  explosions.push({
    particles,
    velocities,
    lifetimes,
    maxLifetime: 1.0,
    age: 0
  });
}

function updateExplosions(deltaTime) {
  for (let i = explosions.length - 1; i >= 0; i--) {
    const explosion = explosions[i];
    explosion.age += deltaTime;

    if (explosion.age >= explosion.maxLifetime) {
      scene.remove(explosion.particles);
      explosions.splice(i, 1);
      continue;
    }

    const positions = explosion.particles.geometry.attributes.position.array;
    const progress = explosion.age / explosion.maxLifetime;
    explosion.particles.material.opacity = 1 - progress;

    for (let j = 0; j < explosion.velocities.length; j++) {
      positions[j * 3] += explosion.velocities[j].x * deltaTime * 10;
      positions[j * 3 + 1] += explosion.velocities[j].y * deltaTime * 10;
      positions[j * 3 + 2] += explosion.velocities[j].z * deltaTime * 10;
    }

    explosion.particles.geometry.attributes.position.needsUpdate = true;
  }
}

function getRandomInt(min, max) {
  return Math.floor(rng() * (max - min + 1)) + min;
}

function sampleColor() {
  const palette = ['#8cd8ff', '#ffe4a4', '#c2ffc7', '#ff9c90', '#d6b8ff', '#7ce3ff'];
  return palette[getRandomInt(0, palette.length - 1)];
}

function computeOrbitalVelocity(distance) {
  return Math.sqrt((G * sunMass) / distance);
}

function createOrbitRing(radius) {
  const geometry = new THREE.RingGeometry(radius - 0.04, radius + 0.04, 128);
  const material = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(geometry, material);
  ring.rotation.x = Math.PI / 2;
  scene.add(ring);
  return ring;
}

function createBody(body) {
  const geometry = new THREE.SphereGeometry(body.radius, 32, 32);
  const material = new THREE.MeshStandardMaterial({ 
    color: body.color, 
    emissive: body.emissive || 0x000000, 
    roughness: 0.3, 
    metalness: 0.2,
    emissiveIntensity: body.isComet ? 0.3 : 0
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(body.position);
  scene.add(mesh);
  body.mesh = mesh;
  body.originalEmissive = material.emissive.getHex();
  body.originalScale = mesh.scale.clone();

  // Add glow effect
  const glowGeometry = new THREE.SphereGeometry(body.radius * 1.4, 16, 16);
  const glowMaterial = new THREE.MeshBasicMaterial({ 
    color: body.color, 
    transparent: true, 
    opacity: 0.15,
    side: THREE.BackSide
  });
  const glowMesh = new THREE.Mesh(glowGeometry, glowMaterial);
  mesh.add(glowMesh);
  body.glowMesh = glowMesh;

  // Create trail
  body.trailPoints = [];
  body.maxTrailPoints = 50;
  const trailGeometry = new THREE.BufferGeometry();
  const trailMaterial = new THREE.LineBasicMaterial({ 
    color: body.color, 
    transparent: true, 
    opacity: 0.4 
  });
  const trail = new THREE.Line(trailGeometry, trailMaterial);
  scene.add(trail);
  body.trail = trail;

  // Create comet tail
  if (body.isComet) {
    const tailParticleCount = 100;
    const tailGeometry = new THREE.BufferGeometry();
    const tailPositions = new Float32Array(tailParticleCount * 3);
    const tailVelocities = [];

    for (let i = 0; i < tailParticleCount; i++) {
      tailPositions[i * 3] = body.position.x;
      tailPositions[i * 3 + 1] = body.position.y;
      tailPositions[i * 3 + 2] = body.position.z;
      tailVelocities.push({
        x: (Math.random() - 0.5) * 0.1,
        y: (Math.random() - 0.5) * 0.1,
        z: (Math.random() - 0.5) * 0.1
      });
    }

    tailGeometry.setAttribute('position', new THREE.BufferAttribute(tailPositions, 3));
    const tailMaterial = new THREE.PointsMaterial({
      color: body.color,
      size: 1.5,
      transparent: true,
      opacity: 0.6,
      blending: THREE.AdditiveBlending
    });

    const tailParticles = new THREE.Points(tailGeometry, tailMaterial);
    scene.add(tailParticles);
    body.cometTail = {
      particles: tailParticles,
      velocities: tailVelocities,
      positions: tailPositions
    };
  }
}

function clearBodies() {
  bodies.forEach((body) => {
    scene.remove(body.mesh);
    if (body.orbitRing) scene.remove(body.orbitRing);
    if (body.trail) scene.remove(body.trail);
    if (body.cometTail) scene.remove(body.cometTail.particles);
  });
  bodies.length = 0;
  selectedBody = null;
  previousSelection = null;
  updateSelectionPanel();
}

function clearPreviousSelection() {
  if (!previousSelection) return;
  previousSelection.mesh.material.emissive.setHex(previousSelection.originalEmissive);
  previousSelection.mesh.scale.copy(previousSelection.originalScale);
  previousSelection = null;
}

function setSelectedBody(body) {
  if (selectedBody === body) return;
  clearPreviousSelection();
  selectedBody = body;

  if (body) {
    previousSelection = body;
    body.mesh.material.emissive.setHex(0x4ea3ff);
    body.mesh.scale.setScalar(1.08);
    updateHint(`Selected ${body.name}. Edit its velocity or position.`);
  } else {
    updateHint('No body selected. Click a planet or comet to select one.');
  }

  updateSelectionPanel();
}

function updateSelectionPanel() {
  if (!selectedBody) {
    selectedBodyName.textContent = 'None';
    selectedBodyType.textContent = '—';
    selectedBodyMass.textContent = '—';
    selectedBodySpeed.textContent = '—';
    selectedBodyVelocity.textContent = '—';
    selectedBodyPosition.textContent = '—';
    velocityXInput.value = '';
    velocityYInput.value = '';
    velocityZInput.value = '';
    positionXInput.value = '';
    positionYInput.value = '';
    positionZInput.value = '';
    return;
  }

  const speed = selectedBody.velocity.length();
  selectedBodyName.textContent = selectedBody.name;
  selectedBodyType.textContent = selectedBody.type;
  selectedBodyMass.textContent = `${selectedBody.mass.toFixed(2)}`;
  selectedBodySpeed.textContent = `${speed.toFixed(2)} units/s`;
  selectedBodyVelocity.textContent = `${selectedBody.velocity.x.toFixed(2)}, ${selectedBody.velocity.y.toFixed(2)}, ${selectedBody.velocity.z.toFixed(2)}`;
  selectedBodyPosition.textContent = `${selectedBody.position.x.toFixed(1)}, ${selectedBody.position.y.toFixed(1)}, ${selectedBody.position.z.toFixed(1)}`;

  velocityXInput.value = selectedBody.velocity.x.toFixed(2);
  velocityYInput.value = selectedBody.velocity.y.toFixed(2);
  velocityZInput.value = selectedBody.velocity.z.toFixed(2);
  positionXInput.value = selectedBody.position.x.toFixed(1);
  positionYInput.value = selectedBody.position.y.toFixed(1);
  positionZInput.value = selectedBody.position.z.toFixed(1);
}

function pickBody(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const intersects = raycaster.intersectObjects(bodies.map((body) => body.mesh), false);

  if (intersects.length > 0) {
    const pickedMesh = intersects[0].object;
    const body = bodies.find((item) => item.mesh === pickedMesh);
    setSelectedBody(body);
  } else {
    setSelectedBody(null);
  }
}

function applyVelocityFromInputs() {
  if (!selectedBody) return;
  const vx = parseFloat(velocityXInput.value);
  const vy = parseFloat(velocityYInput.value);
  const vz = parseFloat(velocityZInput.value);

  if (Number.isFinite(vx) && Number.isFinite(vy) && Number.isFinite(vz)) {
    selectedBody.velocity.set(vx, vy, vz);
    updateSelectionPanel();
    updateHint(`Applied new velocity to ${selectedBody.name}.`);
  }
}

function setOrbitVelocity() {
  if (!selectedBody) return;
  const radius = Math.max(selectedBody.position.length(), 3);
  const speed = computeOrbitalVelocity(radius);
  const tangential = new THREE.Vector3(-selectedBody.position.z, 0, selectedBody.position.x).normalize();
  selectedBody.velocity.copy(tangential.multiplyScalar(speed));
  updateSelectionPanel();
  updateHint(`${selectedBody.name} velocity set to circular orbit speed.`);
}

function moveBody() {
  if (!selectedBody) return;
  const x = parseFloat(positionXInput.value);
  const y = parseFloat(positionYInput.value);
  const z = parseFloat(positionZInput.value);

  if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
    selectedBody.position.set(x, y, z);
    selectedBody.mesh.position.copy(selectedBody.position);
    selectedBody.orbitRingDirty = true;
    if (selectedBody.orbitRing) {
      selectedBody.orbitRing.visible = false;
    }
    updateSelectionPanel();
    updateHint(`${selectedBody.name} position updated. Orbit ring hidden.`);
  }
}

function nudgeBody(axis, step) {
  if (!selectedBody) return;
  selectedBody.position[axis] += step;
  selectedBody.mesh.position.copy(selectedBody.position);
  selectedBody.orbitRingDirty = true;
  if (selectedBody.orbitRing) {
    selectedBody.orbitRing.visible = false;
  }
  updateSelectionPanel();
}

function regenerateOrbitRing() {
  if (!selectedBody) return;
  
  // Remove old orbit ring
  if (selectedBody.orbitRing) {
    scene.remove(selectedBody.orbitRing);
  }
  
  // Create new orbit ring based on current position
  const newRadius = selectedBody.position.length();
  selectedBody.orbitRing = createOrbitRing(newRadius);
  selectedBody.orbitRadius = newRadius;
  selectedBody.orbitRingDirty = false;
  
  updateHint(`Orbit ring regenerated for ${selectedBody.name} at radius ${newRadius.toFixed(1)}.`);
}

function buildSolarSystem(count, saveInitialState = true) {
  clearBodies();
  const ringSpacing = 16;
  const baseRadius = 20;

  for (let i = 0; i < count; i++) {
    const isComet = i >= 4 && rng() < 0.55;
    const orbitalRadius = baseRadius + i * ringSpacing + rng() * 12;
    const radius = isComet ? rng() * 0.8 + 1.5 : rng() * 2.5 + 2.2;
    const angle = rng() * Math.PI * 2;
    const initialPosition = new THREE.Vector3(orbitalRadius * Math.cos(angle), 0, orbitalRadius * Math.sin(angle));
    const speed = computeOrbitalVelocity(orbitalRadius) * (0.8 + rng() * 0.5);
    const velocityDirection = new THREE.Vector3(-initialPosition.z, 0, initialPosition.x).normalize();
    const velocity = velocityDirection.multiplyScalar(speed);
    const color = sampleColor();

    const body = {
      name: isComet ? `Comet ${i + 1}` : `Planet ${i + 1}`,
      type: isComet ? 'Comet' : 'Planet',
      mass: isComet ? 0.1 : 5 + rng() * 12,
      position: initialPosition.clone(),
      velocity: velocity.clone(),
      acceleration: new THREE.Vector3(),
      radius,
      color,
      orbitRadius: orbitalRadius,
      emissive: isComet ? 0x664d33 : 0x000000,
      isComet,
      orbitRing: createOrbitRing(orbitalRadius),
      orbitRingDirty: false,
    };

    createBody(body);
    bodies.push(body);
  }

  if (saveInitialState) {
    initialSystemState = {
      seed: randomSeedInput.value.trim(),
      count: count,
      bodies: bodies.map(body => ({
        name: body.name,
        type: body.type,
        mass: body.mass,
        position: body.position.clone(),
        velocity: body.velocity.clone(),
        radius: body.radius,
        color: body.color,
        orbitRadius: body.orbitRadius,
        emissive: body.emissive,
        isComet: body.isComet
      }))
    };
  }

  updateHint('Click a body to select it and edit its velocity or position.');
}

function restoreInitialSystem() {
  if (!initialSystemState) {
    updateHint('No initial system state to restore. Generate a system first.');
    return;
  }

  clearBodies();
  randomSeedInput.value = initialSystemState.seed;
  setRandomSeed(initialSystemState.seed);

  initialSystemState.bodies.forEach(bodyData => {
    const body = {
      name: bodyData.name,
      type: bodyData.type,
      mass: bodyData.mass,
      position: bodyData.position.clone(),
      velocity: bodyData.velocity.clone(),
      acceleration: new THREE.Vector3(),
      radius: bodyData.radius,
      color: bodyData.color,
      orbitRadius: bodyData.orbitRadius,
      emissive: bodyData.emissive,
      isComet: bodyData.isComet,
      orbitRing: createOrbitRing(bodyData.orbitRadius),
      orbitRingDirty: false,
    };

    createBody(body);
    bodies.push(body);
  });

  updateHint('System restored to initial state.');
}

function updatePhysics(deltaTime) {
  const enableNBody = nBodyToggle.checked;

  bodies.forEach((body) => {
    // Velocity Verlet integration
    // Step 1: r(t+dt) = r(t) + v(t)*dt + 0.5*a(t)*dt^2
    body.position.addScaledVector(body.velocity, deltaTime);
    body.position.addScaledVector(body.acceleration, 0.5 * deltaTime * deltaTime);
    body.mesh.position.copy(body.position);

    // Update trail
    body.trailPoints.push(body.position.clone());
    if (body.trailPoints.length > body.maxTrailPoints) {
      body.trailPoints.shift();
    }
    if (body.trailPoints.length > 1) {
      const positions = new Float32Array(body.trailPoints.length * 3);
      body.trailPoints.forEach((point, i) => {
        positions[i * 3] = point.x;
        positions[i * 3 + 1] = point.y;
        positions[i * 3 + 2] = point.z;
      });
      body.trail.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    }

    // Update comet tail
    if (body.cometTail) {
      const tail = body.cometTail;
      const sunDirection = body.position.clone().negate().normalize();
      
      for (let i = 0; i < tail.velocities.length; i++) {
        // Emit new particles from comet position
        if (Math.random() < 0.3) {
          tail.positions[i * 3] = body.position.x + (Math.random() - 0.5) * 2;
          tail.positions[i * 3 + 1] = body.position.y + (Math.random() - 0.5) * 2;
          tail.positions[i * 3 + 2] = body.position.z + (Math.random() - 0.5) * 2;
          
          // Velocity away from sun (tail direction)
          tail.velocities[i] = {
            x: sunDirection.x * 0.5 + (Math.random() - 0.5) * 0.2,
            y: sunDirection.y * 0.5 + (Math.random() - 0.5) * 0.2,
            z: sunDirection.z * 0.5 + (Math.random() - 0.5) * 0.2
          };
        } else {
          // Move existing particles
          tail.positions[i * 3] += tail.velocities[i].x * deltaTime * 20;
          tail.positions[i * 3 + 1] += tail.velocities[i].y * deltaTime * 20;
          tail.positions[i * 3 + 2] += tail.velocities[i].z * deltaTime * 20;
        }
      }
      
      tail.particles.geometry.attributes.position.needsUpdate = true;
    }

    // Step 2: Calculate new acceleration a(t+dt)
    const oldAcceleration = body.acceleration.clone();
    
    // Sun gravity
    const direction = body.position.clone().negate();
    const distance = Math.max(body.position.length(), 3);
    const forceMagnitude = (G * sunMass * body.mass) / (distance * distance);
    body.acceleration.copy(direction.normalize().multiplyScalar(forceMagnitude / body.mass));

    // N-body gravity (mutual attraction between bodies)
    if (enableNBody) {
      bodies.forEach((otherBody) => {
        if (body === otherBody) return;
        
        const diff = otherBody.position.clone().sub(body.position);
        const dist = Math.max(diff.length(), 2);
        const nBodyForce = (nBodyG * body.mass * otherBody.mass) / (dist * dist);
        const nBodyAccel = diff.normalize().multiplyScalar(nBodyForce / body.mass);
        body.acceleration.add(nBodyAccel);
      });
    }

    // Step 3: v(t+dt) = v(t) + 0.5*(a(t) + a(t+dt))*dt
    const avgAcceleration = oldAcceleration.clone().add(body.acceleration).multiplyScalar(0.5);
    body.velocity.addScaledVector(avgAcceleration, deltaTime);
  });

  // Check for close encounters and trigger explosions
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const dist = bodies[i].position.distanceTo(bodies[j].position);
      if (dist < collisionThreshold) {
        // Trigger explosion at midpoint
        const midpoint = bodies[i].position.clone().add(bodies[j].position).multiplyScalar(0.5);
        const color = bodies[i].color;
        const size = (bodies[i].radius + bodies[j].radius) * 0.5;
        createExplosion(midpoint, color, size);
      }
    }
  }
}

function animate(time) {
  const elapsed = time * 0.001;
  const delta = Math.min(0.05, elapsed - lastTime);
  lastTime = elapsed;

  if (running) {
    updatePhysics(delta * timeSpeed);
    updateExplosions(delta * timeSpeed);
  }

  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

function updateSpeedLabel() {
  speedValue.textContent = `${timeSpeed.toFixed(1)}×`;
}

function updateHint(text) {
  velocityHint.textContent = text;
}

function setRandomSeed(seed) {
  if (!seed) {
    rng = Math.random;
    return;
  }

  let state = 0;
  for (const char of seed) {
    state = (state * 31 + char.charCodeAt(0)) >>> 0;
  }

  rng = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return ((state >>> 0) % 1000) / 1000;
  };
}

function switchTab(tabName) {
  activeTab = tabName;
  tabButtons.forEach(btn => btn.classList.remove('active'));
  tabPanels.forEach(panel => panel.classList.remove('active'));
  document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');
  document.getElementById(`${tabName}Tab`).classList.add('active');
}

function initializeScene() {
  createCanvas();
  createLights();
  createStars();
  createSun();

  camera.position.set(0, 70, 140);
  camera.lookAt(0, 0, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 30;
  controls.maxDistance = 400;
  controls.maxPolarAngle = Math.PI * 0.9;

  window.addEventListener('resize', () => {
    camera.aspect = canvasWrapper.clientWidth / canvasWrapper.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(canvasWrapper.clientWidth, canvasWrapper.clientHeight, false);
  });

  renderer.domElement.addEventListener('click', pickBody);

  playPauseBtn.addEventListener('click', () => {
    running = !running;
    playPauseBtn.textContent = running ? 'Pause' : 'Play';
  });

  speedRange.addEventListener('input', (event) => {
    timeSpeed = parseFloat(event.target.value);
    updateSpeedLabel();
  });

  resetBtn.addEventListener('click', () => {
    restoreInitialSystem();
  });

  generateBtn.addEventListener('click', () => {
    setRandomSeed(randomSeedInput.value.trim());
    buildSolarSystem(parseInt(planetCountInput.value, 10));
  });

  applyVelocityBtn.addEventListener('click', applyVelocityFromInputs);
  setOrbitVelocityBtn.addEventListener('click', setOrbitVelocity);
  moveBodyBtn.addEventListener('click', moveBody);
  regenerateOrbitBtn.addEventListener('click', regenerateOrbitRing);
  nudgeButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const axis = button.dataset.axis;
      const step = Number(button.dataset.step);
      nudgeBody(axis, step);
    });
  });

  tabButtons.forEach(button => {
    button.addEventListener('click', () => {
      switchTab(button.dataset.tab);
    });
  });

  updateSpeedLabel();
  setRandomSeed(randomSeedInput.value.trim());
  buildSolarSystem(parseInt(planetCountInput.value, 10));
  requestAnimationFrame(animate);
}

initializeScene();
