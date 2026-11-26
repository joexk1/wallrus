// Wallrus Transparent Three.js Shim:
// Re-exports 100% of Three.js r170, while hooking `new THREE.WebGLRenderer()` when a raw/vanilla
// Three.js script (from CodePen, GitHub, Three.js examples, or an LLM) creates its own renderer
// instead of using Wallrus's `export function setup(ctx)` contract!
import * as THREE_CORE from '/vendor/three.module.min.js';
export * from '/vendor/three.module.min.js';

const RealWebGLRenderer = THREE_CORE.WebGLRenderer;

export class WebGLRenderer {
  constructor(parameters = {}) {
    const hook = window.__wallrusVanillaHook;
    if (hook && hook.capturing) {
      return hook.adoptVanillaRenderer(parameters, RealWebGLRenderer);
    }
    return new RealWebGLRenderer(parameters);
  }
}

const patchedNamespace = Object.assign({}, THREE_CORE, { WebGLRenderer });
export default patchedNamespace;
