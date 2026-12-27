import {compareMix,type MixInput} from "./consolidation";
self.onmessage=({data}:{data:MixInput})=>{
  try {
    const result=compareMix(data,n=>self.postMessage({attempts:n}));
    self.postMessage({result});
  }catch(e){
    const code=e instanceof Error?e.message:"";
    self.postMessage({error:["invalid","kit","none","rearReserve","headReserve","topReserve"].includes(code)?code:"failed"});
  }
};
