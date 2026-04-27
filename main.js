/**
 * main.js — 3D Transformation Lab
 *
 * Sections:
 *   1. State & History
 *   2. Dynamic UI (sliders / number inputs)
 *   3. Scene Setup (Three.js)
 *   4. Object Management
 *   5. Input Handlers (shape selector, OBJ upload)
 *   6. Utilities & Render Loop
 */

import * as THREE from 'three';
import { OBJLoader }     from 'three/addons/loaders/OBJLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Reflector }     from 'three/addons/objects/Reflector.js';

/* =============================================
   1. STATE & HISTORY
   ============================================= */
let state = { tx: 0, ty: 0, tz: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1 };
let history = [JSON.stringify(state)];
let historyIndex = 0;
let isProgrammaticChange = false;

function saveStateToHistory() {
    if (isProgrammaticChange) return;
    const currentStateStr = JSON.stringify(state);
    if (history[historyIndex] === currentStateStr) return;
    history = history.slice(0, historyIndex + 1);
    history.push(currentStateStr);
    historyIndex++;
}

function loadState(stateStr) {
    isProgrammaticChange = true;
    state = JSON.parse(stateStr);
    ['t', 'r', 's'].forEach(type => {
        ['x', 'y', 'z'].forEach(axis => {
            const val = state[`${type}${axis}`];
            document.getElementById(`${type}${axis}-slider`).value = val;
            document.getElementById(`${type}${axis}-num`).value   = val;
        });
    });
    applyTransformations();
    isProgrammaticChange = false;
}

document.getElementById('undoBtn').addEventListener('click', () => {
    if (historyIndex > 0) { historyIndex--; loadState(history[historyIndex]); }
});
document.getElementById('redoBtn').addEventListener('click', () => {
    if (historyIndex < history.length - 1) { historyIndex++; loadState(history[historyIndex]); }
});

/* =============================================
   2. DYNAMIC UI
   ============================================= */
const transformsParams = [
    { id: 't', name: 'Translation',    accent: 'tc-blue',   min: -10,   max: 10,   step: 0.1,  def: 0 },
    { id: 'r', name: 'Rotation (rad)', accent: 'tc-violet', min: -6.28, max: 6.28, step: 0.01, def: 0 },
    { id: 's', name: 'Scaling',        accent: 'tc-red',    min: 0.1,   max: 5,    step: 0.1,  def: 1 }
];

const container = document.getElementById('transforms-container');
transformsParams.forEach(group => {
    let html = `
    <div class="transform-card ${group.accent}">
        <label class="section-title clickable-label" id="label-${group.id}">
            ${group.name}
            <span class="label-hint">— click for info</span>
        </label>`;
    ['x', 'y', 'z'].forEach(axis => {
        const color = axis === 'x' ? '#e84545' : axis === 'y' ? '#2ecc71' : '#4f8ef7';
        html += `
        <div class="input-row">
            <span class="axis-label" style="color:${color}">${axis.toUpperCase()}</span>
            <input type="range"  id="${group.id}${axis}-slider"
                   min="${group.min}" max="${group.max}" step="${group.step}" value="${group.def}">
            <input type="number" id="${group.id}${axis}-num"
                   min="${group.min}" max="${group.max}" step="${group.step}" value="${group.def}">
        </div>`;
    });
    html += `</div>`;
    container.innerHTML += html;
});

// Click on labels → show popup (persistent)
transformsParams.forEach(group => {
    document.getElementById(`label-${group.id}`).addEventListener('click', () => {
        showTransformPopup(group.id, true);
    });
});

['t', 'r', 's'].forEach(type => {
    ['x', 'y', 'z'].forEach(axis => {
        const slider = document.getElementById(`${type}${axis}-slider`);
        const num    = document.getElementById(`${type}${axis}-num`);
        const prop   = `${type}${axis}`;

        slider.addEventListener('input', e => {
            num.value   = e.target.value;
            state[prop] = parseFloat(e.target.value);
            applyTransformations();
            // if popup already visible for this type, just refresh matrix live
            if (currentPopupType === type && document.getElementById('transform-popup').classList.contains('visible')) {
                refreshPopupMatrix(type);
                clearTimeout(popupTimer);
                popupTimer = setTimeout(() => {
                    if (!popupPersistent) document.getElementById('transform-popup').classList.remove('visible');
                }, 2800);
            } else {
                showTransformPopup(type, false);
            }
        });
        slider.addEventListener('change', saveStateToHistory);

        num.addEventListener('input', e => {
            slider.value = e.target.value;
            state[prop]  = parseFloat(e.target.value);
            applyTransformations();
            if (currentPopupType === type && document.getElementById('transform-popup').classList.contains('visible')) {
                refreshPopupMatrix(type);
            } else {
                showTransformPopup(type, false);
            }
        });
        num.addEventListener('change', saveStateToHistory);
    });
});

