import {expect,it,vi} from "vitest";
const connect=vi.fn(), disconnect=vi.fn();
vi.mock("@react-three/fiber", () => ({events:()=>({ connect, disconnect, enabled:true })}));
import {scenePointerEvents} from "./scene-pointer-events";

it("ignores stale preview hosts and reconnects to each active viewer",()=>{
  const events=scenePointerEvents({} as Parameters<typeof scenePointerEvents>[0]);
  const first={isConnected:true} as HTMLElement, next={isConnected:true} as HTMLElement;
  events.connect?.(null as unknown as HTMLElement);
  events.connect?.({isConnected:false} as HTMLElement);
  expect(connect).not.toHaveBeenCalled();
  events.connect?.(first);
  events.disconnect?.();
  events.connect?.(next);
  expect(connect).toHaveBeenCalledTimes(2);
  expect(connect).toHaveBeenNthCalledWith(1,first);
  expect(connect).toHaveBeenNthCalledWith(2,next);
  expect(disconnect).toHaveBeenCalledOnce();
});
