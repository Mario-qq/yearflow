# PROJECT-CARD — YearFlow

- **项目名**：YearFlow
- **路径**：D:\Agent\yearflow（GitHub 公开仓库，push main 自动部署 GitHub Pages 与 Vercel）
- **一句话用途**：单人自用的年度计划（甘特图）+ 每日打卡 + 复盘 + 日常工作台，电脑桌面版与手机 PWA 数据互通
- **状态**：进行中（日用中，持续迭代）
- **最后活动**：2026-12-15（commit 2750f5a）；工作区有未提交的鸿蒙卡片工作
- **输入**：手工录入的目标 / 任务 / 事项 / 打卡；屏幕时间采集脚本；番茄钟计时
- **输出**：甘特图、打卡、复盘与年报页面；鸿蒙桌面卡片（经 Supabase RPC）；JSON 备份
- **依赖哪些项目**：无（外部服务：Supabase 免费档）
- **被哪些项目依赖**：无代码依赖；全局技能 project-map 通过 .project-map.json 和 docs/overview/ 绑定本项目
- **技术栈**：React 18 + TS + Vite、Tailwind v4、Zustand、Dexie、dayjs、recharts、PWA、Electron、Supabase
- **启动命令**：`npm run dev`；桌面版 `npm run electron:build` 后用桌面快捷方式（`npm run desktop:shortcut` 生成）
- **三条最重要的经验或决定**：
  1. 本地优先 + 整行 LWW 同步：UI 只读写 IndexedDB；会累加的数据不能放进 LWW 行里（见 DECISIONS.md 番茄 focusSessions）
  2. 改数据结构要先确认再 push，迁移先执行 SQL 再部署前端
  3. 断言全绿不等于做好：截图要读图，导出类数非背景像素，桌面版要 electron:build 后验 dist/
- **可复用**：自绘 SVG 甘特图与原生 pointer 拖拽；本地优先 Dexie ↔ Supabase 增量同步引擎；Electron `app://` 加载仓库 dist/ 的免安装发布；Playwright + 系统 Chrome 的截图 / 像素回归 / WCAG 对比度检查脚本
- **待确认**：见 docs/STATUS.md「待确认」
