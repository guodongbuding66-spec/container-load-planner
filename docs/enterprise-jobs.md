# 企业多柜作业接入与验收

`POST /api/v1/jobs` 接收 ERP、WMS 或 TMS 服务端整理的 JSON 货单，可在一次请求中提交多个订单。一个订单内联合分柜，订单之间分别计算。网页工作台仍在本机读取原表和试排，开通接口不会自动上传文件。接口默认关闭，示例使用合成数据。

## 部署顺序

1. 按[账号与会员配置](account-membership-plan.md)建立独立测试环境，创建有效团队组织，设置服务端授权表 `CARGOFIT_ENTERPRISE_CLIENTS`。组织标识取自令牌授权，客户端不能指定组织或复用网页会话。同一组织的所有令牌共用配额和作业。
2. 在完整仓库使用 Node.js 22 和项目锁文件执行 `npm ci`、`npm run build:cloud`。设置测试库环境后执行 `npm run cloud:migrate`。确认业务架构中存在 `cf_plan_usage`、`cf_plan_job`、`cf_plan_event`、`cf_plan_worker`。数据库模式必须与服务端相同。备份和恢复应覆盖整个业务架构。
3. 在可长期运行 Node 的独立计算主机上使用相同版本的依赖和构建产物。保留 `server-build/enterprise-runner.mjs` 和同目录的 `enterprise-thread.mjs`，以及外部依赖 `pg`。仅提供 `CARGOFIT_DATABASE_URL`（同库，含 `sslmode=verify-full`）、`CARGOFIT_CLOUD_MODE`（`sandbox` 或 `private`）和 `CARGOFIT_ENTERPRISE_JOBS=1`。用进程管理器启动 `node server-build/enterprise-runner.mjs`，监控退出状态和心跳。每进程同时运行一个作业，可部署多个进程。网页和 HTTP 函数都不负责运行常驻进程。
4. 将 `CARGOFIT_ENTERPRISE_JOBS=1` 配到已具备账号服务和独立授权的 Vercel 源端。如需 Pages 转发，Pages 需同时开启 `CARGOFIT_ENTERPRISE_ENABLED=1` 和 `CARGOFIT_ENTERPRISE_JOBS=1`。先在隔离环境验证，再按组织授权。上述步骤不启用正式支付。
5. 关闭入口时先停接新请求，核对未完成作业，按需取消后关停计算服务。撤销访问令牌阻止该令牌再次调用。若要同时阻止尚在排队或计算中的作业发布结果，可暂停对应组织，或在撤销前使用该组织的有效令牌取消作业。关停前安排数据清理，避免因停止后台进程而长期保留过期数据。

## 首次请求

仅通过 HTTPS 从受信任的后端发送 `Authorization: Bearer <token>`。写入时附加 `Content-Type: application/json` 和 `Idempotency-Key: <UUID>`。首次发送前将一次业务提交对应的 UUID 持久化。超时或网络故障时用同一 UUID 重发原请求，不能每次重试都生成新 UUID。勿在浏览器代码、代理日志、URL、代码库或客服工单中记录令牌和货单。SDK 不跟随重定向。

```json
{
  "schema": "cargo-fit-jobs-v1",
  "orders": [
    {
      "reference": "DEMO-01",
      "containerId": "40hq",
      "maxContainers": 10,
      "stackMode": "auto",
      "lightLimitKg": 25,
      "clearanceMm": 10,
      "cargoGapMm": 40,
      "lines": [
        {"sku":"A1","kit":"A","part":"1/2","cartons":2,"pallets":1,"lengthMm":2000,"widthMm":1000,"heightMm":1500,"grossKg":230,"stop":1},
        {"sku":"A2","kit":"A","part":"2/2","cartons":2,"lengthMm":1500,"widthMm":400,"heightMm":200,"grossKg":20,"stop":1,"maxStackLayers":2,"maxTopLoadKg":12}
      ]
    },
    {
      "reference": "DEMO-02",
      "containerId": "20gp",
      "maxContainers": 2,
      "lines": [
        {"sku":"B","cartons":2,"lengthMm":4300,"widthMm":1800,"heightMm":1500,"grossKg":2000}
      ]
    }
  ]
}
```

