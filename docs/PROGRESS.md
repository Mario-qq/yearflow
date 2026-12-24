# PROGRESS — YearFlow 实施进度

> **2026-12-24 起冻结，不再追加。** 现状 / 下一步见 docs/STATUS.md，决定见 docs/DECISIONS.md，口径与踩坑见 docs/KNOWLEDGE.md。本文件只按关键词搜，不通读；下面一行是冻结前的旧说明。

> 每个 Phase 完成后更新本文件：勾选验收项、记录关键实现决策。新会话接手先读 CLAUDE.md → 本文件 → SPEC.md 对应章节。

## 会话安排建议
- 在 `D:\Agent\yearflow` 目录打开 Claude Code，每个 Phase 一个会话
- Phase 2 工作量最大，可拆两个会话：①时间轴/表头/网格/今日线 ②bar/点阵/热度条/里程碑/mini-map/虚拟化
- 每 Phase 结束：vitest 全绿 → 浏览器截图自查 → git commit → 更新本文件
- Phase 5 前用户注册 Supabase，自行把 URL + anon key 填入 `.env.local`

## Phase 1 — 骨架与数据层 【已完成 2026-07-16】
- [x] Vite + React 18 + TS 脚手架，依赖装齐（zustand/dexie/dayjs/nanoid/react-router-dom/zod/tailwind v4/vitest）
- [x] tokens.css 设计令牌（深浅主题，`html[data-theme]` 切换，index.html 首帧脚本防闪屏）
- [x] 领域模型 types/domain.ts
- [x] Dexie schema + 6 个 repo（软删除 + updatedAt，checkIns 建 [goalId+date] 复合索引）
- [x] Zustand store + undo/redo（execute(command)，栈上限 100 步）
- [x] 派生纯函数 + vitest 单测（应打卡日/缺卡/streak/周热度/基线偏移/自动进度，29 测试全绿）
- [x] 种子数据（2026 五目标 + 最近 45 天打卡 + 2 个 baseline 偏移，确定性 PRNG）
- [x] JSON 导出/导入（zod 校验 + schemaVersion=1 + 迁移钩子，单测覆盖往返无损）
- [x] 路由四页壳 + 主题切换 + 移动端默认落打卡页
- [x] 验收：单测全绿 / 浏览器实测（今日应打卡项按 recurrence 精确命中、streak 正确、刷新数据与设置均不丢、深浅主题令牌生效、控制台无错误）

### 关键决策（后续 Phase 需知）
- React 钉 18（模板默认 19，按 SPEC 改回）；Tailwind v4 走 `@tailwindcss/vite` 插件，无 tailwind.config；tsconfig 开了 `erasableSyntaxOnly`（禁构造函数参数属性写法）
- Goal.color 存色板键（`goal-1`..`goal-5`），UI 经 `src/lib/colors.ts` 解析为 `var(--goal-N)`；透明度档用 `--goal-N-40/-15`
- undo/redo：Change 自带 before/after 完整实体，`invertChange` 反转即 undo；持久化不回读 store（persist.ts 直接消费 Change 载荷），防抖 500ms
- CheckIn 与任务的归属匹配口径（derive/scheduled.ts `checkedDatesFor`）：goalId 相同且（无 taskId 或 taskId 一致）
- streak 口径：done/partial 计数延续，skipped 与免打卡日不打断不计数，missed 打断，今天未打不打断（单测锁定）
- 完成率/自动进度计权统一：done=1、partial=0.5
- 打卡页/甘特页当前是占位壳，仅展示派生数据；交互分别在 Phase 4 / Phase 2-3 实现
- 浏览器面板 screenshot 接口在本机会超时，自查用 get_page_text/read_page/javascript_tool 替代；Phase 2 的 8 张截图自查建议用 Playwright

## Phase 2 — 甘特图静态渲染 【①已完成 2026-07-16 / ②已完成 2026-07-17】

### ① 时间轴四档缩放 / 双层表头 / 网格底纹 / 今日线 【已完成】
- [x] `src/gantt/` 地基：constants（全部几何常量）、timeScale（单一坐标系+刻度生成，纯函数）、rowLayout（行对齐唯一来源，纯函数），19 个新单测（合计 48 全绿）
- [x] 四档缩放（年 2.5/季 8/月 28/周 56 px/天），150ms rAF 插值真实 dayWidth + 锚点保持（今日线在视口内锚今日，否则锚视口中心），浏览器实测锚点数学精确命中
- [x] 双层 sticky 表头：年=「2026」+Q1-Q4+月 / 季=月+ISO 周号（跨年周 clamp）/ 月周=「2026年3月」+日+星期；今天单元格主色圆底；月份标签 position:sticky 钉扎在时间轴左缘
- [x] 背景网格：日/周线最淡、月线加深、季线最深；周末列合并 rect 底纹（年视图不渲染）；免打卡区间 45° 斜纹 pattern + 表头 reason 标注（种子新增 7/20-24 出差、10/1-7 国庆两条演示数据）
- [x] 今日线 2px + 表头「今」标签；工具栏（年份◀▶/缩放分段/今天）融入全局顶栏（仅 /gantt 渲染，bus 事件通道）
- [x] 开屏定位：持久化 scrollDate 瞬时恢复（实测刷新后 px 级精确复位）；首次使用平滑滚今日线至视口 1/3；「今天」按钮同路径
- [x] 验证：tsc/oxlint/vitest 全绿；浏览器 JS 度量实测（行左右对齐、sticky 双向零漂移、Shift+滚轮横移、深浅主题令牌切换、四档表头内容、斜纹位置与宽度全部精确命中）

#### ① 关键决策（②与 Phase 3 依赖，勿推翻）
- **单 scroller + CSS sticky**（否决双 pane 同步）：铁律——scroller 内 sticky 元素的祖先永不加 transform/will-change/filter（见 constants.ts 注释）；transform 只允许出现在 body 内叶子元素
- **全宽 SVG + 子元素裁剪**：GridBackground 宽=totalWidth（周视图 ≈20440px 无问题），只渲染可视范围元素；1px 线 Math.round+0.5；表头是 HTML div（非 SVG）
- **dayWidth 是连续浮点值**：缩放动画逐帧真实重排（否决 scaleX），Phase 3 Ctrl+滚轮连续缩放直接复用；布局全程浮点、paint 时取整
- **量化可视窗口**：chunk 是 px 语义（400/300px 档），跨档才 setState；**dayWidth 变化必须 useLayoutEffect 同帧重算 chunks**（px→日期映射随缩放变化）；程序化滚动主动调 compute（后台页不派发 scroll 事件）
- **tween 三跳变路径**：reduced-motion / document.hidden / from==to 都立即落终值；缩放锚点的清空必须放在 layout effect 应用完最终校正之后（onDone 同步早于 React 处理最后一帧 setState，提前清空会丢失最终校正）
- 表头上层月份标签用 position:sticky 钉扎，**cell 不能加 overflow-hidden**（会成为 sticky 的滚动参照导致钉扎失效）
- 本机浏览器面板 document.hidden=true、rAF/scroll 事件全挂起：动画类验证用 JS 度量替代；8 张截图门槛留到 ② 完成时用 Playwright

### ② bar / 打卡点阵 / 热度条 / 里程碑 / mini-map / 行虚拟化 【已完成】
- [x] 派生层：`statusByDateFor`（任务归属口径每日最强状态）、`derive/gantt.ts`（timeProgressPct / deriveTaskGantt / deriveGoalGantt）、`lib/stableSlices.ts` 稳定分组；20 个新单测（合计 68 全绿）
- [x] `useGanttDerive` per-goal 缓存：打卡写入只重算相关目标（浏览器实测 delta=1 而非 5，`window.__ganttDeriveComputes` dev 计数）
- [x] 任务 bar：进度实色 + 25% 剩余段、标签 canvas 测宽内/外自适应（实色段覆盖时用 --text-on-accent）、done 降饱和+✓、paused 斜纹、active 落后警示角标、深色 1px 内描边（--bar-inner-stroke）
- [x] 打卡点阵（dayWidth≥10）：五态（done 实心/partial 左半/skipped 空心/missed 淡红/未来 8% 占位）+ 今日 accent 描边环；圆心精确对齐日列中心（月档 mod28=14.00、周档 mod56=28.00 实测）；列虚拟化按可视日期区间
- [x] 热度条（dayWidth<10）：周聚合五档 alpha（15/36/57/78/100）、全缺淡红（--missed-dot）、未来周不渲染；rect 宽=7×dayWidth 实测精确
- [x] 目标行：6px 汇总条（40% 目标色，跨子任务范围）、14px 菱形里程碑（achieved 实心+勾）、折叠时聚合热度条
- [x] bar tooltip：hover 400ms，portal 到 body；任务名/日期·天数/进度/应打卡·已打卡·缺卡/streak/基线偏移
- [x] mini-map：底部 28px，每目标 2px 任务分布线段 + 今日红线；取景框 scroll 同步直写 DOM（rAF 节流，零 React 重渲）；框内拖动保持抓取偏移、框外点击中心跳转（拖动实测 delta -808.0 vs 期望 -807.9）
- [x] 行虚拟化：visibleRowRange 切片 RowsLayer/LeftGrid/BarsLayer（107 行数据 DOM 仅 14 根 bar）
- [x] 性能实测：10 目标×8 任务×半年打卡（2070 实体）写入+派生+渲染 114ms；缩放切换 65ms（<150ms 门槛）；undo 单命令完整还原
- [x] Playwright 截图门槛：`scripts/capture-phase2.mjs` 四档缩放 × 深浅主题 8 张 → docs/screenshots/phase2/

#### ② 关键决策（Phase 3 依赖）
- **BarsLayer 挂在 RowsLayer 与 Overlay(TodayLine) 之间**：容器 pointer-events-none、bar 元素单独 auto；bar 是叶子 div（Phase 3 拖拽 transform 直接落 bar 上，不违反 sticky 铁律）
- **点阵/热度模式由连续 dayWidth < HEAT_MODE_THRESHOLD(10) 判定**：缩放动画/Phase 3 连续缩放中自然切换，无需档位判断
- **per-goal 缓存失效链**：store 写入只换整表 map → stableGroupBy 未变目标组保持旧引用 → useGanttDerive 引用比对跳过重算。Phase 3/4 的写入路径不得破坏「未动实体保持引用」这一约定
- **weekHeat/counts 一律预裁到 today**：未来周不产生假 allMissed；点阵的未来占位点用全范围 scheduledDays
- bar 标签测宽用离屏 canvas（`gantt/lib/textWidth.ts` 按字符串缓存）；done 降饱和 = color-mix 55% 向 --bg-panel
- mini-map 在 scroller 之外（flex column 底部），取景框同步不走 React state；dev 全局 `window.__store` 供控制台/Playwright 脚本操作 store（生产剔除）
- setPointerCapture 一律 try/catch（合成事件/指针已释放会抛 NotFoundError）
## Phase 3 — 交互与编辑 【已完成 2026-07-17】

分五个子批次实现（每批 tsc/oxlint/vitest 全绿 + 浏览器 JS 度量实测后提交）：

### ① 交互地基 + 左侧任务网格完全体
- [x] Ctrl+滚轮以鼠标为锚连续缩放（[年,周] 区间 log 插值），静默 180ms 吸附最近档位；空格抓手平移
- [x] hover 十字定位：表头日期高亮 + 行/列淡背景横贯两侧（uiStore 细粒度订阅，pointermove 零整树重渲）
- [x] 左栏多列（名称/起止/进度/状态 + 可选打卡率/偏移），列宽拖调、⚙/右键列显隐菜单，全部持久化
- [x] 行内编辑即存进 undo：改名 / 进度（auto 任务输入即转 manual）/ 状态点循环切换
- [x] 目标行：折叠箭头 + 本月完成率迷你环形（新增 goalMonthlyRate 派生 + 单测）+ 🔥streak + 任务数
- [x] 左右联动：行 hover ↔ bar 目标色描边；点击左行空白定位 bar（水平+垂直带入视口）并闪烁
- [x] 分组末尾幽灵行「+ 添加任务」（hover 分组浮现）、底部常驻「+ 新建目标」、分隔条拖宽（双击复位）、纯图模式（24px 轨）
- [x] store/actions.ts：Phase 3 起所有 UI 写入唯一入口（含级联软删除/批量单命令）

### ② bar 拖拽 / resize / 跨泳道 / 框选新建 / 里程碑
- [x] 拖拽内核 dragCore（3px 阈值 / pointer capture / Esc 取消）+ dragHint 浮动日期气泡（直写 DOM 单例）
- [x] bar 移动：原位 30% 虚影、transform 连续跟手、提交吸附到天、拖近边缘匀速自动滚动（rAF 循环补偿 scrollLeft 位移）、120ms 落位动画
- [x] 左右缘 8px resize 热区（col-resize，最短 1 天，窄 bar 自动隐藏热区）；跨泳道垂直拖拽改 goalId（目标行高亮，提示追加目标名，order 排末尾）
- [x] 框选新建：任务/幽灵行空白水平拖 → 虚线预览条 → 迷你名称气泡回车创建（Esc/失焦取消）
- [x] 里程碑拖动吸附改日期、单击切换 achieved；实测浏览器全链路（+7 天移动/Esc 复原/undo label）

### ③ 多选 / 批量操作条 / 右键菜单 / undo toast
- [x] 多选：点选独占、Ctrl 增减、Shift 按行序连续、目标行/行外空白框选矩形实时命中；accent 双层描边；Esc/空白单击清除
- [x] 批量操作条（底部浮动）：数量、±N 天平移、改状态、改目标、删除——均一条命令一次 undo
- [x] bar 右键：编辑详情/标记完成/暂停恢复/复制并顺延（FS 依赖+「续」名）/从此日拆分（一条命令双 change）/保存为基线/删除；右键落在多选集内自动批量语义
- [x] 空白右键：在此日新建任务（命中行目标）/新建里程碑/添加免打卡区间
- [x] 全局 Ctrl+Z / Ctrl+Shift+Z(Y)，左下角 toast 显示被撤销命令摘要

### ④ 依赖连线 / 基线 / 任务详情抽屉
- [x] DependencyLayer：FS 圆角折线（正向走中线，回绕走行间通道）+ 箭头；灰→hover 相关任务变目标色→冲突（后继开始<前置结束）红色；透明加粗命中区点击删除
- [x] 连接柄：hover bar 两端圆点拖出虚线（吸附目标 bar 变实线）建立依赖；右柄=作为前置，左柄=作为后继
- [x] 基线：顶栏「保存基线」全量快照（一条命令）+ 连线/基线开关；bar 下 4px 灰色原计划条
- [x] 任务详情抽屉 380px 滑出（200ms）：全字段编辑即存（名称/目标/起止/状态/进度模式/打卡规则含自定义星期/依赖管理/基线/备注/删除）
- [x] 实测：冲突红线、点击删线、柄拖建依赖、抽屉开关与字段全绿

### ⑤ 命令面板 / 快捷键 / 聚焦 / 筛选 / PNG 导出
- [x] 命令面板（/ 或 Ctrl+K）：模糊搜任务/目标/命令（切月/缩放/导出/基线/导航），回车跳转+闪烁定位（跨页 navigate 后延时 emit）
- [x] 快捷键全套：T/+−/←→(Shift=月)/B/D/N/M/Del/Esc + 顶栏 ? 速查表（Shift+/）
- [x] 聚焦模式：双击目标行 → 其余折叠为汇总条 + 自动选档滚到该目标时间范围；再双击完整恢复折叠与缩放
- [x] 筛选：状态/目标多选；缺省两侧淡出（保持空间感），「仅显示匹配项」才收起；mini-map/依赖线同步过滤
- [x] PNG 导出（含左侧网格）：离屏克隆 + sticky transform 补偿，仅光栅化视口大小画布；Playwright 真实 Chrome 验证下载成功
- [x] 性能抽查（10 目标×8 任务×180 天打卡=1890 实体）：注入+重渲 389ms、缩放切换 35ms（<150ms 门槛）
- [x] 截图门槛：`scripts/capture-phase3.mjs` 四档×深浅 8 张 + 特写 5 张 → docs/screenshots/phase3/

### 关键决策（Phase 4/5 需知）
- **uiStore（gantt/uiStore.ts）与数据 store 分离**：hover/选择/行内编辑/拖拽/右键菜单/抽屉全是瞬态 zustand，细粒度 selector 订阅；不持久化不进 undo
- **写入路径铁律**：UI 一律走 `store/actions.ts`（组装 Change[] → execute）；只构造受影响实体新对象，未动实体保持引用（per-goal 派生缓存依赖此约定）
- **拖拽 60fps 实现**：拖拽中只直写被拖元素 style（move=transform、resize=left/width），React 仅在开始/结束渲染虚影；提示气泡是直写 DOM 单例（lib/dragHint）
- **幽灵行进 rowLayout**（kind:'ghost'，24px 常驻空间、内容 hover 才显示）：跨泳道/框选命中都靠 rowAtY 二分
- **左栏宽是动态 leftW**（gridWidth/gridCollapsed）贯穿 useViewport/useZoomAnimation/MiniMap/TimelineHeader，LEFT_W 常量已删除
- **Ctrl+滚轮缩放**：setDayWidth 后必须同帧镜像 dayWidthRef（同帧多 wheel 事件才能叠加）；吸附经 wheelAnchorRef 把鼠标锚点交给档位切换 effect
- **PNG 导出不能对整棵 content toCanvas**（周档 20440px×2 超 canvas 单边上限挂死）：离屏克隆 + 三个 sticky 元素 transform 补偿，只光栅化视口
- **本机浏览器面板验证盲区**：html-to-image 的 resolve 包在 rAF 里 → 面板（document.hidden）下导出永挂，必须用 Playwright 真实 Chrome 验证
- **筛选 hideOthers 的过滤 map 必须 useMemo 保引用**，否则 useGanttDerive 顶层引用比较失效导致全量重算；淡出用 wrapper div opacity（不动 layout）
- 种子数据里 status=done 但 progressMode=auto 的任务 effectiveProgress 按打卡计算（可能为 0）——bar 以降饱和+✓ 标识 done，进度列如实显示 auto 值（口径与 Phase 2 一致）

## Phase 4 — 打卡与复盘 【已完成 2026-07-17】

分五个子批次实现（每批 tsc/oxlint/vitest 全绿 + 浏览器实测后提交）：

### ① 打卡域 actions + 今日打卡面板完全体
- [x] actions：setCheckIn（同目标同日 upsert 原位更新，保 id/createdAt）/patchCheckIn/removeCheckIn/findCheckIn
- [x] 派生 derive/dayPanel.ts：dayEntries（当日应打卡条目，免打卡区间保留标 exempt+reason）+ dayCompletionRate（skipped/休息中不入分母），10 个新单测
- [x] 打卡页：日期+第N天+年度进度细条、最近 7 天完成率小环日历（点击切日补卡 + 回到今天）、按目标三大按钮点击即存（spring 微缩放 + FLIP 滑向已完成分组）、展开分钟 chips(15/30/60/90/自定义)+一句话备注、昨日缺卡入口、休息中徽标、全部完成 🎉+streak 汇总+按日轮换鼓励语
- [x] 实测：打卡/改状态/再点同状态取消、分钟与备注即存、undo 单命令还原、分组 FLIP 动效

### ② 甘特图打卡点就地 popover
- [x] 点阵透明命中区（≤今天，半径随日宽自适应不超半列，svg overflow:visible 保命中）
- [x] CheckinPopover：状态按钮+分钟 chips+备注+删除记录，点外部/Esc 即关（capture 拦截不误清多选），portal 定位 clamp 视口
- [x] body pointerdown 对 [data-checkin-dot] 放行（不误触框选）；dev 暴露 window.__ganttUi

### ③ 批量补卡 + 免打卡区间管理
- [x] batchCheckIn：日期范围×目标，只补「应打卡且无记录」（免打卡/已有记录跳过），dryRun 实时预览，一条命令一次 undo（实测 140→144→undo→redo 往返）
- [x] BackfillDialog（打卡页入口）：日期范围 + 目标 chips + done/skipped + 将补 N 条预览
- [x] ExemptionManager（设置页）：行内编辑即存（起止/原因/目标范围 chips，全选=缺省全部）、进行中徽标、添加/删除；createExemption 增 goalIds、updateExemption/deleteExemption

### ④ 月度复盘页 + 年度总览
- [x] 派生 derive/review.ts：monthlyGoalStats（月并集应打卡/score/rate/minutes/缺卡）、dailyActivityScores（热力图日分值，同目标同日取最强）、minutesByGoalByMonth，5 个新单测（合计 83 全绿）
- [x] saveReview 按月 upsert（内容/星评无变化不产生命令）；笔记+1-5 星防抖 800ms 自动保存
- [x] 月度复盘：完成率横条（+时长/缺卡列）、本月甘特只读缩略（任务 span+逐日热度格+周末纹+今日线）、GitHub 年度热力图（四档 alpha 按年最大值归一，全部/单目标切换）、streak 榜、上/下月切换
- [x] 年度总览：recharts 堆叠面积图（目标令牌色、主题化 tooltip、图例）、任务完成数、里程碑时间线（达成实心✓、标签交错）、基线偏移排行
- [x] recharts 仅进 ReviewPage 懒加载分包（主包 532KB / review 分包 366KB）；色板过 dataviz 六项验证（浅色全过；深色 CVD/对比度过，lightness band 为风格项不动令牌）

### ⑤ 移动端适配 + PWA + 截图门槛
- [x] 底部 tab 导航（<768px，icon+label，≥44px 触达，safe-area），顶栏 nav/工具栏/? 移动端隐藏；默认路由落打卡页
- [x] 甘特移动端只读月视图：进入强制 month 档（一次性）、左栏收 24px rail、禁 bar 拖拽/框选/右键长按，保留横滚+点打卡点 popover
- [x] 触摸双指缩放进 useZoomAnimation：两指间距比例→dayWidth、锚定两指中点、松手吸附档位；scroller touch-action: pan-x pan-y
- [x] PWA：vite-plugin-pwa（autoUpdate）+ manifest（standalone/主题色/192/512/maskable）+ apple-touch-icon；scripts/gen-icons.mjs 由 icon.svg 生成 PNG；scripts/check-pwa.mjs 实测 manifest 可达 + SW activated
- [x] 截图门槛：scripts/capture-phase4.mjs → docs/screenshots/phase4/（打卡/复盘月度/复盘年度 × 深浅 6 张 + popover/补卡/免打卡特写 3 张 + 移动端 2 张，含移动端断言）

### 关键决策（Phase 5 需知）
- **打卡口径**（2026-07-21 起改为任务级，见「后续修补」）：记录按 `目标+任务+日期` upsert（`findCheckIn(goalId,date,taskId)`）；同键多条取最强 done>partial>skipped；原位更新保 id/createdAt；再点同状态=删除记录（toggle-off）。streak/热度/时长统计仍按目标 roll-up（max/sum），天然兼容一目标多条任务记录
- **面板与甘特 popover 共用 actions**（setCheckIn/patchCheckIn/removeCheckIn），无记录时选分钟/写备注自动生成 done 记录
- 批量补卡的 dryRun 与写入同一函数（batchCheckIn 第二参），预览与提交零口径漂移
- 复盘笔记走 execute 进 undo（防抖 800ms 合并击键）；无变化早退不污染 undo 栈
- **浏览器面板同步读 DOM 会读到 React 提交前的旧渲染**（面板下 scheduler 时序），验证一律「一次调用做操作、下一次调用读结果」，或直接读 zustand 状态
- settings 落库防抖 500ms：截图脚本切主题后必须等 ~700ms 再整页跳转，否则回读旧主题
- vite dev server 读 PORT 环境变量（预览代理需要）；launch.json autoPort: true
- 移动端判定用 useIsMobile（matchMedia 767px + useSyncExternalStore）；强制月档只在进入时一次，双指缩放后不反复覆盖

## 后续修补

### 2026-07-18 补齐目标/里程碑删除入口
- deleteGoal/deleteMilestone action 早已实现但无 UI 触发点（功能缺口）
- 左栏目标行右键菜单：重命名 / 新建任务 / 删除目标…（confirm 列出级联数量：N 个任务、M 个里程碑、K 条打卡记录）
- 里程碑菱形右键菜单：标记达成⇄取消 / 删除里程碑（无级联，直删 + toast 提示可撤销）
- ContextMenuState.kind 扩展 'goal' | 'milestone'；时间轴右键分流顺序：里程碑 → bar → 空白
- Playwright 真实 Chrome 实测：真实右键全链路（菜单项/confirm 文案/级联软删/undo 完整还原）全绿
- 注：浏览器面板里 dispatchEvent 合成 contextmenu 不触发 React 委托处理器（element.click() 可以），右键类验证必须走 Playwright

### 2026-07-21 免打卡区间按年份分组折叠
- 设置页 ExemptionManager 列表按 startDate 年份分组（跨年区间归入开始年份），年份倒序；每组头部显示「N 段 · 共 M 天」，点击展开/收起
- 默认展开策略：当年及未来年份展开，过去年份默认收起——避免多年数据堆叠成长列表
- 折叠状态只存组件内 useState，不入库、不进 undo，刷新回到默认展开范围
- 浏览器实测：造 2024/2025/2026 三年数据，分组与默认展开/收起、点击切换均命中；截图接口本机再次超时，改读无障碍树核对

