import {Worker} from "node:worker_threads";
import type {ExecuteBatch} from "./enterprise-queue.ts";

export function threadedSolver(entry:URL):ExecuteBatch{
  return (batch,progress,signal)=>new Promise((resolve,reject)=>{
    if(signal.aborted){reject(Error("cancelled"));return;}
    const worker=new Worker(entry,{workerData:batch,env:{},execArgv:[],resourceLimits:{maxOldGenerationSizeMb:512}});
    const cancel=()=>{
      void worker.terminate();
      reject(Error("cancelled"));
    };
    signal.addEventListener("abort",cancel,{once:true});
    worker.on("message",message=>{
      if(Array.isArray(message.output))resolve(message.output);
      else if(typeof message.progress==="number")progress(message.progress);
    });
    worker.once("error",()=>reject(Error("solver-failed")));
    worker.once("exit",()=>{
      signal.removeEventListener("abort",cancel);
      reject(Error("missing-result"));
    });
  });
}
