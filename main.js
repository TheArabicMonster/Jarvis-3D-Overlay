import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import tmi from 'tmi.js';

// --- TWITCH CONFIGURATION ---
const twitchChannel = import.meta.env.VITE_TWITCH_CHANNEL;

if (twitchChannel) {
    const client = new tmi.Client({
        channels: [twitchChannel]
    });

    client.connect().catch(console.error);

    client.on('message', (channel, tags, message, self) => {
        if (self) return;
        const displayName = tags['display-name'] || tags['username'];
        triggerReaction(`${displayName}: ${message}`);
    });
} else {
    console.warn('Twitch channel not configured in .env file (VITE_TWITCH_CHANNEL). Chat features disabled.');
}

// --- SCENE SETUP ---
const scene = new THREE.Scene();

// Handle Background Mode (Transparent vs Solid)
const bgColor = import.meta.env.VITE_BG_COLOR || 'transparent';
const isTransparent = bgColor === 'transparent';

if (isTransparent) {
    scene.background = null; 
} else {
    scene.background = new THREE.Color(bgColor);
    document.body.style.backgroundColor = bgColor;
}

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.z = 5.5;

const renderer = new THREE.WebGLRenderer({ alpha: isTransparent, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
// Important for bloom intensity
renderer.toneMapping = THREE.ReinhardToneMapping;

// CRITICAL FIX FOR TRANSPARENCY WITH COMPOSER
if (isTransparent) {
    renderer.setClearColor(0x000000, 0);
}

document.getElementById('canvas-container').appendChild(renderer.domElement);

// --- POST PROCESSING (DEEP GLOW) ---
const renderScene = new RenderPass(scene, camera);

// FIX: Force Alpha Channel support in the Composer
const renderTarget = new THREE.WebGLRenderTarget(
    window.innerWidth, 
    window.innerHeight, 
    { 
        minFilter: THREE.LinearFilter, 
        magFilter: THREE.LinearFilter, 
        format: THREE.RGBAFormat, // Critical for transparency
        type: THREE.HalfFloatType, // Good for High Dynamic Range (HDR) bloom
        stencilBuffer: false
    }
);

const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    1.5,  // Strength
    0.4,  // Radius
    0.85  // Threshold
);

const composer = new EffectComposer(renderer, renderTarget);
composer.addPass(renderScene);
composer.addPass(bloomPass);

// --- REACTION SYSTEM ---
let excitement = 0; 

// --- CORE OBJECTS ---
const geometry = new THREE.IcosahedronGeometry(2, 2);
const material = new THREE.MeshBasicMaterial({ 
    color: 0x00ffff, 
    wireframe: true,
    transparent: true,
    opacity: 0.3
});
const core = new THREE.Mesh(geometry, material);
scene.add(core);

// 2. Inner Solid Core (RESTORED STANDARD VERSION)
const innerGeometry = new THREE.IcosahedronGeometry(1.2, 1);
const innerMaterial = new THREE.MeshBasicMaterial({
    color: 0x0088ff,
    wireframe: true,
    transparent: true,
    opacity: 0.8,
    side: THREE.DoubleSide
});
const innerCore = new THREE.Mesh(innerGeometry, innerMaterial);
scene.add(innerCore);

// Particles
const particlesGeometry = new THREE.BufferGeometry();
const particlesCount = 300;
const posArray = new Float32Array(particlesCount * 3);
for(let i = 0; i < particlesCount * 3; i++) {
    posArray[i] = (Math.random() - 0.5) * 12;
}
particlesGeometry.setAttribute('position', new THREE.BufferAttribute(posArray, 3));
const particlesMaterial = new THREE.PointsMaterial({
    size: 0.03,
    color: 0x00ffff,
    transparent: true,
    opacity: 0.4
});
const particlesMesh = new THREE.Points(particlesGeometry, particlesMaterial);
scene.add(particlesMesh);


// --- ORGANIC SATELLITES SYSTEM ---
function createGlowTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 64; canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 1)'); 
    gradient.addColorStop(0.2, 'rgba(0, 255, 255, 1)'); 
    gradient.addColorStop(0.5, 'rgba(0, 255, 255, 0.2)'); 
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)'); 
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(canvas);
}

const glowTexture = createGlowTexture();
const satRadius = 3.5;

