import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

// --- Configuration ---
const CONFIG = {
  baseColor: new THREE.Color(0x00aaff), // Jarvis Cyan
  activeColor: new THREE.Color(0xffaa00), // Warning/Active Orange
  decayRate: 2.0, // How fast excitement drops
  baseSpeed: 0.2,
  activityMultiplier: 5.0
};

// --- Scene Setup ---
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.z = 4;

// --- Renderer Setup (Robust & Accessible) ---
// Explicitly requesting a context that is compatible with older hardware/drivers
const renderer = new THREE.WebGLRenderer({ 
  alpha: true, 
  antialias: true,
  powerPreference: "high-performance",
  failIfMajorPerformanceCaveat: false
});

renderer.domElement.setAttribute('aria-label', '3D abstract visualization of AI activity');
renderer.domElement.setAttribute('role', 'img'); 
document.body.appendChild(renderer.domElement);
const canvas = renderer.domElement;

renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

// --- Post-Processing (Deep Glow) ---
const composer = new EffectComposer(renderer);

const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);

// Glow Settings (Refined for Clarity + Glow)
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  1.0,  // Strength - balanced
  0.3,  // Radius - tighter spread
  0.85  // Threshold - only bright parts glow
);
composer.addPass(bloomPass);

const outputPass = new OutputPass();
composer.addPass(outputPass);

// --- State Management ---
const state = {
  activity: 0.0, // 0.0 to 1.0
  targetActivity: 0.0,
  lastMessageTime: 0
};

// --- Shaders (Jarvis / Tech Style) ---

const vertexShader = `
  varying vec3 vNormal;
  varying vec3 vPosition;
  varying vec2 vUv;

  void main() {
    vNormal = normalize(normalMatrix * normal);
    vPosition = position;
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = `
  uniform float uTime;
  uniform float uActivity;
  uniform vec3 uBaseColor;
  uniform vec3 uActiveColor;
  
  varying vec3 vNormal;
  varying vec3 vPosition;
  varying vec2 vUv;

  void main() {
    // 1. Fresnel Effect (Rim Lighting) - Sharpened
    vec3 normal = normalize(vNormal);
    vec3 viewDirection = vec3(0.0, 0.0, 1.0); 
    float fresnel = pow(1.0 - abs(dot(normal, viewDirection)), 3.0); // Higher power = thinner rim
    
    // 2. Tech Grid / Scanlines - Higher contrast
    float scanline = sin(vPosition.y * 20.0 + uTime * 2.0) * 0.1 + 0.9;
    float gridX = step(0.97, fract(vUv.x * 20.0)); // Thinner lines
    float gridY = step(0.97, fract(vUv.y * 20.0));
    float grid = max(gridX, gridY);

    // 3. Color Mixing
    vec3 baseColor = mix(uBaseColor, uActiveColor, uActivity);
    
    // 4. Intensity Management
    // We boost the intensity specifically on the grid and fresnel to trigger bloom
    // while keeping the base faces darker.
    float edgeIntensity = (fresnel + grid * 1.5) * (1.0 + uActivity * 2.0);
    vec3 finalColor = baseColor * (0.5 + edgeIntensity * 2.5); // Edges get > 1.0 brightness
    
    float alpha = clamp(fresnel * 0.5 + grid + 0.1, 0.0, 1.0);
    
    gl_FragColor = vec4(finalColor, alpha * (0.3 + uActivity * 0.4)); 
  }
