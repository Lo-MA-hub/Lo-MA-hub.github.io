const container = document.querySelector('#three-viewer');
const fallback = document.querySelector('#viewer-fallback');
const loadButton = document.querySelector('#load-viewer');
const viewButtons = document.querySelector('#view-buttons');
const viewerStatus = document.querySelector('#viewer-status');
const form = document.querySelector('#upload-form');
const input = document.querySelector('#floorplan-input');
const submitButton = document.querySelector('#reconstruct-button');
const resetButton = document.querySelector('#restore-reference');
const uploadNote = document.querySelector('#upload-note');
let viewer;
let viewerPending;
let reference;
let currentScene;
let showingUpload = false;

loadButton.hidden = false;
if (['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
    document.querySelector('#local-upload').hidden = false;
}

function showPreview(message = 'Reference scene · Blender preview') {
    container.hidden = true;
    fallback.hidden = false;
    viewButtons.hidden = true;
    loadButton.hidden = false;
    viewerStatus.textContent = message;
}

function showModel() {
    container.hidden = false;
    fallback.hidden = true;
    viewButtons.hidden = false;
    loadButton.hidden = true;
    viewer.resize();
    viewerStatus.textContent = showingUpload
        ? 'Uploaded floorplan · Drag to rotate'
        : 'Reference scene · Simplified 3D model · Drag to rotate';
}

function handleContextLoss(event) {
    event.preventDefault();
    viewer.destroy();
    viewer = undefined;
    showPreview('3D rendering was interrupted. The Blender preview is available.');
}

function prepareViewer() {
    viewerPending ??= startViewer().finally(() => { viewerPending = undefined; });
    return viewerPending;
}

async function startViewer() {
    try {
        if (!reference) {
            const response = await fetch('assets/floorplan-sample.json');
            if (!response.ok) throw new Error('Reference geometry could not be loaded');
            reference = await response.json();
            currentScene = reference;
        }
        if (!viewer) {
            const [THREE, { OrbitControls }] = await Promise.all([
                import('three'),
                import('./vendor/OrbitControls.js')
            ]);
            viewer = createViewer(THREE, OrbitControls);
            viewer.setScene(currentScene);
        }
        return true;
    } catch {
        viewer?.destroy();
        viewer = undefined;
        showPreview('The interactive 3D viewer could not start. The Blender preview is available.');
        return false;
    }
}

loadButton.addEventListener('click', async () => {
    loadButton.disabled = true;
    viewerStatus.textContent = 'Loading the 3D viewer…';
    if (await prepareViewer()) {
        const restoreFocus = document.activeElement === loadButton;
        showModel();
        if (restoreFocus || document.activeElement === document.body) viewButtons.querySelector('button').focus();
    }
    loadButton.disabled = false;
});

viewButtons.addEventListener('click', event => {
    const button = event.target.closest('button[data-view]');
    if (!button) return;
    if (button.dataset.view === 'preview') {
        showPreview();
        loadButton.focus();
        return;
    }
    viewer.setView(button.dataset.view === 'top' ? 'top' : 'iso');
});

form.addEventListener('submit', async event => {
    event.preventDefault();
    const file = input.files[0];
    if (!file || !/\.(png|jpe?g|webp)$/i.test(file.name)) {
        uploadNote.textContent = 'Choose a PNG, JPG, or WebP image.';
        return;
    }

    uploadNote.textContent = 'Preparing the 3D viewer…';
    input.disabled = submitButton.disabled = resetButton.disabled = loadButton.disabled = true;
    try {
        if (!(await prepareViewer())) {
            uploadNote.textContent = 'The 3D viewer needs to start before a new model can be displayed.';
            return;
        }
        uploadNote.textContent = 'Processing the image with the local CubiCasa5K model…';
        const body = new FormData();
        body.append('file', file);
        const response = await fetch('http://127.0.0.1:8000/api/reconstruct', { method: 'POST', body });
        if (!response.ok) throw new Error('Local inference request failed');
        const result = await response.json();
        if (!(result.width > 0 && result.height > 0) || !Array.isArray(result.walls) || !Array.isArray(result.furniture)) {
            throw new Error('Invalid reconstruction geometry');
        }
        if (!viewer && !(await prepareViewer())) {
            uploadNote.textContent = 'The model was reconstructed, but the browser lost its 3D renderer.';
            return;
        }
        viewer.setScene(result);
        currentScene = result;
        showingUpload = true;
        showModel();
        uploadNote.textContent = 'The viewer now shows your uploaded floorplan.';
    } catch {
        uploadNote.textContent = 'Could not reconstruct the image. Check that the local inference service is running and try again.';
    } finally {
        input.disabled = submitButton.disabled = resetButton.disabled = loadButton.disabled = false;
    }
});

form.addEventListener('reset', () => {
    currentScene = reference;
    showingUpload = false;
    if (viewer) {
        viewer.setScene(reference);
        showModel();
    } else {
        showPreview();
    }
    uploadNote.textContent = 'Reference scene restored.';
});

function createViewer(THREE, OrbitControls) {
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0xebe3d8);
    renderer.domElement.setAttribute('aria-hidden', 'true');

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-10, 10, 7, -7, .1, 120);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.maxPolarAngle = Math.PI / 2.01;
    controls.minZoom = .6;
    controls.maxZoom = 4;
    renderer.domElement.style.touchAction = 'pan-y';
    const model = new THREE.Group();
    const key = new THREE.DirectionalLight(0xfff4e7, 2.5);
    key.position.set(7, 12, 8);
    scene.add(model, key, new THREE.HemisphereLight(0xffffff, 0x958577, 2));

    const wallMaterial = new THREE.MeshStandardMaterial({ color: 0xe0dbd4, roughness: .85 });
    const floorMaterial = new THREE.MeshStandardMaterial({ color: 0xd0b595, roughness: 1 });
    const furnitureMaterial = new THREE.MeshStandardMaterial({ color: 0x8ca5a5, roughness: .8 });
    const windowMaterial = new THREE.MeshStandardMaterial({ color: 0x528797, roughness: .75 });
    const doorMaterial = new THREE.MeshStandardMaterial({ color: 0x996540, roughness: .9 });

    function render() {
        if (!container.hidden) renderer.render(scene, camera);
    }

    function resize() {
        const { width, height } = container.getBoundingClientRect();
        if (!(width && height)) return;
        const aspect = width / height;
        const halfHeight = Math.max(8.25, 10 / aspect);
        camera.left = -halfHeight * aspect;
        camera.right = halfHeight * aspect;
        camera.top = halfHeight;
        camera.bottom = -halfHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(width, height, false);
        render();
    }

    function setView(view) {
        if (view === 'top') camera.position.set(0, 29, .01);
        else camera.position.set(19, 20, 24);
        camera.zoom = 1;
        camera.updateProjectionMatrix();
        controls.target.set(0, 0, 0);
        controls.update();
        for (const button of viewButtons.querySelectorAll('[aria-pressed]')) {
            button.setAttribute('aria-pressed', String(button.dataset.view === view));
        }
        render();
    }

    function box(width, height, depth, x, y, z, material, angle = 0) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
        mesh.position.set(x, y, z);
        mesh.rotation.y = angle;
        model.add(mesh);
    }

    function clearModel() {
        for (const mesh of model.children) mesh.geometry.dispose();
        model.clear();
    }

    function setScene(data) {
        clearModel();
        const scale = 15 / Math.max(data.width, data.height);
        const x = value => (value - data.width / 2) * scale;
        const z = value => (value - data.height / 2) * scale;
        const wallHeight = 1.45;
        box(data.width * scale, .15, data.height * scale, 0, -.08, 0, floorMaterial);
        for (const { points, thickness } of data.walls) {
            const segmentCount = thickness === undefined && points.length > 2 ? points.length : points.length - 1;
            for (let i = 0; i < segmentCount; i++) {
                const [x1, z1] = points[i];
                const [x2, z2] = points[(i + 1) % points.length];
                const dx = (x2 - x1) * scale;
                const dz = (z2 - z1) * scale;
                const length = Math.hypot(dx, dz);
                if (length < .04) continue;
                box(length, wallHeight, Math.max((thickness ?? 6) * scale, .09), x((x1 + x2) / 2), wallHeight / 2, z((z1 + z2) / 2), wallMaterial, -Math.atan2(dz, dx));
            }
        }
        for (const item of data.furniture) {
            const height = item.name === 'Closet' ? .85 : .36;
            box(Math.max(item.width * scale, .14), height, Math.max(item.depth * scale, .14), x(item.x), height / 2, z(item.y), furnitureMaterial);
        }
        for (const item of data.openings ?? []) {
            const material = item.name === 'Window' ? windowMaterial : doorMaterial;
            box(Math.max(item.width * scale, .12), .04, Math.max(item.depth * scale, .12), x(item.x), wallHeight + .025, z(item.y), material);
        }
        setView('iso');
    }

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    controls.addEventListener('change', render);
    renderer.domElement.addEventListener('webglcontextlost', handleContextLoss);
    container.appendChild(renderer.domElement);

    function destroy() {
        resizeObserver.disconnect();
        controls.dispose();
        clearModel();
        for (const material of [wallMaterial, floorMaterial, furnitureMaterial, windowMaterial, doorMaterial]) material.dispose();
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLoss);
        renderer.dispose();
        renderer.domElement.remove();
    }

    return { resize, setView, setScene, destroy };
}
