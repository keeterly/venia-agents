import { Box3, Vector3, PerspectiveCamera, Scene, WebGLRenderer, HemisphereLight,
  DirectionalLight, LoadingManager, GLTFLoader, OrbitControls } from './vendor/three.js';

// Only allow embedded resources. An uploaded GLB must never start network requests.
function validateModel(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2 ||
      view.getUint32(8, true) !== bytes.length || view.getUint32(16, true) !== 0x4e4f534a) {
    throw new Error('Invalid GLB');
  }
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + view.getUint32(12, true))));
  for (const item of [...(json.images || []), ...(json.buffers || [])]) {
    if (item.uri !== undefined && !/^data:(image\/(png|jpeg|webp)|application\/octet-stream);base64,/i.test(item.uri)) {
      throw new Error('External resource');
    }
  }
}

export async function showModel(bytes, canvas, reset, signal) {
  validateModel(bytes);
  const manager = new LoadingManager();
  manager.setURLModifier(url => {
    if (!url.startsWith('blob:') && !url.startsWith('data:')) throw new Error('External resource');
    return url;
  });
  const { scene: garment } = await new GLTFLoader(manager).parseAsync(bytes.buffer, '');
  let renderer, controls, observer;
  function dispose() {
    observer?.disconnect();
    controls?.dispose();
    garment.traverse(obj => {
      obj.geometry?.dispose();
      for (const mat of [obj.material].flat().filter(Boolean)) {
        for (const texture of Object.values(mat).filter(t => t?.isTexture)) {
          texture.image?.close?.();
          texture.dispose();
        }
        mat.dispose();
      }
    });
    renderer?.dispose();
  }
  if (signal.aborted) return dispose();
  try {
    const scene = new Scene();
    const bounds = new Box3().setFromObject(garment, true);
    const size = bounds.getSize(new Vector3());
    const radius = size.length() / 2;
    if (!Number.isFinite(radius) || radius <= 0) throw new Error('Empty model');
    garment.position.sub(bounds.getCenter(new Vector3()));
    const key = new DirectionalLight(0xfff9ef, 2.05);
    key.position.set(4, 6, 4);
    const rim = new DirectionalLight(0xf6faff, 1.6);
    rim.position.set(-3, 3, -4);
    scene.add(garment, new HemisphereLight(0xffffff, 0xd4d4de, 1.55), key, rim);
    const camera = new PerspectiveCamera(32, 1, radius / 100, radius * 100);
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    controls = new OrbitControls(camera, canvas);
    controls.minDistance = radius * .35;
    controls.maxDistance = radius * 16;
    controls.enablePan = false;
    const render = () => renderer.render(scene, camera);
    function fit() {
      const h = Math.max(size.y, size.x / camera.aspect);
      camera.position.set(0, 0, .57 * h / Math.tan(camera.fov * Math.PI / 360) + size.z / 2);
      controls.update();
      render();
    }
    function resize() {
      const { clientWidth: w, clientHeight: h } = canvas;
      if (!w || !h) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      render();
    }
    controls.addEventListener('change', render);
    reset.addEventListener('click', fit, { signal });
    observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    fit();
    signal.addEventListener('abort', dispose, { once: true });
  } catch (error) {
    dispose();
    throw error;
  }
}