/* ── Transform Info Popup ── */

// Formats a 2D array of strings into a perfectly column-aligned matrix string
function formatMatrix(rows) {
    const colW = rows[0].map((_, ci) =>
        Math.max(...rows.map(r => r[ci].length))
    );
    return rows
        .map(row => '[ ' + row.map((v, ci) => v.padStart(colW[ci])).join('   ') + ' ]')
        .join('\n');
}

// Returns live popup content using current state values
function getPopupContent(type) {
    const f = v => parseFloat(v).toFixed(2);

    const STATIC = {
        t: {
            title: '<span>Translation</span>: Shifting Reality',
            desc:  'Translation slides an object from point A to B in 3D space — pure displacement along X, Y, Z axes without changing shape, size, or orientation.',
            matrixLabel: 'Translation Matrix  T(tx, ty, tz):'
        },
        r: {
            title: '<span>Rotation</span>: Spinning the Perspective',
            desc:  'Rotation changes orientation by computing sin and cos of angle θ, orbiting the object around a chosen axis — Pitch (X), Yaw (Y), or Roll (Z).',
            matrixLabel: `Rotation Matrix  Y-Axis  θ = ${f(state.ry)} rad:`
        },
        s: {
            title: '<span>Scaling</span>: Expanding Dimensions',
            desc:  'Scaling manipulates volume and size — inflate uniformly, shrink to micro-scale, or stretch non-uniformly along a single axis to distort proportions.',
            matrixLabel: 'Scale Matrix  S(sx, sy, sz):'
        }
    };

    const matrices = {
        t: () => formatMatrix([
            [ '1',       '0',       '0',       f(state.tx) ],
            [ '0',       '1',       '0',       f(state.ty) ],
            [ '0',       '0',       '1',       f(state.tz) ],
            [ '0',       '0',       '0',       '1.00'      ]
        ]),
        r: () => formatMatrix([
            [  f( Math.cos(state.ry)), '0', f( Math.sin(state.ry)), '0' ],
            [  '0',                    '1', '0',                    '0' ],
            [  f(-Math.sin(state.ry)), '0', f( Math.cos(state.ry)), '0' ],
            [  '0',                    '0', '0',                    '1' ]
        ]),
        s: () => formatMatrix([
            [ f(state.sx), '0',          '0',          '0'    ],
            [ '0',          f(state.sy), '0',          '0'    ],
            [ '0',          '0',          f(state.sz), '0'    ],
            [ '0',          '0',          '0',          '1.00' ]
        ])
    };

    return {
        ...STATIC[type],
        matrix: matrices[type]()
    };
}

// Only update the matrix block (called on every slider input)
function refreshPopupMatrix(type) {
    const { matrix, matrixLabel } = getPopupContent(type);
    document.getElementById('tp-matrix').textContent       = matrix;
    document.getElementById('tp-matrix-label').textContent = matrixLabel;
}

let popupTimer = null;
let popupPersistent  = false;
let currentPopupType = null;

function showTransformPopup(type, persistent = false) {
    const content = getPopupContent(type);
    const popup   = document.getElementById('transform-popup');
    currentPopupType = type;
    document.getElementById('tp-title').innerHTML          = content.title;
    document.getElementById('tp-desc').textContent         = content.desc;
    document.getElementById('tp-matrix-label').textContent = content.matrixLabel;
    document.getElementById('tp-matrix').textContent       = content.matrix;
    popup.classList.add('visible');
    popupPersistent = persistent;
    clearTimeout(popupTimer);
    if (!persistent) {
        popupTimer = setTimeout(() => {
            if (!popupPersistent) popup.classList.remove('visible');
        }, 2800);
    }
}

// Close button
document.getElementById('tp-close').addEventListener('click', () => {
    clearTimeout(popupTimer);
    popupPersistent  = false;
    currentPopupType = null;
    document.getElementById('transform-popup').classList.remove('visible');
});



/* =============================================
   3. SCENE SETUP
   ============================================= */
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xc8cde8);
scene.fog = new THREE.FogExp2(0xc8cde8, 0.022);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(8, 8, 10);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type    = THREE.PCFSoftShadowMap;
renderer.toneMapping       = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
document.body.appendChild(renderer.domElement);

// Orbital camera controls
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance   = 3;
controls.maxDistance   = 40;
controls.target.set(0, 0, 0);
controls.update();

