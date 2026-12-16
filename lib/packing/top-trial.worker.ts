import {topTrial} from "./top-trial";

self.onmessage=(event:MessageEvent<{backup:string;strict:boolean}>)=>{
  try{self.postMessage({result:topTrial(event.data.backup,event.data.strict)});}
  catch{self.postMessage({error:true});}
};
