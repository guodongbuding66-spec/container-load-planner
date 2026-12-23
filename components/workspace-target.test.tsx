import { afterEach, describe, expect, it, vi } from "vitest";
import { whenWorkspaceTargetReady } from "./workspace-target";

function setup() {
  vi.useFakeTimers();
  const doc = new EventTarget();
  const disconnect = vi.fn();
  let notify = () => {};
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", {
    requestAnimationFrame: (cb: () => void) => setTimeout(cb, 10),
    cancelAnimationFrame: clearTimeout, setTimeout, clearTimeout,
  });
  vi.stubGlobal("MutationObserver", class {
    constructor(callback: () => void) { notify = callback; }
    disconnect = disconnect;
    observe = vi.fn();
  });
  let destination: HTMLElement | null = null;
  const reveal = vi.fn();
  const cancel = whenWorkspaceTargetReady(() => destination, reveal);
  const mount = (hidden: boolean) => {
    destination = { closest: () => hidden ? {} : null } as unknown as HTMLElement;
    notify();
  };
  return { doc, disconnect, mount, cancel, reveal, tick: () => vi.advanceTimersByTime(11) };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("workspace navigation after lazy loading", () => {
  it("reveals an already mounted destination on the next frame", () => {
    const test = setup();
    test.mount(false);
    test.tick();
    expect(test.reveal).toHaveBeenCalledTimes(1);
    expect(test.disconnect).not.toHaveBeenCalled();
  });
  it("waits for a loading panel and its active tab, then releases the observer", () => {
    const test = setup();
    test.tick();
    test.mount(true);
    test.tick();
    expect(test.reveal).not.toHaveBeenCalled();
    test.mount(false);
    test.mount(false);
    test.tick();
    test.mount(false);
    test.tick();
    expect(test.reveal).toHaveBeenCalledTimes(1);
    expect(test.disconnect).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
  it.each(["pointerdown", "keydown", "wheel", "unmount", "timeout"])("does not steal focus after %s", reason => {
    const test = setup();
    test.tick();
    if (reason === "unmount") test.cancel();
    else if (reason === "timeout") vi.advanceTimersByTime(30001);
    else test.doc.dispatchEvent(new Event(reason));
    test.mount(false);
    test.tick();
    expect(test.reveal).not.toHaveBeenCalled();
    expect(test.disconnect).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