// Camera lock toggle
let isCamLocked = false;
const lockCamBtn = document.getElementById('lockCamBtn');
lockCamBtn.addEventListener('click', () => {
    isCamLocked      = !isCamLocked;
    controls.enabled = !isCamLocked;
    lockCamBtn.innerText = isCamLocked ? '🔒 Camera Locked' : '🔓 Camera Unlocked';
    lockCamBtn.style.cssText = isCamLocked
        ? 'background:rgba(232,69,69,0.15);color:#e84545;border-color:rgba(232,69,69,0.4)'
        : '';
});

// ── Lighting ────────────────────────────────
// Soft ambient
scene.add(new THREE.AmbientLight(0xc4d0ff, 0.55));

// Key light (top-right, casts shadows)
const keyLight = new THREE.DirectionalLight(0xffffff, 1.2);
keyLight.position.set(12, 18, 10);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near   = 0.5;
keyLight.shadow.camera.far    = 60;
keyLight.shadow.camera.left   = -15;
keyLight.shadow.camera.right  = 15;
keyLight.shadow.camera.top    = 15;
keyLight.shadow.camera.bottom = -15;
keyLight.shadow.bias          = -0.0005;
keyLight.shadow.radius        = 3;
scene.add(keyLight);

// Fill light (cool blue, left)
const fillLight = new THREE.DirectionalLight(0x4f8ef7, 0.45);
fillLight.position.set(-10, 6, -8);
scene.add(fillLight);

// Rim light (warm violet, behind)
const rimLight = new THREE.DirectionalLight(0x9b6dff, 0.35);
rimLight.position.set(0, 4, -14);
scene.add(rimLight);

// ── Grid ────────────────────────────────────
const gridHelper = new THREE.GridHelper(24, 24, 0x7c3aed, 0xc4c8e8);
gridHelper.material.transparent = true;
gridHelper.material.opacity     = 0.35;
gridHelper.position.y           = 0.001;
scene.add(gridHelper);
scene.add(new THREE.AxesHelper(10));

// ── Reflective ground plane ──────────────────
const groundMirror = new Reflector(
    new THREE.PlaneGeometry(40, 40),
    {
        clipBias:      0.003,
        textureWidth:  window.innerWidth  * renderer.getPixelRatio(),
        textureHeight: window.innerHeight * renderer.getPixelRatio(),
        color:         0xc8d0f0
    }
);
groundMirror.rotation.x = -Math.PI / 2;
groundMirror.position.y = -0.01;
scene.add(groundMirror);

// Semi-transparent shadow-receiver below the mirror
const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40),
    new THREE.ShadowMaterial({ opacity: 0.18, transparent: true })
);
shadowPlane.rotation.x  = -Math.PI / 2;
shadowPlane.position.y  = 0;
shadowPlane.receiveShadow = true;
scene.add(shadowPlane);

// Coordinate labels overlaid on the canvas
const labelsContainer = document.getElementById('labels-container');
const labels = [];
for (let i = -10; i <= 10; i += 5) {
    if (i === 0) continue;
    labels.push(createLabel(i.toString(), new THREE.Vector3(i, 0, 0)));
    labels.push(createLabel(i.toString(), new THREE.Vector3(0, 0, i)));
}
labels.push(createLabel('X', new THREE.Vector3(10.5, 0,    0)));
labels.push(createLabel('Y', new THREE.Vector3(0,    10.5, 0)));
labels.push(createLabel('Z', new THREE.Vector3(0,    0,    10.5)));

function createLabel(text, position) {
    const el = document.createElement('div');
    el.className   = 'coord-label';
    el.textContent = text;
    labelsContainer.appendChild(el);
    return { element: el, position };
}

function updateLabels() {
    labels.forEach(label => {
        const vector = label.position.clone();
        vector.project(camera);
        if (vector.z > 1) { label.element.style.display = 'none'; return; }
        label.element.style.display = 'block';
        label.element.style.left = `${(vector.x * 0.5 + 0.5) * window.innerWidth}px`;
        label.element.style.top  = `${(vector.y * -0.5 + 0.5) * window.innerHeight}px`;
    });
}

/* =============================================
   4. OBJECT MANAGEMENT
   ============================================= */
const mainGroup  = new THREE.Group();
const innerGroup = new THREE.Group();
mainGroup.add(innerGroup);
scene.add(mainGroup);

const defaultMat = new THREE.MeshStandardMaterial({
    color:     0x4f8ef7,
    roughness: 0.25,
    metalness: 0.55,
    envMapIntensity: 0.8,
    side: THREE.DoubleSide
});

function clearObject() {
    while (innerGroup.children.length > 0) innerGroup.remove(innerGroup.children[0]);
}

