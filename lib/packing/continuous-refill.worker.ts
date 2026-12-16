import {continuousRefill,type RefillRequest} from "./continuous-refill";

self.onmessage=({data}:MessageEvent<RefillRequest>)=>{
  try{self.postMessage({result:continuousRefill(data)});}
  catch{self.postMessage({error:true});}
};
