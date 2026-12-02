# CargoFit v4.1.1 — 算法可信度与独立实装验证升级（源码候选版）

基线：用户上传 `container-load-planner-v4.1.0.zip`，而不是仓库 v3.2.3。未改写原有主求解算法、逐托动画、3D 工作台、包装工程、云账号或支付模块；保留原版本文档和截图作为历史材料，不作为本版测试证据。API schema 保持 `cargo-fit-api-v4.1`。应用及引擎版本更新为 `4.1.1`，lockfile 根版本同步。

## 已完成

- 竞品评分：每次重复运行均校验、汇总最大违规数、悬空纳入通过条件；外部方案不再使用假种子方案的统计数据，直接从提交坐标和可信 SKU 重算。非法坐标、未知 SKU、重复 ID、版本/场景错误、箱规/重量不符、朝向、底层约束、支撑不足、禁止上压、门洞和后门余量均有检查。单次提交没有 P95/P99、稳定性或大规模验证结果，输出 null。时间预算检查基于实际耗时，不能保证强制中断求解。
- 公开基准：修复写死的竞品通过状态、伪造的行业耗时、将上界比例误标为装载数量，以及 JSON 双重编码；区分 BR 风格合成案例、公开清单与真实实装证据，压力测试异常可恢复并清除旧结果。外部竞品原始数据未导入，不宣称领先。
- 实装独立验收：`/benchmarks` 新增 JSON 模板、导入、自动统计、按产品族细分及报告导出。按 shipmentId 隔离校准/验收，拒绝重复记录和事后冻结预测；排除非完整、货源不足、实装为零的记录。版本不匹配、少于100个不同出运批次、WAPE 大于3% 分开显示。记录中的证据只是用户提供的引用，不等于独立认证。无样本时 WAPE 为 null。
- 新增 41 项可直接用 Node 22 执行的独立测试，已接入 `npm run verify`。

## 复验结果

| 项目 | 本次实际结果 |
|---|---|
| 竞品评分与基础 Oracle 的独立回归 | 27/27 通过 |
| 实装样本统计与隔离规则的独立回归 | 14/14 通过 |
| 修改/新增的 TS/TSX 文件单文件转译语法检查 | 12/12，0 语法错误（非全项目类型检查） |
| 完整 npm 依赖安装 | 失败：registry.npmjs.org 无法解析，本地缓存缺少依赖（ENOTCACHED，zustand-5.0.15.tgz） |
| 全项目 TypeScript/ESLint/Vitest/Next 构建 | 未执行 |
| 真实浏览器、3D、14 语言、移动端 | 未复验 |
| 100 批独立真实工厂记录、3%目标、原始学术数据与商业竞品同单跑分 | 未验证 |
| 生产部署与 GitHub 合并 | 未执行 |

实际 TAP 日志：`v4.1.1-benchmark-test-output.txt`；语法检查：`v4.1.1-syntax-check.txt`。测试中的构造记录只用于测试，未作为工厂证据。已移除原包的旧 `server-build` 和 tsbuildinfo 生成物，重新构建后再发布。

## 执行命令

```bash
# 无需 npm 依赖，Node >=22.13
npm run test:benchmark-integrity
# 网络与依赖可用后执行完整验收
npm ci
npm run verify
npm run build:pages
npx playwright install
npm run test:e2e
npm run build:mcp
```

## 实装 JSON 数据协议

`examples/field-holdout-template.json` 是空白采集模板，填写 datasetId，records 每条包含以下字段。预测必须在实际记录前冻结。按实际生产批次分组而非简单按柜号分组；同一 shipmentId 不能跨 split；跨批次潜在关联仍需人工检查。数量口径统一为箱，不可把托、套混入。每条记录的 evidenceRef 填现场记录编号或可由审核人核查的证据引用，勿写密钥。`capacityLimited` 仅在供货充分且实际测试装载容量时为 true。`loadCompleted` 仅在完整装柜后为 true。日期 UTC ISO，例如 `2026-12-01T00:00:00Z`。其余字段：

- shipmentId, containerId, split (`calibration` 或 `holdout`)
- predictionFrozenAt, actualRecordedAt
- predictedCartons, actualCartons（非负整数）
- loadCompleted, capacityLimited（JSON boolean）
- evidenceRef, productFamily, packagingRevision, site（非空字符串）

WAPE = Σ|预测箱数-实际箱数|/Σ实际箱数 ×100%；Bias = Σ(预测箱数-实际箱数)/Σ实际箱数 ×100%；MAE = 每柜绝对箱数误差的均值。P95 为每柜相对绝对误差 nearest-rank 分位数。证据文件最大 10MiB、最多20000条。本地处理，不发给服务器。导出报告只含汇总和产品族分类。通过数值门槛不是运输认证或普遍精度保证。

## 后续 P0/P1 路线

1. 有依赖环境执行完整构建/浏览器回归，测试导入、失败、导出以及现有装载与逐托操作；确认双站版本一致后再部署。
2. 独立 Oracle 当前为 AABB 基础支撑模型，尚未覆盖所有复杂网格、嵌套、载荷传递、稳定性与装卸动态。外部评分限定直接矩形箱，工程认证须走完整独立验收；扩展检查 clearance/全套支撑与承重、地板与绑扎等规则，并对外部评分做适用范围审查。
3. 接入原始学术实例和10000个可复现样本，使用实际求解器完成求解器、独立审计、性能与竞品同条件对比；当前 41 个专项测试不是万级求解跑分。
4. 在真实出运中采集独立冻结预测与现场记录，隔离调参和留出验证。继续完善实装偏差校准建议、包装工程、异常补货和云端生产安全验收。
