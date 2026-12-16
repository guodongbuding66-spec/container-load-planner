import {topTrial} from "./top-trial";

self.onmessage=(event:MessageEvent<{backup:string;strict:boolean;layers?:boolean}>)=>{
  try{self.postMessage({result:topTrial(event.data.backup,event.data.strict,event.data.layers)});}
  catch{self.postMessage({error:true});}
};