### 2026-07-21 年度总览补「投入总时长」卡
- 原年度总览只有按月堆叠面积图，无处一眼看到各目标全年累计投入（面积图只能 hover 单月单目标）——功能缺口，非 SPEC 设计
- AnnualOverview 面积图卡之后新增「投入总时长（小时 / 年，按目标）」卡：横条排行榜按小时降序 + 顶部全年合计；口径小时保留 1 位小数
- 总时长直接从 checkIns 按目标累加分钟再换算（不累加已四舍五入的月值，避免误差累积）；沿用「任务完成数」卡的横条视觉与令牌
- 浏览器实测：注入 4 目标 22 条打卡，横条降序与数字全部核对一致（SAP 6.8 / 健身 4.8 / 英语 3.3 / 篮球 1.2 = 合计 16.1），无控制台报错；测试数据已清理，截图接口本机超时改读页面文本核对

### 2026-07-21 修复里程碑无法重命名 + 依赖连线拖不动
- **里程碑重命名（功能缺口）**：里程碑创建后固定名「新里程碑」，右键菜单/双击/内联编辑处处无改名入口。修复：里程碑右键菜单加「重命名」→ 走 uiStore.editing（新增 field 'milestoneName'）→ GoalSummary 在 SVG 菱形旁复用 InlineInput 行内改名（Enter/blur 提交进 undo、Esc 取消）；单击切换达成/拖动改期不受影响
- **依赖连线拖不动（bug）**：连接柄只在 hover 本行（linked=hoverRowId===task.id）时渲染，而 useDepDrag 拖动中会把 hoverRow 改成命中目标行 → 源任务 linked 立即变 false → 柄 DOM 卸载 → pointer capture 随之丢失 → 拖拽被 pointercancel 中止（表现为「一按就弹回、连不上线」）
- 修复：uiStore 增瞬态 depDragTaskId，useDepDrag 起手 setDepDragTask(源)、结束清空；TaskBar 渲染条件改 `(linked || depDragging) && !dragging`，拖动全程保持源柄挂载，capture 不丢
- 浏览器面板实测（合成 PointerEvent 全链路）：里程碑右键→重命名→输入→提交名称落地；拖 sap-3 右柄至 sap-4（已存边，addDependency 去重 6→6，证明命中目标）、再拖至 en-1（新边 6→7）；两次拖动中 `document.contains(源柄)` 均为 true（回归锁定）

### 2026-07-21 打卡改为任务级（多任务目标各自记录耗时）
- **问题（结构性）**：打卡实为目标级（`一天对一个目标最多一条有效记录`），`findCheckIn/setCheckIn` upsert 键 = 目标+日期，`GoalCheckCard` 每目标一张卡一个时长输入且仅单任务时带 taskId。→ 同一目标下多个并行任务无法各自记录耗时（互相覆盖）；甘特 popover 也忽略 taskId，点任务 B 覆盖任务 A。数据模型早有 `CheckIn.taskId`，缺口在 UI + 写入/解析层
- **方案（完整任务级，模型不变、无数据迁移）**：记录改按 `目标+任务+日期` 解析/upsert
  - `dayPanel.dayEntries`：新增 `taskEntries[{taskId,name,status,record}]`（按 taskId 严格解析）、`allRecorded`（每个在办任务都记了才 true，供待办/已完成分组）、`legacyRecord`（旧的未分任务记录，仅提示手动清除）；目标级 `status` 仍取当日全部记录最强（供小环/热度口径）
  - `GoalCheckCard`：单任务目标布局手感不变；多任务目标 = 目标卡头 +「N 个任务」+ 每任务一行（各自状态键 + 展开分钟/备注）；检测到 legacyRecord 显示「旧记录·清除」chip 避免与任务级记录重复计时
  - `actions`：`findCheckIn(goalId,date,taskId?)` 严格匹配 taskId；`setCheckIn` 透传；`batchCheckIn` 多任务日改为每任务一条
  - `CheckinPopover`：记录解析带上 anchor.taskId（修「点 B 覆盖 A」）
  - streak/热度/时长统计（streak.ts/heat.ts/review.ts）**不改**——按目标 max/sum 聚合，天然兼容一目标多条任务记录；目标总时长因不再被单条封顶反而变准
- **历史数据**：旧的多任务「未分任务」记录（taskId 空）不迁移、不改，仍计入目标总时长；单任务目标旧记录本就带 taskId，完全不受影响
- 单测：dayPanel.test.ts 增 4 例（多任务各自解析/allRecorded/legacyRecord/单任务）；全量 97 测试绿
- 浏览器面板实测：英语目标临时加第 2 个并行任务，07-17 卡显示「2 个任务」两行独立；点任务1「跳过」后读 IndexedDB 确认仅 en-1 变 skipped、en-tmp 仍 done，两条记录各带 60 分钟互不覆盖；单任务卡（SAP SD模块）布局回归无变化；测试数据已清理复原。截图接口本机超时，改读无障碍树 + IndexedDB 核对

### 2026-07-22 新增「随缘」打卡规则（不定期任务，不催打卡）
- **问题（体验）**：投篮训练这类"一年随时可能记一次、但某月 99% 的天不记录"的任务，只能选每天/工作日/自定义——都会天天进「待打卡」、不打就算缺卡断 streak，想不缺卡只能天天手动点「跳过」，打扰严重
- **方案**：`Recurrence.type` 加第 4 种 `'adhoc'`（界面名「随缘」），模型仅扩union、无数据迁移、jsonb 存储不动同步
  - 派生一处收口：`isScheduledDow` 对 adhoc 恒返回 false → `expandScheduledDays` 为空 → 自动级联「无应打卡日 / 永不缺卡 / 不断 streak / 自动进度分母 0」；streak/热度/缺卡逻辑均不改
  - `dayPanel`：adhoc 任务天然不入 `dayEntries`（isScheduledDow false）；新增 `adhocEntries`（按目标·任务 order 排序，仅列在日期范围内、未完成、目标未归档者，携带当日该任务记录）
  - 打卡页底部新增默认折叠的「不定期 · N」区（`AdhocSection`），点开才列出供随手补记；复用 `GoalCheckCard` 导出的 `StatusButtons`（限 done/partial，随缘无「跳过」）/`TaskEditor`/`ExpandChevron`；写入走 setCheckIn 带 taskId（任务级）
  - `TaskDrawer`：打卡规则加「随缘」按钮，切换即 `{recurrence:{type:'adhoc'}, progressMode:'manual'}` 一条命令（自动进度分母为 0，故禁用 auto 选项 + 行为说明）
- 记录的时长仍按目标 roll-up 计入年度总览投入时长（review.ts 不改，按目标 sum 天然兼容）
- 单测：derive.test.ts +4（adhoc 无应打卡日/无缺卡/自动进度 0/不进 streak）、dayPanel.test.ts +3（不入 dayEntries 改由 adhocEntries、taskId 严格解析、范围外/已完成/归档过滤 + order 排序）；全量 104 测试绿；tsc/oxlint 干净
- 浏览器面板实测（注入「篮球」目标：日常「体能训练」+ 随缘「投篮训练」）：待打卡仅列体能训练、投篮训练不出现；底部「不定期 · 1」折叠区展开显示「篮球 · 投篮训练」两键（无跳过）；点完成后 IndexedDB 记录带 `taskId:'a1'` 任务级归属；甘特页无控制台报错。注入数据仅在内存（setState 未落库），刷新即净，无需清理

## Phase 5 — 云同步与部署 【已完成 2026-07-18】

- [x] SQL migration（supabase/migrations/0001_init.sql，用户已在 SQL Editor 执行）：6 表（id+user_id 复合主键、data jsonb 存完整实体、updated_at/deleted_at 冗余列）+ RLS（user_id = auth.uid() 全操作）+ server_updated_at 触发器（clock_timestamp）+ upsert_rows RPC（条件 upsert：excluded.updated_at > 现值才覆盖）
- [x] supabase-js 客户端（src/db/sync/client.ts）：未配 .env.local 时为 null，纯本地模式，同步 UI 整体隐藏
- [x] 同步引擎（src/db/sync/engine.ts）：先拉后推增量双向；拉取游标=server_updated_at（服务端触发器盖章，防客户端时钟偏差），推送游标=本地 updatedAt；游标按用户存 localStorage（丢失只导致一次幂等全量重同步）；单飞防重入，同步中再触发结束后补跑
- [x] LWW 归并纯函数（merge.ts + 10 单测，合计 93 全绿）：远端严格更新才赢、回声跳过、墓碑传播、分页重复取最新
- [x] 触发链全套：登录/启动（INITIAL_SESSION）、窗口 focus/visibilitychange、online 恢复、本地写入防抖 3s（persist flush 后经 signal.ts 事件通道，斩断循环导入）、每 5 分钟、手动
- [x] 邮箱认证：设置页登录/注册/退出（注册默认需邮箱确认，UI 已提示）；首次登录无游标=本地全量上传合并；退出保留本地数据与游标
- [x] 顶栏同步状态点（SyncIndicator）：✓/⟳/○/⚠ 四态+未登录，点击弹详情（帐号/上次同步/错误/立即同步/去登录）
- [x] 软删除传播：replaceAllData 改墓碑式清库（清空/导入产生的删除也能传播）；同步后 30 天墓碑真删（本地+云端，每会话清理一次）
- [x] 全链路浏览器实测（真实 Supabase 项目）：种子 158 实体全量上传行数逐表核对一致 → 本地打卡 3s 后推送可查 → RPC 模拟设备 B 改写经 focus 拉回应用 → 异地删除墓碑拉回（内存移除/Dexie 留墓碑）→ 旧 updated_at 推送被服务端 where 拒绝 → 本地删除上行 → undo 恢复上行 → offline/online 事件路径 → 刷新会话恢复自动同步数据完整
- [x] 部署文档：README 重写（Supabase 建表步骤/Vercel 部署/PWA 安装/备份兜底）+ vercel.json SPA 回落 + .env.example
- [x] 性能：syncApi.ts 懒加载门面，supabase-js + engine 切进 208KB 异步分包，主包 538KB（167KB gzip）与 Phase 4 持平，首屏关键路径零增量
- [x] 截图门槛：scripts/capture-phase5.mjs → docs/screenshots/phase5/（设置页登录区 + 状态点 popover × 深浅 4 张，含未登录态断言）

### 关键决策
- **双保险 LWW**：拉取侧客户端裁决必须对照 Dexie 原始行（含本地墓碑）——只看内存会把「本地已删、远端旧版」错误复活（单测锁定）；推送侧 upsert_rows 的 where 兜底，离线设备迟到的旧改动推不倒服务器新版本；顺序固定先拉后推
- **同步引擎直接读写 Dexie 原始表**（不经 repo）：repo 会重盖 updatedAt，拉取行必须保留远端时间戳；引擎属数据层，不违反「UI 不碰 Dexie」
- **applyRemote 不进 undo 栈不触发落库**，只拷贝受影响表、未动实体保持引用（per-goal 派生缓存约定不破坏）
- **settings 不同步**（ganttView/主题是设备本地偏好，SPEC 六表之外）
- 同步开始必先 flushNow()：把 500ms 防抖中的本地写入落库后再基于 Dexie 推拉，否则漏推
- onAuthStateChange 回调内不得同步调 supabase API（官方告诫，setTimeout 出让）；token 刷新事件同 uid 不重复触发同步
- 推送 t0 游标在读脏行前采集：推送期间新写入 updatedAt ≥ t0 留给下一轮，幂等不丢
- **UI 只从 syncApi.ts 导入同步功能**（懒加载门面）：直接 import engine/client 会把 supabase-js 拖回主包；isSyncConfigured 只读 env 不触发加载
- 实测辅助：dev 暴露 window.__syncStore；RPC + REST（带 access_token）可从页面模拟第二设备
- 本机 PowerShell 工具跑 node 脚本会静默挂起（零输出超时），Playwright/node 脚本一律用 Bash 工具跑

## 执行轨道（track）—— 长期迭代项目收成一行 【已完成 2026-07-27】

起因：一个目标（如「AI Agent Project」）下同时有"迭代很快就结束的短命项目"和"持续迭代的长期项目"。后者被拍平成多行散落在时间轴各处，既看不出整条执行路径（6.29 一直延伸到 8.02），又把年度视图淹没。加一层介于目标与任务之间的分组「轨道」：默认折叠 = 一个项目一行（年度视角），展开 = 完整执行路径（项目视角）。规格见 SPEC 4.3.1。

- [x] 领域字段：`Task.trackId?: string`（显式归属）+ `GanttViewState.expandedTrackIds`（默认折叠，故记"已展开"）。Supabase 零 SQL 改动、Dexie 零版本升级 —— 实体整体存 `data jsonb`，加业务字段对 SQL 透明；backup.ts zod 补两处（老备份 `expandedTrackIds` 走 `.default([])`）
- [x] 派生纯函数 `src/lib/derive/tracks.ts` + 16 单测：`buildTracks`（按 `goalId::trackId` 分组、<2 成员不成轨道、head 三级并列规则、区间并集含"相邻一天"合并）/ `aggregateTrackProgress`（按跨度天数加权）/ `memberAtDate`
- [x] `GoalGantt.perTrack`：轨道包络/分段/聚合热度/聚合进度，复用既有 `unionDays + weeklyHeat + bestStatusByDate`，`useGanttDerive` 的 per-goal 缓存零改动
- [x] `rowLayout.ts` 新增 `kind:'track'` 行 + task 行 `depth`，输出加 `trackRowByTrackId / unitRowsByGoal / memberRowsByTrack`；`buildRowLayout` 的 `opts` 缺省时行为与改造前完全一致（既有 6 条测试一行未改仍全绿，是本次改造的回归护栏），新增 6 条覆盖轨道分支；`rowAtY / visibleRowRange` 零改动
- [x] 左栏 `TrackRow` + `TaskRow` 的 depth 缩进与导引线；抽 `grid/ProgressCell.tsx` 共用进度条
- [x] 时间轴：抽 `SummaryBar.tsx`（多分段 + 间隙浅色底条），`GoalSummary` 改用它且视觉零变化；新 `TrackSummary.tsx`（`HeatStrip` 原样复用，一行未改）
- [x] 建轨道三入口：多选右键「合成一条轨道」/ 单个右键「归入轨道「X」」「移出轨道」/ 目标行右键「按依赖链建轨道」（一次性辅助导入，整体可撤销）
- [x] 拖拽改按"排序单元"：轨道整块移动（成员 order 一并平移），成员行禁拖并给出提示
- [x] 依赖线端点上浮 + 轨道内部线隐藏 + 多条收拢去重；筛选保全整条轨道 / 部分命中临时展开；聚焦模式展开全部轨道并在退出时还原；`locate-task` 统一走新的 `revealTask`
- [x] 截图门槛：`scripts/capture-tracks.mjs` → `docs/screenshots/tracks/`（四档缩放 × 深浅 8 张折叠态 + 2 张展开态，含「N 步」徽标渲染断言）
- [x] 全量 131 测试绿、`tsc -b` 与 oxlint 干净

### 关键决策
- **归属用显式 `Task.trackId`，不从 `dependsOn` 推导**：一开始走的是"零字段改动、靠依赖链连通分量推轨道"，被两点否掉 —— ① 依赖表达时序、轨道表达归属，同项目的并行任务串不起来，有先后但无关的任务会被强行合并且用户无法修正；② 若把归属存进 `AppSettings` 则不同步（`TABLE_NAMES` 不含 settings），手机与电脑各存一份。归属是用户数据，必须跟着 tasks 走
- **加字段的成本被高估过**：Supabase 每表 `data jsonb` 存整实体，只有 `updated_at/deleted_at` 是冗余列，加业务字段零 SQL、零 Dexie 升版
- **轨道名派生自最早成员**，不另开实体表：省掉 9 处改动（含 SQL 白名单与 Dexie 升版），代价是轨道不能单独命名/上色（见 SPEC 4.3.1 局限清单与升级路径）
- **`expandedTrackIds` 而非 collapsed**：默认折叠时只有记"已展开"语义才自洽；`trackId` 是稳定 id，不随头任务改期漂移，故无需交集判定或迁移代码
- **展开后保留轨道汇总行**：折叠按钮位置不跳、可对照总路径看具体步骤，代价是每条轨道多占 40px
- **`buildRowLayout` 加可选参数而非改签名**：缺省等价于改造前，旧测试即回归护栏
- 截图脚本两处坑：`updateSettings/execute` 落库防抖 500ms，写完立刻 `page.goto` 会丢改动（主题不生效、轨道消失），须 `waitForTimeout(700)`；缩放档位是 `role="radio"` 不是 button

## 番茄钟 P1（2026-08-14）—— 自动休息循环 · 悬浮小窗 · 到点提醒可靠化 · 选择器收窄

用户日用四条反馈，两条是真缺陷、两条是范围切错。`tsc -b` + oxlint + vitest **225 通过 / 12 文件** 全绿。

### 一、休息循环从「空档」变成真能跑（缺陷）

`shortBreakMin` / `longBreakMin` 在 domain、defaults、设置页 UI、backup zod 里全量存在，但全仓**唯一**的 `phase:` 赋值点是 `kernel.ts` 的 `phase: 'focus'` —— 没有任何代码路径能启动休息段。用户设了「短休息 5 分」得到的是**零行为**。

**这次修的是规划错误，不只是代码**（复盘留档，别再犯）：
- **表层**：规格 §二/§十三 把「自动开始休息」定为 P1，这个决定本身没错；错在同一份规格的 §三 又把三个休息设置项**全量写进 v1 设置页**。设置项是产品对用户的承诺。规矩应是**能力与其配置项同生同死**——要么一起做，要么一起不出现。
- **中层**：范围裁剪的判据用了「哪些能省」，正确的判据是「去掉之后它还叫不叫这个东西」。「专注—休息交替」是番茄工作法的定义本身，`focusMin` 与 `shortBreakMin` 是同一机制的两半。可以砍全屏模式、砍成就系统，不能砍循环。
- **底层（最值得记）**：§11.3 把「连续跑 4 段确认长休息节律」列为人工验收项，而 v1 **结构上永远走不到长休息**（§5.2b 自己论证过每段到点后 100% 回 `idle`）。这条验收项写下时就该炸出矛盾；它没炸，是因为那 6 条被整体标记为「待用户本人过」，于是永远没有执行者。⇒ **任何"推迟给人工"的验收项，落笔时必须先做一次纸面自查（这条在当前代码里走得到吗）**，否则等于没写。

**实现**：新增 `kernel.startBreak(kind, owner)`（与 `startFocus` 同构，休息仍不落库）；接线点只有一处 —— `terminate()` 的末尾，三道闸缺一不可：① 只有 `outcome === 'completed'` 才进（`stopped`/`discarded` 是用户主动中断，此时弹休息是骚扰）；② 只有 `Date.now() - endAt < AUTO_BREAK_FRESH_MS`(60s) 才进（合盖两小时后回来补算的那段，休息早就过完了）；③ leader 门禁（其余标签靠 `storage` 事件同步）。新增设置项 `autoBreak`（默认开）。`startBreak` **不清 `lastResult`**（结果卡要继续留在面板上）。

**实测（本机 Chrome，真实等待）**：`cycle` 预置 3 → 跑一段 61 秒专注 → 落库 `focusMs 61000 / completed`、`cycle` 3→4、**自动进入 `longBreak`（15 分）** + `alert: focusEnd`。这正是 v1 那条结构上无法通过的验收项，现在真跑通了。

### 二、悬浮小窗（Document PiP）

`documentPictureInPicture.requestWindow()`，Chrome/Edge 116+ 桌面。选它而不是自绘浮层：它是**真正的系统级窗口**，浮在所有窗口之上、最小化浏览器后依然可见 —— 这正是「到点了我在别的软件里，什么都看不到」的解药。小窗与主页面**同一个 JS realm**，kernel / ticker / store 直接可用，零跨窗通信。

新文件 `src/pomodoro/pip.ts`（窗口生命周期 + 样式表搬运 + 主题 `MutationObserver` 跟随）与 `PipView.tsx`（portal 内容，倒计时仍走那一个 1s 单例 ticker + ref 直写，零每秒重渲）。入口：面板底部「悬浮小窗」按钮 + 设置项 `pipAuto`（默认关，「开始专注时弹出」）。⚠️ `requestWindow` 需要 transient user activation ⇒ 只有「开始专注」这类手势路径能自动开窗；自动进休息、恢复结算不是手势，那些路径只更新已开的小窗。不支持的浏览器**不渲染入口**（安静降级，不提示）。

**实测（`scripts/check-pip.mjs`，系统 Chrome 有头）**：空闲 `25:00 | 待开始 | 开始` → 专注中 `0:03 | 专注 · 第 1/4 段 | 🧩 SAP系统 · … | 暂停 停止 丢弃` → 到点整窗醒目态 `这段专注到点了，休息一下 | 知道了`（此时 `phase` 已是 `shortBreak`）→ 点「知道了」回到 `4:59 | 短休息` → 切深色主题小窗背景 `#f7f7f8 → #101014` 跟随。
⚠️ **本机浏览器面板建不出 PiP 窗口**（`InvalidStateError: Internal error: no window`，API 存在但宿主没有真实窗口）⇒ 这一条只能用系统 Chrome 有头模式验，已固化为 `scripts/check-pip.mjs`。

### 三、到点提醒为什么「开了也没效果」（缺陷）

三个独立成因，逐个修：

1. **补算路径完全没有可见出口**（主因）。`chime.ts` 的 `if (!document.hidden) return` 之后什么都不做。而页面一旦被浏览器冻结（`frozen` 态下所有 timer 都不跑），到点时闹钟根本没触发，等用户切回来走 `catchUp()` 补算结算 —— **此刻页面已经 visible** ⇒ 只响一声铃，面板不点开就什么都看不见。⇒ 新增 `alert` 状态并把置位**挪到 `document.hidden` 判断之前**，小窗的醒目态与结果卡都挂在它上面。
2. **多标签下 leader 被冻结 = 全员静默**。`onAlarm` 里 `!isLeader && leaderKnown` 让 follower 直接 return；leader 恰好是被冻结的后台标签时，没有任何标签会结算、响铃。⇒ follower 改为等 `ALARM_FALLBACK_MS`(3s) 后复查运行态，还在就自己接手（`terminate({forced:true})` 绕过 leader 门禁负责响铃与起休息）。重复由预生成 `sessionId` + `settledIds` + `storage` 事件三重兜住，最坏是响两声而不是丢数据。
3. **权限层不可观测**。设置页只显示开关是「开」，而通知可能被 Chrome 站点权限、Windows 通知设置、专注助手任一层吞掉。⇒ 加「通知权限：未授权/已授权/已拒绝/不支持」实时状态 + **「发送测试通知」按钮**，一次点击就能把三层分离；诚实说明补上「只在最小化或切到后台时发送」与「后台可能延迟」。

### 四、任务选择器收窄（`Task.noFocus` + 最近使用）

- `Task` 加 `noFocus?: boolean`，**反向存储**（缺省 = 参与）⇒ 老数据零迁移；给现有实体加字段对 Supabase 透明，**零 SQL、零 Dexie 升版**。同步补进 `backup.ts` 的 `taskSchema`（zod 默认 strip 未声明键，漏了就是导入备份后标记被静默丢弃）。
- 三个写入入口，全走现成的 `patchTask`/`patchTasks` ⇒ 自动进 undo：任务抽屉「打卡规则」区下方一行开关、甘特右键菜单一项（多选时整批翻转）、**选择器行内 hover 的 `⊘`**（在被打扰的当下就能清掉，下拉不关闭）。
- 选择器改三段：`最近`（localStorage `yearflow:pomodoro:recentTasks`，上限 8 存 5 显，不受 `noFocus` 与「今日在办」约束）/ `今日在办`（过滤 `noFocus`）/ `显示全部（另有 N 个已标不计时）` 折叠区。**搜索模式不受任何过滤影响** —— 搜得到才叫逃生阀。`dayEntries + adhocEntries` 合并去重那三条规格铁律一行未动。
- 实测：⊘ 一下 → 该任务移入折叠区、计数正确；`Ctrl+Z` 后 `noFocus` 计数归 0。

**新增文件**：`src/pomodoro/pip.ts`、`src/pomodoro/PipView.tsx`、`scripts/check-pip.mjs`、`scripts/capture-pomodoro-p1.mjs`（4 张截图：休息中面板 × 选择器三段分组 × 深浅）。

**仍待用户本人真机过**：① 最小化浏览器 25 分钟，看小窗倒计时是否卡住、到点提醒是否准时（**开着 PiP 小窗时 opener 大概率不被冻结，但这是行为观察不是规范承诺**，小窗倒计时卡住本身就是最好的自检信号）；② 设置页「发送测试通知」→ 若没弹，依次查 Chrome 站点权限 / Windows 通知设置 / 专注助手；③ 双标签只响一声。

---

## 番茄钟模块 —— 专注计时与真实投入统计 【S1~S5 全部完成 2026-08-13】

起因：现有 `CheckIn.minutes` 是手填估算（chips 10/15/30/60），只能表达「这天这个任务大概花了多久」，无法回答「实际专注了多少、什么时段、被打断几次」。加一个番茄钟：日常工作时集中注意力，并把年度总览的「投入时长」从估算升级为实测。

