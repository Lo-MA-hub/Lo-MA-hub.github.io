const container = document.querySelector('#three-viewer');
const fallback = document.querySelector('#viewer-fallback');
const loadButton = document.querySelector('#load-viewer');
const viewButtons = document.querySelector('#view-buttons');
const viewerStatus = document.querySelector('#viewer-status');
let viewer;
let reference;

loadButton.hidden = false;
function showPreview(message = 'Furnished showcase · Blender preview') {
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
    viewerStatus.textContent = 'Furnished showcase · Drag to rotate';
}

function handleContextLoss(event) {
    event.preventDefault();
    viewer.destroy();
    viewer = undefined;
    showPreview('3D rendering was interrupted. The Blender preview is available.');
}

async function startViewer() {
    if (viewer) return true;
    try {
        const [THREE, { OrbitControls }, { GLTFLoader }] = await Promise.all([
            import('three'),
            import('./vendor/OrbitControls.js'),
            import('./vendor/loaders/GLTFLoader.js')
        ]);
        reference ??= (await new GLTFLoader().loadAsync('assets/floorplan-showcase.glb')).scene;
        viewer = createViewer(THREE, OrbitControls, reference);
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
    if (await startViewer()) {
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

function createViewer(THREE, OrbitControls, showcase) {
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
    model.add(showcase);
    const bounds = new THREE.Box3().setFromObject(showcase);
    const size = bounds.getSize(new THREE.Vector3());
    const scale = 15 / Math.max(size.x, size.z);
    bounds.getCenter(model.position).multiplyScalar(-scale);
    model.scale.setScalar(scale);
    const key = new THREE.DirectionalLight(0xfff4e7, 2.5);
    key.position.set(7, 12, 8);
    scene.add(model, key, new THREE.HemisphereLight(0xffffff, 0x958577, 2));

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
        else camera.position.set(15, 31, 22);
        camera.zoom = 1.16;
        camera.updateProjectionMatrix();
        controls.target.set(0, 0, 0);
        controls.update();
        for (const button of viewButtons.querySelectorAll('[aria-pressed]')) {
            button.setAttribute('aria-pressed', String(button.dataset.view === view));
        }
        render();
    }

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    controls.addEventListener('change', render);
    renderer.domElement.addEventListener('webglcontextlost', handleContextLoss);
    container.appendChild(renderer.domElement);

    function destroy() {
        resizeObserver.disconnect();
        controls.dispose();
        model.clear();
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLoss);
        renderer.dispose();
        renderer.domElement.remove();
    }

    setView('iso');
    return { resize, setView, destroy };
}
