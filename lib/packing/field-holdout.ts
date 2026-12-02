/** Independent field evidence reporting. No calibration parameters are adjusted here. */
export const FIELD_HOLDOUT_SCHEMA = "cargofit-field-holdout-v1";
export const FIELD_HOLDOUT_TARGET = { minimumShipments: 100, maxWapePct: 3 } as const;
export interface FieldHoldoutRecord {
  shipmentId: string;
  containerId: string;
  split: "calibration" | "holdout";
  predictionFrozenAt: string;
  actualRecordedAt: string;
  predictedCartons: number;
  actualCartons: number;
  /** True only when the load was completed and cargo supply was sufficient to test capacity. */
  loadCompleted: boolean;
  capacityLimited: boolean;
  evidenceRef: string;
  productFamily: string;
  packagingRevision: string;
  site: string;
}
export interface FieldHoldoutDataset {
  schema: typeof FIELD_HOLDOUT_SCHEMA;
  datasetId: string;
  frozenEngineVersion: string;
  records: FieldHoldoutRecord[];
}
export interface FieldErrorMetrics {
  containers: number;
  shipments: number;
  actualCartons: number;
  predictedCartons: number;
  absoluteCartonError: number;
  wapePct: number | null;
  biasPct: number | null;
  maeCartons: number | null;
  p95AbsoluteErrorPct: number | null;
  overpredicted: number;
  underpredicted: number;
  exact: number;
}
export interface FieldHoldoutReport {
  schema: "cargofit-field-holdout-report-v1";
  datasetId: string;
  frozenEngineVersion: string;
  expectedEngineVersion: string;
  versionMatches: boolean;
  totalRecords: number;
  calibrationRecords: number;
  holdoutRecords: number;
  excluded: { incomplete: number; demandLimited: number; zeroActual: number };
  metrics: FieldErrorMetrics;
  byFamily: { family: string; metrics: FieldErrorMetrics }[];
  status: "version-mismatch" | "insufficient-evidence" | "target-met-on-sample" | "target-not-met-on-sample";
  evidenceStatus: "self-reported-not-independently-authenticated";
}
const err = (detail: string) => new Error(`Invalid field evidence: ${detail}`);
function recordObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw err("expected object");
  return value as Record<string, unknown>;
}
function token(value: unknown, field: string) {
  if (typeof value !== "string" || !value.trim() || value.length > 200) throw err(field);
  return value.trim();
}
function count(value: unknown, field: string) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0 || value > 10_000_000) throw err(field);
  return value;
}
function flag(value: unknown, field: string) {
  if (typeof value !== "boolean") throw err(field);
  return value;
}
function timestamp(value: unknown, field: string) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value) || !Number.isFinite(Date.parse(value))) throw err(field);
  const canonical = new Date(value).toISOString();
  if (canonical !== value && canonical.replace('.000Z','Z') !== value) throw err(field);
  return canonical;
}
export function parseFieldHoldoutDataset(value: unknown): FieldHoldoutDataset {
  const data=recordObject(value);
  if (data.schema!==FIELD_HOLDOUT_SCHEMA || !Array.isArray(data.records) || data.records.length>20_000) throw err("schema or record count");
  const datasetId=token(data.datasetId,"datasetId");
  const frozenEngineVersion=token(data.frozenEngineVersion,"frozenEngineVersion");
  const groups=new Map<string,FieldHoldoutRecord["split"]>();
  const containers=new Set<string>();
  const records=data.records.map((value,index): FieldHoldoutRecord=>{
    const r=recordObject(value);
    const shipmentId=token(r.shipmentId,`records[${index}].shipmentId`);
    const containerId=token(r.containerId,`records[${index}].containerId`);
    if (r.split!=="calibration" && r.split!=="holdout") throw err(`records[${index}].split`);
    const key=JSON.stringify([shipmentId,containerId]);
    if (containers.has(key)) throw err(`duplicate container in shipment ${shipmentId}`);
    containers.add(key);
    const existing=groups.get(shipmentId);
    if(existing && existing!==r.split) throw err(`shipment ${shipmentId} occurs in both calibration and holdout`);
    groups.set(shipmentId,r.split);
    const predictionFrozenAt=timestamp(r.predictionFrozenAt,"predictionFrozenAt");
    const actualRecordedAt=timestamp(r.actualRecordedAt,"actualRecordedAt");
    if(Date.parse(predictionFrozenAt)>=Date.parse(actualRecordedAt)) throw err("prediction must be frozen before actual recording");
    return {shipmentId,containerId,split:r.split,predictionFrozenAt,actualRecordedAt,predictedCartons:count(r.predictedCartons,"predictedCartons"),actualCartons:count(r.actualCartons,"actualCartons"),loadCompleted:flag(r.loadCompleted,"loadCompleted"),capacityLimited:flag(r.capacityLimited,"capacityLimited"),evidenceRef:token(r.evidenceRef,"evidenceRef"),productFamily:token(r.productFamily,"productFamily"),packagingRevision:token(r.packagingRevision,"packagingRevision"),site:token(r.site,"site")};
  });
  return {schema:FIELD_HOLDOUT_SCHEMA,datasetId,frozenEngineVersion,records};
}
function metrics(records: FieldHoldoutRecord[]): FieldErrorMetrics {
  const actualCartons=records.reduce((s,r)=>s+r.actualCartons,0);
  const predictedCartons=records.reduce((s,r)=>s+r.predictedCartons,0);
  const absoluteCartonError=records.reduce((s,r)=>s+Math.abs(r.predictedCartons-r.actualCartons),0);
  const relative=records.map(r=>100*Math.abs(r.predictedCartons-r.actualCartons)/r.actualCartons).sort((a,b)=>a-b);
  return {containers:records.length,shipments:new Set(records.map(r=>r.shipmentId)).size,actualCartons,predictedCartons,absoluteCartonError,wapePct:actualCartons>0?100*absoluteCartonError/actualCartons:null,biasPct:actualCartons>0?100*(predictedCartons-actualCartons)/actualCartons:null,maeCartons:records.length?absoluteCartonError/records.length:null,p95AbsoluteErrorPct:relative.length?relative[Math.ceil(relative.length*.95)-1]:null,overpredicted:records.filter(r=>r.predictedCartons>r.actualCartons).length,underpredicted:records.filter(r=>r.predictedCartons<r.actualCartons).length,exact:records.filter(r=>r.predictedCartons===r.actualCartons).length};
}
/** Calculate a blind-holdout report, without fitting parameters or fabricating missing measurements. */
export function buildFieldHoldoutReport(value: unknown, expectedEngineVersion: string): FieldHoldoutReport {
  const d=parseFieldHoldoutDataset(value);
  const versionMatches=d.frozenEngineVersion===expectedEngineVersion;
  const holdout=d.records.filter(r=>r.split==="holdout");
  const excluded={incomplete:0,demandLimited:0,zeroActual:0};
  const eligible=holdout.filter(r=>{
    if(!r.loadCompleted){excluded.incomplete++;return false;}
    if(!r.capacityLimited){excluded.demandLimited++;return false;}
    if(r.actualCartons===0){excluded.zeroActual++;return false;}
    return true;
  });
  const m=metrics(eligible);
  const family=new Map<string,FieldHoldoutRecord[]>();
  for(const r of eligible){const group=family.get(r.productFamily)??[];group.push(r);family.set(r.productFamily,group);}
  return {schema:"cargofit-field-holdout-report-v1",datasetId:d.datasetId,frozenEngineVersion:d.frozenEngineVersion,expectedEngineVersion,versionMatches,totalRecords:d.records.length,calibrationRecords:d.records.length-holdout.length,holdoutRecords:holdout.length,excluded,metrics:m,byFamily:[...family].sort(([a],[b])=>a.localeCompare(b)).map(([family,records])=>({family,metrics:metrics(records)})),status:!versionMatches?"version-mismatch":m.shipments<FIELD_HOLDOUT_TARGET.minimumShipments||m.wapePct===null?"insufficient-evidence":m.wapePct<=FIELD_HOLDOUT_TARGET.maxWapePct?"target-met-on-sample":"target-not-met-on-sample",evidenceStatus:"self-reported-not-independently-authenticated"};
}