规格书：**`docs/POMODORO_SPEC.md`（983 行，SPEC 扩展，番茄钟范围内以它为准；S2 评审后定稿）**
前置事实依据：`docs/pomodoro/01~04-facts-*.md`（4 份勘察/研究报告，共 ~10 万字符，区分【读码确认】与【推断】）

### 会话规划（5 个会话，每个独立可提交）
- **S1 抢救落盘 + 规格书初稿** 【已完成】
- **S2 对抗评审 + 规格定稿** 【已完成】
- **S3 数据层 + 计时内核** 【已完成】：§四 21 项 + `0002` SQL + `derive/focus.ts`（47 条单测）+ `src/pomodoro/` 内核
- **S4 桌面 UI 完全体** 【已完成】：顶栏胶囊 + 面板 + 结果卡 + 结算对话 + 声音/通知/title + `P`/`Shift+P` + 设置区 + 打卡页入口
- **S5 统计可视化 + 打磨验收** 【已完成】：甘特中间态 + 补卡建议 + 会话历史/补录 + 复盘专注指标 + 性能实测 + 截图门槛

纪律（额度保护）：每会话开头读 CLAUDE.md → 本文件 → POMODORO_SPEC.md；除 S2 外不用 agent；到 85% 额度无条件收手并留交接；结尾 `tsc -b` + oxlint + vitest 全绿再 commit。

### 修复（2026-08-13）：任务选择器长列表被压扁 + 下拉顶出视口

用户报告：番茄钟选任务时「任务太多会被截断」。实测下来不是数据被截断，是**每一行都在、但被压扁到 13px 且滚不动**。

**根因**：`TaskPicker` 的列表是 `flex flex-col overflow-y-auto`，而每个选项行自带 `truncate`（即 `overflow: hidden`）。CSS 规范里 flex item 的 `min-height: auto` 只有在 `overflow: visible` 时才解析为内容高度；子项一旦 `overflow: hidden`，自动最小尺寸退化为 **0** ⇒ 16 行被硬塞进 `max-h-56`（224px），每行压到 ~13px 文字上下削平，且因为「内容装得下」滚动条根本不出现。

**修复**：
1. 列表内所有 flex 子项（选项行 / 分组标题 / 空态 / 搜索框 / 底部「暂不归类」）一律 `shrink-0` ⇒ 行高恢复 26px、溢出、滚动条正常工作。
2. 下拉改为**打开时量视口**（`useLayoutEffect` + resize 监听）：下方装不下且上方更宽裕 ⇒ 翻到上方开；否则就地把列表高度压到 `min(224, 可用空间 - chrome)`，但不低于 96px。几何常量进 `pomodoro/constants.ts`（`PICKER_*`），不散落魔数。面板底部那批 compact 选择器（未归类归类行、`SessionHistory` 补录行）以前展开会直接顶出屏幕，现在必定完整可见。

**实测**（`scripts/capture-picker.mjs`，注入 24 个每日任务撑爆列表，系统 Chrome）：行高最小 26px（修复前 13px）、`scrollHeight 203 > clientHeight 96` 且能滚到底；视口压到 620px 时补录选择器 `flippedUp: true` 且完整落在视口内；深浅两主题各 3 张图 → `docs/screenshots/pomodoro/picker-*.png`。`tsc -b` + oxlint + vitest 185 通过。

### S5 产出（2026-08-13）：统计可视化 + 打磨验收（番茄钟模块收尾）

`tsc -b` + oxlint + vitest **185 通过 / 11 文件**（既有 131 条仍一行未改 ⇒ 回归护栏依然成立）。主包 **187.75 → 190.21 KB gzip（S5 +2.46KB；番茄钟全模块累计 +11.4KB，门槛 ≤15KB）**，recharts 仍只在 review 分包（107.01KB gzip），新增依赖 0 个。

**新增/改动**：`derive/focus.ts` 加 `focusIndexForGantt` 与 `focusStats`（+7 条单测）；`CheckinDots`（中间态描边）、`BarsLayer`/`GanttView`（`focusIndex` 独立 `useMemo`，与 `useGanttDerive` 平行）、`BarTooltip`（「专注」行走新 prop）；`CheckinPopover`（专注时长 + 一键补卡）；`GoalCheckCard` 新增导出组件 `FocusAutoBadge`（自动值徽标 + 补卡，**替掉了三处重复的展示 span**）；`CheckinPage`（「这天你专注了 X · N 段」）；`ReviewPage`（未归类灰字 + 专注指标卡 + `Stat` 小组件）；新文件 `src/pomodoro/SessionHistory.tsx`；`scripts/capture-pomodoro.mjs` 扩到 **28 张**（S4 14 张 + S5 14 张）。

**一处对规格签名的修改（已回填 SPEC §七）**：`focusIndexForGantt` 初稿是 `(checkIns, sessions, year) → noCheckInDaysByGoal`。实现时发现两点：① 「无打卡」在渲染侧本来就成立——`CheckinDots` 只给 missed 与占位两个分支加描边，而这两个分支的定义就是「该任务该日没有打卡记录」，派生层再算一遍是重复且更弱的判断；② goal 粒度会串味——目标下任务 A 已打卡、任务 B 只跑了番茄时，goal 级交集会把 B 的标记整个抹掉，**恰恰是 §6.3 要解决的那个场景**。⇒ 改成 `(sessions, year) → { focusDaysByTask, msByTask }`，依赖收窄为 `[focusSessions, year]`，顺带消掉了「每次打卡编辑全表重扫」那笔已知代价。

**一处实现期发现的缺陷（写代码时就修了，值得记住）**：`SessionHistory` 起初 `createPortal` 到 body —— 胶囊的「点外部关闭」是 `rootRef.contains(e.target)` 的 DOM 包含判断，portal 出去的节点不在 rootRef 里，**点对话框任何一处都会把面板连同对话框一起卸载**（表现为「点一下就消失」）。改成与 `AskDialog` 一样挂在胶囊的 relative 容器内（`fixed` 相对视口，父容器不影响定位）。

**§11.2 自动化实测（Playwright + 系统 Chrome，本机 dev）**：
- 中间态：删掉某任务最近 3 天打卡 + 注入 3 段会话 ⇒ month 档 `circle[stroke="var(--warning)"]` 恰好 3 个；4x 放大自查（深浅两主题）与「纯 missed 点」「今日环」三者清晰可分
- bar tooltip：`专注 1 小时 40 分`（25+25+50），且 hover 期间 `__ganttDeriveComputes` 增量 **0**（没把 `focusSessions` 拖进那个 hook）
- 打卡点 popover：`专注 50 分` + `一键补卡` ⇒ 写出 `status: done, minutes: 50`
- 打卡页：切到有会话的日期 ⇒ 「这天你专注了 1 小时 20 分 · 2 段」+ 行内「补卡」按钮 1 个，点击后打卡数 100 → 101
- 复盘页：`另有 1 段未归类（30 分）未计入` + 专注指标卡（4 段 / 平均 33 分 / 被打断率 25% / 合计 2 小时 10 分）
- 专注记录对话框：列出 4 段、改时长 25 → 42 落库且 undo 栈恰好 +1、**点对话框不会把面板关掉**、补录一段写出 `source: 'manual'`
- 移动端 375×812：番茄入口零节点

**§10.1 性能实测（800 段会话 + 番茄钟运行中，并做「清空会话」对照组）**：
| 指标 | 实测 | 门槛 |
|---|---|---|
| 首屏（生产构建 `vite preview`，导航 → 首根 bar） | **269ms**（dev server 下 959ms，是 Vite 未打包模块图的成本） | <1s |
| 缩放四档收敛（含 150ms 插值动画 + 3 帧稳定判定） | 199~278ms／对照组 198~329ms（**开会话反而略快 ⇒ 差异是噪音**） | 切换 <150ms |
| 拖 bar 帧间隔 | 中位 **16.7ms**、p95 16.9ms、>32ms 帧 1 个／对照组 0 个 | 60fps |
| 拖拽期间 `__ganttDeriveComputes` 增量 | **1**（落手提交那一次，与不开番茄一致） | 不额外触发 |
| 番茄跑 3 秒期间派生重算 | **0** | 每秒 0 次重渲 |

**§11.3 六条人工清单仍待用户本人过**（无自动路径，需真实硬件与真实等待）：到点提示音音色、系统通知弹出与点击回焦、后台标签跑满 25 分是否准点、合盖休眠 30 分后的结算对话、双标签只响一声、连续 4 段确认长休息节律。

### S4 产出（2026-08-13）：桌面 UI 完全体

`tsc -b` + oxlint + vitest **178 通过 / 11 文件**（一条既有测试未改）。主包 **178.81 → 187.75 KB gzip（+8.9KB）**，门槛 ≤15KB ⇒ 面板不必拆 `lazy()`。新增依赖 **0 个**（Web Locks / AudioContext / Notification 全是平台 API）。

**新增文件**：`src/pomodoro/` 下 `ticker.ts`（1s 单例 ticker）、`format.ts`（mmss / 中文时长）、`title.ts`（隐藏时倒计时 + 闪烁降级 + 幂等 `restoreTitle`）、`chime.ts`（OscillatorNode 合成 + 通知 + 权限请求）、`api.ts`（所有「开始」手势的统一入口，保证 AudioContext 在手势里解锁）、`useSelLabel.ts`、`TaskPicker.tsx`、`PomodoroPanel.tsx`、`ResultCard.tsx`、`PomodoroWidget.tsx`（胶囊 + 结算对话 + 快捷键）、`PomodoroSettings.tsx`、`StartFocusButton.tsx`；`scripts/capture-pomodoro.mjs`（14 张截图 → `docs/screenshots/pomodoro/`）。
**改动点**：`tokens.css` 只加 `--font-32`；`App.tsx` 插胶囊 + typing 守卫补 `SELECT`；`GanttView.tsx` 同款守卫；`ShortcutHelp` 加 `P` / `Shift+P`；`SettingsPage` 加「番茄钟」区；`CheckInPage` / `GoalCheckCard` / `AdhocSection` 接自动值与 ▶ 入口。

**性能门槛实测（甘特页 + 面板打开态，6 秒 MutationObserver）**：DOM 变更 18 次**全部**是倒计时/进度环/title 的 ref 直写，**其它变更 0 次** ⇒ React 重渲每秒 0 次；`window.__ganttDeriveComputes` 15 → 15（开着番茄钟不触发任何额外派生）。

**§11.2 主要项实测（本机 dev + 双标签）**：
- 暂停：剩余量冻结、胶囊转 `⏸`、**暂停期间心跳照写**（否则「暂停去开会」回来必弹一次无谓对话）
- 停止：恰好 1 行、undo **+1 格**、`outcome: 'stopped'`、`pauses` 1 段、运行态 key 已清、title 已恢复
- **终止竞态**：`plannedMs` 1.5s 后立刻停止 ⇒ 仍只 1 行 / 只 +1 格，`stopped` 没被随后的 timeout 改写成 `completed`
- 恢复：刷新无缝续跑（含移动端宽度下）；`gap > 90s` ⇒ 结算对话，`算到刚才 5 分` 落库正好 300000ms（走 `netFocusMs`，暂停未被重复扣）
- `> 4h` ⇒ `hardCut`：`focusMs` clamp 到 `plannedMs`、`needsReview` 徽标出现，`[知道了]` 清掉徽标且**不动时长、不置 `source:'manual'`**
- `< 60s` ⇒ 不落库 + 轻 toast「这段不足 1 分钟，未记录」
- 未归类 → 面板「N 段未归类 · 去归类」→ 选任务 ⇒ `改归属为「…」` 一条 undo，计数归零
- 「✓ 记为完成」是**独立一条 undo**（`打卡「SAP系统」完成`），按钮即时回显「已完成 ✓」；未归类时禁用并说明原因
- 打卡页：▶ 起跑归属正确带 `taskId`，行内并列显示「25 分（自动）」，分钟框 placeholder「自动 25 分」且**不预填**；运行中该行图标转 🍅
- 设置页数字框 clamp：`999 → 180`、`0 → 1`，都写回并回显
- 移动端 375×812 冷启动：番茄入口**零节点**，但计时照常跑（拉宽即无缝接上）
- 双标签：显示天然一致（follower 也走 `Date.now()` 现算）；**修正后**只有 leader 落库/响铃，follower 零写入零 undo

**一条 S4 实测发现并修正的缺陷（已回填规格 §5.6 第 3 条）**：`kernel.ts` 的 `leaderKnown` 原本写在 Web Locks 授予回调里 —— 那是 leader 视角，而消费者是 follower 的门禁。结果排队中的 follower 永远认为「还没选出 leader」⇒ 每个标签各自结算各自响铃；双标签实测**由 follower 抢先落库**，结果卡与响铃跑到用户没在看的标签，声音响两遍（Dexie 行数靠幂等 id 仍是 1，所以不丢数、不报错，极易被当成玄学）。改为「只要 `navigator.locks.request` 存在就立刻置位，request reject 才降级」。

**两条实现细节值得记住**：
- 胶囊/hero/环的文本都由 ticker 经 ref 写，但**额外挂了一个每次重渲后补写的 `useLayoutEffect`**：状态迁移（开始/暂停/结算）与设置改动要立刻反映，否则最长会空着一整秒才刷新。
- 任何来源起的一段专注都把选择同步回面板 `sel`（`running.sessionId` 变化时）。少了它：从打卡页 ▶ 起跑，这段结束后面板回显「暂不归类」，用户接着按 `P` 就起了一段没归属的会话。

**本机环境两个坑（下次别再踩）**：① Playwright 里 `getByRole('button', {name})` 匹配的是**可及名**，任务选择器的可及名来自「目标 · 任务」文本会随数据变，要按 `title` 定位；② 用 `dispatchEvent(new Event('blur'))` 验不了 React 的 `onBlur`（React 走 `focusout`），必须真实点走焦点。

### S3 产出（2026-08-13）：数据层 + 计时内核落地（UI 留给 S4）

`tsc -b` + oxlint + vitest **178 通过 / 11 文件**（既有 131 条一行未改仍全绿 ⇒ 回归护栏成立）。

**新增文件**：`src/lib/derive/focus.ts`（结算 / 恢复判定 / 投入口径，纯函数）+ `focus.test.ts`（47 条）；`src/pomodoro/constants.ts`（阈值 + 进度环几何 + localStorage 键）、`running.ts`（运行态与节律计数的 localStorage 存取）、`store.ts`（瞬态 zustand，**只存状态迁移时才变的字段**）、`kernel.ts`（闹钟 / 心跳 / Web Locks 选主 / 终止序列 / 恢复 / DEV 测试面）；`supabase/migrations/0002_focus_sessions.sql`。

**§四 21 项全部打勾**，其中四处无编译护栏的处理方式：
- `TABLE_NAMES` / `hydrate` 的 `set()` / `TABLE_LABEL`：逐处加键并就地留下「漏改不报错 + 后果」的注释。
- **`replaceAllData` 的 `set()` 改为 `TABLE_NAMES` 驱动**（`Object.fromEntries` + `toMap`），与同函数的写盘循环同源 ⇒ 这一处的风险**结构性消除**，将来加表不可能再漏。
- `TABLE_LABEL` 类型从 `Record<string,string>` 收紧为 `Record<TableName,string>` ⇒ 从此有编译护栏。

**三条实施期新发现（都已回填规格）**：
1. **同步引擎「单表失败不中断整轮」被否决**（详见 POMODORO_SPEC §4.2 与 §十五「裁决为不改」第 4 条）：`pushAll` 推送游标是全局单值且在表循环之后才推进，吞掉单表异常会让该表脏行**永久低于游标、再也不被推送**；现状 fail-fast 反而安全（游标不动 ⇒ 下轮重试）。用户已执行 0002 ⇒ 永久性失败条件消失。`engine.ts` 只加 `REMOTE_TABLE` 一个键。
2. **§11.2 的 `start({plannedMs: 3000})` 用例结构上跑不通**：3 秒 < `MIN_SESSION_MS` ⇒ `settleSession` 必然返回 `null`，永远落不了库。已改为 62 秒，或用「注入 `startAt` 在数分钟前的运行态 + `forceSettle()`」。
3. **`backup.ts` 的 `pomodoro` 默认值直接引用 `DEFAULT_SETTINGS.pomodoro`**，不手抄第二份：手抄就必须与 `defaults.ts` 逐字段深相等，否则 `backup.test.ts` 那条 `toEqual(DEFAULT_SETTINGS)` 会失败。顺手也给 `SettingsRepo.get()` 加了 `pomodoro` 的深合并（与 `ganttView` 同款），老 settings 行缺字段时自动补齐。

**浏览器实测（本机 dev）**：
- **Dexie v1 → v2 迁移决定性验证**：用 Dexie 自己按 v1 原始 schema 建库 → 写入 goal/checkIn/settings → 换新 schema 打开 ⇒ `verno` 1→2、老 7 表与数据全部保留、`settings.value` 完好、新表 5 个索引（`goalId/taskId/date/updatedAt/[goalId+date]`）全部可查。
- **落库 / undo 链路**：注入 5 分钟前的运行态 → `forceSettle()` ⇒ 恰好 1 条 Dexie 行、undo 栈 **+1 格**、label「记录专注 5 分钟（未归类）」、`outcome: 'stopped'`、运行态 key 已清、**节律计数未递增**（stopped 不算）；连调两次 `forceSettle()` 无重复写入；`Ctrl+Z` 后内存移除且 Dexie 留墓碑（供同步传播删除）、redo 栈保留。
- **`replaceAllData` 七键路径**：载入示例数据后内存与 Dexie 逐表完全一致（103 打卡 / 12 任务 / 5 目标…），无分叉；空 `sessions` 下 `monthlyGoalStats.minutes` 与纯手填累加**逐分钟相等**（225 == 225）。
- 设置页「数据」区已多出「专注会话 N」，且计数改为直接数 Dexie（容量红线的观测手段不会被将来的窗口化封顶）。

**S4 起注意**：内核已在 `App.tsx` 的 `hydrated` 之后 `initPomodoro()` 一次；`window.__pomodoro = {store, remainingMs, start, forceSettle}`（DEV）。响铃/通知走 `setChimeHandler(fn)` 注入，**排在落库之后**（音频异常绝不阻断数据写入）。v1 没有任何路径会进入休息阶段（自动休息是 P1），休息态代码只为「残留态清理 + 将来升级」存在。

### S2 产出（2026-08-13）：两名评审员对抗证伪 → 规格定稿

方式：数据正确性视角 + 手感/性能/平台视角各一名 agent 并发，纪律是「每条断言回到真实代码核 `path:line`，禁止『看起来合理所以通过』」。规格从 757 行增至 983 行，**新增 §十五 评审留档**（含被裁决为不改的 3 条与「初稿是对的、不必再纠结」的 12 条，S3 不要重复论证）。

**9 条致命问题（都已回填规格）**：
1. 忘执行 0002 时 `pullAll` 先抛错 ⇒ **六张老表也停止同步**（不是初稿说的「只有新表不同步」）。⚠️ **诊断成立但处方在 S3 被否决**（吞掉单表异常会让该表永久漏推，见上「S3 产出」第 1 条）
2. 第 4 处无编译护栏 `replaceAllData` 的 `set()`（见上）
3. `deleteTasks` 批量删除是独立路径，级联漏改 ⇒ 孤儿会话仍计入统计且 UI 无法清理
4. `clockAnchor` 持久化 ⇒ 刷新一次就 `needsReview`，徽标沦为噪音
5. `cycleIndex` 存 `RunningState` ⇒ v1 每段回 idle 即删 key ⇒ 恒为 0，长休息永不触发。改为独立 key + 三条清零规则
6. 恢复判定「暂停总时长」未定义 ⇒ 可能把**暂停中的会话按 completed 全额结算**
7. 恢复判定完全没覆盖休息阶段 ⇒ 会**把一段休息写成专注会话**污染统计
8. 到点 timeout 与「停止」竞态 ⇒ 一次会话两格 undo（幂等 id 只保 Dexie 行数、保不住 undo 栈）。⇒ §5.3b 硬性终止序列
9. 「`ReviewPage` 零改动自动生效」错误 ⇒ 不传 `sessions` 就是番茄数据永不进复盘，且 tsc/测试全绿

**其它已定稿的实现约束**：口径全程 ms（初稿「逐段 round 再求和」与自己立的规矩冲突）；`planRecovery` 改带优先级的有序链 + `needsReview` 作横切标记；心跳暂停期间照写（否则「暂停去开会」天天弹结算对话）；Web Locks 必须模块顶层非 effect（StrictMode 双调用 + 永不释放 = 结构性泄漏）；内核全部模块单例、与组件挂载无关、且不得在 `hydrated` 前 `execute`；点阵中间态改用**点描边**（竖线在 7px 点里会糊）并承认 **year/quarter 档看不见**（`HEAT_MODE_THRESHOLD=10`）；DEV 句柄改为显式测试面（否则 §11.2 两条用例无法执行）。

### S1 产出与已拍板的核心决策
- [x] 4 份事实包从 workflow journal 抢救进 `docs/pomodoro/`（上一轮 workflow 跑完前 2 阶段后额度中断，结果只存在于临时 journal，仓库零文件）
- [x] `docs/POMODORO_SPEC.md` 全 14 章（领域模型 / 存储同步备份改动清单含完整 SQL / 计时内核状态机 / 与打卡口径 / 派生统计 / UI 逐界面规格 / 边界故障表 / 性能与容量红线 / 测试清单 / S3-S5 批次 / 局限与升级路径 / 被否决方案附录）
- [x] 用户拍板三项：范围 = 规格定稿 + 全部实现；打卡耦合 = 独立新表 + 人确认打卡；**v1 纯桌面（移动端不做）**

**核心决策（S3 起直接执行，不再重新论证）**
- **新增第 7 张实体表 `focusSessions`**（远端 `focus_sessions`）。一条记录 = 一次专注会话（`startAt/endAt/pauses[]` + 结算后的 `focusMs`），**不含任何需要累加的字段** —— 这是 append-only 行在整行 LWW 下天然安全的原因。塞 `CheckIn.minutes`（LWW + 累加 = 静默丢数）与塞 `AppSettings`（永不同步）都已被结构性否决，理由见 SPEC §十四
- **运行中状态存 localStorage，不入库不同步不进 undo**；只有「已结束的会话」走一次 `execute`。心跳绝不走 `persist`——否则 `emitLocalWrite` 会不断重置同步的 3 秒防抖，番茄运行期间云同步被无限推迟
- **时长唯一权威 = `Date.now()` 差值**；`performance.now()` 只用于**同文档内**探测时钟跳变与动画（**绝不持久化 anchor**：它跨文档归零，存进 localStorage 会让每次刷新都误报 `needsReview`）；闹钟用**单根长 `setTimeout`**（链长 1 ⇒ 免疫 intensive 档，但**不免疫 frozen**，故 `visibilitychange→visible` 补算是必需路径而非兜底；回调里下一根 timer 要先跳宏任务，否则链长会累积）；绝不 tick 累加、绝不用 rAF
- **到点自动结算**是消灭「忘记停」的主手段；页面被冻结时按计划终点结算；`focusMs` 无条件 clamp 到 `plannedMs` ⇒ 休眠 3 小时结构上不可能记成 3 小时；4h 硬截断 + `gap > 90s` 结算对话 + 跳变标 `needsReview`
- **打卡 `status`/streak/热度/点阵/自动进度全部不动**（既有事实：`streak.ts`/`heat.ts`/`scheduled.ts`/`dayPanel.ts`/`derive/gantt.ts`/`tracks.ts` 全部只看 `status`、不消费 `minutes`）⇒ 131 个既有测试零风险。唯一连接点是结果卡上的 `[✓ 记为完成]` 独立命令
- **统计层一处收口 `effectiveMinutes`**：在 `(goal, task, date)` 粒度取 `max(自动, 手填)` 再求和（按任务分桶是关键：目标级取 max 会丢掉「A 手填 60 + B 番茄 25」里的 25）。**全程 ms、只在渲染那一行取整**；消费端 **4 处**（`review.ts` 两处 + `AnnualOverview` + `ReviewPage` 传参，S2 纠正）。新增 `sessions` 参数缺省 ⇒ 既有 review 单测一行不改即回归护栏
- **多标签用 Web Locks 选主**（永不释放的 exclusive 锁；标签崩溃锁自动释放，无需心跳超时，胜过 BroadcastChannel）；显示一致性免费（剩余时间 = f(记录, `Date.now()`)）；结算用预生成 id 幂等兜底
- **v1 不碰 Service Worker / PWA 配置**：纯桌面用 `new Notification()` 即可，从而避开「改 SW → 已 code-split 的懒加载 chunk 部署后 404」风险区。已核实全仓零 `virtual:pwa-register` 引用 ⇒ SW 更新不会自动 reload，不会打断运行中的计时（若将来有人加 `registerSW({immediate:true})`，此结论失效）
- **顶栏胶囊是主形态**，倒计时**直写 DOM（零 React 重渲）**。若每秒 setState，甘特页每秒重渲会直接违反「拖拽 60fps」门槛。⚠️ 不能照抄 `dragHint`（那是 React 树外的 `createElement` 元素）：胶囊在顶栏 JSX 里，承载元素必须是**零 children 的空 `<span ref>`**，否则 App 重渲会刷掉 ticker 写的值；面板 hero 数字与进度环共用同一个 1s 单例 ticker
- 快捷键 **`P`**（已核实空闲）；**不抢空格、不用 Esc**（Esc 全仓 9 个消费者）；必须补进 `ShortcutHelp` GROUPS
- **唯一令牌缺口**：`tokens.css` 字号封顶 `--font-20`，面板 hero 倒计时需新增 **`--font-32`**；进度环几何落新建的 `src/pomodoro/constants.ts`（仓内已有两处手写环，不塞 `gantt/constants.ts`）
- **容量红线 8000 行**（约 1.4-2.7 年）：v1 全量 hydrate（与既有 7 表一致、零特例），越线后启用「近 400 天窗口化 hydrate + `exportBundle` 该表改读 Dexie + **`replaceAllData` 墓碑差集改读 Dexie** + 往年 async 补载」。`date` 索引在 v1 一次建好 ⇒ 将来切换无需再升 Dexie 版本。设置页计数须改 `db.*.count()`，否则窗口化会把观测手段自己封顶在 6400
- **同步游标**：推送游标是全局单值，但 `BaseRepo` 无条件重盖 `updatedAt` 且 `persist.ts` 是唯一应用层通道 ⇒ 结构上不可能漏推（S2 复核，从「坑」降级为文档性约定）
- ⚠️ **加表的 4 处无编译护栏**（漏改静默出错）：`TABLE_NAMES`（漏 = 新表永不同步/不导出）、`hydrate` 的 `set({...})`（漏 = 表在但内存永远空）、**`replaceAllData` 的 `set({...})`（漏 = 内存与 Dexie 分叉，已软删数据复活并推上云——S2 新发现，严重度最高）**、`SettingsPage.TABLE_LABEL`（漏 = 界面渲染 undefined）

