# CargoFit v4.1.6 · 三维可读性、资源预算与发布门禁

基线：用户上传/上轮交付的完整 `container-load-planner-v4.1.5-source.zip`。本轮不改变求解器、包装约束、既有保存格式或 API v4.1 契约。候选源码，不是生产认证版本。

## 变更与复现依据

1. `webgl-support.ts`：旧版 WebGL2 失败时会接受 WebGL1；当前 Three.js 渲染器只支持 WebGL2。新版仅探测 WebGL2，失败时既有 SVG 实际坐标俯视图仍可用。测试使用明确标注的 Canvas API 测试替身，不能证明真实显卡支持。
2. `scene-label-layout.ts`：旧版避让候选耗尽返回原重叠位置。新版保持视口边距和标签比例，以边缘/已有标签接触点搜索位置；过密、无效或过小视口返回 null。`MetricLabel`、尺寸标注和 2D 降级标签处理空位，避免重叠和异常；可用空间有限时允许隐藏标签，数据和保存的测量不变。尺寸及手动测量标签在可选 SKU 汇总之前渲染。已有 Three.js 摄像机投影/标尺 Vitest 测试待全量运行。
3. `scene-texture-budget.ts`：按完整计划及当前实际分组数确定箱面纹理最大边长，采用 2 的幂次分辨率。在常规模式设置 64 MiB、受限模式 16 MiB 的软预算，包含三张 RGBA8 方形面纹理的完整 mip 链估算。最小 32px；极端分组数可超预算。实际纹理为矩形，估算不包含木箱、托盘、异形贴纸、驱动及 GPU 其他资源；没有实测显存或 FPS。大量分组场景的箱面纹理清晰度可能下降，几何与数量不变。
4. `serve-static-release.mjs`：直接服务真实 Next 静态导出，支持 `/app.html` 与 `/crew/index.html` 路由、资源 MIME 类型、缺失路由 404，禁止符号链接越出静态目录。单元测试实际启动 HTTP 服务并请求测试文件，不是正式站点浏览器测试。
5. `browser-release-gate.mjs`：生成 2 个视口 × 2 种语言 × 2 条图形路径的 8 组验收。每组访问 landing、crew、benchmarks 和 app，执行示例装柜，检查横向溢出、页面异常、GPU 画布或实际坐标 SVG。WebGL2 路径点击俯视按钮并验证 PNG 下载。强制禁用 WebGL 的测试路径独立标识；软件渲染器不可用时 WebGL2 路径失败，不冒充通过。保留真实浏览器截图、失败详情、下载文件及 JSON。
6. `.github/workflows/ci.yml`：已有生产构建后追加 Chromium 安装和实际静态导出验收；任意场景失败阻塞此 CI job，上传证据。仓库保护规则和生产部署平台是否将该检查设置为必需，尚未配置或核验。本轮没有 GitHub 写入或部署。

## 本轮真实验收

Node 22.16.0，Linux。`docs/qa/v4.1.6/` 保存原始输出。

- 47/47 评测、实装与压力样本专项回归。
- 25/25 高级工作流专项回归。
- 14/14 标准柜独立校验回归。
- 13/13 三维工作台逻辑回归。
- 14/14 新标签、WebGL 探测、纹理预算、HTTP 静态服务器专项测试（其中 WebGL 使用模拟 API 测试替身）。
- 22/22 静态源码断言；10 个修改及新增 TS/TSX 文件 transpileModule 语法诊断通过；3 个独立模块严格 TypeScript 校验通过。
- 离线标签编码依赖守卫只用于旧专项测试（缺少编码器时调用会抛错），不用于应用构建或浏览器。

## 执行全量验收

在可访问锁定依赖 npm registry 的 Node >=22.13 环境执行：

```bash
npm ci
npm run build:pages
npx playwright install --with-deps chromium
npm run test:browser-release
```

报告位于 `outputs/browser-release/results.json`，截图与实际下载同目录。必要时 `QA_EXPORT_DIR` 指向正式导出路径，`QA_OUTPUT_DIR` 自定义证据目录。原有 Vitest 和 Playwright 测试保留。新验收只覆盖上述核心流程，不能代替全部按钮、多语言、所有视口、GPU 真机和商业云端验收。

## 未完成及阻塞

registry DNS 探测超时，`npm ci --offline` 明确缺少 `zustand@5.0.15`。依赖锁定版本没有改动，未从其他版本替换软件包。全项目类型检查、Vitest、生产构建、新浏览器验收和 GPU 帧率仍未执行。未重跑此前万级求解、真实工厂样本和竞品测试；本轮未改求解器。下一步在联网 CI/开发环境完成构建和浏览器验收，然后处理真实界面问题及商业云端隔离、支付和项目同步。 
