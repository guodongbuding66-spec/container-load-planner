import type {AuditCheckId} from "./result-audit";
import type {PathIssue} from "./access";

export const TITLES:Record<AuditCheckId,[string,string]>={
  records:["追踪标识","Tracking identifiers"],products:["产品与模型来源","Product and model provenance"],dimensions:["尺寸与坐标边界","Dimensions and position bounds"],quantities:["数量与订单","Counts and order"],weight:["货物与包装重量","Cargo and packaging mass"],volume:["体积与包装预留","Volume and packaging reservation"],capacity:["利用率统计基准","Utilization denominators"],packaging:["包装结构与整托归属","Packaging and unit membership"],kits:["套装完整性","Kit completeness"],strength:["承重资料完整性","Bearing-data completeness"],engineering:["地板载荷与配重","Floor load and balance"]
};
export const ACCESS_REASONS: Record<PathIssue["reason"],[string,string]> = {
  door:["最终箱位无法沿直线通过门洞","Cannot pass the door in a straight line at this position"],
  blocked:["通道有占挡","Travel path is blocked"],
  support:["仍承托上层货物","Cargo above still needs this support"],
  unassigned:["未填写卸货站次","Unload stop is missing"],
  "mixed-stop":["同一托货物分属多个卸货站","The pallet contains cargo for multiple unload stops"],
  search:["有限搜索未验证可行路径","The bounded search did not verify a route"],
};
