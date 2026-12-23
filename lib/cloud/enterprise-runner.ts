import {createCloudPool} from "./db.ts";
import {announceWorker,runNextJob} from "./enterprise-queue.ts";
import {threadedSolver} from "./enterprise-executor.ts";
import {setTimeout as delay} from "node:timers/promises";

const solve=threadedSolver(new URL("./enterprise-thread.mjs",import.meta.url));
async function main(){
  const database=process.env.CARGOFIT_DATABASE_URL,mode=process.env.CARGOFIT_CLOUD_MODE;
  if(!database||!["postgres:","postgresql:"].includes(new URL(database).protocol)||
    new URL(database).searchParams.get("sslmode")!=="verify-full"||(mode!=="sandbox"&&mode!=="private")||
    process.env.CARGOFIT_ENTERPRISE_JOBS!=="1")throw Error("not-configured");
  const pool=createCloudPool(database);
  const context={pool,mode,trialDays:0} as const;
  let ending=false;
  process.once("SIGINT",()=>{ending=true;});
  process.once("SIGTERM",()=>{ending=true;});
  pool.on("error",()=>{console.error("Job database unavailable");});
  await announceWorker(context,true);
  console.log("CargoFit enterprise worker ready.");
  let ticks=0;
  const heartbeat=setInterval(()=>{
    void announceWorker(context,++ticks%4===0).catch(()=>{console.error("Worker heartbeat unavailable");});
  },15000);
  try{
    while(!ending){
      if(!await runNextJob(context,solve))await delay(1500);
    }
  }finally{
    clearInterval(heartbeat);
    await pool.end();
  }
}
main().catch(()=>{console.error("CargoFit worker stopped. Check the migration, mode and database configuration.");process.exitCode=1;});
