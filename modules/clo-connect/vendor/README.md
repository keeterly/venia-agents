Self-hosted ES modules keep private revision previews independent of third-party services.
Built with esbuild using the following commands in an empty temporary directory.
Copy both outputs here, together with the MIT licenses from the corresponding npm packages.

```sh
npm install --ignore-scripts three@0.185.0 fflate@0.8.2 esbuild@0.21.5
cat > three.js <<'SRC'
export {Box3, Vector3, PerspectiveCamera, Scene, WebGLRenderer, HemisphereLight, DirectionalLight, LoadingManager} from 'three';
export {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
export {OrbitControls} from 'three/addons/controls/OrbitControls.js';
SRC
echo "export {unzipSync} from 'fflate';" > unzip.js
npx esbuild three.js unzip.js --supported:template-literal=false --bundle --minify --format=esm --outdir=vendor
```
