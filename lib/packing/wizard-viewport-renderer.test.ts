import { describe, expect, it, vi } from "vitest";
import { disposeDetachedWizardRenderer } from "./wizard-viewport-renderer";

function renderer() {
  const forceContextLoss = vi.fn();
  const dispose = vi.fn();
  const gl = { domElement:{isConnected:true}, forceContextLoss, dispose };
  disposeDetachedWizardRenderer(gl);
  return { gl, forceContextLoss, dispose };
}

describe("transient wizard viewport disposal", () => {
  it("disposes Three's resources once without forcing loss of a detached GPU context", () => {
    const { gl, forceContextLoss, dispose } = renderer();
    gl.domElement.isConnected = false;
    gl.forceContextLoss();
    gl.forceContextLoss();
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(forceContextLoss).not.toHaveBeenCalled();
  });

  it("preserves explicit loss on the attached viewport and permits a later independent canvas", () => {
    const first = renderer();
    const next = renderer();
    first.gl.forceContextLoss();
    expect(first.forceContextLoss).toHaveBeenCalledOnce();
    expect(first.dispose).not.toHaveBeenCalled();
    first.gl.domElement.isConnected = false;
    first.gl.forceContextLoss();
    expect(next.dispose).not.toHaveBeenCalled();
    next.gl.forceContextLoss();
    expect(next.forceContextLoss).toHaveBeenCalledOnce();
  });
});
