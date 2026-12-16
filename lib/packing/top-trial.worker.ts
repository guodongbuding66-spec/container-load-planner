import {topTrial} from "./top-trial";

self.onmessage=(event:MessageEvent<string>)=>{
  try{self.postMessage({result:topTrial(event.data)});}
  catch{self.postMessage({error:true});}
};