## 年报模块 —— 年度收官报告（叙事长图）【Y1 完成 2026-08-14】

起因：现有 `AnnualOverview` 只回答「数字是多少」，不回答「这一年到底发生了什么、我不知道的是什么」。加一个 `/year` 叙事长页：11 个 beat，每个 beat = 一句话结论 + 一个 hero 数字 + 一张自绘图，读完 3 分钟，可导出长图 / 打印，每条结论能一键跳回甘特图。

规格书：**`docs/ANNUAL_SPEC.md`（SPEC 扩展，年报范围内以它为准）**

**本模块最大的结构性优势：纯派生页**——不加表、不加字段、无 SQL、无 Dexie 升版、无同步改动。番茄钟那 21 项加表清单的成本整个消失，风险面只有「新页面本身」。

### 批次规划（4 个会话，每个独立可提交）
- **Y1 规格定稿 + 派生层 + 单测** 【已完成】
- **Y2 页面骨架 + beat 0–5**（顶部条 / 年份与区间切换 / 滚动叙事容器 / 空态）
- **Y3 beat 6–10 + 长图 PNG 导出 + 打印样式**
- **Y4 移动端单列降级 + 命令面板 + 截图门槛 + 性能与包体实测 + 回填 SPEC**

用户已拍板三项：范围 = 年度收官报告（**先不做周维度**）；移动端 = **桌面优先**（同番茄钟 v1 策略）；存储 = 纯派生零新表。

### Y1 产出（2026-08-14）：规格 + 派生层（零 UI、零表改动）

`tsc -b` + oxlint + vitest **225 通过 / 12 文件**（既有 185 条**一行未改**仍全绿 ⇒ 回归护栏成立）。新增依赖 **0 个**，主包零增量（本批次不含任何 UI）。

**新增文件**：`docs/ANNUAL_SPEC.md`（九章：定位分工 / 非目标 / 派生层逐函数口径 / 界面 / 集成改动面 / 性能容量 / 测试清单 / 批次 / 已知局限）、`src/lib/derive/annual.ts`（13 个导出纯函数）、`src/lib/derive/annual.test.ts`（40 条）。**改动**：`src/lib/derive/index.ts` 加 barrel 导出（唯一改动的既有文件）。

**六处口径决策（都写进规格，Y2 起不再重新论证）**

1. **投入时长零重复实现**：`investedMsByGoal` 一律转调既有 `effectiveMsByGoalPrefix`。全年走年前缀、半年/季度按月前缀求和（**月份互斥 ⇒ ms 级求和精确**）。代价是 G×M 次全表扫（最坏 10 目标 × 6 月 = 60 次），**这是刻意的**：自己写一次遍历等于复制 `focus.ts` 的分桶逻辑，而 `effectiveMsByGoalByYear` 返回的是**已四舍五入的分钟**，`focus.ts` 明文禁止累加它。若 Y4 实测超 500ms，处方是给 `focus.ts` 加导出的 ms 版聚合，**不是**在年报里抄第二份。
2. **区间必须整月对齐**（`full/h1/h2/q1..q4`，**不做"月"**——那是月度复盘的地盘）。这不是偶然，它是第 1 条能复用 prefix 口径的前提，不得为了"自定义区间"破坏。
3. **裁与不裁的分界**：应打卡/完成率类统计裁到 `clippedEnd`（未来的应打卡日不算缺卡）；投入时长类**不裁**（记录不可能落在未来）。看未来年份时 `clippedEnd` 落在 `start` 之前 ⇒ `[start, clippedEnd]` 自然为空集，**全部统计归零且无需任何特例分支**。
4. **错配镜的 `plannedTaskDays` 按任务求和、不按日并集**：错配比的是「计划投入的力气」，同一天两个并行任务就是两份力气；按日并集会系统性低估多任务目标，**把结论说反**。这与完成率分母（并集）口径不同是故意的，靠界面措辞区分（必须叫「计划任务·日占比」，不得写成「应打卡天数占比」）。另设 `adhocOnly` / `noPlan` 两个逃生阀：全随缘目标 `plannedTaskDays` 天然为 0，不加标记就会被读成"严重错配"，而事实是它按设计不排期。
5. **最强/最弱月排除进行中的当月**（`eligible` = 该月自然末日 ≤ `clippedEnd`）：一个刚过 3 天的月份拿 100% 夺冠是假结论。可评选月份 < 2 个 ⇒ `bestWorstMonth` 返回 `null`，界面隐藏整个 beat（对比的价值全在两者之差）。
6. **节律画像：区间归属看 `date`、钟点与星期取 `startAt`**。`FocusSession.date` 允许被用户「改归相邻日」显式覆盖、与 `startAt` 永久不一致；而节律问的是「你几点在专注」，答案只能来自 `startAt`。`domain.ts` 禁止的是「从 `startAt` 重算 `date`」，不是「读 `startAt` 的钟点」。跨小时会话整段记在开始小时（v1 不分摊）。

**两条防漂移护栏（单测锁定，比读代码可靠）**
- `investedMsByGoal` 的年前缀结果 **=== 逐月前缀求和**（ms 级严格相等），且逐月取整后 **=== `minutesByGoalByMonth`** 对应值 ⇒ 年报与复盘页数字永不分叉。
- `longestRunOf(...).days` **=== `calcStreak(...).longest`**（全年区间下）⇒ 新写的"最长连续 + 起止 + 打断日"与 `streak.ts` 口径逐字一致，且 `streak.ts` 一行未改。

**一处实现期发现**：`streak.ts` 的 `calcStreak` 只给 `{current, longest}`，拿不到"最长那段在哪、被什么打断"——beat 5 的全部叙事价值都在后者。解法是在 `annual.ts` 里重走同一个 `expandScheduledDays` 并集 + `bestStatusByDate`，用上面那条相等断言锁死口径，而不是去改 `streak.ts`（它有 6 个消费者）。免打卡日不在应打卡并集里 ⇒ 天然不会被判为打断，故 `breakKind` v1 只有 `'missed'`。

**Y2 起注意**：页面**只调 `annualIndex` 一次**（一个 `useMemo`），禁止每个 beat 组件各自调派生扫全表；`/year` 必须走 `lazy()`（主包 gzip 增量目标 0）；**报告一个 recharts 都不引**（全仓唯一 import 点必须仍只有 `AnnualOverview.tsx`），图全部自绘 SVG，坐标系可借 `gantt/timeScale.ts`；唯一新令牌是 `--font-48`。

### Y2 产出（2026-08-14）：页面骨架 + beat 0–5

`tsc -b` + oxlint（0 warning）+ vitest **225 通过 / 12 文件**（派生层一行未改 ⇒ 全绿）。Playwright + 系统 Chrome 14 条断言全过。新增依赖 **0 个**。

**11 个 beat 的编号在这一批定稿**（规格只点名了 3/4/5/6/8/9，其余是本批按 `AnnualIndex` 字段补齐的，Y3 直接沿用）：
`0` 封面（区间进度）· `1` 投入（目标分布）· `2` 节奏（逐月合计完成率）· `3` 错配镜 · `4` 最强月 vs 最弱月 · `5` 最长连续 —— 以上 Y2 完成；
`6` 漂移排行 · `7` 里程碑 · `8` 停滞与放弃 · `9` 节律画像 · `10` 收尾 —— Y3。

**新增文件**：`src/annual/`（`constants.ts` 几何与阈值 / `annual.css` 揭示与打印 / `format.ts` 文案 / `Beat.tsx` 外壳+HeroNumber+ChartBox+LookButton / `useLocate.ts` / `AnnualTopBar.tsx` / `BeatCover` `BeatInvested` `BeatCadence` `BeatMismatch` `BeatBestWorst` `BeatStreak`）、`src/pages/YearReportPage.tsx`、`scripts/capture-annual.mjs`、`docs/screenshots/annual/*`（17 张）。
**改动既有文件 3 个**：`App.tsx`（NAV 加「年报」+ 一条 lazy 路由，移动 tab 4→5 格）、`tokens.css`（`+ --font-48`）、`lib/derive/index.ts`（**移除** annual 的 barrel 再导出，见下）。`actions.ts` / `store/*` / `db/*` / `gantt/*` / `review/*` / `checkin/*` / `pomodoro/*` **一行未改**。

**包体：主包 gzip 增量 0.2kB（≈0），annual 全落 lazy chunk**
实测 baseline `index` 619.44kB/gzip 190.42 → 现 619.97kB/gzip 190.63（+0.53/+0.21kB，就是 NAV 项与 lazy 路由本身）；`YearReportPage` chunk 30.67kB/gzip 10.30 + 0.37kB CSS。
⚠️ **过程中的真坑**：Y1 给 `lib/derive/index.ts` 加的 annual barrel 再导出，在 Y1 时被 tree-shake 掉了（baseline 主包里搜不到 `plannedTaskDays`），但 Y2 一旦有 lazy chunk 引用它，`annual.ts` 就同时被「主包里的 barrel」与「lazy chunk」引用 ⇒ Rolldown 只能把它提到共享的 index chunk，主包 **+6.4kB / gzip +2.2kB**。仅把 import 改成直连 `derive/annual` **无效**（barrel 那条引用边还在，chunk 哈希一字未变）。唯一解是**把 annual 从 barrel 移出**，代价是年报违反「派生统一走 barrel」的仓内惯例 —— 已在 `index.ts` 原地写明原因，避免将来被人「顺手修回去」。**Y3 加 beat 6–10 时不要再往 barrel 里加年报导出。**

**Y2 期间踩到并已固化的 4 条实现约束**
1. **揭示用 ref 对象，绝不用内联 ref 回调**：内联回调每次渲染换身份 ⇒ React detach/attach 一轮 ⇒ 回调里 `setState` 就是「Maximum update depth exceeded」。实测炸过一次，`Beat.tsx` 里已写死注释。
2. **截图不能用 `fullPage`，也不能整列一张**：滚动容器是 App 的 `<main>`（body 自身不滚），`fullPage` 只截视口那一屏；叙事列高 2300+px 时 `captureBeyondViewport` 会把 sticky 顶栏错位、并把视口外的 beat 截成**空白**（曾误判成「揭示失败」）。**逐 beat 截元素**是唯一可靠做法，正好对应规格 §7.3 的分组方式。
3. **验证脚本注入的会话是纯内存的**，任何 `page.goto` reload 都会丢；改主题/切区间走 SPA 内交互即可，不要 goto。新建 browser context = 独立 IndexedDB，得各自种一遍数据。
4. **SVG 的 `rx` 不接受 `var()`**（几何属性），故 `constants.ts` 里有 `SVG_RADIUS_SM = 4`，**必须与 `--radius-sm` 同值**。

**三处口径/文案取舍（Y3 沿用，不再重新论证）**
- **归档目标照常进年报**：年报是历史，`annualIndex` 的分母也含它们，从这一年抹掉会让百分比加不到 100。只有软删的才真正不算。（beat 8 的 `goalOutcomes` 排除归档，那是它自己的语义，不冲突。）
- **beat 1 的 hero、工作日折算、目标条三者同底**（都只含已归类到目标的投入）。初版把未归类混进折算，出现「103.7 小时 ≈ 13.7 个工作日」这种读者一算就发现对不上的数字；未归类改为只在脚注披露。
- **beat 4 的两种颜色只区分月份（accent / warning），不表达好坏**：被打断率是越低越好，把强月一律涂绿会在那一行说反话。语义色只留给真正有方向的量。
- beat 2 结论句在「一个月都没过 80%」时改说最高的那个月 ——「0 个月做到了 80%」是句废话。

**实测数字（dev server + 系统 Chrome，1440×1000）**：`/year` 首屏含 lazy chunk 载入 539–562ms。规格 §六 门槛是 <500ms，**但这是 dev 未压缩 + 冷加载 chunk 的读数，不是结论**；Y4 用生产构建 + 10 目标×8 任务×全年打卡×800 会话的压力数据正式复测，届时若真超，处方仍是给 `focus.ts` 加导出的 ms 版聚合（规格 §九-1），不是在年报里抄第二份分桶。

**Y3 起注意**：beat 6–10 的数据在 `AnnualIndex` 里已经齐了（`drift` / `milestones` / `outcomes` / `rhythm`），照样只读 props，不许新调派生；`annual.css` 里已备好 `@media print` 的揭示覆盖（没滚到的 beat 不会在长图里留白），Y3 补其余打印规则即可；导出长图必须用 Playwright + 系统 Chrome 验证（`html-to-image` 的 resolve 包在 rAF 里，本机浏览器面板 `document.hidden=true` 下永挂）。

### Y3 产出（2026-08-14）：beat 6–10 + 长图 PNG 导出 + 打印样式

`tsc -b` + oxlint（154 文件 0 diagnostics）+ vitest **225 通过 / 12 文件**（**派生层一行未改** ⇒ 全绿，年报仍是纯派生页）。Playwright + 系统 Chrome：Y3 脚本 22 条断言全过，Y2 脚本 14 条复跑仍全过。新增依赖 **0 个**。

**11 个 beat 全部就位**：`6` 计划漂移 · `7` 里程碑 · `8` 停滞与放弃 · `9` 节律画像 · `10` 收尾。

**新增文件**：`src/annual/BeatDrift / BeatMilestones / BeatOutcomes / BeatRhythm / BeatClosing.tsx`、`src/annual/exportLong.ts`、`scripts/capture-annual-y3.mjs`、`docs/screenshots/annual/annual-beat6–10-{light,dark}.png` + `annual-print-light.png` + `annual-export-thumb.png`。
**改动既有文件 5 个（全在年报域内）**：`annual/constants.ts`（beat 6/7/8/9 几何 + 导出三常量）、`annual/annual.css`（打印规则）、`annual/Beat.tsx`（`LookButton` 加 `data-annual-noprint`）、`annual/AnnualTopBar.tsx`（导出/打印按钮，<768px 隐藏）、`pages/YearReportPage.tsx`（挂 beat 6–10 + 导出/打印）。`actions.ts` / `store/*` / `db/*` / `gantt/*` / `review/*` / `checkin/*` / `pomodoro/*` / `lib/derive/*` **一行未改**。

**包体：主包 gzip 增量仍 ≈0**。实测 `index` 619.97kB/gzip 190.63（Y2）→ 620.00/190.65（+0.03/+0.02kB）；`YearReportPage` chunk 30.67/10.30 → 52.37/16.43，新增全部落在 lazy chunk。`html-to-image` 早已被甘特导出拉进主包，年报复用它 ⇒ 零新增。

**⚠️ Y3 最大的坑：交给 `html-to-image` 的节点自身不能是 `position:fixed` 的离屏节点，否则导出一张白板**
`toCanvas` 把节点连同计算样式塞进 SVG `<foreignObject>`，`left:-100000px` 在那个坐标系里照样生效 ⇒ 内容被推出画布，只剩背景色。**尺寸、文件大小、文件名全都对，只有像素是空的**——初版就这样过了三条断言，是肉眼看图才发现的。实测同一个 beat：直接截 fixed 舞台得 **0** 个非背景像素，套一层「外壳 fixed 离屏 + 内层 stage 静态」后得 **196741** 个。
⇒ 两条固化：`exportLong.ts` 的 `makeStage` 返回 `{host, stage}`（host 负责离屏，stage 负责被截）；验收脚本**必须把落盘的 PNG 送回浏览器解码数非背景像素**，尺寸/大小断言完全抓不到这个 bug。
🔴 **既有 `src/gantt/lib/exportPng.ts` 有同一个 bug**（实测导出 2880×1848、108kB、非背景像素 **0**）。Y3 的改动面禁止碰 `gantt/*`，故只记录不修；修法与上面同构（外壳 fixed，内层静态，`toCanvas(inner)`）。
✅ **已于「年报收尾补丁」修复并配了回归脚本**，见本文档末节。

**四处口径/实现取舍（Y4 沿用）**
- **beat 7 的兑现率分母只算「已到期」里程碑**（`date ≤ clippedEnd`）。复盘页的时间线把「过期未达成」和「还没到期」画成同一种未达成，于是「10 个达成 3 个」看着像一场失败，而真相可能是另外 6 个 11 月才到期。年报要说的就是这条分界，所以额外单列「过了日子仍未达成」并给出过期天数。
- **beat 8 是全篇唯一写库的一 beat**：`[归档]` → `window.confirm`（写明「数据一条不删」「Ctrl+Z 可撤销」）→ 既有 `patchGoal({archived:true})`，实测 undo 栈恰好 +1、撤销后回到原位。卡上必须印「最后一条记录 X，距今 N 天（已扣除免打卡区间）」——一个不能当场被人眼否掉的指控就是噪音。
- **beat 9 热力图只画有数据的小时跨度**（不足 8 格时向两侧补齐）：24 格铺满时通常一半是空的，会把有效格压成细条，反而读不出「哪个时段最强」。同时并排给「最强的 3 个时段」文字列表——热力图读趋势，具体数字要有一处能逐字读到（这一份也正好是 Y4 移动端降级要用的形态）。
- **beat 10 不再画第五张图**：收尾要的是一眼扫完，记分卡（6 格）+ 规则驱动的「接下来」就是它的图。每条建议都对应一个可读的判断式（静默目标 / 过期里程碑 / 未归类会话 / 无基线任务），**离线可用、不接任何在线模型**。

**打印（规格 §4.5）**
- 全部规则挂在 `body.annual-page` 作用域下（`YearReportPage` 挂载时加、卸载时摘）。不加作用域的话，这份 CSS 随 lazy chunk 常驻文档，用户看过年报再去打印甘特图会连顶栏一起被隐藏。
- **强制浅色用 `beforeprint` 临时改 `<html data-theme>`，不走 `updateSettings`**：走 store 会写库、进同步、连带别的标签页一起变深浅——一次打印不该有这些副作用。`afterprint` 还原（实测无残留）。用事件而非按钮内改，是为了 Ctrl+P 也走同一条路径。
- 顶栏/导航/`[data-annual-noprint]` 全隐藏，另有 `.annual-print-title` 打印专用行顶替被隐藏的顶部条（否则纸上读不到年份与区间）；App 的 `h-full + overflow-auto` 三层壳必须在 print 下解开，不然只印得出一屏。

**实测数字**：长图 1800 × 8654 实际像素（= 900 CSS px × scale 2，11 个 beat 单张未触 20000 CSS px 上限，分页逻辑按 beat 边界贪心，单个 beat 超限则独占一页）；`/year` dev 首屏 677ms（Y2 是 539–562ms，多了 5 个 beat；**dev 未压缩 + 冷加载 chunk，不是结论**，生产构建的正式复测仍在 Y4）。

**验收脚本的运行顺序**：先 `capture-annual.mjs`（Y2）再 `capture-annual-y3.mjs`（Y3）。两个脚本都会逐 beat 截图，但 Y3 脚本额外注入了「过期未达成的里程碑」与「一个静默目标」，beat 7/8 的有效截图只有它能产出。

**Y4 起注意**：移动端降级（beat 竖排单列 / hero 降 `--font-32` / 节律热力退化成已经写好的「最强 3 个时段」文字列表 / 导出与打印按钮 `<768px` 已隐藏）；命令面板加「打开年报」「导出年报长图」；性能与包体用**生产构建 + 压力数据**正式复测；回填 `docs/SPEC.md`。导出相关的任何改动，**必须用非背景像素数断言**，不能只看尺寸和文件大小。

### Y4 产出（2026-08-14）：移动端降级 + 命令面板 + 性能与包体正式复测 + 回填规格

`tsc -b` + oxlint（0 diagnostics）+ vitest **225 通过 / 12 文件**。Playwright + 系统 Chrome 三个脚本全过：Y2 14 条、Y3 27 条、**Y4 新增 20 条**，共 61 条。新增依赖 **0 个**。年报模块到此收尾。

**新增文件**：`src/annual/bus.ts`、`scripts/capture-annual-y4.mjs`（移动端 + 命令面板 + reduced-motion）、`scripts/perf-annual.mjs`（生产构建性能复测）、`scripts/gen-stress-backup.mjs`（压力数据生成器）、`docs/screenshots/annual/annual-mobile-{top-light,top-dark,mismatch,rhythm}.png`。
**改动既有文件 7 个**：`annual/{constants,annual.css,Beat.tsx,AnnualTopBar,BeatRhythm,BeatMismatch}`、`pages/YearReportPage.tsx`、`components/CommandPalette.tsx`、`lib/derive/annual.ts`（性能，见下）、`docs/ANNUAL_SPEC.md`。`store/*` / `db/*` / `gantt/*` / `review/*` / `checkin/*` / `pomodoro/*` / `lib/derive/` 的其余文件**一行未改**。

#### 🔴 Y4 最重要的一条：规格 §九-1 的性能预判是错的，实测推翻了它

Y1 起写在规格里的预判是「`investedMsByGoal` 的 G×M 次全表扫是瓶颈，超预算就给 `focus.ts` 加 ms 版聚合」。生产构建 + 压力数据下逐段实测的分布是：

| | 耗时 |
|---|---|
| `annualIndex` 总计 | 565ms |
| └ `monthProfiles` | **423ms** |
| └ `goalShares` | 41ms |
| └ `longestRunOf × G` | 33ms |
| └ **`investedMsByGoal`** | **0.7ms** ← 预判找错了人 |

真正的开销在 `monthlyGoalStats` 被调 `月 × 目标` 次（全年 = 120 次），**每次都把任务的应打卡日整段展开再筛本月**，而展开的内层是 `toDay(date).day()` 逐日 dayjs parse。一个跨 4 个月的任务在 12 个月里被完整展开 12 遍，8 遍颗粒无收、4 遍只有 1/4 有用。

**处方（已实施，全在 `annual.ts` 的 `monthProfiles` 里）**：不改口径，只**收窄喂进去的输入**。
1. 按目标预分桶 `tasks/checkIns/sessions` —— `monthlyGoalStats` 内部第一件事就是 `x.goalId !== goalId ⇒ continue`，先分桶等价。
2. 只传与本月有交集的任务，且**把任务裁到本月**（`startDate/endDate` 夹到月边界）。
   之所以逐字节等价：recurrence 全按星期几判定（`isScheduledDow`：daily/weekdays/custom/adhoc），**不以 `startDate` 为锚点**；免打卡也按日期判定。所以「整段展开再筛本月」与「只展开本月这一段」是同一个集合。**分桶与计分逻辑一行都没有被复制**（规格 §3.4 的「零重复实现」仍成立），225 条既有测试是护栏。

实测 `monthProfiles` 423 → **119ms**，`annualIndex` 565 → **280ms**，`/year` 首屏 ~870 → **282–342ms**。

**还剩的升级空间（不要顺手做）**：`expandScheduledDays` 的 `toDay(date).day()` 改成按 epoch 天数递推星期几（纯算术）能再快一个量级，且惠及甘特/打卡/复盘 —— 但那是 `scheduled.ts` 的改动，牵动 6 个消费者，应当单独成批配自己的回归。当前已在门槛内，不构成阻塞。

#### 性能与包体正式复测（规格 §六，全部达标）

| 指标 | 门槛 | 实测 |
|---|---|---|
| `/year` 首屏（生产构建 + 压力数据） | <500ms | **282 / 307 / 342ms**（三轮中位） |
| 主包 gzip 增量（相对 Y3） | 0 | **+0.19kB**（620.00→620.54kB，gzip 190.65→190.84） |
| 甘特首屏（对照组） | <1s | **275–360ms**，未回退 |
| 区间切换重算 | — | **72–87ms**（`annualIndex` 一次算完） |
| `YearReportPage` lazy chunk | — | 54.65kB / gzip 17.00 |