function normalizeAndCenter(obj) {
    const box    = new THREE.Box3().setFromObject(obj);
    const size   = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    obj.position.sub(center);
    const maxDim = Math.max(size.x, size.y, size.z);
    if (maxDim > 0) innerGroup.scale.setScalar(4.0 / maxDim);
    // enable shadows on every mesh
    obj.traverse(child => {
        if (child.isMesh) {
            child.castShadow    = true;
            child.receiveShadow = true;
        }
    });
    innerGroup.add(obj);
    applyTransformations();
}

function applyTransformations() {
    mainGroup.position.set(state.tx, state.ty, state.tz);
    mainGroup.rotation.set(state.rx, state.ry, state.rz);
    mainGroup.scale.set(state.sx, state.sy, state.sz);
}

/* =============================================
   5. INPUT HANDLERS
   ============================================= */

// Shape selector
document.getElementById('shapeSelector').addEventListener('change', e => {
    const val = e.target.value;
    const dz  = document.getElementById('dropZone');

    if (val === 'custom') {
        dz.style.display = 'block';
    } else {
        dz.style.display = 'none';
        clearObject();
        let geo;
        if (val === 'box')    geo = new THREE.BoxGeometry(1, 1, 1);
        if (val === 'sphere') geo = new THREE.SphereGeometry(0.7, 32, 32);
        if (val === 'torus')  geo = new THREE.TorusKnotGeometry(0.5, 0.15, 100, 16);
        normalizeAndCenter(new THREE.Mesh(geo, defaultMat));
    }
});

// OBJ drag-and-drop / file picker
const dz = document.getElementById('dropZone');
const fi = document.getElementById('fileInput');

dz.addEventListener('click', () => fi.click());
dz.addEventListener('dragover',  e => { e.preventDefault(); dz.style.borderColor = 'var(--accent)'; });
dz.addEventListener('dragleave', ()  => { dz.style.borderColor = 'var(--border-color)'; });
dz.addEventListener('drop', e => {
    e.preventDefault();
    dz.style.borderColor = 'var(--border-color)';
    if (e.dataTransfer.files.length) handleFile(e.dataTransfer.files[0]);
});
fi.addEventListener('change', e => { if (e.target.files.length) handleFile(e.target.files[0]); });

function handleFile(file) {
    const reader = new FileReader();
    reader.onload = e => {
        clearObject();
        const loader = new OBJLoader();
        const obj    = loader.parse(e.target.result);
        obj.traverse(child => {
            if (child.isMesh && (!child.material || Object.keys(child.material).length === 0))
                child.material = defaultMat;
        });
        normalizeAndCenter(obj);
    };
    reader.readAsText(file);
}

/* =============================================
   6. UTILITIES & RENDER LOOP
   ============================================= */

// Reset button
document.getElementById('resetBtn').addEventListener('click', () => {
    loadState(JSON.stringify({ tx: 0, ty: 0, tz: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1 }));
    saveStateToHistory();
    camera.position.set(8, 8, 10);
    controls.target.set(0, 0, 0);
});

// Save / export button
document.getElementById('saveBtn').addEventListener('click', () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(state, null, 2));
    const dl = document.createElement('a');
    dl.setAttribute('href', dataStr);
    dl.setAttribute('download', 'transformations_config.json');
    document.body.appendChild(dl);
    dl.click();
    dl.remove();
});

// Theme toggle
document.getElementById('themeBtn').addEventListener('click', () => {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    document.documentElement.setAttribute('data-theme', isDark ? 'light' : 'dark');
    const bgColor = isDark ? 0xc8cde8 : 0x080b12;
    scene.background = new THREE.Color(bgColor);
    scene.fog        = new THREE.FogExp2(bgColor, isDark ? 0.022 : 0.016);
    gridHelper.material.color.setHex(isDark ? 0x7c3aed : 0x4f8ef7);
    gridHelper.material.opacity = isDark ? 0.35 : 0.2;
    groundMirror.material.uniforms.color.value.setHex(isDark ? 0xc8d0f0 : 0x050810);
    shadowPlane.material.opacity = isDark ? 0.18 : 0.35;
    keyLight.intensity  = isDark ? 1.2  : 0.8;
    fillLight.intensity = isDark ? 0.45 : 0.3;
    rimLight.intensity  = isDark ? 0.35 : 0.5;
});

// Responsive resize
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    groundMirror.getRenderTarget().setSize(
        window.innerWidth  * renderer.getPixelRatio(),
        window.innerHeight * renderer.getPixelRatio()
    );
});

// Render loop
function animate() {
    requestAnimationFrame(animate);
    controls.update();
    updateLabels();
    renderer.render(scene, camera);
}

// Boot: load default cube and start loop
clearObject();
normalizeAndCenter(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), defaultMat));
animate();