`;

// --- Meshes ---

// 1. Central Core (Icosahedron)
const coreGeometry = new THREE.IcosahedronGeometry(1.2, 2);
const coreMaterial = new THREE.ShaderMaterial({
  vertexShader,
  fragmentShader,
  uniforms: {
    uTime: { value: 0 },
    uActivity: { value: 0 },
    uBaseColor: { value: CONFIG.baseColor },
    uActiveColor: { value: CONFIG.activeColor }
  },
  transparent: true,
  wireframe: true, // Wireframe looks more technical
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending
});
const core = new THREE.Mesh(coreGeometry, coreMaterial);
scene.add(core);

// 2. Inner Solid Core (for depth)
const innerGeometry = new THREE.IcosahedronGeometry(0.8, 4);
const innerMaterial = new THREE.MeshBasicMaterial({ 
  color: 0x001133, 
  wireframe: false,
  transparent: true,
  opacity: 0.8
});
const innerCore = new THREE.Mesh(innerGeometry, innerMaterial);
scene.add(innerCore);

// --- Luminous Orbiters (Light Trails) ---
const orbiters = [];

class Orbiter {
  constructor(radius, speed, axis) {
    this.radius = radius;
    this.speed = speed;
    this.targetSpeed = speed; // For smooth transition
    this.axis = axis;
    this.targetAxis = axis.clone(); // For smooth transition
    this.angle = Math.random() * Math.PI * 2;
    
    // Head Sphere (The "Source")
    this.headGeo = new THREE.SphereGeometry(0.08, 16, 16);
    this.headMat = new THREE.MeshBasicMaterial({ 
      color: 0xccffff, // Very bright cyan
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending // Glows
    });
    this.head = new THREE.Mesh(this.headGeo, this.headMat);
    scene.add(this.head);

    // Tail (Array of fading spheres)
    this.tailLength = 20;
    this.tailMeshes = [];
    this.history = []; // Stores positions

    const tailBaseGeo = new THREE.SphereGeometry(0.06, 8, 8);
    
    for (let i = 0; i < this.tailLength; i++) {
      const scale = 1.0 - (i / this.tailLength); // Shrink
      const opacity = 0.6 * (1.0 - (i / this.tailLength)); // Fade

      const mesh = new THREE.Mesh(tailBaseGeo, new THREE.MeshBasicMaterial({
        color: 0x00aaff,
        transparent: true,
        opacity: opacity,
        blending: THREE.AdditiveBlending
      }));
      
      mesh.scale.setScalar(scale);
      scene.add(mesh);
      this.tailMeshes.push(mesh);
      
      // Initialize history at 0,0,0 (will snap in first frame)
      this.history.push(new THREE.Vector3());
    }
  }

  update(delta, activity) {
    // Smoothly interpolate towards target values
    const lerpFactor = 2.0 * delta; // Adjust smoothness speed
    
    this.speed = THREE.MathUtils.lerp(this.speed, this.targetSpeed, lerpFactor);
    this.axis.lerp(this.targetAxis, lerpFactor).normalize();

    // 1. Move Head
    this.angle += delta * (this.speed + activity * 1.5);
    
    // Calculate position on a circle rotated by 'axis'
    const basePos = new THREE.Vector3(Math.cos(this.angle) * this.radius, Math.sin(this.angle) * this.radius, 0);
    
    // Robust 3D rotation:
    const up = new THREE.Vector3(0, 1, 0);
    const quaternion = new THREE.Quaternion().setFromUnitVectors(up, this.axis);
    basePos.applyQuaternion(quaternion);

    this.head.position.copy(basePos);

    // 2. Update Tail
    // Shift history
    this.history.unshift(this.head.position.clone());
    if (this.history.length > this.tailLength) this.history.pop();

    // Update meshes to match history
    for (let i = 0; i < this.tailMeshes.length; i++) {
      if (this.history[i]) {
        this.tailMeshes[i].position.copy(this.history[i]);
      }
    }
  }

  changeTrajectory() {
    // Set new targets instead of snapping immediately
    this.targetAxis = new THREE.Vector3(Math.random()-0.5, Math.random()-0.5, Math.random()-0.5).normalize();
    // Reduced speed range for "less fast" movement (was 0.5-1.0, now 0.3-0.7)
    this.targetSpeed = 0.3 + Math.random() * 0.4;
  }
}

// Create 3 Orbiters
for (let i = 0; i < 3; i++) {
  const axis = new THREE.Vector3(Math.random()-0.5, Math.random()-0.5, Math.random()-0.5).normalize();
  orbiters.push(new Orbiter(1.8, 0.5 + Math.random() * 0.5, axis));
}


// --- Chat Simulation UI (The "Toggle Window") ---
function createChatSimulator() {
  const container = document.createElement('aside'); // Semantic HTML
  container.setAttribute('aria-label', 'Chat Simulator Debug Tool');
  Object.assign(container.style, {
    position: 'absolute',
    bottom: '20px',
    left: '20px',
    padding: '15px',
    background: 'rgba(0, 10, 20, 0.9)',
    border: '1px solid #00aaff',
    borderRadius: '4px',
    fontFamily: 'Segoe UI, monospace',
    color: '#00aaff',
    zIndex: 1000,
    width: '300px',
    boxShadow: '0 0 10px rgba(0, 170, 255, 0.3)'
  });

  const title = document.createElement('h2'); // Semantic Heading
  title.innerText = "JARVIS CHAT LINK // SIMULATION";
  Object.assign(title.style, {
    margin: '0 0 10px 0',
    fontSize: '12px',
    fontWeight: 'bold',
    letterSpacing: '1px',
    borderBottom: '1px solid rgba(0, 170, 255, 0.3)',
    paddingBottom: '5px',
    color: '#00aaff' // Ensure inherit
  });
  container.appendChild(title);

  const input = document.createElement('input');
  input.setAttribute('aria-label', 'Message content'); // Accessibility Label
  Object.assign(input.style, {
    width: '65%',
    padding: '8px',
    background: 'rgba(0,0,0,0.6)',
    border: '1px solid #0055aa',
    color: '#fff',
    marginRight: '5px',
    borderRadius: '2px',
    outline: 'none'
  });
  input.placeholder = "Simulate message...";
  
  const btn = document.createElement('button');
  btn.innerText = "SEND";
  Object.assign(btn.style, {
    width: '30%',
    padding: '8px',
    background: 'rgba(0, 170, 255, 0.2)',
    border: '1px solid #00aaff',
    color: '#00aaff',
    fontWeight: 'bold',
    cursor: 'pointer',
    borderRadius: '2px',
    transition: 'all 0.2s'
  });
  
  btn.onmouseover = () => {
    btn.style.background = '#00aaff';
    btn.style.color = '#000';
  };
  btn.onmouseout = () => {
    btn.style.background = 'rgba(0, 170, 255, 0.2)';
    btn.style.color = '#00aaff';
  };

  container.appendChild(input);
  container.appendChild(btn);
  document.body.appendChild(container);

  // Logic
  const triggerMessage = (text) => {
    if (!text) return;
    console.log("Chat received:", text);
    
    // Flash effect based on text length
    state.activity = 1.0; 
    
    // Randomize one orbiter's trajectory
    if (orbiters.length > 0) {
      const randomIdx = Math.floor(Math.random() * orbiters.length);
      orbiters[randomIdx].changeTrajectory();
    }
  };

  btn.addEventListener('click', () => {
    triggerMessage(input.value);
    input.value = '';
  });

  input.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      triggerMessage(input.value);
      input.value = '';
    }
  });
}

createChatSimulator();


// --- Animation Loop ---
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  
  const delta = clock.getDelta();
  const elapsedTime = clock.getElapsedTime();
  
  // 1. Decay Activity
  state.activity = THREE.MathUtils.lerp(state.activity, 0, delta * CONFIG.decayRate);

  // 2. Update Core Uniforms
  coreMaterial.uniforms.uTime.value = elapsedTime;
  coreMaterial.uniforms.uActivity.value = state.activity;

  // 3. Rotate Core
  // Spin faster when active
  const currentSpeed = CONFIG.baseSpeed + (state.activity * CONFIG.activityMultiplier);
  core.rotation.y += delta * currentSpeed;
  core.rotation.z += delta * (currentSpeed * 0.5);
  
  // Pulse Inner Core Color
  const targetColor = new THREE.Color().lerpColors(CONFIG.baseColor, CONFIG.activeColor, state.activity);
  innerMaterial.color.copy(targetColor);

  // 4. Update Orbiters (Light Trails)
  orbiters.forEach((orbiter) => {
    orbiter.update(delta, state.activity);
  });

  composer.render();
}

animate();

// --- Resize Handler ---
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});