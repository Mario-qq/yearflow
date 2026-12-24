# CLAUDE.md — YearFlow

单人自用的年度计划 + 日常工作台：网页/PWA（手机）+ Electron 桌面版，本地优先（IndexedDB），可选 Supabase 同步。电脑默认首页是工作台 `/desk`，手机默认打卡页；甘特图仍是年度规划的核心视图。
负责人只看项目地图（https://claude.ai/artifact/76ntaWTxBpmPRkmBeQdFH5 ，项目 id `yearflow`，绑定见 .project-map.json）；开工/收尾按全局技能 project-map 做。

## 开工先读
docs/STATUS.md（现状 / 进行中 / 下一步 / 待确认）。docs/PROGRESS.md 是 2026-07～12 的流水账，已冻结，只按关键词搜，不通读。

## 命令（验证情况见 docs/STATUS.md）
- `npm run dev`（5173；已有 dev server 时 vite 会静默换到 5174，先看启动日志）
- 提交前门槛：`npx tsc -b`、`npx tsc -p electron`、`npm run lint`、`npm test` 全绿；`npm run build`
- 桌面版开发：`npm run electron:dev`；改了渲染进程要 `npm run electron:build` 才进 dist/（桌面快捷方式跑的是 dist/，不是 dev server）
- 改了排期 / recurrence 规则：`npm run check:card`（TS 与 Postgres 两份实现要一致；该命令属进行中的鸿蒙卡片，目前只在未提交的 package.json 里）
- 验证/截图脚本：用 Bash 跑 `node scripts/<名>.mjs`，走系统 Chrome

## 红线
- 技术栈不换：React 18 + TS + Vite、Tailwind v4 + src/styles/tokens.css、Zustand（自实现 undo/redo）、dayjs（本地时区，一天边界 = 本地 00:00）、Dexie、recharts。甘特图与拖拽不用任何现成库（SVG 自绘 + 原生 pointer events）
- 领域模型只在 src/types/domain.ts；UI 不直接碰 Dexie/Supabase：写入走 src/store/*Actions.ts 的 execute(command) 进 undo 栈，持久化经 src/db/repos/*（通用 baseRepo，不按实体另写）；写入刷新 updatedAt，删除用 deletedAt 软删
- 派生数据放 src/lib/derive/ 纯函数 + vitest 单测，不入库
- 尺寸/颜色/间距只用 tokens.css 令牌或 src/gantt/constants.ts 常量，禁散落魔数
- 改 Dexie schema、supabase/migrations、src/db/sync 或已存数据的读写方式 = 影响数据：push 前先问负责人；上线顺序是先在 Supabase 执行 SQL，再部署前端
- 实体加字段要同步补 src/lib/backup.ts 的 zod，否则导入备份时字段被静默丢掉
- 凭据只放 .env.local，绝不硬编码、绝不提交；仓库是公开的，文档里不写个人信息和云端项目地址
- 不跑 prettier（仓库无配置，会整文件重排）；不改系统安全设置

## 视觉与质量
- 对标 Linear：高密度、克制，深色主题一等公民，数字 tabular-nums；动效只留功能性的，缓动 cubic-bezier(0.25, 1, 0.5, 1)，尊重 prefers-reduced-motion；界面简体中文，文案动词开头
- 性能：全年 × 10 目标 × 8 任务 × 365 天下首屏 < 1s、缩放 < 150ms、拖拽 60fps（拖拽中只改 transform）；工作台门槛以 `node scripts/perf-desk.mjs --prod` 为准
- 交付前截图要读图看版式，断言全绿不算；工作台纯重构必须 `node scripts/check-desk-pixels.mjs compare` 26/26 一致

## 文档地图
- 甘特 / 打卡 / 复盘 / 同步 → docs/SPEC.md 对应章节（§十二 Phase 列表是历史）
- 工作台（周历、事项、例行、习惯、今天卡头、学习卡）→ docs/DESK_SPEC.md
- 便签 docs/NOTES_SPEC.md · 人际 docs/PEOPLE_SPEC.md · 年报 docs/ANNUAL_SPEC.md · 番茄钟 docs/POMODORO_SPEC.md（§六口径、§十四否决附录）
- 为什么这样设计、否决过什么、负责人原话 → docs/DECISIONS.md
- 业务口径、术语、踩坑、文档间的旧说法以哪处为准 → docs/KNOWLEDGE.md
- 部署与 Supabase 建表 → README.md；鸿蒙卡片 → harmony/YearFlowCard/README.md
- 收尾：覆盖更新 docs/STATUS.md（不追加流水账）；新拍板追加到 docs/DECISIONS.md
