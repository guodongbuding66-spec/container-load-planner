import {events} from "@react-three/fiber";

// The canvas can finish its async WebGL setup after its host ref was cleared
// by a newer pallet preview. Keep the normal pointer manager for every live host.
export const scenePointerEvents: typeof events = store => {
  const manager = events(store);
  return {
    ...manager,
    connect(target) {
      if (target?.isConnected) manager.connect?.(target);
    },
  };
};
