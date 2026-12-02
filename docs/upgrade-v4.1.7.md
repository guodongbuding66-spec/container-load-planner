# CargoFit v4.1.7 — 现场分享与云端数据隐私加固

基线：用户上传的 `container-load-planner-v4.1.6-source.zip`。保留求解器、现有项目/账号/支付协议与其他功能。API schema 仍为 v4.1。没有部署到任何网站或修改 GitHub。

## 实质性改动

1. `CrewShareButton` 原来打开面板就 POST 全部现场装柜分区、SKU、数量和规格到 KV 端点。现在默认生成本地无损链接/二维码；只有点击“上传明细并生成云端短链”才会发起上传。纯本地隐私开关阻止该操作。失败仍可使用本地链接。新计划变化时重建分享面板，避免旧链接与新计划混用；关闭面板/切换计划中止前端请求。
2. 新发放短链使用 Web Crypto 16 随机字节编码为 32 个小写十六进制字符（128 位随机空间）。旧 6–16 字符 ID 继续按原过期时间读取。新链接使用 `/crew#crew=...`，减少页面 URL 查询参数和 referrer 传播；API 仍须接收 capability ID。公开链接不是登录权限，任何持有链接的人都可查看，不能作为保密文件分发渠道。
3. KV 请求正文流式限制 200,000 **UTF-8 字节**，不再一次性 `request.text()` 后仅检查 UTF-16 字符数。拒绝不合法 Content-Length、超限、非法 UTF-8、错误 MIME（保留旧 text/plain 客户端）、非法 JSON/货物数据；对已有数据读出时重新校验，KV 故障返回通用错误。所有响应 no-store/private、no-referrer、nosniff。保留 30 天 TTL；随机 ID 额外存在性检查非原子，不能声称严格防碰撞。
4. 共享 payload 验证器从依赖 fflate 的编码模块抽出为纯 TS 合约。旧模块仍重新导出相同类型和验证器，保留调用兼容。云端客户端统一阻止 `create-project`、`save-revision`、`save-asset` 三个实际上传货物/现场资料的操作，读取、登出和账户恢复仍允许。该偏好为客户端防误操作，不是服务端授权机制，不能撤回已提交或在途请求，也不撤销以前创建的分享链接。
5. 更新现有 Vitest 短链 ID 格式断言，加入原生 Node 专项测试命令并接入 verify；包版本、lock、可见元数据统一。

## 实际执行的验收

- `npm run test:cloud-privacy` 14/14。Node Request/Response/Web Crypto + 内存 KV 替身，真实函数逻辑执行；包含新/旧链接、1000 个随机样本无重复（不是随机性证明）、TTL 参数、流式超限取消、中文多字节、无效 UTF-8、损坏记录、服务错误、缓存标头、客户端上传分类及静态接线检查。
- `test:benchmark-integrity` 47/47，`test:full-container-oracle` 14/14，`test:scene-render-integrity` 14/14，直接运行。
- `test:advanced-workflows` 25/25、`test:scene-workbench` 13/13：常规启动缺 qrcode，原始失败日志保留；重新注册项目自带的离线依赖守卫，缺失二维码/条码模块若真正调用会抛错。此结果只验证不依赖编码器的核心逻辑，不是条码/二维码测试。合计既有 113 项、新增 14 项，即 127 项通过。
- 静态源码检查 22/22；`crew-share-contract.ts` 与 `functions/api/crew-share.ts` 严格独立类型检查通过。修改 TS/TSX 语法检查见日志。
- `npm ping` EAI_AGAIN；`npm ci --offline --ignore-scripts` ENOTCACHED zustand 5.0.15。全量 Vitest（包括旧 QR 编码测试及 PGlite 真实数据库测试）、Next 构建、Playwright、实际 WebGL、真实 Cloudflare KV、Stripe sandbox 端到端、生产邮件服务和 PostgreSQL 权限验收未运行。没有重跑历史万级求解器测试。

## 尚待商业化验收的风险

现有账号/权限、Better Auth、PostgreSQL、Stripe sandbox 单次 30 天权益代码存在，但本次未改变支付、计费、租户策略，也未证明其安全性。真实订阅扣款、退款争议、幂等性、重复订单、降级、席位、组织越权测试需在隔离测试数据库和 Stripe test credentials 下执行。不要使用真实银行卡测试或将凭据放进源码包。公开免登录 KV 端点仍需上线配置 WAF/速率限制和配额监控；旧短链接原有随机强度不变，仍可访问至过期。新链接不提供单独撤销功能。企业敏感数据应采用有权限控制的云端项目/受控分发方式。

## 可复验

`npm run test:cloud-privacy` 无需额外 npm 依赖（Node >=22.13）。完整验收需要联网 `npm ci`、`npm run build:pages`、`npx playwright install --with-deps chromium`、`npm run test:browser-release`。原始输出位于 `docs/qa/v4.1.7`。部署前配置 CI 必须通过且检查真实浏览器截图。
