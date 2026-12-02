# v4.1.14 — 结果工作台概览 / Result overview

基线：用户提供的 v4.1.13-source.zip。仅 UI 展示、检索分页及发布测试；不变更核心求解、权限、付款、数据库、导出校验规则。

- 独立 ResultOverview：四项关键指标、体积近似标记、利用率条（超载颜色，百分比不截断）、复核通过/适用项、失败/未核验/不适用分开。缺复核不当成零未核验，零装载不判定为可执行方案。单品搜索非最优性证明；混装的实际订单缺口与单品搜索参考需求分开。复核与 SKU 明细直达原有页面锚点。
- SKU 明细：按 SKU、名称、订单行 ID 搜索，未装筛选，12/15/30/60/100 分页、直接跳页；计划变化重置检索。零需求完成率不显示 100%。打印仍保留完整 SKU 列表，不受页面筛选影响。现有坐标、Excel、PDF 导出与校验不变。
- 实际 Chromium 独立 CSS 探测发现旧版移动样式隐藏未装数量与进度条；修复后改按实际容器宽度切换布局，保留缺口和完成率。指标卡根据工作区宽度采用四列或两列。缓存重心报告对象（未测性能）。
- 真实应用发布门禁追加结果卡、复核跳转、SKU 搜索清空及缺口/进度可见性断言，尚未执行。

## 实际运行
- 16 项新增 Node 专项测试；214 项历史专项回归，合计 230/230。历史回归命令启用了离线标签依赖守卫，缺失编码器调用会抛错；并非全量 Vitest。
- 22/22 既有静态检查；5 个 TS/TSX 文件 transpileModule 语法诊断无错误，非项目类型检查；发布脚本 node --check。
- 40/40 独立 Chromium 布局：5 种宽度 × 2 语言 × 2 主题 × 2 工作区宽度配置。等价静态标记 + 项目 CSS，非 React/Next.js 全站，示例数据含故意超载和复核失败。检查横向溢出、控件重叠、指标列数、未装与进度条可见性；4 张实际截图。
- npm ping EAI_AGAIN，npm ci --offline ENOTCACHED (zustand 5.0.15)。完整依赖、项目类型检查、生产构建、真实应用浏览器、GPU、数据库/支付尚未验证。不声称已发布。GitHub 和生产站未修改。

## 复现
`npm run test:result-overview`；`node --test tests/rendered-html.test.mjs`；`python scripts/probe-result-layout.py`（Python Playwright + Chromium）。完整环境执行 `npm ci`、`npm run verify`、`npm run build:pages`、`npm run test:browser-release`，再进行实际订单、数据库及支付沙箱验收。日志见 `docs/qa-v4.1.14/`。

打包时排除 `.sites-runtime` 运行时 npm 缓存及日志（基线含 8 个旧缓存日志），保留所有源码与 `docs/qa-*` 验收证据。
