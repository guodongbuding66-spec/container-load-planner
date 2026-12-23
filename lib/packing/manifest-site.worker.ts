import {reflowManifest,type ReflowInput} from "./manifest-site-reflow";

self.onmessage=({data}:MessageEvent<ReflowInput>)=>{
  try {
    self.postMessage(reflowManifest(data));
  } catch {
    self.postMessage({status:"invalid"});
  }
};
