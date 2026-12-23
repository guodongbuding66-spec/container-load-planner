import {parentPort,workerData} from "node:worker_threads";
import {solveBatch} from "./enterprise-solve.ts";

if(!parentPort)throw Error("worker-only");
const port=parentPort;
let previous=-1;
const output=solveBatch(workerData,n=>{
  const progress=Math.floor(n);
  if(progress>previous){
    previous=progress;
    port.postMessage({progress});
  }
});
port.postMessage({output});