**复测方法学（这部分比数字更重要）**：
- **生产构建 + `vite preview`**，不是 dev server（Y2/Y3 那两次 539/677ms 是未压缩 dev 读数，从来不是结论）。
- 压力数据走 `scripts/gen-stress-backup.mjs`（确定性伪随机，同种子同数据：10 目标 / 80 任务 / 1587 打卡 / 800 会话）+ 产品自己的「导入 JSON 备份」落 IndexedDB。**不能用 `window.__store` 注入** —— 那个全局有 `import.meta.env.DEV` 守卫，生产构建里根本不存在。
- 计时基准取 `performance.timeOrigin`（导航开始）而非「脚本注入进页面的那一刻」：后者受 CDP 往返抖动影响，实测能差出几百毫秒，量的是驱动不是应用。
- 取三次**中位**不取最小值：min 会把「HTTP 缓存已热」的最好情况当结论。

#### 移动端降级（规格 §5.3）

规格点名的四条：竖排单列（本来就是）、hero `--font-48 → --font-32`、节律热力退化为「最强的 3 个时段」文字列表（这个形态 Y3 就已经在桌面版并排给出，不是为移动端新造）、错配镜双列镜像改上下堆叠。导出/打印按钮 <768px **零节点**（不是 `visibility:hidden`）。

**实现期补的三条（规格里没有，但少了就不满足「可读」，已回填 §5.3）**：
1. **宽图横滚，不等比压扁**。`CHART_W`(804) 等比缩到 343px 时 `--font-11` 轴标签只剩 4.6px —— 图还在但读不了。窄屏下 SVG 保持 `MOBILE_CHART_W`(720)、外层横滚。落在 `ChartBox` 一处，覆盖全部 7 张自绘图。
2. **顶部条的引导语窄屏隐藏**。整条顶部条 `sticky`，375×812 上年份带区间已吃掉约 150px，再加两行说明首屏就没了。那行是一次性引导，不是数据。
3. **hero 字号从内联 style 移到 `.annual-hero` 类**。内联 style 只能被 `!important` 盖过；把降档规则留在 CSS 里更干净。

⚠️ **断点三处同值**：`lib/useIsMobile.ts` 的 `QUERY`、`annual/constants.ts` 的 `MOBILE_MAX_W`、`annual.css` 的 `@media` —— CSS 读不到 TS 常量，只能靠注释锁住。

#### 命令面板（规格 §5.4，本批唯一新改的年报域外文件）

`打开年报` 直接 `navigate`。`导出年报长图` **不能直接 import `exportAnnualPng`** —— 命令面板在主包里，那样会把整个年报域拖进主包，「主包 gzip 增量 0」当场作废（Y2 已在 barrel 上踩过同型的坑）。走 `annual/bus.ts`：与 `gantt/bus.ts` 同构，**且必须保持零 import**。

不在年报页时用**闩锁**（命令面板置位 → 页面挂载时取走），不用 `setTimeout`：甘特那条 150ms 成立是因为 `GanttView` 在主包里；年报走 `lazy()`，chunk 何时落地取决于网络与磁盘，赌延时数字迟早会漏。

⚠️ **取闩锁的 effect 不能挂可清理的定时器**：StrictMode 下是 mount → cleanup → mount，第一次 mount 已把闩锁取走，若在 cleanup 里 `clearTimeout`，第二次 mount 再也找不到请求，**导出静默不发生**（实测踩到，Playwright 等下载等到超时）。用 `queueMicrotask` 且不回收。

#### 两条环境坑（Y4 新踩到，记下来省得下次再查）

1. **先确认 dev server 真的在你以为的端口上**。机器上已有一个 5173 的 dev server 时，`npx vite --port 5173` 会静默改用 5174，验证脚本连过去读的是**旧代码**——表现为「改了的东西查无此物」，极易误判成实现有 bug。跑脚本前先看一眼 `vite` 的启动日志。
2. **Playwright 的 `reducedMotion: 'reduce'` 会给全页元素强塞 `transition-duration: 1e-05s`**，所以断言不能量 `transitionDuration`（永远不是 `0s`）。`transition: none` 生效的可观测证据是 `transitionProperty === 'none'`。

#### 截图门槛（规格 §7.3）

`docs/screenshots/annual/` 共 33 张：11 beat × 深浅 22 张 + 空态 1 + 打印 1 + 导出长图缩略 1 + **移动端 4 张（首屏深浅 + 错配镜堆叠 + 节律文字列表）**。

#### 年报模块收尾状态

11 个 beat 全部就位，桌面 / 移动 / 打印 / 长图导出四条呈现路径都过实测。规格 §二 的六条非目标全部守住：零新表、零新依赖、零 recharts（全仓唯一 import 点仍只有 `AnnualOverview.tsx`）、零 LLM、零分享链接、零自动归档。规格 §九 的其余 5 条已知局限维持原状，留 P1。

---

## 年报收尾补丁 — 甘特图 PNG 导出修复 + 年报版式（2026-08-14）

两件事：修掉 Y3 只记录未修的那个 🔴，以及把年报页的版式从「卡片列表」调成叙事长图该有的样子。

### 一、`gantt/lib/exportPng.ts`：两个叠在一起的 bug

**Bug 1 — 白板**。与 Y3 记录的完全同型：`position:fixed; left:-100000px` 的舞台被直接交给 `toCanvas`，那条 `left` 在 `<foreignObject>` 坐标系里照样生效，内容被推出画布。修法照抄 `annual/exportLong.ts`：`host` 负责 fixed 离屏，`stage`（`position:relative`，给 `inner` 当定位祖先）负责被截。

**Bug 2 — 左侧网格整条消失**。这条是修完 Bug 1、肉眼看图才发现的：图有内容了，但左边的目标/任务列不见了。根因是原实现给克隆里的三个 sticky 元素（表头行 / 角块 / 左栏）**手工补了一层 `translate`**，理由写的是「克隆是静态快照，sticky 不生效」——**这个前提是错的**：`stage` 自带 `overflow:hidden` ⇒ 它就是克隆的滚动祖先，`scrollLeft/Top` 恒为 0，`inner` 把内容整体平移 `-scrollLeft/-scrollTop` 之后，sticky **自己**就把这三者吸回了 stage 的左/上边。再叠一层补偿等于把左栏往右推 `scrollLeft` 像素，推出了画面。删掉补偿即正确。

实测（1440×900，滚到 `scrollLeft 600 / scrollTop 164` 再导出）：

| | 非背景像素（前 3000 行） | 最左 600px 内 |
|---|---|---|
| 修复前 | **0** | 0 |
| 只修 Bug 1 | 2466191 | **0**（左栏丢失） |
| 两个都修 | 2401494 | **236743** |

**新增 `scripts/check-gantt-export.mjs`（6 条断言）**。这条功能此前**从来没被自动验过**，所以它坏了很久没人发现。三条设计要点：
1. **必须数非背景像素**——文件名/尺寸/体积三条断言对白板全部绿灯（修复前那张 108kB 的纯色 PNG 就是这么混过去的）。
2. **必须给左栏单独一条断言**。整图 240 万个像素里左栏只占 20 多万，左栏整条丢掉，总数那条断言纹丝不动。Bug 2 就是这么漏出去的。
3. **导出前必须先滚开两个方向**。`scrollLeft/Top` 都是 0 时，sticky 补偿对不对根本看不出来。

### 二、年报版式：四处「不留缝隙」

用户反馈「统计模块上下左右都不留缝隙」。复核后确认是实现问题，不是观感差异：

1. **页面列没有 `padding-top`**（`px-6 pb-16`，四个方向缺一个）。全仓其他四个页面都是 `p-6`，只有年报页漏了 —— 「年报」标题直接顶在 App 顶栏上。
   修法**不是给列加 `pt-6`**：那段留白会随滚动划走，sticky 条贴顶后又变回零间距。改成把 `pt-5` 挂在 sticky 条自身 ⇒ 初始态与贴顶态上边距一致。
2. **卡片间距(24) ≈ 卡片内边距(20)**。两者几乎相同时，11 个 beat 读起来是一列均匀格子，而不是规格 §4.3 要的「一屏一 beat」。改成 `PAGE_GAP = 40` / 卡片 `p-6`(24)，间距明显大于内边距才有节拍。`exportLong` 的 `STAGE_GAP` 直接引用 `PAGE_GAP`，长图节奏与屏幕一致。
3. **卡片内有两条左边缘**。序号 `01` 原来在流里占一列，把标题推进约 24px，而 hero 数字和图都从卡片内边距起画。改成序号与 eyebrow 同处第一行、标题独占第二行 ⇒ 标题/hero/图三者同一条左边缘。
4. **sticky 条的 `border-b` 比 App 顶栏的边短一截**，贴顶时两条不等长的横线并排看着是碎的。加 `-mx-6 px-6`（移动端 `-mx-4 px-4`）撑到列的 padding 外沿。

⚠️ **`CHART_W` 必须跟着卡片内边距走**：`PAGE_W(900) − 页面 padding(24×2) − 卡片 padding(24×2) = 804`（原 812 对应 `p-5`）。全部 7 张自绘图都从这个常量取宽，改一处即可；没有任何脚本或测试硬编码过 812。

### 验证

- `tsc --noEmit` + `oxlint` 干净；`vitest` **225 全绿**（版式改动不碰派生层）。
- Playwright + 系统 Chrome 四个脚本全过：`capture-annual`(14) + `capture-annual-y3`(22) + `capture-annual-y4`(25) + **新增 `check-gantt-export`(6)**。
- 截图 33 张已按新版式重生成。`/year` 首屏 283ms（门槛 <500ms，未回退）。

---

## 番茄钟小窗重做 —— 顶栏 / 图标控制 / 到点庆祝（2026-08-14）

用户反馈小窗「难看」。原版是「大数字 + 两行小字 + 三个文字按钮」的堆叠：信息层级平、按钮像表单控件、任务名把 260px 撑满，到点提醒更是「满色底 + 一句话 + 两个白胶囊」的系统 toast 长相。

先出静态设计预览（8 状态 × 深浅主题 → 到点庆祝六套深色配色 → 淡亮四套 + 全图标按钮），三轮确认后定稿 **L3 柔和渐层**，再动组件。**先给预览再改代码**这条在纯观感需求上省了大量返工。

### 一、运行态：`src/pomodoro/PipView.tsx` 重写

