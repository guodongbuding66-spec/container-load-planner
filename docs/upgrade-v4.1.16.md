# CargoFit v4.1.16 — 包装结构与实体剖切

基线：`container-load-planner-v4.1.15-source.zip`。此版仅修改显示层及版本信息，不更改装柜求解器、订单数据、包装承重、云端数据库、支付、API 协议或生产站点。

## 实现

- `embedded-pallet-geometry.ts`：根据原始 L/W/H 外包络、底座厚度及带符号旋转计算预制整托底座与货物实体。保留原有示意托盘布局，不把示意木板当成工程承载件或重复计入重量。无效底座参数回退为完整外包络。
- `container-scene.tsx`：实体始终使用原始箱体坐标及完整面尺寸，剖切由 SectionGeometry 的 GPU 平面完成。原有可见范围、剖切后测量边界及隐藏交点过滤保留。避免剖切尺寸变化引发重建箱面纹理并缩放唛头。剖切是开放截面，不新建截面封口；浏览器视觉与开放截面拾取仍须实际验收。
- `scene-details.tsx`：预制整托的底座使用原有包装 PBR 渲染器的物理尺寸纹理、木纹与端面材质，低性能模式继续使用简化实例。包装实例统一按真实来源 ID 拾取。原有独立托盘和木箱继续使用保存的结构、颜色、不透明度、材料与真实坐标。新增无效尺寸过滤；按尺寸独立持有几何体，在播放新增相同尺寸构件时复用；其他尺寸增加或删除不替换现存尺寸资源。没有量化 GPU 帧率或显存节省。
- 新测试接入 `npm run verify`，新增 React/Three 集成测试（尚未运行）及更新历史测试事件点。

## 验收证据

- 14 项新增 Node 专项测试通过：六种轴向排列、每种四个合法带符号旋转；底座与本体接触、外包络守恒；薄底板、无效参数；20,000 条部件分组；源码接入断言。
- 243 项历史专项回归通过；合计 257 项。命令启用已有离线标签守卫，缺失编码器调用会抛错；没有测试实际条码/二维码编码。
- 22 项静态检查通过；6 个 TS/TSX 文件 transpileModule 语法诊断通过；纯分组模块严格类型检查通过。
- 完整依赖安装失败：npm 域名无法解析，离线缓存缺 `zustand 5.0.15`。`embedded-pallet-geometry.ts` 独立类型检查也因缺 three、qrcode、@bwip-js/generic 类型而未通过。完整项目 lint、TypeScript、Vitest、构建、真实应用浏览器截图与 WebGL 帧率均未验证；不得将上述 Node 几何测试描述为 WebGL 视觉验收。
- 新增集成测试 `components/packaging-render.test.tsx` 验证底座实际实例数量、几何身份复用、拾取、隐藏交点拒绝；等待完整依赖运行。未重跑万级装柜或工厂实装测试。

## 复验命令

```sh
npm ci
npm run verify
npm run build:pages
npm run test:browser-release
```

本地离线逻辑测试（仅限开发环境；不用作发布门禁）：

```sh
CARGOFIT_OFFLINE_LABEL_GUARD=1 node --experimental-transform-types --import ./scripts/register-benchmark-test-loader.mjs --experimental-loader ./scripts/offline-label-dependency-guard.mjs --test $(find tests -maxdepth 1 -name '*.test.mjs' ! -name 'rendered-html.test.mjs' | sort)
node --test tests/rendered-html.test.mjs
```

正式发布前优先复核带符号整托、切面上的唛头、托脚点击、逐托播放、低性能模式、透明木箱、真实 GPU 稳定性。对用户未提供的实物底座参数不做结构强度保证。详见 `docs/qa-v4.1.16/`。