| 字段 | 业务含义 |
| --- | --- |
| `orders` | 1–20 个独立订单。整批合计最多 200 行、4,000 个装卸单元、100,000 箱、256 KiB。未知字段会拒收。 |
| `reference` | 非空，在批次内唯一，最多 80 字符。 |
| `containerId`、`maxContainers` | 分别为 `20gp`、`40gp`、`40hq` 之一及 1–50 的整数上限。指定上限不保证装完。 |
| `clearanceMm`、`allowSmallTail` | 预留净空为 0–500 的整数毫米，默认 10。是否允许试用较小尾柜默认关闭。 |
| `minHeadroomMm`、`allowPalletStack` | 额外指定门楣最低总净空 0–1,000,000 mm，与预留净空取较大值。填 `false` 时禁止整托叠放和受压，填 `true` 也不会放宽所选模式。 |
| `stackMode` | 默认 `single` 单层。`auto` 尝试轻散箱双层，整托落地。`loose` 允许散箱双层。`double` 允许整托和散箱双层。`height` 根据净高和承载约束试排。 |
| `lightLimitKg`、`cargoGapMm` | 仅 `auto` 可用。允许上层单箱重量 0–1,000,000 kg，默认搜索上限 25 kg，填 0 禁止上层。货间距 0–500 mm。显式填写是硬限制，未指定时会自动试选并可能缩短间距。若现场必须留 40 mm，务必填写 40。 |
| `sku`、`cartons`、`pallets` | 非空货号最多 80 字符。箱数为正整数。托数默认为 0，散箱逐箱装卸。整托按一个单元装卸，箱数必须能被托数整除，不均匀尾托应另起一行。 |
| `lengthMm`、`widthMm`、`heightMm`、`grossKg` | 每个单元的外尺寸，均为 1–50,000 的整数毫米。有托货物使用整托外尺寸。毛重为**本行合计**，含托重，由系统按装卸单元数均分。单元至少 0.001 kg，行合计不超过 10,000,000 kg。 |
| `kit`、`part` | 多箱一套须成对填写套装名称及 `1/2`、`2/2` 等分件号。套装名称与货号分开。相同部件可分多行，各部件箱数合计需匹配，缺件、站次不一致等会拒收。成套同柜，不拆托。 |
| `stop` | 卸货站次 1–999，同一订单全部填或全部留空。无站次时输出不会宣称已核对送货路线。 |
| `maxStackLayers`、`maxTopLoadKg` | 每行可成对填写 1–99 的整数层数和 0–100,000 kg 累计上压上限。不得放宽订单层数，填 0 kg 禁止承压。未填时允许按选定模式几何试排，承压资料仍须核对。 |

## 读取、取消与审计

| 操作 | 返回 |
| --- | --- |
| `POST /api/v1/jobs` | 首次受理 202，包含 `job.id`、`replayed:false` 和 `remaining`。同一组织、同一 UUID、相同规范化货单返回 200 和 `replayed:true`。 |
| `GET /api/v1/jobs?id=<UUID>` | `job.state` 为 `queued`、`running`、`completed`、`cancelled` 或 `failed`。另含百分比 `progress`、计量订单数 `units`、尝试次数 `attempts`、失败代码及时间。建议间隔 2 秒查询。 |
| `GET /api/v1/jobs?id=<UUID>&view=result` | 仅完成后返回 `result` 数组，顺序与提交时相同。每个订单单独判断 `complete`、`assignedCartons`、`unplaced`、`balanceWarnings` 及 `unverifiedSupports`。 |
| `GET /api/v1/jobs?id=<UUID>&view=audit` | 读取状态变更、尝试次数、进度与记录时间。审计不包含原货单和令牌。过期作业仍保留有限时间的审计。 |
| `DELETE /api/v1/jobs?id=<UUID>` | 取消排队中或运行中的作业。重复取消返回 200，迟到的线程结果会被丢弃。已完成或失败的作业返回 409。 |

**先确认订单装完，再查看现场风险。** `completed` 仅表示求解结束，可能返回部分装载。每单 `reviewRequired` 始终为真。`tailFill` 为尾柜有效底面占用比例，范围 0–1。`automatic` 返回入选轻散箱策略、上层重量限制、间距、峰值上压、转向次数、行层数及试算次数，其他模式返回空值。方案属于候选解，不能据此判定已达全局最优。

