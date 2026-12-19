import { WebGLRenderer, type WebGLRendererParameters } from "three";

type RendererRelease = {
  domElement: { readonly isConnected: boolean };
  forceContextLoss: () => void;
  dispose: () => void;
};

/** R3F calls forceContextLoss 500 ms after Canvas unmounts. For the two
 * rapidly replaced wizard previews, synchronous GPU channel destruction can
 * block the next step (including starting a solve). R3F still unmounts the
 * scene, clears render lists and removes its root. Dispose the renderer's
 * resources now, then let the browser reclaim its disconnected context.
 * Keep deliberate loss on an attached Canvas working as before. */
export function disposeDetachedWizardRenderer(renderer:RendererRelease) {
  const loseContext = renderer.forceContextLoss.bind(renderer);
  let disposed = false;
  renderer.forceContextLoss = () => {
    if (disposed) return;
    if (renderer.domElement.isConnected) {
      loseContext();
      return;
    }
    disposed = true;
    renderer.dispose();
  };
}

export function createWizardViewportRenderer(parameters:WebGLRendererParameters) {
  const renderer = new WebGLRenderer(parameters);
  disposeDetachedWizardRenderer(renderer);
  return renderer;
}