- **阶段文案进窗内自绘顶栏**。Chromium（Chrome/Edge 同内核）给 Document PiP 画的系统标题栏只显示站点来源，[WICG 规范](https://wicg.github.io/document-picture-in-picture/)没有给任何改写它的 API ⇒ 窗内 28px 顶栏才是阶段文案唯一可靠的出口。`document.title` 也写了一行（任务栏/Alt-Tab 有机会取），但**不承诺可见**。
- 顶栏右侧 `longBreakEvery` 颗段点（已完成实心 / 当前描边 / 未来空心），把「第 3/4 段」变成一眼可读的形；任务名与「丢弃」不再露出（丢弃仍在主面板）。
- 倒计时 32px → `--font-48`，中性色；颜色只走「状态点 + 主按钮 + 底部 3px 进度线」这一条线。
- 控制键全部图标化（手写内联 SVG，不引图标库）：播放/暂停/停止/跳过/杯子/叉，每颗带 `aria-label` + `title`。
- 底部进度线与倒计时**挤在同一个 `paint()` 里**，只改 `transform: scaleX()`，铁律不破（零 setState）。

### 二、到点庆祝

满底强调色换成**恒为淡亮的三段柔和渐层**（`--accent` → `--goal-6` → `--goal-7`，全部 `color-mix` 兑白；休息结束换 `--success` 打头）。内容从一句话补成「完成印章 + 刚点亮的段点 + 专注 X 分钟 + 今日累计」——庆祝得先有值得庆祝的事实。入场：环画出 → 勾落笔 → 文字浮起 → 一次性外扩光环。

`src/pomodoro/confetti.ts`（canvas 手写，不引库）三条反「库默认效果」的做法：每片是**会翻面的纸**（绕横轴翻转、正面亮背面暗一档、宽度随翻转角收缩）、**两侧礼花筒斜射**而非正中央炸开、颜色取自目标色令牌跟随主题。2.2 秒落尽即清空画布。

⚠️ **rAF 必须用小窗自己的 `window`**：主页面被最小化时它的 rAF 会被节流/冻结，而那时小窗恰恰是唯一可见的东西——用主窗 rAF 会让庆祝卡在半空。

### 三、两个真 bug（都是肉眼看图才发现的）

1. **`25:00` 残留在印章上**。运行态与庆祝态两棵树的根都是 `div`，React 复用了同一批 DOM 节点；而 hero 的文本是 ticker 经 ref **直写**的、React 不知情，复用后就留在了印章位置。修法：两个根给不同 `key` 强制卸载重挂（顺带让入场动效每次到点重播）。**凡是 ref 直写 DOM 的组件，分支切换必须给 key。**
2. **庆祝屏的已完成段点被洗成灰点**。`.pip-celebrate .pip-seg`(0,2,0) 权重高于 `.pip-seg--done`(0,1,0)，只覆写底色会连状态色一起吃掉。改动清单里三条必须一起写。

另修：待开始态的主按钮原本跟随阶段色（灰），看着像禁用——它是那屏唯一的行动号召，单独走 `--pip-action-color` 用 `accent`。

### 四、验证

- `tsc --noEmit` + `oxlint` 干净；`vitest` **225 全绿**；`npm run build` 通过。
- `scripts/check-pip.mjs` 五步全过（已改为按 `aria-label` 断言/点击，图标按钮没有 textContent）。
- **PiP 窗口在 Playwright 里就是 `context.pages()` 里的一个 page**（系统 Chrome 有头模式），可以直接 `setViewportSize({260,172})` + `screenshot` ——此前一直以为截不到，其实能截，这是这次能做视觉自查的关键。
- 截图 14 张：待开始/专注/暂停/短休息 × 深浅，外加庆祝态四张。
- **真实到点路径单独跑了一遍**（62 秒的一段，`≥MIN_SESSION_MS` 才落库）：到点显示「第 1 段完成 / 专注 1 分 / 今日 1 段 · 1 分」，`outcome: completed`，点杯子进短休息，进度线半程 `scaleX(0.484)`。短于 1 分钟的那条路径（不落库）回落到 `alert.text`，`check-pip.mjs` 覆盖。

---

## 桌面化 —— Electron 壳 + 小窗改原生窗口（2026-08-20）

用户想要「小窗能自由拉伸、不要地址栏」。先否掉了「把番茄钟拆成独立小应用」：番茄钟不是孤岛，`gantt/` `checkin/` `annual/` `lib/derive/focus.ts` 都直接读同一份 `focusSessions`，拆出去等于跨进程重造数据通道 + 复制一份领域模型，还会让计时数据与项目数据脱钩。改为**整个应用包成 Electron 桌面版**：业务代码基本不动，数据仍在同一个 IndexedDB，同步逻辑零改动。

网页版（GH Pages，手机在用）的 Document PiP 路径**一行没改**，所有分叉都在最前面按 `window.yearflowDesktop` 是否存在跳走。

### 一、核心难点：小窗的跨窗口桥

Document PiP 与主页面**同一个 JS realm**，所以旧实现是 `createPortal(<PipView/>, pipHost)`，`pipHost` 就是全部的跨窗口机制——零 IPC。原生窗口是独立 renderer，这条路直接没了。

**没有新造 IPC 镜像状态，而是复用了现成的多 tab 机制**：计时权威状态本来就在 localStorage（`running.ts`），跨上下文通知靠 `storage` 事件（`kernel.ts onStorage`），只有一个上下文响铃由 `navigator.locks` 选主保证。**在番茄钟眼里，小窗就是「另一个 tab」**，那套为多 tab 写的代码原样复用（`isLeader` / `leaderKnown` 门控一个没删——删了会重新打开双响铃、双 undo 的失败模式）。

⚠️ 动手前先做了 Phase 0 spike（`electron/spike/`，`npm run electron:spike`）验四项，全绿才继续：两个 `BrowserWindow` 之间 ① `storage` 事件互通 ② `navigator.locks` 真互斥 ③ 共享同一个 IndexedDB ④ 最小化下 20s 长 timer 漂移 **8ms**（`backgroundThrottling: false`）。这四条不成立的话整套设计就得推翻，所以它是门禁而不是练手。

**实测暴露出两处必须补广播的状态**（都是「只有 leader 那个窗口知道」）：

1. **`alert`（到点提醒）在内存 store 里** ⇒ 不广播的话到点时只有主窗变脸，小窗一片安静，而小窗恰恰是那时唯一可见的东西。新增 `ALERT_KEY`，`setAlert()` 成为唯一写入点（setState + 广播），`PipView` 的 dismiss / TTL 也走它 ⇒ 两个窗口一起收。
2. **刚落库的那条 `FocusSession`** ⇒ 落库发生在 leader 那侧，另一窗的内存 store 不知道，小窗的「今日 N 段」和结果卡永远差最后一段（自查里抓到的就是「今日 1 段」+ 泛用文案而不是「专注 1 分」）。新增 `COMMITTED_KEY` 广播整条记录，接收侧走 `applyRemote()`（入内存、不进 undo、不再落库）。广播整条而不是发「去重读 Dexie」的信号，是为了不和 `persist.ts` 的 500ms 防抖抢时序。

### 二、加载路径：用 `app://` 自定义协议，不用 `file://`

注册成 `standard + secure` 的协议 ⇒ 有真实 origin、是 secure context，于是一次性绕开三个坑：`App.tsx` 的 `BrowserRouter` 与 `import.meta.env.BASE_URL` 不用动、`index.html` 里 `/favicon.svg` 这类绝对路径继续有效、`vite.config.ts` 的 `base` 保持 `'/'`。协议处理器对无扩展名路径回退 `index.html`（SPA 深链接），并做了 `normalize` 后必须仍在 `dist` 内的目录穿越防护。`file://` 下这三条全废，且 `navigator.locks` 也没了——**桥的地基就没了**。

`ELECTRON=1` 时另外：关掉 VitePWA（service worker 在桌面壳里只添乱），`build.rollupOptions.input` 多一个 `pip.html` 入口。

### 三、原生化替换

- 小窗：**无边框 + 置顶 + 可拉伸**。保留 `PipView` 那条 28px 自绘顶栏（它本来就是为了绕开 PiP 系统标题栏改不了才存在的），补上无边框窗口缺的两件事——`-webkit-app-region: drag` 拖动层与关闭按钮，几何对齐 `PIP_TOPBAR_H`，`PipView` 视觉零改动。
- `confetti.ts` 几何改为**现量** `getBoundingClientRect()`，常量只作兜底。原先写死 `PIP_W/PIP_H`，窗口一拉伸礼花筒就跑到窗外、纸屑在半空消失。
- 通知走主进程原生通知（无网页权限层，`notifyPermission()` 恒 `granted`）；`sendTestNotification` 那三条「地址栏左侧站点设置」的浏览器文案换成 Windows 通知设置的指引。
- `catchUp()` 多一路触发源：`powerMonitor` 的 `resume`/`unlock-screen`。tab 冻结的理由在桌面端消失，但被 **OS 睡眠/锁屏**取代，`planRecovery` 那条补算路径照旧必要。
- `pipOpen` 取代 `pipHost` 作为「小窗开着吗」的判据（`pipHost` 只有 web 版有值）；用户从小窗自己的 × 关掉时靠主进程的 `pip:state` 广播回填。

### 四、验收

- `tsc -b`（含新增的 `electron/tsconfig.json` project）+ `oxlint` 干净；`vitest` **225 全绿**。
- `npm run desktop:e2e`（Playwright 的 Electron 驱动，跑 vite dev 以拿 DEV 观测句柄）**21 项全过**：小窗独立开出/可拉伸/置顶、主窗开始专注→小窗同步到同一 `sessionId`、暂停/继续双向跟随、三档拉伸尺寸正确、深浅主题跟随、**到点只写一条 `focusSession`**、小窗也看到那条记录且文案是「专注 1 分」、小窗自关后 `pipOpen` 回填。
- `npm run desktop:smoke`（**打包形态**，走 `app://`，e2e 那条 http://localhost 恰好绕开了协议注册）**17 项全过**：真实 origin、secure context、无 service worker、`BrowserRouter` 落 `/gantt`、`/settings` 上刷新不白屏、四档缩放 × 深浅主题 8 张甘特图均有内容、无 console error。
  ⚠️ 生产构建里**没有** `window.__store` / `window.__pomodoro`（`import.meta.env.DEV` 才挂），这个脚本一律走 UI 与 DOM。
- 8 张甘特图 + 小窗 7 张截图已人工过目（`screenshots/desktop/`）：窗控与自绘顶栏几何对齐、段点没被压住、200×132 到 640×200 版式都成立。

### 五、坑

- **打包前必须先停掉 vite dev server**。`electron-builder` 一直 `EPERM: rename win-unpacked.tmp → win-unpacked`，排查后是 vite 的文件监听占着那个**目录句柄**（目录内没有任何文件被锁，是目录本身）。杀掉 vite 进程后立刻能 rename。同一现象在沙箱里还会伪装成 `EXDEV: cross-device link not permitted`，更容易带错方向。
- **origin 变了 ⇒ localStorage 与 IndexedDB 都不继承**。桌面版第一次打开是空库（甘特图显示「还没有目标」），这是预期状态：用 `lib/backup.ts` 在网页版导出 JSON、桌面版设置页导入。未覆盖的 `yearflow-theme`、`yearflow:sync:*` 游标、`yearflow:pomodoro:*` 全部可再生。Supabase 需重新登录一次（无损，登出保留数据与游标）；账号是邮箱密码登录、无 OAuth ⇒ **没有回调 URL 问题**。

### 六、遗留：安装包在这台机器上打不出来（SEP 拦截）

**`npm run electron:pack` 目前跑不通，被 Symantec Endpoint Protection 拦住。** 三轮尝试的失败点依次是：

1. `EPERM: rename win-unpacked.tmp → win-unpacked` —— vite dev server 占着目录句柄。停掉 vite 后这条解决了。
2. `ENOENT: chmod ...\win-unpacked.tmp\electron.exe` —— electron-builder 解压官方 zip 的过程中，未签名的 `electron.exe` 被 SEP 抹掉（staging 目录 75 个文件只剩 3 个）。加 `electronDist: node_modules/electron/dist` 复用已有副本，绕过解压。
3. `ENOENT: chmod ...\win-unpacked\dxil.dll` —— **复制阶段同样被抹**。所以 `electronDist` 只是把问题从「解压」推到「复制」，没有真正解决；`release/win-unpacked/` 是残缺的。

结论：**这是环境问题，不是项目问题**，而且是公司管控的安全软件 —— 需要用户自己决定怎么处理（给项目目录加 SEP 排除项，或在另一台机器上打包，或干脆不打包）。我不改系统安全设置。

⚠️ 注意 `Get-MpComputerStatus` 显示 Defender 实时保护为 False（被 SEP 关掉了），所以查 Defender 威胁记录是空的、极易误判成「不是 AV 问题」。要用 `Get-CimInstance -Namespace root/SecurityCenter2 -ClassName AntiVirusProduct` 才看得到真正生效的是哪家。

**不影响日常使用**：`npm run electron:start` 可以正常跑完整桌面版（走 `node_modules/electron`，那份已过 AV）。想要「双击图标启动」的话，给这条命令做个快捷方式即可，安装包不是必需品。

### 七、启动方式：桌面快捷方式，不做安装包

**不做安装包是有意的选择，不只是被 SEP 逼的。** 桌面壳通过 `app://` 协议直接读项目里的 `dist/`，所以「更新」＝重跑一次 `npm run electron:build`，壳子本身不用动。做成 NSIS 安装包反而会退化成「每次更新都要重装一遍」——除非加自动更新，而那需要发布服务器 + 代码签名，对单人自用太重。

`npm run desktop:shortcut`（`scripts/make-shortcut.ps1`）在桌面放一个快捷方式，指向 `node_modules/electron/dist/electron.exe` + 参数 `.`，工作目录为仓库根，图标用 `build/icon.ico`（由 `public/pwa-512.png` 缩到 256 后包成单张 PNG-in-ICO）。已实测：双击快捷方式起来的是真应用，窗口标题 `YearFlow — 年度计划`。

日常节奏：`git pull` → `npm run electron:build` → 双击快捷方式。快捷方式一次创建，之后不用再管。

### 八、小窗透明度 + 窗内选事项（2026-08-20 追加）

**透明度**：`PomodoroSettings.pipOpacity`（默认 100，范围 [30, 100]，五处同步——domain 类型、defaults、backup zod schema、constants 上下限、设置页滑块）。渲染进程是权威，主进程只缓存最后收到的值，于是「关小窗→再开」不会闪一下 100% 再变暗。clamp 在主进程再做一遍：`setOpacity(0)` 会让窗口彻底看不见却仍在置顶抢点击，属不可恢复状态。下限 30 是硬约束——再低就看不清倒计时，而看得清是这个窗存在的全部理由。设置项只在 `isDesktop()` 下渲染：web 版的 Document PiP 没有这个能力，摆一个点了没反应的滑块比没有更糟。

**窗内选事项**：需求原话是「不影响美观或者大小」，所以两条都按字面兑现——
- 触发口塞进**本来就存在的** 28px 顶栏：`● 专注 🧩 SAP系统 · SD 模块`，靠 `min-width: 0` + 省略号收口。200px 最窄态实测段点仍在窗内（segs right=168 / 窗宽 200）、事项名 `scrollWidth > clientWidth` 即真被截断。顶栏顺带加了 `gap: 8px`，否则截断后的省略号紧贴段点。
- 选择器是**覆盖整窗的浮层**，只在打开时存在 ⇒ 关掉后小窗几何一模一样（自查里显式断言了打开前后 `innerWidth/innerHeight` 不变）。
- **专注中不可改归属**（顶栏那段退化为静态文本）：中途改归属等于篡改已经发生的记录。空闲与休息中可改，改的是「下一段用哪个」。
- 候选集抽成 `useFocusOptions()` 供两个消费者共享（主面板下拉 + 小窗浮层）。那套分组规则并不显而易见（随缘任务不在 `dayEntries` 里、「最近」刻意不受 `noFocus` 与「今日在办」约束、脏 id 要滤掉），复制一份必然走样。呈现方式两边各自最优——主面板那套「锚点+视口翻转下拉+搜索框+每行悬浮小按钮」在 200px 里根本放不下。`refreshRecent` 用 `useCallback` 固定引用，因为消费者会把它放进 `useEffect` 依赖数组。

### 九、自查抓到的两个真 bug

1. **拖动覆盖层吞掉了顶栏里的点击。** 原先在顶栏上盖一层透明 `-webkit-app-region: drag` 层，注释里写的理由是「顶栏里没有可点元素（阶段文案+段点都是装饰）」——顶栏加进事项按钮后这个前提就不成立了。自查报 `<div class="pip-native-drag"> intercepts pointer events`。改法：删掉覆盖层，`.pip-native .pip-bar` 自己 `drag`，其中 `button` 一律 `no-drag`。**教训：把「当前没有交互元素」写进注释当依据，就等于给未来埋雷。**
2. **自查污染了真实数据。** 早先的 smoke 往 `app://local` 的**真实** IndexedDB 里载入过示例数据。桌面版一旦登录 Supabase，LWW 同步会把那些示例目标推上云、污染手机端。已确认当时 localStorage 里没有 `sb-*-auth-token`（从未登录过），云端是干净的。修法：两个自查脚本一律 `--user-data-dir=<tmp>/yearflow-{e2e,smoke}-profile`，与真实 profile 物理隔离；e2e 在独立空库里自行灌种子数据。
3. **关闭按钮 DOM 顺序在真实鼠标下失效，`desktop:e2e` 测不出来。** `PipWindow.tsx` 里 `.pip-native-close` 原先排在 `<PipView />`（顶栏 `-webkit-app-region: drag`）**前面**。Chromium 按文档顺序依次对可拖拽区域做并集/差集，no-drag 若先于 drag 处理，会被后处理的 drag 重新并回去——那个角落被判成「拖窗口」，真实点击完全没反应。`desktop:e2e` 里 `pip.click('.pip-native-close')` 却测得通过，因为 Playwright 的合成点击直接把事件灌进渲染进程，绕过了 Chromium 原生的 `WM_NCHITTEST` 拖拽判定；上一条「拖动覆盖层吞掉点击」那次是靠 `elementFromPoint` 断言抓到的，这次连断言都没写，所以没拦住。修法：把关闭按钮挪到 `<PipView />` 之后，让它的 no-drag 最后生效。**教训：无边框窗口的拖拽区域测试不能只信自动化点击结果，必须真人过一遍，或者显式断言拖拽区域几何。**

### 十、验收（追加后）

`tsc -b` + `oxlint` 干净，`vitest` 225 全绿。`desktop:e2e` **31 项全过**（新增 E 段 10 项：按钮存在性、浮层候选数、浮层不改尺寸、选择落 localStorage 且主窗同源、从小窗起的专注带上所选事项、专注中锁死、200px 截断与段点不越界；F 段 2 项：透明度 60%/100% 在原生窗口实际生效）。`desktop:smoke` 打包形态 **18 项全过**。小窗新增 3 张截图人工过目（浮层、带事项运行态、200px 窄态）。

### 十一、首版明确未做

托盘图标、自动更新、代码签名、NSIS/portable 安装包（见 §六、§七）、原生保存对话框（备份导出继续走 anchor 点击）、以及「把多 tab 机制简化掉」的重构。

### 十二、小窗缩到 20% + 贴边收起（2026-08-21）

需求原话：「悬停靠在桌面一边上然后只显示倒计时」「整个窗体只留 20% 的大小」。于是小窗从 260×172 的四条带常驻，改成三态：

| 态 | 尺寸 | 显示 |
|---|---|---|
`free`（常态） | **116×76**（≈原面积的 20%） | 只有 mm:ss + 3px 进度线 |
`free` + hover | 116×76，**尺寸不变** | 窗内浮出：阶段点 / 事项名 / 收起 / 控制行 / 段点 |
`docked`（贴边） | **88×30** | 紧贴屏幕某边的窄药丸，只有 mm:ss + 进度线 |
`docked` + hover | 116×76 | 临时展开（peek），移开鼠标 400ms 后收回 |

**为什么控件是「窗内浮出」而不是「hover 放大窗口」**：变尺寸的方案在屏幕边缘会与 hover 判定互相触发——展开后光标可能落到窗外 → leave → 收回 → enter → 抖个不停。只有 docked ⇄ peek 这一处必须改尺寸，那里靠主进程的状态机 + 「已吸在这条边就什么都别做」兜住。

**⚠️ 浮层是条件挂载，不是常挂着切 opacity。** `-webkit-app-region` 是原生 hit-test，与 `opacity` / `pointer-events` 完全无关：常挂一层带 `no-drag` 按钮的浮层，会在收起态留下一片「拖不动窗、又能误关窗」的死区——正是 §九.3 那个坑的同一张脸。同理 `.pip-native-close` 在未 hover 时显式把自己改回 `drag`。整块窗体现在都是拖动区（这么小的窗，哪都能拖才顺手），可交互元素逐个 `no-drag`。

**几何真相全在主进程**（`electron/main.cts` 的 dock 状态机）。渲染进程只报鼠标进出、只请求 dock/undock，因为往屏内哪个方向展开、怎么 clamp 进 workArea，只有主进程知道。三个坑各花了一轮自查：

1. **`moved` 收不到程序化移动。** Windows 上拖动中连发 `move`、松手补一个 `moved`，而 `setBounds` 只发 `move`。只听 `moved` 的话自查（以及任何程序化摆窗）一条都收不到 ⇒ 两个都听，防抖 120ms 收敛到同一次判定。
2. **「这是我们自己摆的」不能用时间窗判定。** 原先 `ignoreMovedUntil = now + 400ms`，结果紧跟其后的一次真实移动被整个吞掉，之后没有事件补发 → 窗停在边上却不吸附。改成比对**目标矩形**，没有盲区。
3. **外框尺寸不能读出来再写回去。** 无边框窗在 Windows 上带一圈不可见边框，`getBounds` 比请求值大 1–3px；这套逻辑要反复「读当前位置 → 算 → 写回」，用外框每来回一次窗就胖 2px（实测 116→119→121→125）。全部改走 `getContentBounds` / `setContentBounds`，读写同口径、不累积。另：药丸高度定 30 而非 26，因为可拉伸窗的最小高度会被系统夹到 ~30，所以 dock 时先 `setResizable(false)` 再改尺寸。
4. **脱离边缘后必须把窗推离边缘至少 SNAP+2。** 不推的话 undock 把窗摆回原处（仍贴着边）→ 这次 `setBounds` 的 move 撞上吸附判定 → 立刻又收起来，「脱离边缘」从外面看根本没发生过。

**位置与吸附态持久化**：`userData/pip-window.json`（防抖 500ms 写，关窗时 flush）。**刻意不进 Dexie、不进 `lib/backup.ts`**——本机窗口偏好不是用户数据，不该进备份也不该跟着云同步跑到别的机器上。顺带补上了此前一直缺的「关窗再开位置还在」。

**版式收档**（`constants.ts` 一处改完）：主按钮 36→22、次按钮 30→26→18、图标 14→10、段点 5→4、印章 40→28、顶行 28→20、纸屑每筒 26→14。倒计时改 `min(--font-48, max(--font-32, 34vh))`：常态 32px，用户把窗拉大时数字跟着长。段点从顶行挪到控制行右端（116px 的顶行装不下事项名 + 两颗窗控 + 段点）；阶段文案退到状态点的 `title`；到点庆祝屏砍掉顶栏与副行（副行退到主句的 `title`）。事项选择浮层字号与行距同步收档、目标名整条让位给任务名。

**又一个只有看图才发现的 bug**：`.pip-confetti` 只写了 `position:absolute; inset:0`。canvas 是替换元素，会保留 `width/height` 属性那份 intrinsic 尺寸（DPI 缩放后比小窗还大），于是把庆祝屏撑出 149px 的溢出——断言全绿、肉眼也看不出，是新加的「这一屏在 116×76 里不溢出」那条 `scrollHeight - clientHeight` 断言抓到的。补 `width/height: 100%` 后清零。

**验收**：`tsc -b` + `oxlint` 干净，`vitest` 225 全绿，`check-pip.mjs`（web 的 Document PiP 路径）五态正常。`desktop:e2e` **47 项全过**，新增 G 段 18 项：四条边各验「吸附成 88×30 且紧贴 / 窗内换成药丸那棵树 / 药丸里没有任何可点元素 / hover 临时展开回 116×76 且仍贴边 / 点脱离边缘回到自由态」，外加「屏幕中央也能直接吸附最近边」「关窗再开位置与尺寸都还在」。截图人工过目：常态、hover 态、深浅主题、四条边的药丸、bottom 的 peek、庆祝屏、选择器浮层。

自查里有两处不得不绕开合成鼠标：Playwright 的 mouse 是注入页面的合成事件、不动真实光标，所以「把鼠标移开小窗」只能等价地调一次 `peekPip(false)`；窗内每次重挂都会再报一次 enter，于是收起态断言在每轮轮询前都先报一次 leave。**顺带确认了一个有意的手感**：刚拖到边上松手时，光标还压在窗上 ⇒ 保持展开，移开鼠标才真收起来。

### 十三、悬停失效：控件根本浮不出来（2026-08-21 修）

用户原话：「不是最小化的时候怎么啥东西都没了」。药丸（88×30）里倒计时是好的，但**自由态那一屏**除了倒计时什么都没有——鼠标移上去，浮层不出、× 也点不到。

**根因：悬停在窗内测不出来。** 上一轮把整块窗体设成 `-webkit-app-region: drag`（这么小的窗，哪都能拖才顺手）。那是**原生 hit-test**：落在拖动区上的真实鼠标被 Windows 判给「移动窗口」，渲染进程连 `mousemove` 都收不到 ⇒ CSS `:hover` 与 `onPointerEnter` 一概不触发。于是：

- `.pip-overlay` 是条件挂载的（`showOverlay = hovered`）⇒ 永远不挂 ⇒ 顶行、控制行、段点全都不存在；
- `.pip-native-close` 靠 `:not(:hover)` 把自己交还 `drag` ⇒ 永远是 `drag` ⇒ 那颗 × 永远点不到；
- 收起态的 peek 也走同一条上报路径 ⇒ 药丸移上去也不展开。

**为什么自查全绿**：Playwright 的 `hover()` 是注入页面的合成事件，绕过原生 hit-test，所以窗内那套 `:hover` 在自动化里工作得很好——测的是一条真实鼠标永远走不到的路。§十二 收尾时已经写下「Playwright 的 mouse 不动真实光标」，但只把它当成 peek 的一个测试限制，没意识到它同时意味着**产品代码里那条 hover 通道从来没被真实鼠标走通过**。

**改法：悬停判定搬到主进程。** `main.cts` 在小窗存在期间每 120ms 比对一次 `screen.getCursorScreenPoint()` 与窗矩形，跨越边界时才发一次 `pip:hover`；渲染进程订阅结果（`PipWindow.useNativeHover` → `PipView` 的 `hover` prop + `.pip-native.is-hover`）。peek 的进出延迟（400ms）也一并收回主进程——判据同源，不再需要渲染进程上报。窗内原有的 `onPointerEnter/Leave` 与 `:hover` 保留为兜底：web 版的 Document PiP 没有拖动区，靠的还是它们。

**自查补上「真实鼠标」那条路**（H 段 2 项）。既然合成事件测不了它，就动真光标：用 PowerShell 的 `[System.Windows.Forms.Cursor]::Position` 把光标摆到工作区正中，再把窗挪到光标底下，然后断言浮层浮出 + `.pip-native-close` 的 `opacity` 回到 1（它是「× 已交还 no-drag」的可观测代理）；把光标挪回屏幕角上，断言浮层收回。开跑先 `parkCursor()` 停到 (2,2)：否则测试机上光标恰好压在小窗位置，后半段会撞上一次 peek 展开，药丸截图变成 116×76。

**顺带一个假红**：药丸的深浅主题截图里 dark 那张只有 59 个非背景像素。不是渲染问题——`until(dataset.theme === t)` 一成立就截图，拍到的是「属性改了、帧还没画」那一瞬。补 `paintDone()`（双 rAF + 30ms，500ms 上限兜底）后 5872/5860 稳定通过。

**验收**：`tsc -b`（含 `electron/tsconfig`）+ `oxlint` 干净，`desktop:e2e` **74 项全过**（含新增 H 段 2 项）。

## 年报 v2 —— 整体删除重做成「海报长卷」（2026-10-11）

负责人原话：v1「做的很不好」，要「简洁、好看美观、让人一眼就爱上看它」，可整体删除重做。开工前问了四件事并拍板：**单页海报长卷**；内容只留 **时间去哪了 / 打卡热力 + 最长连续 / 里程碑与目标结局 / 专注节律 + 月度起伏**；附加功能只留 **区间切换 + 移动端**；气质要 **更有仪式感**。规格已重写为 `docs/ANNUAL_SPEC.md` v2，SPEC §7.1 与验收条目同步改写。

**v1 的病**：11 个 beat 张张同构（卡片 + 一句结论 + 巨号数字 + 图 + 一大段口径注释），hero 数字常常是「0 个百分点」「9%」这种读不出意思的数；错配镜、漂移、最强/最弱月三节在讲口径而不是讲这一年；每节底下的灰字注释比图还长。

**v2 结构**：封面（年份渐变巨字 + 一句话 + 三个数 + **逐日年轮**：每天一根放射刻度，长 = 活动强度、色 = 当日主角目标，未到的日子画虚）→ 01 时间去哪了 → 02 坚持 → 03 收获 → 04 节律 → 结尾（还剩 N 天 / 写完了）。每节一句话 + 一张图，数字细节全进悬浮提示；没内容的节整节不出现、编号顺延。封面光晕与年份渐变取投入最多的三个目标色 —— 每个人的年报颜色不同。

**删除**：13 个 Beat/TopBar 组件、`exportLong.ts`（长图导出）、`bus.ts` 与命令面板「导出年报长图」、打印样式、`归档` 写库按钮（年报现在完全只读）、旧的三个 capture 脚本与 33 张旧截图。派生层删掉 `goalShares` / `driftRanking` / `bestWorstMonth` / `equivalentWorkdays`，新增 `investedOf`（带逐月）、`dailyCells`、`longestActiveSpan`、`bestMonth`、月度复盘自评；保留的口径（投入、streak、结局、里程碑、节律）一字未改，交叉断言仍在（逐月取整 = `minutesByGoalByMonth`、最长连续 = `calcStreak`、打卡分 = `dailyActivityScores`）。

**一个只有换主题才暴露的坑**：入场错开写成内联 `transition-delay`，配上默认 `transition-property: all` ⇒ 减弱动效下切深色主题，年轮刻度的颜色被逐根拖慢 1 秒多，截图里一半刻度还是浅色。改为 `--d` 变量、只挂在具体属性的 transition 上；验收脚本加了「换主题后无活动刻度只有一种颜色」的回归断言。

**新令牌**：`--radius-xl`、`--font-24`、`--font-display`（均标注唯一用途）。

**验收**：`tsc -b` + `oxlint` 干净；vitest **220 全绿**（annual 35 条）；`capture-annual.mjs` 18 条断言全过（四节齐全、年轮刻度 = 区间天数、Q2 联动、悬浮提示、空态、换主题即时、手机无横向溢出且热力图停在最近几周、正常动效下四节全部入场）；`perf-annual.mjs` 生产构建 + 压力数据：`/year` 首屏中位 **321ms**、区间切换 **73ms**、甘特首屏 310ms。年报代码全部落在 lazy chunk（`YearReportPage` 36.7kB / gzip 12.8kB）。截图 `docs/screenshots/annual/`：桌面深浅各 6 块、手机深浅各 6 块、Q2 封面、悬浮提示、空态，已逐张过目。

## 屏幕时间自动打卡（2026-10-13，待云端建表 + 无线调试实测）

负责人要求：手机（Mate 80）应用使用时长关联到打卡，可自选每个任务关联哪些应用，**全自动、工作日 9:00 确认前一天**，用无线调试。规格见 SPEC §5.1。

**路径排查**（证据都在本机 SDK `PermissionDefinitions.json` 与声明文件）：`usageStatistics` 公共 SDK 是空命名空间、`BUNDLE_ACTIVE_INFO` 仅系统应用；`ACCESSIBILITY_EXTENSION_ABILITY`、`CAPTURE_SCREEN` 同为系统级；`RUNNING_STATE_OBSERVER` 仅企业应用；屏幕时间守护服务只能限制应用、没有读时长接口。`hidumper -s 1907` 在商用版对 shell 不输出。**能走的**：`hdc shell hisysevent -l -o AAFWK -n ABILITY_ONFOREGROUND/ONBACKGROUND` 可按时间窗查历史，配对即得前台时长。对照 2026-10-12 全天：王者荣耀 146.8 分 vs 系统 2 时 26 分、哔哩哔哩 144.3 vs 2 时 24 分。

**实现**：`ScreenTimeDay` 新表（Dexie v3 + 同步 + 备份 zod）；`Task.screenTime` 规则、`CheckIn.source`；纯函数 `computeAppMinutes`（ability 级配对、同应用并集、日界裁剪、缺后台事件止于下一个其它应用前台）+ `planScreenTimeCheckIns`（不改手动卡、墓碑不写回、重采幂等），vitest 12 条；任务抽屉「屏幕时间」区（`ScreenTimeSection.tsx`，候选=近 14 天非系统应用按时长排序）；采集脚本 `npm run screentime -- login|connect|run|show`，凭据/进度在 `%APPDATA%/YearFlow/screentime/`；计划任务 `npm run screentime:install`（wscript 静默启动）。

**上线顺序**：⚠️ 必须先在 Supabase 执行 `0004_screen_time.sql` 再部署前端，否则所有表的同步都会因拉取 `screen_time_days` 报错而停摆。

**验收（已做）**：`tsc -b` + `oxlint` 干净，vitest 232 全绿；`capture-screentime.mjs` 隔离浏览器深浅主题截图 + 规则写入断言 + 系统组件不入候选断言。**待做**：负责人执行 0004 并登录采集脚本后跑一次真实 `run`；手机连 Wi-Fi 后实测无线调试；连跑两个工作日与系统统计对数。


## 个人主工作台（2026-10-16 立项）—— 规格 `docs/DESK_SPEC.md`

负责人宣布 YearFlow 升级为「年度计划甘特图 + 个人主工作台」两大核心。规格 v1.1 已拍板：布局 A 周历七列（今天加宽 + 右栏跟进/收件箱）· 紧急度三档 · 跟进只分待告知/待下发（按人聚合、复制给 TA）· 例行分工作/生活、带休/班标记 · **一键挪到下周**是一等功能（下周预览窄列拖放 + 多选挪动条 + 列头/周收尾批量）· 工作台数据全部上云、手机不显示 · 桌面版每日全库备份可整库回滚。二期（打断友好计时、AI 项目投入自动记录、AI 周会 PPT、科学计划、卡片）已记入项目地图「工作台二期」。

### W0 产出（2026-10-16）：高保真可交互原型

`docs/desk/w0-prototype.html`（单文件、零依赖，令牌照搬 tokens.css，示例数据刷新即重置）。能勾选、快速添加（实时解析预览）、多选挪动条、拖到「下周」窄列（拖动时展开成 7 格带件数，停在 › 上 0.6 秒翻周）、列头批量、本周收尾逐条处理、复制给 TA、学习卡计时、撤销。自查：Playwright（系统 Chrome）深浅 × 1440/1920 无横向溢出、无页面错误；拖拽落到下周三、快速添加解析 `@李工 下发 … 下周二 !!` 断言通过。截图逐张过目后修了四处：网格 `fr` 未包 `minmax(0,…)` 被内容撑出横向滚动、学习卡按钮折行、周末列标题被截断、下周窄列收起态没有标签。

### W0 原型 v2（2026-10-16）：负责人对 v1 提 6 条，整体重做

负责人意见 → 改法：① 新建不占整行 → 右下角悬浮小按钮（`N`），去掉写法示例；本周收尾条太丑 → 头部统计卡（完成环 + 每天小柱 + 学习 5 点 + 里程碑）+ 周五傍晚出现的「收尾本周」卡（四格大数字 + 柱图 + 逐条四选一）。② 去掉「下周」窄列 → 加月历视图；挪动改为**拖动时浮出 5 周小月历**（右下角，松手即排上，不占主界面），选中后 `D`/「挪到…」弹同一个小月历。③ 跟进不单独成栏，并入周历；按人聚合改为点 @人 浮出人物卡（高亮 TA 的事项 + 复制给 TA）。④ 收件箱改名「待处理」，平时只是带角标的按钮，`I` 滑出抽屉。⑤「收件箱」名字留给二期的 Outlook 邮件自动变待办（放哪里到时先问负责人），已记入项目地图。⑥ 视觉升级：日卡化（圆角卡片 + 大号日期 + 完成进度线）、今天卡光圈、学习卡目标色渐变、行高 30。规格同步为 v1.2。

自查（Playwright 系统 Chrome）：深浅 × 1440/1920 × 周/月 8 张无横向溢出；拖动浮出/松手消失/落到下周三、多选 2 件挪到下周一、点 @人 高亮、新建解析共 14 条断言全过，无页面错误。逐张看图抓到并修掉四个真 bug：拖拽影子类名 `.ghost` 与按钮 `.btn.ghost` 撞名把「今天」按钮甩到左上角；新建框 10ms 延迟聚焦导致先打的字被当成快捷键（`M` 把视图切成了月历）；关人物卡触发重绘后「挪到…」与人物卡的锚点节点被换掉、定位成 (8,8)；收起的抽屉 `translateX(105%)` 撑出 336px 横向溢出。

负责人 2026-10-16 拍板 v2 版式。

### W1① 数据层（2026-10-16）

**模型**（`types/domain.ts`）：`WorkItem`（待办与跟进同表，date 缺省 = 待处理，`deferCount` 拖延计数）、`Routine`（规则是可辨识联合：每天/工作日/每周几/每月几号含月末/每月第 N 个周几含最后一个）、`RoutineLog`（确定性 id `routineId:date`，done/skipped/moved，`doneOn` 记补做日）、`DayMark`（休/班）。Dexie v4 只声明新表。

**加表不再漏改**：`TABLE_NAMES` 改由 `Record<TableName, true>` 生成、`EntityMaps`/`DataBundle` 改为由 `EntityOf` 映射、`hydrate` 改由 `TABLE_NAMES + repoByTable` 驱动、新增 `emptyBundle()`。这次加表时编译器直接指出了剩下两处（同步表名映射、备份 zod），以前这三处漏改都不报错。

**同步逐表隔离**（`db/sync/cursors.ts` + engine）：拉取/推送/墓碑清理逐表 try，失败的表记下原因、不前移它的游标，其余表照常；状态点说「云端缺少表 xx，请执行最新迁移（其余数据已正常同步）」。**推送游标改为按表分**——原来的全局游标在「跳过失败表」时会把那张表的脏行跨过去、永远推不上去；老游标兼容：分表游标缺省时回落到全局游标。`supabase/migrations/0005_desk.sql`：四张表 + 索引 + RLS + 触发器 + `upsert_rows` 白名单（0004 的超集），幂等。

**每日备份与整库回滚**：主进程 `backup:write/list/read/open-dir`（文件名即元数据，带毫秒且撞名顺延，正则校验防目录穿越，按种类保留 30/10 份，先写 .tmp 再改名）；渲染进程 `lib/autoBackup.ts`（每天首次启动 + 每小时检查；「载入示例/清空/导入/回滚」统一走 `replaceAllWithBackup`，操作前备份失败就不替换）；设置页「备份与回滚」（仅桌面版）：选一份先看「回滚会改动：目标 5、任务 12…」再回滚，回滚只换数据不动本机设置。回滚传播到所有设备的两个前提（墓碑 + repo 重盖 updatedAt）抽成 `store/replace.ts` 并加测试锁住。

**派生与写操作**：`lib/derive/desk.ts`（例行出现/补做/改期顺延、紧急度提档、事项分组、待处理、拖延信号、按人聚合、挪动目标日与 deferCount 口径）、`lib/desk/parseQuickAdd.ts`（日期词、截止、!!/!、@人与下发/告知、#目标、~生活、待处理、六种例行写法；规则词须独立成词、日期按命中位置切）、`store/deskPlan.ts`（纯函数算 Change[]）+ `store/deskActions.ts`（走 execute 进 undo）。

**验收**：`tsc -b` + `tsc -p electron` + `oxlint` 干净；vitest **292 全绿**（新增 60 条：desk 22、parseQuickAdd 14、deskPlan 11、cursors 5、replace 3、backupDiff 2、backup 3）。**真实升级**：同端口先跑旧构建（ed87bf6）载入示例数据、再换新构建打开 —— IndexedDB 30→40、旧 8 表计数一条不少、新 4 表建好、甘特照常、零报错。**桌面打包形态** `node scripts/check-desk-backup.mjs`（独立 userData）11 项全过：首次启动写每日备份、备份含新四表、载入示例前写操作前备份、列表自动刷新、差异提示、回滚清零、回滚前再备份、操作前只留 10 份、读备份拒绝 `../` 穿越、无页面错误。自查抓到一个真 bug：备份文件名只精确到秒，同一秒内两次备份互相覆盖（12 次连写只剩 2 份）→ 改为带毫秒 + 撞名顺延。

**上线前（负责人）**：在 Supabase SQL Editor 执行 `supabase/migrations/0005_desk.sql`。没执行前桌面版/网页版状态点会报「云端缺少表」，其余数据照常同步。

### W1② 主界面（2026-10-16）

`/desk` 按原型 v2 落地，电脑默认首页改为工作台（`HomeRedirect`），手机打开 `/desk` 回打卡页、底部导航不出现工作台。代码在 `src/desk/`（`desk.css` 样式 + `--dk-*` 尺寸变量，镜像 `constants.ts`）：

- **头部** `DeskHero`：日期 + 今日脉搏（还剩几件紧急 / 谁那有几件要说（可点开人物卡）/ 年度计划还有几项没打卡）+ 统计卡（本周完成环与每天小柱、最近两个未达成里程碑倒计时）。学习一格留给 W2，收尾本周留给 W3。
- **周历** `WeekBoard`/`DayCard`：七张日卡（今天 2fr、周末有事 1fr 没事 0.7fr），卡头大号日期 + 完成数 + 进度线；过去淡化、只露已完成前 4 条与「↻ 挂到了今天」；今天 = 年度计划 / 例行 / 事项（顺延在最上）。**月历** `MonthView`（W/M 切换）：格内前 3 件 +「+N」，格间可拖，「周 ›」跳回那一周。
- **年度计划** `PlanSection`：今天应打卡的甘特任务，勾选 = `setCheckIn`（回写甘特点阵），▶ 专注 = `startPomodoro` 绑定任务。
- **挪动**：拖动浮出 5 周小月历 `Mover`（落日卡 / 月历格 / 小月历 / 放进待处理）；选中条 `SelectionBar`（挪到…D · 明天 · 下周一⇧M · 下周同一天⇧W · 紧急度 · 完成X · 不做了）；日卡 ⋯ 菜单批量挪、全选、休/班标记；行右键（紧急度、挪到…、截止日、改名、不做了、删除；例行：跳过这一次、暂停、删除）。
- **跟进**：@人 标签 → `PersonCard`（高亮 TA 的事项、复制给 TA、全部标为已说）。**待处理**抽屉 `PendingDrawer`（I）。**新建**右下角 `QuickAdd`（N，实时解析标签）。
- 拖拽 `useDeskDrag`：拖动中零 React 重绘（影子只改 transform，落点高亮/提示直改 DOM），松手那一下的 click 吞掉；`useDeskKeys` 全套键盘。所有写操作走 `deskActions` 进 undo，toast 带「撤销」（`lib/toast` 新增可选 action）。

**验收**：`tsc -b` + `tsc -p electron` + `oxlint`（0 警告）干净；vitest **295 全绿**。`node scripts/capture-desk.mjs`（系统 Chrome、空白 context、经 DEV 句柄注入像负责人这一周的示例）**全过**：深浅 × 1440/1920 首页落 /desk、七张日卡、无横向溢出；新建解析与创建；拖动浮出小月历、提示落点、松手消失、落到下周三且 deferCount+1、Ctrl+Z 撤回；Ctrl 多选 + 选中条挪到…、⇧M；人物卡列项 + 高亮/淡化 + Esc 复原；从待处理拖进今天；右键改紧急度；勾选完成；年度计划勾选 = 甘特打卡；手机回打卡页且看不到入口；零页面错误。截图 `docs/screenshots/desk/`（周/月 × 深浅 × 两档宽度 + 新建、拖动小月历、选中挪到、人物卡、抽屉、日卡菜单、行菜单），已逐张过目。桌面打包形态：`desktop-smoke` 全过（首页断言改为 /desk，并先切到甘特图再判空库）、`check-desk-backup` 全过。

自查抓到并修掉：截图脚本里「深色」截出来是浅色（设置 500ms 防抖落库，跳页太快没写进去——脚本问题，非产品问题）；手机导航断言把 CSS 隐藏的顶栏链接也数进去；smoke 的「甘特图渲染出 SVG」被工作台头部的进度环 svg 误判通过（改为必须在 /gantt 且有 rect）。

**下一步**：负责人在桌面版连续用 2–3 个工作日（**先完全退出桌面版再重开**，新界面才生效），反馈集中改一轮；随后 W2 学习防忘。

### W2 学习防忘 + 工作台完善（2026-10-16）

**负责人拍板**：学习目标 AI 基础 / SAP / 英语；每次学 30 分钟、短版 15 分钟；固定学习时间与最晚提醒自己设（不设就不提醒）；桌面版关窗收进托盘、不开机自启（托盘/设置里可开）。口径全文见 DESK_SPEC v1.3 §五「W2 落地口径」。

**学习防忘（六层）**：
- 派生 `lib/derive/study.ts`（纯函数）：今天学什么（今天该学的在前 → 落后计划最多 → 最久没碰）、学没学（完成/做了一点打卡，或学习专注 ≥ 短版分钟）、本周点阵、连学天数（没排学习的日子不断）、昨天断没断、锚点按星期覆盖、提醒判定 `studyNudgeDue`、专注结束自动打卡 `studyAutoCheckIn`。
- 学习卡 `desk/StudyCard.tsx`（今天日卡第一块）：没学 = 锚点句 + 学什么 + 为什么（昨天断了 / 连学 N 天 / 落后 N% / N 天没碰）+ ▶ 开始 30 分钟（`S`）/ 15 分钟版 / 换一个 / 已学过，主色描边轻呼吸；在学 = 倒计时（1s 单例 ticker 直写 DOM）+ 结束并打卡 / 暂停 / 放弃；学过了 = 一行；今天没排 = 一行「想学就学」；没设目标 = 一行引导。推荐的那个任务不在年度计划分区重复。头部：今日脉搏加「X 还没学 / 正在学 / 今天学过了」，统计卡加学习周点阵。
- 自动打卡：番茄钟内核加 `setCommitHandler`（结算落库后通知；广播来的标 remote）。主窗口注册：学习任务专注跑到点 ⇒ 够 30 分钟记完成、不够记做了一点；桌面版小窗里结束的由主窗口代打（小窗内存 store 不回写主窗口），网页版别的标签页的跳过。
- 设置：`AppSettings.desk`（本机、不同步；backup zod 校验取值范围；SettingsRepo 深合并一层）。学习卡 ⚙ 浮层与设置页「学习提醒」是同一张表 `StudySetup.tsx`。
- 提醒 `desk/studyNudge.ts`：只在桌面版主窗口跑，30 秒一判 + 睡眠唤醒补判；到点「到点学习了」、最晚「15 分钟也算」，每天每种一次；点通知跳工作台；托盘悬停提示写今天学没学。
- 桌面壳：托盘（打开 · 开始学习 · 关窗时收进托盘 · 开机自启 · 退出）、关窗 = 隐藏（首次弹一次说明）、Windows 注销/关机放行、`--hidden` 静默启动、通知带 route、`autoplayPolicy` 放开（托盘起的番茄钟到点照样响）。偏好存 `userData/shell-prefs.json`。设置页「桌面常驻」两项与托盘菜单双向同步。

**工作台完善（读代码时发现的缺口）**：
1. **暂停的例行再也找不回**（周历不显示、无任何列表）→ 抽屉加「例行」页：全部例行含暂停的，新建/编辑/暂停·恢复/删除。
2. **例行没法改规则和时间**（只能删了重建）→ 例行编辑卡（五种规则、时间、范围、起始日、备注）；行右键「编辑这个例行…」。
3. **事项没法加备注、改对象、待办↔跟进**→ 事项编辑卡（右键「编辑…」或选中按 Enter），保存 = 一条撤销；改排期按挪动口径计 deferCount；编辑卡开着点外面不收（防丢字）。
4. **「不做了」实际找不回**（`dropItems` 注释说「可在已完成折叠里找回」，但派生把它过滤掉了）→ `DayItems.dropped`，折在「已完成 · 不做了 N」里，再勾一次恢复。
5. 一句话新建例行可带时间（`每周一 9:00 提交周报`；只在例行里认，待办标题里的「3点」原样保留）。

**验收**：`tsc -b` + `tsc -p electron` + `oxlint` 干净；vitest **320 全绿**（新增 25：study 17、编辑事项/改例行 5、规则说法 1、不做了 1、例行时间 1）。`node scripts/capture-desk-study.mjs`（系统 Chrome、空白 context）**48 项全过**：深浅 × 1440/1920 学习卡位置与无溢出；推荐不重复、换一个、S 开始 = 30 分钟、结束并打卡回写甘特、Ctrl+Z 撤回；设置浮层在屏内；**真跑一段 1 分钟学习番茄钟到点 ⇒ 自动记「做了一点」**；编辑卡一次改标题/对象/备注、一次撤回、Enter 打开、Esc 放弃；不做了找回；例行新建（每周三 9:30）/暂停/恢复/右键改时间；一句话带时间；假桌面壳下提醒 12:29 不发、12:31 发、不重复、21:05 最晚一次、学过就停、托盘提示。W1 回归 `capture-desk.mjs` 32 项全过。**桌面打包形态** `node scripts/check-desk-tray.mjs`（独立 userData，不碰注册表）全过：默认收托盘/不自启、关窗隐藏不销毁且定时器照跑、首次说明只弹一次、托盘「开始学习」→ 工作台计时 30 分钟、关掉收托盘后关窗即退出；`desktop-smoke`、`check-desk-backup` 全过。截图逐张过目，抓到并修掉：「今天学过了 · N 分钟 · 连学 N 天」在日卡变窄时被挤成三列竖排（加了一行高的断言锁住）；设置表单「天」字单独折行；按星期覆盖的占位文字像真值。

**负责人要做的**：完全退出桌面版（现在关窗会收进托盘——右键托盘图标「退出」）再从快捷方式重开；在学习卡 ⚙ 里设固定学习时间和最晚提醒。真机验收：关窗后到点能收到通知；一周后看学习天数。

## 2026-10-18 数据有本地备份兜底：每日备份另存到自选目录

项目地图「数据有本地备份兜底」（10-10 体检时记的）大部分已被 W1① 的每日备份 + 整库回滚覆盖；剩下的真实缺口是**备份和数据都在 C 盘 userData 里**，重装系统 / 删用户目录 / 换电脑会一起丢。

- 设置页「备份与回滚」加「另存一份到」：选择文件夹（系统对话框）/ 打开 / 更换 / 不再另存。选好后立刻把最新一份每日备份复制过去，之后每天的 daily 都同时复制一份，那边同样留 30 份；`pre` 不复制（只是刚才那次操作的退路）。
- 目录存本机 `userData/shell-prefs.json`（不进备份、不同步）；另存失败（目录没了 / 无权限）不影响本机备份，原因标红显示在设置页；不许选本机备份目录本身；清理只动符合备份文件名的 daily 文件，目录里其它文件不碰。
- 恢复路径：本机备份没了时，设置「导入 JSON 备份」选那边的文件。

**验收**：`tsc -b` + `tsc -p electron` + `oxlint` 干净；`electron:build` 后 `node scripts/check-desk-backup.mjs` **21 项全过**（原 11 项 + 另存 10 项：选目录立刻另存、显示时间、留 30 份、不碰别的文件、另存的是最新那份、存进本机偏好、目录没了本机照写并记原因、拒绝选本机备份目录、不再另存）。截图 `screenshots/desk/backup-mirror.png` 过目。

**负责人要做的**：重开桌面版 → 设置 → 备份与回滚 →「选择文件夹」，选一个不在 C 盘的位置（例如 `D:\Agent\yearflow\data_bak` 或网盘同步目录）。

## 2026-10-18 工作台「年度计划」行可操作 + 分区可收起

负责人反馈：周历今天自动带出来的年度计划行只有勾选和悬停才出现的 ▶ 专注，找不到取消/其它操作的地方。

- 行右键，或悬停后行尾「⋯」：完成 / 做了一点 / 今天跳过（当前状态带 ✓）/ 撤销打卡（有记录才出现）/ 开始专注（已完成或已跳过时不出现）/ 在甘特图中打开（复用年报的 `useLocate`，跳甘特并定位闪烁该任务）。全部走既有 `setCheckIn` / `removeCheckIn`，进撤销栈、带「撤销」toast，结果照常回写甘特点阵；零新数据。
- 「年度计划」分区标题可点收起/展开（▾/▸），收起状态记本机 localStorage。
- **验收**：`tsc -b` + `oxlint` 干净；vitest 全绿；`node scripts/check-desk-plan.mjs`（系统 Chrome、空白 context）深浅两套 **26 项全过**：菜单项齐、partial 写入、再开带 ✓ 与撤销、跳过原位更新不新增、⋯ 同菜单、撤销打卡删记录、Ctrl+Z 恢复、收起/刷新保持/展开、跳甘特图、无页面错误。截图过目抓到一处：折叠箭头在 11px 下几乎看不见且离标题太远 → 改为紧跟计数、13px。

## 2026-10-19 工作台 v3：精简 + 要事 / 重要 / 下班收尾

负责人反馈 5 条 + 选做 3 项方法（口径全文 DESK_SPEC v1.4 §十一）。

- **修 bug「鼠标点新建没反应」**：根节点「点空白收浮层」在冒泡阶段把刚打开的浮层关掉（键盘 N 不受影响）；改成只收点击之前就开着的浮层。同类的「头部点 @人 打不开人物卡」一并修好。
- **日卡重排**：要事 → 学习（精简两行）→ 工作区 → 生活区（青色左条 + 极淡底，行上不再写「生活」）→ 年度计划（卡底，可收起，「选择显示」按目标/任务过滤，行右键「不在工作台显示」）。做完的就地显示不折叠，过去的日子全列出。标题自动换行。
- **周末收成窄条**（默认，工具条/窄条一点就展开，记本机），工作日每列从 ~205px 变 ~223px（1440）/ ~307px（1920）。
- **新建卡点选**：工作/生活 · 紧急度 · 重要 · 要事 · 今天/明天/待处理/挑日子；日卡「＋」在那天新建。
- **拖进生活区 = 改成生活**（拖动中空区也露出来当落点）。
- **要事**（每天 ≤3，`F`）、**重要**（`*`）、**下班收尾**面板（到点头部提示 + 桌面版通知）。

**验收**：`tsc -b` + `tsc -p electron` + `oxlint` 干净；vitest **329 全绿**（新增 9：重要排序、要事判定/上限（抓到一个「重新选中已是要事的会让出位子 ⇒ 可设第 4 件」的 bug 并修掉）、下个工作日、收尾判定、改范围合并、`*` 解析）。`node scripts/check-desk-v3.mjs`（系统 Chrome、空白 context、时钟固定在周四）**全过**：深浅 × 1440/1920 周末两根窄条、今天最宽、无横向溢出、行上无「生活」字样、生活区有底色、卡内顺序、过去日子做完的全显示且不划线、长标题换行不截断；学习卡 58px；鼠标点新建能开、点选落库（生活·紧急·重要·要事）、要事满 3 件按钮变灰、Esc、Ctrl+Z；日卡＋预填；头部 @人；周末展开/刷新保持/收起/点窄条展开；拖到生活区高亮 + 提示 + 落库 + 撤销；`*`、`F`、右键移出要事；挑要事浮层与上限；年度计划选择显示/全部显示/右键隐藏/toast 撤销；18:00 头部「该收尾了」→ 面板不做了/全部挪到周五/挑周五要事/收工后不再提醒且周五卡顶显示要事；零页面错误。回归 `capture-desk.mjs`、`capture-desk-study.mjs`（顺带补了假桌面壳缺的 backupMirror 桩——10-18 加的接口没同步到这个脚本）、`check-desk-plan.mjs` 全过（选择器随 DOM 调整）。**桌面打包形态**：`electron:build` 后 `desktop-smoke`、`check-desk-tray`、`check-desk-backup` 全过；新增 `check-desk-v3-desktop.mjs`（构建后的 Electron 窗口里鼠标点新建、点选生活落到生活区、周末窄条、收尾面板）全过。截图 `docs/screenshots/desk/v3-*.png` 逐张过目（抓到收尾面板截在淡入半途，脚本改为等动画播完）。

**负责人要做的**：右键托盘「退出」后重开桌面版。收尾时间默认 17:30，在「收尾今天」面板底部可改或清空。年度计划里不想看的，在今天卡底「选择显示」里勾掉。

## 2026-10-19 工作台 v3.1：学习卡进头部 + 去左色条 + 头部左侧重做

负责人反馈 3 条：

- **学习卡挪到头部**，在「本周 / 学习 / 里程碑」统计卡左边，两张卡同高并排（卡内的周点阵隐藏，统计卡里已有）；日卡里不再放学习卡，今日脉搏里的「还没学 / 学过了」去掉（卡就在旁边）。月历视图里也看得到学习卡了。
- **不要左色条**：生活区、月历/抽屉里的生活行、学习卡的 `inset` 左色条全部去掉，只保留原来的淡底色。
- **头部左侧重做**：日历小牌（强调色月份条 + 大号日期）+「周四 · 第 43 周 · 今天 2/13 进度细条」+ 今日脉搏改成一排小药丸（该收尾了用强调色药丸）。窄窗（<~1100px）学习卡 + 统计卡整体折到下一行，960px 下无横向溢出。

**验收**：`tsc -b` + `oxlint` 干净；vitest 329 全绿。`check-desk-v3.mjs` 全过（新增：学习卡与统计卡同高、说明行不折行、学习卡/生活区无 inset 左色条）；`capture-desk-study.mjs` 全过（新增：学习卡在头部且在统计卡左边、同高；脉搏不再重复学习状态；1 分钟番茄到点自动打卡后头部收成「学过了」一行）。截图 `study-*`、`v3-*` 深浅 × 1440/1920 过目。`electron:build` 已重建。

**负责人要做的**：右键托盘「退出」后重开桌面版。

## 2026-10-19 工作台 v3.2：头部一行到底

负责人反馈：1920 屏 125% 缩放下学习卡 + 统计卡被折到第二行，头部太高；要「最简洁好看的头部」。

- 头部不再折行：日历小牌缩小（44px）、去掉「今天 x/y」进度条（日卡头已有）、脉搏药丸单行，放不下的从右边淡出；学习卡 `flex: 0 1 340px`（最窄 220px）先收窄，标题/说明省略号，次要操作（15 分钟 / 换一个 / 已学过 / ⚙）平时淡、悬停才亮；统计卡缩小内边距，里程碑长名字截断、天数右对齐。头部高度 ≈ 190px → 99px。
- 新增 `scripts/check-desk-hero.mjs`：1280 / 1440 / 1536 / 1920 × 深浅，断言一行、≤100px、无横向溢出、学习卡与统计卡同高、统计卡三块都在；截图 `docs/screenshots/desk/hero-*.png`。

**验收**：`tsc -b` + `oxlint` 干净；`check-desk-hero` / `check-desk-v3` / `capture-desk-study` 全过；`electron:build` 已重建。

## 2026-10-19 工作台 v3.3：拖动设要事

负责人：要事能不能拖动设置。

- 拖进某天的「要事」区 = 设为那天要事（别的日子顺带挪过去，挪动 + 设要事是**一步撤销**）；把要事拖回工作/生活区 = 移出要事。守每天 3 件上限，满了提示、不设上。今天及以后每天都有要事区，空的平时藏着，拖动中露出来（写「拖到这里设为要事」）。拖动提示带「· 要事」，落点高亮。
- 纯函数 `withFocus`（deskPlan.ts，和 `withScope` 同一套合并方式）+ 单测；`moveKeys` 多一个 focus 参数；拖动仍是零 React 重绘。

**验收**：`tsc -b` + `oxlint` 干净；vitest **330 全绿**（新增：挪动 + 设要事合成一条、上限、已是要事不重复占位、拖出移出、例行不管）。`check-desk-v3.mjs` 新增 9 项全过（高亮 + 提示、设上、拖回移出、周五空要事区拖动中露出、挪到周五并设要事、不拖时藏起、Ctrl+Z 一步撤回、满 3 件不设上并提示、撤回）；回归 `check-desk-hero` / `capture-desk-study` / `check-desk-plan` / `capture-desk` 全过；`electron:build` 后 `check-desk-v3-desktop` 全过。截图 `v3-drag-focus-dark.png` 过目。

## 2026-10-19 头部精简 + 日常习惯 + 人际模块

负责人三条：① 头部「紧急的都处理完了」「年度计划还有 N 项」两个药丸没用 ⇒ 删掉（已推送 `8cf4769`）。② 日常习惯（冲牙、不吃热食）要在工作台看到、有提醒、不一定当待办。③ 单独一个人际模块，增强沟通 / 准备惊喜这些「感性」能力。②③ 先出方案，负责人确认：习惯放今天列顶部胶囊 + 桌面版到点通知 + 鸿蒙卡片；人际 v1 做档案 + 联系节奏、一句话记互动、重要日子倒推计划，农历要支持。

- **日常习惯**（规格 DESK_SPEC §十二）：今天那列最上面一排胶囊；要做的点一下打勾、要忍住的破了才点；「别连着断两天」琥珀 / 红；右键补记昨天 / 编辑 / 暂停 / 删除；抽屉「习惯」页；桌面版到点通知。
- **人际**（规格新文档 `docs/PEOPLE_SPEC.md`）：/people 页 + 工作台头部「快到的日子 / 该联系」药丸 + 人物卡档案摘要与「记一笔」+ 重要日子提前 14 天自动倒推 3 件准备待办（按爱的语言 / 点子池写备注）。
- **农历**：先试了 Intl 中国历法，单测抓到它 2027、2030 春节各差一天 ⇒ 改查表法（solarlunar 的 1900–2100 表），装 lunar-javascript 当开发依赖逐日对照，又抓到原表 1933、2097 两年有误并改正，现在 1901–2099 全部日期一致。
- **顺带修的 bug**：① 编辑卡首帧 `visibility:hidden` 时 autoFocus 落空 ⇒「新例行」「编辑事项」打开后直接打字没反应（事项/例行/习惯编辑卡统一在定位后再给焦点）。② `hydrate()` 在 StrictMode 下跑两次，第二次用还没落盘的旧数据盖掉内存 ⇒ 改成只载入一次。③ people.css 与 desk.css 注入顺序不固定导致人际页两栏叠成上下 ⇒ 覆盖规则一律加一级特异性，自查脚本先进工作台再点进人际页复现这个顺序。

**数据**：新表 `habits` / `habit_logs` / `people` / `interactions`（Dexie v5；同步、备份 zod、设置页计数都已登记）。**云端需先执行 `supabase/migrations/0006_habits_people.sql`**，没执行时只有这四张表不同步、状态点报「云端缺少表」，其余照常。

**验收**：`tsc -b` + `oxlint` 干净；vitest **362 全绿**（新增：习惯 13、农历 8〔含 1901–2099 逐日对照〕、人际 11）。`check-habits.mjs`（深浅 × 1440/1920 + 交互 + 模拟桌面桥到点通知）、`check-people.mjs`（头部药丸、倒推 6 件且只生成一次、删掉不再生成、人物卡记一笔、/people 深浅 × 1440/1280 两栏并排无溢出、农历日子、改名带跟进 + 一步撤销、@人 一键建档）全过；回归 `check-desk-v3`（顺序断言随习惯条更新）、`check-desk-hero` 全过。`electron:build` 后 `desktop-smoke`（新增人际懒加载分包 / 刷新回退 / 两栏 / 习惯条）全过。截图 `docs/screenshots/desk/habits-*.png`、`docs/screenshots/people/*.png` 逐张过目。

**负责人要做的**：Supabase SQL Editor 整段执行 `0006_habits_people.sql`；右键托盘「退出」后重开桌面版。

## 2026-10-19 人际收进弹窗 + 习惯挪到周历最下方

负责人二轮：① 人际不放工作台主体（太显眼）⇒ 放到「收尾今天」左边一个小按钮，点开弹窗看。② 习惯默认显示到周历最下方。

- **人际**：工具条「收尾今天」左边「人际」小按钮，角标 = 需要关注的人数（琥珀淡底，不用强调色实底）；点开弹窗（原 /people 页整体搬进去，lazy 分包 15.7KB）。去掉头部两颗人际药丸、顶栏「人际」和 `/people` 路由（旧链接回首页）。人物卡「打开档案 →」改为开弹窗并选中 TA。弹窗里打字不触发工作台快捷键，Esc（输入框里也认）/ 点外面 / × 关。
- **习惯**：从今天卡顶挪到周历最下方一条通栏「今天的习惯」（周 / 月视图都在）；今天卡恢复「要事 → 工作 → 生活 → 年度计划」。
- 顺手修：上一轮删旧样式时误删了「喜欢 / 避开 / 背景」的标签排版（标签掉到输入框下面、输入框被挤窄），已恢复并加了版式断言。

**验收**：`tsc -b` + `oxlint` 干净；vitest 362 全绿。`check-people`（新增：头部无人际药丸、按钮在收尾今天左边同一行、角标 2 且是安静样式、顶栏无人际页、人物卡打开档案进弹窗、Esc 关、弹窗里打字不触发快捷键、输入框里 Esc 也关、弹窗在屏内两栏并排、字段标签在左）、`check-habits`（习惯条在周历下方贴窗口底通栏、日卡里没有、5 个一行放下）、`check-desk-v3`（今天卡顺序还原）、`check-desk-hero` 全过；`electron:build` 后 `desktop-smoke`（人际弹窗懒加载 / 两栏 / 习惯条）全过。截图逐张过目。

**负责人要做的**：同上一条（执行 0006 SQL、重开桌面版）。

## 2026-10-21 界面材质美化（克制的 Linear 式透明）

负责人：要「人眼可视很爽、耐看」的透明化美化，先出方案确认。诊断：结构与配色在线，但全站只有「不透明底 + 1px 灰边」一种质感，没有层；深色下甘特剩余段 40% 叠深底发泥；浮层遮罩不模糊。负责人选了**克制·Linear 式**，主攻电脑端工作台，手机端先不做，其他页简单改。

- **材质令牌**（tokens.css「材质」）：环境光 `--ambient`（顶部主色 + 青两团淡光，body 上 fixed）、`--glass-chrome` / `--glass-float`（72% / 80% + blur 20/24px）、`--scrim`（遮罩 + 6px 模糊）、`--today-glow`；`--shadow-sm/md/lg` 改成「顶部 1px 内高光 + 多层柔阴影」。系统「减少透明度」时整体退回实色、去模糊。类：`.glass-chrome` / `.glass-float` / `.scrim` / `.float-in`（140ms 弹出）。
- **顶栏**：玻璃 + 底部「光边」渐变线 + 品牌小光点。
- **工作台**：日卡光影分层；今天卡极淡主色底 + 主色细环 + 向下光晕、3px 发光进度；主按钮 / 新建加号微渐变 + 主色投影；新建浮钮、快速添加、挪到、抽屉、选择条、菜单、收尾弹窗全部毛玻璃；习惯条玻璃；弹窗遮罩模糊。
- **浮层**：命令面板、快捷键表、补卡、番茄钟各弹窗、甘特右键菜单 / 筛选 / 图标选择 / 打卡 popover / 任务抽屉 / 批量条 / tooltip、toast 统一玻璃 + 弹出动效。
- **甘特**：已完成段胶囊光泽（上亮下实 + 顶部高光）；剩余段改「14% 淡底 + 目标色细内边」，深色不再发泥；今日线柔光、「今」标签与今天日期圆点加光晕。**表头故意不做玻璃**：它与时间轴同宽（周视图上万像素），大面积 backdrop-filter 会拖垮 60fps 滚动。
- **打卡 / 复盘**：卡片左侧目标色晕开 + 光影；「完成」闲置即带成功色，三键不再一样重；今天格光晕；年度进度条渐变发光；复盘卡片抬升、完成率条同款胶囊光泽。

**验收**：`tsc -b` + `oxlint` 干净；vitest 362 全绿。`scripts/capture-ui-audit.mjs`（新增：全站 6 页 × 深浅 + 甘特四档缩放 × 深浅 8 张 + 命令面板）前后对照逐张过目，截图 `docs/screenshots/ui-polish/`；`electron:build` 后 `desktop-smoke` 全过。

**负责人要做的**：右键托盘「退出」后重开桌面版。

## 2026-10-27 工作台透明（系统真亚克力）

负责人：上一轮「渐变式」美化不对，要的是**真的透明**；先只做工作台，开工前先确认效果。流程：在真实工作台上注入三套方案出效果图（A 磨砂玻璃卡 / B 亚克力窗 / C 云母，`screenshots/glass/design/compare.png`，本机不提交）→ 负责人选 B → 在负责人电脑上跑 Electron 实机原型截真实合成画面（`screenshots/glass/design/real-*.png`），暴露两个问题后再定稿：① 深色主题下亚克力被系统浅色模式染成灰脏 ② 失焦时 Windows 把亚克力换成实色。负责人确认：系统真亚克力 + 失焦用桌面壁纸接住 + 设置里加通透程度滑块。

- **主进程**（`electron/main.cts`「工作台透明」）：主窗常驻 `backgroundMaterial: 'acrylic'`（Win11 22H2+，窗底全透明）；`nativeTheme.themeSource` 跟应用主题（镜像存 shell-prefs，开窗前就定好深浅）；读桌面壁纸 `TranscodedWallpaper` 缩到 1600 宽给页面；焦点 / 移动 / 拉伸时推送窗口在屏幕上的几何。
- **渲染进程**：`components/GlassLayer.tsx` 只在工作台设 `<html data-glass>`（acrylic / image），其余页面一个像素不变；失焦时淡入一层按屏幕位置对齐、同样模糊着色的壁纸接住；网页版 / Win10 没有亚克力时用图垫底模拟。样式 `styles/glass.css`，令牌 tokens.css「工作台透明」（`--gl-*`，`--gl-a` 由滑块写入）。顶栏 + 头部 + 工具条连成一整块玻璃，字永远落在玻璃上；亚克力上再压一层随滑块变化的主题底色，窗后是白色浏览器时深色主题也不发灰。
- **设置 · 外观**：工作台透明开关、通透程度滑块（实 ↔ 透）、垫底图片（跟随桌面壁纸 / 自选图片）。偏好只存本机 localStorage，不进备份、不同步。系统「减少透明度」时自动关闭。

**验收**：`tsc -b` + `oxlint` 干净；vitest 362 全绿。新增 `scripts/check-glass.mjs` 15 项全过：网页版图片模式深浅、甘特图不受影响、开关、滑块写 `--gl-a`；桌面版（Electron 独立 userData）亚克力模式深浅、nativeTheme 跟主题、**失焦壁纸接住**、甘特图仍实色 —— 截图用 desktopCapturer 截系统合成后的真实画面（`screenshots/glass/`，本机不提交——带真实桌面与任务栏；含「窗后是壁纸」与「窗后是别的窗口」两种）。`electron:build` 后 `desktop-smoke` 全过。

**负责人要做的**：右键托盘「退出」后重开桌面版；想调透明程度去 设置 → 外观。

### 2026-10-28 补：收起顶部菜单栏

负责人拍板：主窗 `autoHideMenuBar: true`，File / Edit / View / Window 默认收起，玻璃直通标题栏下沿；按 Alt 临时呼出，菜单快捷键（刷新、缩放、开发者工具）照常生效。`check-glass.mjs` 加一项断言菜单栏默认不可见且为自动隐藏（16 项全过），`electron:build` 后 `desktop-smoke` 全过。

## 2026-10-29 便签（docs/NOTES_SPEC.md）

负责人：要一个备忘录 / 便签功能，生产级，先出方案确认。方案七个问题负责人「全按推荐」：全局入口 + Alt+N 右侧面板、手机端要、清单要 / 图片附件不做、桌面贴纸与全局速记要、关联目标人物放 v2、加「仅本机」开关。

**边界**：便签 = 要记住的东西，没有日期 / 完成 / 统计；要去做的事点「转待办」进工作台「待处理」。

- **W1 数据层**：`Note`（domain.ts）、Dexie v6 `notes`、云端 `supabase/migrations/0007_notes.sql`、备份 schema（老备份补空数组）、设置页计数。派生 `lib/derive/notes.ts`（标题 / 标签 / 清单 / 搜索 / 分区 / 回收站过期）。同步：**冲突副本**（远端赢了而本机正文有没推的修改 ⇒ 本机版另存一条，`db/sync/merge.ts noteConflictCopies`）、**仅本机**推送只推不含正文的墓碑（`redactForPush`）。撤销：`execute(label, changes, { mergeKey })` 一次编辑会话合成一条，新建后清空收起与新建抵消。
- **W2/W3 面板**：顶栏「便签」按钮（手机只显示图标）、Alt+N、命令面板「新建便签」与按正文搜便签、速查表。面板 lazy 分包：搜索兼新建（回车记下 / Ctrl+回车展开写）、标签条、置顶 / 其他、卡片预览（清单可勾、标签可点、网址可开）、原位编辑（防抖 500ms、清单回车续行、编辑中远端改了 ⇒ 冲突副本）、颜色 6+1、置顶、转待办（整条 / 某一行）、仅本机、归档、回收站（30 天自动清）。
- **W4 桌面版**：便签「贴到桌面」= 无边框置顶小窗，直接改字、换色、回面板、取下；重开应用自动贴回（位置存 userData/sticky-notes.json）。全局热键 Ctrl+Alt+N 弹速记框（失焦收起、字留着）；被占用时设置页说明。小窗不碰库：经 BroadcastChannel 让主窗执行（`notes/channel.ts` 说明原因）。顺手把番茄钟小窗的主题跟随抽成 `lib/useFollowTheme.ts` 共用。

**验收**：`tsc -b` + `tsc -p electron` + `oxlint` 干净；vitest 393 全绿（新增 notes 派生 15、同步冲突 / 脱敏 6、noteActions 10）。`check-notes.mjs` 41 项全过（连跑三次）；`electron:build` 后 `check-notes-desktop.mjs` 20 项全过（含重开贴回、SendKeys 真按热键）、`desktop-smoke` 全过；`check-people` 回归全过（顶栏多了按钮，截图已更新）。截图 `docs/screenshots/notes/` 逐张过目（深浅、编辑态、回收站、甘特页、手机）。自查中修掉一个真问题：清单续行的光标原先下一帧才设，打字快时字落到错的位置。

**负责人要做的**：① Supabase SQL Editor 执行 `supabase/migrations/0007_notes.sql`（不执行只有便签不同步，状态点会提示）② 右键托盘「退出」后重开桌面版。

## 2026-11-05 会议提醒（DESK_SPEC §3.2b）

负责人：加了会议事项，能设置什么时间通知我。

- **数据**：`WorkItem.kind` 加 `'meeting'`，新字段 `time`（开始 HH:mm）、`remind`（提前分钟数组，0=准时、1440=前一天）；全可选，老数据与云端表零改动，备份 zod 已加。`deskPlan` 改类型时清掉不属于该类型的字段。
- **派生**：`lib/derive/meetings.ts`（`meetingRemindersDue / untilText / remindLabel / pruneSent`），单测 7 条；`parseQuickAdd` 认会议（会议词 + 时间，上午/下午/晚上，1–6 点按下午），原「明天 3点 开会 → 待办」用例按新口径改写，新增 2 条。
- **界面**：编辑卡类型多「会议」→ 几点开 + 提醒多选；行首开始时间、行尾铃铛；一句话预览显示会议与提醒档；新建按钮悬停提示补写法。
- **提醒**：`desk/meetingNudge.ts` 每 20 秒 + 睡眠醒来 + 切回标签页判一次；桌面版系统通知（有声）、网页版浏览器通知；App 级横幅 `MeetingAlerts` 点「知道了」才收起（toast 2.6 秒太容易错过）。

**验收**：`tsc -b` 干净，vitest 26 文件 / 402 全绿。浏览器（vite dev）实测：一句话建会议 → 19:45 真轮询到点发出（已发记录写入）→ 改「准时」后 19:48 真轮询挂出横幅，深浅两套主题看过，「知道了」收起。`electron:build` 后 `scripts/check-meeting-desktop.mjs`（独立 profile、app:// 生产构建）8 项全过：预览认出会议、行首时间、铃铛、横幅、主进程系统通知、收起、同一条不重发。截图 `screenshots/meeting/`。

**负责人要做的**：右键托盘「退出 YearFlow」后从快捷方式重开桌面版。


## 2026-12-08 工作台周视图 v4 视觉（DESK_SPEC 第十三节）

负责人：工作台首页不好看，主要是周视图，要「眼前一亮」。先出诊断 + 六阶段路线图（V0–V5）获批。

### V0 效果图 ✔
在真实工作台上注入 A 克制升级 / B 结构重排 / C 大胆舞台三套样式，深浅主题各截一套（`screenshots/desk-v4/design/compare-*.png`，本机不提交）。**负责人选 C**：编码统一（形状 = 类型、颜色只表示紧急度、完成用中性灰）+ 焦点+上下文列宽 + 过去的日子退成摘要 + 日胶囊负载条 + 今日舞台（大日期、时间线 +「现在」、要事编号）。细则写入 DESK_SPEC 第十三节。

### V1 设计令牌收口 ✔（纯重构，像素不变）
- `desk.css` px 字面量 529 → 规则里只剩 `1px` 发丝线与 `999px` 胶囊；其余进 tokens.css（`--space-0-5/1-5/2-5`、`--font-9/10`、`--dur-instant/fast/check/pop/slide/progress`、`--white/--black/--highlight-inset`）或 `.dk` 上按组件分组的 179 个语义变量（宽高相等合成 `-size`，阴影 / transform 合成整值）。字面量时长全部换成变量。
- 新增像素回归 `scripts/check-desk-pixels.mjs`：固定时钟 + 固定示例数据（含会议、习惯、补班标记、不做了），11 个场景（周历、月历、展开周末、待处理、新建卡、行菜单、多选条、人物卡、日菜单、收尾面板、悬停）× 深浅 + 1440/1280 周历，共 26 张，与基线逐像素比；浮层偶有一帧时序抖动，差异场景自动重截一次再判。
- **验收**：`check-desk-pixels compare` **26/26 逐像素一致**（独立复跑两次）；`tsc -b`、oxlint 干净；vitest 26 文件 / 403 全绿。机械替换由 Sonnet 子 agent 完成，我复核命名并让它润色一轮（219 → 187 个 `--dk-*`，去掉 `-2/-3` 后缀与误导名）。
- **注**：`check-desk-v3.mjs` 里「过去的日子做完的全显示（周一 5 件 + 例行）」在 4 个尺寸下失败，是后来加了「过去的日卡回看年度计划」后断言没跟上（V2 改过去日卡时一并重写）。

### V2 周视图骨架 ✔
- **焦点+上下文列宽**（`constants.COL_FR`）：今天 2.35fr、过去 0.72fr、未来 1fr，周末规则照旧。
- **日胶囊**：卡头 2px 进度线 → 分段负载条（一件一格：做完 → 紧急 → 尽快 → 没做 → 空余，今天和以后至少 10 格、超过 24 件按比例压缩），下一行「做完 N / 共 M 件」+「还有余量 / 剩 N / 排满了（≥8 件没做，琥珀）」；过去的日子写「做完 N」+「N 件挂到今天」（取代卡身那行「↻ N 件没做完，挂到了今天」）。派生 `lib/derive/desk.ts` `dayLoad`（口径同 `dayCount`，显示用紧急度），单测 5 条。整条有 `role="img"` + 中文 aria-label。日期数字 20 → 24px。
- **过去的日子退成摘要**：无卡底（列间一道细线）、日头不吸顶且透明（接住页面环境光）、行 12px 单行省略、行尾与重要星全收、勾 11px 中性灰（年度计划保留目标色）、生活区不铺底。悬停行看全文。
- **周末窄条**：圆圈数字 → 没做的竖排小点（颜色同负载条，最多 5 颗 + 「+N」），做完是灰点。
- 空的日子去掉「空 / —」占位（卡头已写「空着 / 没有记录」）。
- **透明模式**（glass.css）：过去的日子只留 60% 玻璃、日期与余量行提一档字色（第一版 30% 在彩色壁纸上读不清，看图抓到）。
- **验收**：tsc / oxlint 干净；vitest 26 文件 / 408 全绿；`check-desk-v3` 全过（顺手修正三条过时断言：列宽口径、只数分区里做完的行、「左色条」正则误把顶部 1px 受光当左色条——这条在改动前就挂）；`capture-desk`、`check-desk-hero`、`check-desk-plan`、`check-habits`、`check-people`、`check-notes` 全过；`check-glass` 网页段全过。`electron:build` 后 `check-desk-v3-desktop` 全过，桌面打包版截图看过。截图 `docs/screenshots/desk/v4-v2-*.png`（深浅 × 1920/1440/1280、展开周末、透明模式）。
- **已知与本次无关**：`capture-desk-study` 等学习卡出现超时、`check-glass` 桌面浅色一条（窗口失焦致壁纸层淡入）——在改动前的代码上同样复现，依赖真实日期/窗口焦点。

### V3 今日舞台 + 编码统一 ✔
- **今日舞台**：44px 大号日期 +「今天 · 周四 · 第 N 周」；右上大号「3 / 16 今天做完」（负载条下那行今天只说余量）；卡顶一层主色径向环境光；要事 1/2/3 大号编号（CSS 计数器）、标题 15px。
- **今日时间线**（`desk/TodayTimeline.tsx` + 纯函数 `lib/derive/deskTimeline.ts`，单测 6 条）：默认轴 08:30–20:30，事项落在外面按半小时外扩；会议圆点、定时例行方块，做完灰实心，下一件实心主色；已过去那段主色填、红色「现在」胶囊（30 秒走一格）；标签上下交错、靠右端往左展开、宽度让到同侧下一个（相向各一半），超长省略；只认排在今天的会议；今天没有定时事项就不出现。点轴上的点 = 选中下面那一行并滚到看得见（减弱动效时不平滑滚）。
- **编码统一（全局：周历 / 月历 / 抽屉 / 人物卡）**：完成 = 中性灰实心勾；紧急只画红描边不填底；形状 = 类型（圆事项 · 方例行 · 菱形年度计划）；**绿色只留给「今天清空了」**——今天全部处理完，负载条整条变绿。
- **行尾分级**：@人去胶囊底；「拖了 N 天 / 挪过 N 次」→ 1–3 颗渐淡琥珀点（悬停与读屏给原话）；截止只有「今天 / 已过」用红，其余灰；「补做 · 周三漏了」改灰字带一颗琥珀点。
- **验收**：tsc / oxlint 干净；vitest 27 文件 / 414 全绿；`check-desk-v3` 全过（新增 2×4 条时间线断言 + 点击选中 1 条；拖动起点改从标题起拖——要事行左边多了编号，固定 40px 会按到勾上）；`capture-desk`、`check-desk-hero`、`check-desk-plan`、`check-habits`、`check-people`、`check-notes`、`check-glass` 网页段全过。`electron:build` 后 `check-desk-v3-desktop` 全过、桌面版截图看过。截图 `docs/screenshots/desk/v4-v3-*.png`。

### V4 头部周脉 + 习惯条 + 月历 ✔
负责人两条拍板（开工时先问）：① 原计划「与七列对齐的周节奏带」会和各列负载条重复 ⇒ 改成**节奏对比** ② 头部日历小牌与「星期 · 第几周」收掉（今天那列已有大号日期与周次），位置留给今日脉搏。
- **本周节奏**（统计卡第一块，取代本周环 + 被挤坏的每天小柱）：「完成」与「时间」两条细条 + 标题旁「超前 N% / 正合适 / 落后 N% / 本周还没排事」。时间只数工作日（遵守休/班标记，本周全休按自然日），今天按 9:00–18:00 线性；超前 ≥5、落后 ≥10 个百分点。派生 `weekPace`（`lib/derive/desk.ts`），单测 4 条。
- **头部左侧**只剩今日脉搏；没有要人动手的事时一句淡淡的「按计划推进就好」。头部仍一行、≤100px（`check-desk-hero` 全过）。
- **习惯条**：胶囊底一律安静（不再琥珀 / 红 / 绿底），状态只写在图标、短标记颜色与新增的**最近 7 天小点**上（做到 = 主色点，没做 = 灰空心，破了 = 红点）；做了的图标改主色勾（绿色只留给「今天清空」）。`check-habits` 的「底色互不相同」断言按新设计改为「底一致、短标记颜色分得出 + 每个胶囊 7 颗点」。
- **月历**：每格一条迷你负载条（同周历配色，不画空余格）；过去的格退成背景；「✓ N」改「做完 N」。
- **验收**：tsc / oxlint 干净；vitest 27 文件 / 418 全绿；`check-desk-hero`、`check-habits`、`check-desk-v3`、`capture-desk`、`check-desk-plan`、`check-people`、`check-notes`、`check-glass` 网页段全过；`electron:build` 后 `check-desk-v3-desktop` 全过。截图 `docs/screenshots/desk/v4-v4-*.png`。

### V5 打磨验收 ✔（v4 视觉收官）
- **性能**（新增 `scripts/perf-desk.mjs`：1 万条事项 + 30 条例行 + 2 000 条例行记录 + 6 个习惯；`--prod` 走产品自己的备份导入落进生产版 IndexedDB）。**生产构建**：冷启动（打开 /desk 到今天那列画出、含 hydrate）中位 **562ms**（< 1s）· 首屏 **87ms**（< 300ms）· 翻周 **51ms**、周 ↔ 月 **51ms**（< 100ms）。dev 下读数受热更新状态影响很大（同一份代码交换先后能差 50ms），门槛以 `--prod` 为准；同条件对照改版前（001bb80）v4 不慢反快（过去的日子摘要态渲染更少）。
- **对比度**（新增 `scripts/check-desk-contrast.mjs`：WCAG 2.1 AA，正文 4.5:1、大字与纯符号 3:1，逐层叠祖先背景算实色）：首轮 118 处不达标，根因是全站三级灰（浅 3.3 / 深 3.8:1）、琥珀小字（2.6:1）、深色主色实底白字（3.2:1）。**只在工作台范围内修**（全站令牌不动，免得牵动甘特图）：tokens.css 新增 `--desk-text-tertiary / -warning-text / -danger-text / -accent-text / -success-text / -accent-solid`（深浅各一套，注释写了对比度），`.dk` 上把 `--text-tertiary` 换成达标那档，desk.css 里当字色用的主色 / 琥珀 / 红 / 绿一律换成文字版，主色实底换 `--desk-accent-solid`；计数从禁用灰改三级灰；学习卡次要操作常态不再压到 0.55 透明；@人 头像首字标成装饰（名字就在旁边）。现在周历、月历、待处理、新建卡、收尾面板、人物卡 × 深浅 **12 个场景全部达标**。
- **动效**：负载条格跟着打勾一起变色（140ms）、时间线「现在」与已过去那段平滑走（300ms），都是功能性的；系统「减弱动效」下一律直接切换（`check-desk-v3` 新增 3 条：减弱动效时 6 类元素过渡为 0、正常时有过渡、勾掉一件 ⇒ 负载条与「今天做完」同步 +1）。
- **透明（系统真亚克力实机）**：`check-glass` 全过（含桌面深浅进入亚克力、跟主题、失焦壁纸接住、甘特仍实色），实机合成截图看过。
- **桌面版**：快捷方式直接跑仓库里的 `dist/`（`make-shortcut.ps1`），`electron:build` 即发布，不需要打安装包；构建后 `check-desk-v3-desktop` 全过。
- **全量回归**：tsc / oxlint 干净；vitest 27 文件 / 418 全绿；`check-desk-v3`、`check-desk-hero`、`check-habits`、`capture-desk`、`check-desk-plan`、`check-people`、`check-notes`、`check-desk-contrast`、`perf-desk --prod`、`check-glass` 全过。`check-desk-pixels.mjs` 的示例数据抽成 `scripts/lib/desk-seed.mjs` 与对比度审计共用。终版截图 `docs/screenshots/desk/v4-final-*.png`（深浅 × 1920/1440/1280、月历、待处理、人物卡、收尾、透明）。
- **留给负责人决定**：全站其他页面（甘特图、打卡、复盘）的三级灰同样不到 4.5:1，要不要统一提一档另议。

### v4.1 今天再大一点（2026-12-09，负责人看实机后反馈）
负责人：「当天这个视图要更多空间、看着顺眼；时间线保留；今天几号、第几周都不用写；其他地方尽量缩小，给今日主视图」。
- **今天卡头压成一行**：去掉 44px 大号日期与「今天 · 周三 · 第 N 周」，只留一个小小的「今天」+ 负载条 + 余量（排满了 / 剩 N 件 / 清空了）+ 「3/16」做完数，下面紧跟时间线。卡头高度约 190px → 约 95px。
- **列宽再向今天倾斜**（`COL_FR`）：今天 2.35 → 3fr、过去 0.72 → 0.6fr、未来工作日 1 → 0.9fr；1920 宽下今天那列约 920px（原来约 640px）。
- **头部 / 工具条压矮**：头部上下内边距 14/12 → 8/8、统计卡内边距 7 → 5、工具条底 10 → 8。
- **验收**：tsc / oxlint 干净；vitest 418 全绿；`check-desk-v3`、`check-desk-hero`、`check-habits`、`capture-desk`、`check-desk-plan`、`check-people`、`check-desk-contrast` 全过；`electron:build` 后 `check-desk-v3-desktop` 全过。终版截图 `docs/screenshots/desk/v4-final-week-*.png` 已更新。
