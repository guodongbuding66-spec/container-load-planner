# v4.1.15 — 全局命令面板可靠性与本地化

基线：v4.1.14 完整源码 ZIP。此次仅调整命令搜索与交互，不改动核心求解、数据库、付费或导出校验。版本号同步 package / lock / RELEASE_VERSION，API 协议保持不变。

## 改进
- 原生 HTML dialog 替代手工遮罩；模态阻止后台交互，关闭后恢复原焦点。先关闭再执行命令，以免新对话框焦点被旧面板抢走。每次打开重新建立搜索会话。屏幕阅读器使用 combobox / listbox / option 和 aria-activedescendant。
- 按稳定 ID 追踪当前命令；箭头循环选择并确保当前项滚入可见区域；空搜索结果不执行任何命令，未解锁命令仍排除。多词搜索支持非相邻词和 NFKC 全半角归一化；为常见命令补充中文关键词，保持英文检索可用。
- 中文/日文等 IME 组合输入阶段不截获 Enter 和方向键，忽略重复 Enter、Ctrl+K 自动重复及其他组合修饰键。命令面板会话只执行一次关闭/运行逻辑。未改变业务命令自身的权限检查。
- 面板标题、搜索、关闭、空结果及键盘提示等 7 个文案覆盖项目现有 14 种语言；具体命令名称沿用现有翻译和英语回退策略，不声称所有命令或全站已完整翻译。Windows 入口显示 Ctrl+K，仍支持 macOS Command+K。
- 限制弹窗可视高度，内部滚动，长文字自动换行、RTL 方向、深浅色、可见焦点轮廓和 reduced-motion；深色活动项修正低对比。移动关闭按钮扩大至至少 40px。
- 发布门禁加入真实 React 命令搜索、IME 事件、空结果、末项滚动可见性、Escape 及焦点恢复断言，尚未运行。

## 验收证据
- 13 项新增纯逻辑与词典测试、230 项历史专项回归，共 243/243；历史回归启用了离线标签依赖守卫，缺失标签编码器一旦调用会抛错，非全量 Vitest。
- 22/22 静态源码检查。独立 command-search.ts、ui-locales.ts 严格 TypeScript 检查；5 个修改/新增 TS/TSX 文件语法诊断通过；浏览器门禁 JS 语法通过。非完整项目类型检查。
- 40/40 Chromium 独立布局测试：5 个视口（含 640×300 矮屏）× 中/英/德/阿 × 深浅主题。等价静态 DOM + 项目 CSS + 原生 dialog；检查模态、初始焦点、背景不可聚焦、Tab 不进入后台 DOM、Escape 恢复焦点、滚动区域、溢出及活动项文字对比度≥4.5。德语、阿语命令行使用长文本示例，非实际全部命令翻译。四张真实截图。初次 fixture 自身因同页重复声明全局 const 而失败，修复为 IIFE 后复测；初次日志保留。随后人工检查发现深色活动项低对比，修复并增加断言。
- npm 域名解析失败，离线安装 ENOTCACHED（zustand 5.0.15）。生产构建、真实 React 浏览器、GPU、数据库/支付未验收；没有重新运行万级求解，未推送 GitHub 或部署站点。

## 复现
`npm run test:command-palette`；`node --test tests/rendered-html.test.mjs`；`python scripts/probe-command-layout.py`（Python Playwright + Chromium）。完整依赖环境执行 `npm ci`、`npm run verify`、`npm run build:pages`、`npm run test:browser-release`。日志及截图在 `docs/qa-v4.1.15/`。
