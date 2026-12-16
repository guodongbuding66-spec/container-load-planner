import {simulateSavedUnits,type SavedTrialInput} from "./saved-unit-trial";

self.onmessage=(event:MessageEvent<SavedTrialInput>)=>{
  try { self.postMessage({result:simulateSavedUnits(event.data)}); }
  catch (error) { self.postMessage({error:error instanceof Error?error.message:String(error)}); }
};