每柜 `loads[]` 给出柜号、柜型、箱数、毛重、套数、重心状态、最小货隙、顶部余量和 `moves`。只有一个落地单元时 `minGapMm` 为空。每个动作的 `line` 是该订单原始行号，`load` 和 `unload` 是本柜独立序号，均从 1 开始。`positionMm` 从柜内深处向柜门沿长、宽、高表示最小角坐标，`sizeMm` 是实际摆放外尺寸。`topKg` 是预计累计上压，`maxTopLoadKg` 为空说明未提供额定值。现场应另行核对实测柜体、承压资料、设备通行、站次与加固条件。

## 客户端

`sdk/python/cargofit_client.py` 仅需 Python 标准库。下例将上方 JSON 保存到 `sample.json`，环境变量由客户的后端配置，`BATCH_UUID` 使用该次业务提交预存的 UUID。

```python
import json
import os
from pathlib import Path
from cargofit_client import CargoFitClient

client = CargoFitClient(os.environ["API_ORIGIN"], os.environ["API_TOKEN"])
orders = json.loads(Path("sample.json").read_text(encoding="utf-8"))["orders"]
job_id = client.submit_batch(orders, os.environ["BATCH_UUID"])["job"]["id"]
response = client.wait_for_batch(job_id)
for order in response["result"]:
    print(order["complete"], order["assignedCartons"], len(order["loads"]))
```

`lib/sdk/enterprise-jobs.ts` 可独立用于支持 Fetch 的 TypeScript 后端。调用方可按作业编号定期查询状态，完成后才请求结果。Python 和 TypeScript 客户端的本地超时均不会自动取消作业。

```ts
import { CargoFitJobs, type BatchOrder } from "./enterprise-jobs";
const client = new CargoFitJobs(process.env.API_ORIGIN!, process.env.API_TOKEN!);
const orders: BatchOrder[] = JSON.parse(sampleJson).orders;
const { job } = await client.submit(orders, process.env.BATCH_UUID!);
const { job: current } = await client.get(job.id);
if (current.state === "completed") {
  const { result } = await client.get(job.id, "result");
  console.log(result?.every(order => order.complete));
}
```

## 配额、数据保留与异常处理

- 受理成功按每个订单一次计量，与 `/api/v1/plan` 共用 UTC 自然月组织配额。整批受理或整批拒绝。查询、取消、正常重试和后台接管不重复计量。已受理后即使取消、计算失败或客户端超时也不自动退回次数。
- 作业输入和结果暂存在专用数据库。终态清除输入，提交 24 小时后禁止读取结果和重放请求。后台进程启动和每分钟执行清理，清空到期数据，提交满 30 天后删除作业、幂等记录和关联审计。停机期间清理延迟，数据库备份另按保留策略管理。勿重复利用过期的 UUID。
- 计算进程每 15 秒报告可用性。心跳超过 45 秒未更新时新作业返回 503，不扣额度。60 秒租约失效后可接管，最多 3 次领取。每次计算上限 180 秒，结果上限 3 MiB。
- HTTP 400 表示输入无效，401 表示令牌无效，403 表示组织暂停或权限不足，404 表示没有可访问的作业，405 表示方法不支持，409 表示幂等冲突或状态不允许，410 表示已过期，413 表示请求过大，429 表示额度不足，503 表示服务未启用或暂不可用。
- `job.failure` 可为 `worker-lost`、`access-ended`、`integrity-error`、`timeout`、`result-too-large` 或 `solver-failed`。先查审计，再检查服务或拆小批次。内容改变需使用新的业务请求编号。

## 本地验收

在完整仓库执行以下命令。测试使用本机临时数据库、替代邮件和支付事件、合成货单。最后一步需要可执行的 Python。正式托管库、商户沙箱、发件服务、常驻计算进程和跨站转发需要在配置完成后再联合验收。

```sh
npm run build:cloud
npm run test:unit -- lib/cloud/enterprise-jobs.test.ts lib/cloud/enterprise.test.ts lib/cloud/service.test.ts
node scripts/enterprise-job-smoke.mjs
```