class Satellite {
    constructor(startAngleX, startAngleY, speed) {
        this.pivot = new THREE.Object3D();
        this.pivot.rotation.x = startAngleX;
        this.pivot.rotation.y = startAngleY;
        scene.add(this.pivot);

        const material = new THREE.SpriteMaterial({ 
            map: glowTexture, 
            color: 0x00ffff, 
            transparent: true, 
            blending: THREE.AdditiveBlending 
        });
        this.sprite = new THREE.Sprite(material);
        this.sprite.scale.set(0.8, 0.8, 0.8);
        this.sprite.position.set(satRadius, 0, 0); 
        this.pivot.add(this.sprite);

        // Movement
        this.baseSpeed = speed;
        this.axisChangeRateX = (Math.random() * 0.2 + 0.1) * 0.2; 
        this.axisChangeRateY = (Math.random() * 0.2 + 0.1) * 0.2;
        this.timeOffset = Math.random() * 100;

        // Trail
        this.trailLength = 60;
        this.trailPositions = [];
        this.trailGeometry = new THREE.BufferGeometry();
        const positions = new Float32Array(this.trailLength * 3);
        this.trailGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        
        this.trailMaterial = new THREE.LineBasicMaterial({
            color: 0x00ffff,
            transparent: true,
            opacity: 0.25
        });
        this.trail = new THREE.Line(this.trailGeometry, this.trailMaterial);
        scene.add(this.trail);
    }

    update(time, reactionMult) {
        const currentSpeed = this.baseSpeed * reactionMult;
        this.pivot.rotation.z += currentSpeed;

        const driftX = Math.sin(time * this.axisChangeRateX + this.timeOffset) * 0.003 * reactionMult;
        const driftY = Math.cos(time * this.axisChangeRateY + this.timeOffset) * 0.003 * reactionMult;

        this.pivot.rotation.x += driftX;
        this.pivot.rotation.y += driftY;

        const worldPos = new THREE.Vector3();
        this.sprite.getWorldPosition(worldPos);
        this.updateTrail(worldPos.x, worldPos.y, worldPos.z);
    }

    updateTrail(x, y, z) {
        this.trailPositions.push({x, y, z});
        if (this.trailPositions.length > this.trailLength) {
            this.trailPositions.shift();
        }
        const positions = this.trail.geometry.attributes.position.array;
        for (let i = 0; i < this.trailPositions.length; i++) {
            const p = this.trailPositions[i];
            positions[i * 3] = p.x;
            positions[i * 3 + 1] = p.y;
            positions[i * 3 + 2] = p.z;
        }
        for (let i = this.trailPositions.length; i < this.trailLength; i++) {
             positions[i * 3] = x;
             positions[i * 3 + 1] = y;
             positions[i * 3 + 2] = z;
        }
        this.trail.geometry.attributes.position.needsUpdate = true;
    }
}

const satellites = [
    new Satellite(0, 0, 0.008),
    new Satellite(Math.PI/2, Math.PI/4, 0.01),
    new Satellite(Math.PI, -Math.PI/4, 0.006)
];


// --- INTERACTION LOGIC ---
function triggerReaction(text) {
    excitement = 1.0; 
    const msgContainer = document.getElementById('messages-container');
    const msgEl = document.createElement('div');
    msgEl.className = 'chat-message';
    msgEl.innerText = text;
    const randomOffset = (Math.random() - 0.5) * 100;
    msgEl.style.marginTop = `${randomOffset}px`;
    msgEl.style.marginLeft = `${randomOffset}px`;
    msgContainer.appendChild(msgEl);
    setTimeout(() => {
        if(msgEl.parentNode) msgEl.parentNode.removeChild(msgEl);
    }, 4000);
}

// --- ANIMATION LOOP ---
function animate() {
    requestAnimationFrame(animate);
    const time = Date.now() * 0.001;

    excitement *= 0.96; 
    const speedMult = 1 + (excitement * 5); 
    
    // Dynamic Bloom Strength based on excitement
    bloomPass.strength = 1.2 + (excitement * 2.5);

    if (excitement > 0.1) {
        core.material.color.setHex(0x00ffff);
        core.material.opacity = 0.3 + (excitement * 0.5);
        // RESTORED: Standard Material color manipulation
        innerCore.material.color.setHSL(0.5 + (excitement * 0.1), 1, 0.5 + (excitement * 0.5));
    } else {
        core.material.opacity = 0.3;
        innerCore.material.color.setHex(0x0088ff);
    }

    // Core Animation (Accelerated by excitement)
    core.rotation.y += 0.002 * speedMult;
    core.rotation.z += 0.001 * speedMult;
    innerCore.rotation.y -= 0.005 * speedMult;

    // Pulse core
    const scale = 1 + Math.sin(time * 2) * 0.03 + (excitement * 0.2);
    core.scale.set(scale, scale, scale);

    particlesMesh.rotation.y = time * 0.05 * speedMult;
    satellites.forEach(sat => sat.update(time, speedMult));

    // Use Composer instead of Renderer
    composer.render();
}

// --- INPUT HANDLING ---
const input = document.getElementById('chat-input');
const btn = document.getElementById('send-btn');
const debugContainer = document.getElementById('debug-controls');

function handleSend() {
    const text = input.value.trim();
    if (text) {
        triggerReaction(text);
        input.value = '';
    }
}

btn.addEventListener('click', handleSend);
input.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') handleSend();
});

window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'h') {
        debugContainer.classList.toggle('hidden');
    }
});

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
});

animate();