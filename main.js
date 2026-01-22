import * as THREE from 'three';

// --- SCENE SETUP ---
const scene = new THREE.Scene();
scene.background = null; 

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.z = 5.5;

const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.getElementById('canvas-container').appendChild(renderer.domElement);

// --- REACTION SYSTEM ---
// Controls the "excitement" level of the AI
let excitement = 0; // 0.0 (Calm) to 1.0 (Full Reaction)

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
        // Boost speed based on reaction multiplier (excitement)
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
    // 1. Maximize excitement
    excitement = 1.0; 

    // 2. Spawn HTML Floating Message
    const msgContainer = document.getElementById('messages-container');
    const msgEl = document.createElement('div');
    msgEl.className = 'chat-message';
    msgEl.innerText = text;
    
    // Random position offset so they don't stack perfectly
    const randomOffset = (Math.random() - 0.5) * 100;
    msgEl.style.marginTop = `${randomOffset}px`;
    msgEl.style.marginLeft = `${randomOffset}px`;

    msgContainer.appendChild(msgEl);

    // Remove after animation (4s)
    setTimeout(() => {
        if(msgEl.parentNode) msgEl.parentNode.removeChild(msgEl);
    }, 4000);
}

// --- ANIMATION LOOP ---
function animate() {
    requestAnimationFrame(animate);
    const time = Date.now() * 0.001;

    // Decay excitement slowly (returns to 0)
    excitement *= 0.96; // Adjust this value to make the reaction last longer/shorter

    // Calculate Dynamic Multipliers
    // Speed: 1x when calm, up to 4x when excited
    const speedMult = 1 + (excitement * 5); 
    
    // Color: Interploate from Cyan (0x00ffff) to White (0xffffff) or Orange (0xffaa00)
    // We'll just boost brightness for now
    if (excitement > 0.1) {
        core.material.color.setHex(0x00ffff);
        core.material.opacity = 0.3 + (excitement * 0.5); // Pulse opacity
        innerCore.material.color.setHSL(0.5 + (excitement * 0.1), 1, 0.5 + (excitement * 0.5)); // Shift towards blue-white
    } else {
        core.material.opacity = 0.3;
        innerCore.material.color.setHex(0x0088ff);
    }


    // Core Animation (Accelerated by excitement)
    core.rotation.y += 0.002 * speedMult;
    core.rotation.z += 0.001 * speedMult;
    innerCore.rotation.y -= 0.005 * speedMult;

    // Pulse core
    const scale = 1 + Math.sin(time * 2) * 0.03 + (excitement * 0.2); // Pulse harder when excited
    core.scale.set(scale, scale, scale);

    // Particles rotation
    particlesMesh.rotation.y = time * 0.05 * speedMult;

    // Update Satellites
    satellites.forEach(sat => sat.update(time, speedMult));

    renderer.render(scene, camera);
}

// --- INPUT HANDLING ---
const input = document.getElementById('chat-input');
const btn = document.getElementById('send-btn');
const debugContainer = document.getElementById('debug-controls');

// Send Message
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

// Toggle Menu
window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'h') {
        debugContainer.classList.toggle('hidden');
    }
});


// Resize Handler
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();