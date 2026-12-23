import {reflowManifest,type ReflowInput} from "./manifest-site-reflow";
import {reflowBatch,type ForkBatchInput} from "./manifest-site-batch";

self.onmessage=({data}:MessageEvent<ReflowInput|ForkBatchInput>)=>{
  try {
    self.postMessage("request" in data?reflowManifest(data):reflowBatch(data));
  } catch {
    self.postMessage({status:"invalid"});
  }
};
