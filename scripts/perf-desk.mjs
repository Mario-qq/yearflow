/**
 * 工作台性能压测（DESK_SPEC 第八节 W3 门槛 + v4 视觉 V5 验收）：
 * 10 000 条事项（今天前后约 200 天，含会议 / 跟进 / 顺延）+ 30 条例行 + 2 000 条例行记录 + 6 个习惯。
 * 量的是**渲染路径**（派生 + React 渲染 + 下一帧），不含首次下载模块：
 *   ① 从设置页点顶栏「工作台」到今天那列画出来（门槛 300ms）
 *   ② 周历 ← / → 翻周（门槛 100ms）
 *   ③ 周 ↔ 月切换（门槛 100ms）
 * 每项 5 次取中位数。两种跑法：
 *   node scripts/perf-desk.mjs            # vite dev（React 开发版，读数偏慢且受热更新状态影响，实测同一份代码能差 50ms）
 *   node scripts/perf-desk.mjs --prod     # **生产构建**（门槛以这个为准）：先在 dev 里造数据、用产品自己的备份格式导出，
 *                                          # 再经设置页「导入」落进生产版的 IndexedDB；另外量一次冷启动首屏（reload → 今天那列画出）
 * 前置：dev 在 5173（preview_start yearflow-dev）；--prod 另需 `npx vite build && npx vite preview --port 4173`。
 */
import { chromium } from 'playwright';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PROD = process.argv.includes('--prod');
const DEV_BASE = 'http://localhost:5173';
const BASE = PROD ? (process.env.YF_URL ?? 'http://localhost:4173') : DEV_BASE;
const N_ITEMS = 10_000;
const RUNS = 5;
const LIMIT = { mount: 300, week: 100, month: 100 };

const browser = await chromium.launch({ channel: 'chrome' });
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

await page.goto(`${DEV_BASE}/settings`);
await page.waitForFunction(() => window.__store?.getState().hydrated);
const counts = await page.evaluate(async (N) => {
  const s = window.__store.getState();
  const pad = (n) => String(n).padStart(2, '0');
  const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = new Date();
  const day = (off) => {
    const d = new Date(today);
    d.setDate(d.getDate() + off);
    return fmt(d);
  };
  let seed = 20261209;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const stamp = new Date().toISOString();
  const people = ['张经理', '李工', '王总', '赵会计', '陈采购'];
  const items = [];
  for (let k = 0; k < N; k++) {
    const off = Math.floor(rnd() * 400) - 200;
    const r = rnd();
    const past = off < 0;
    const kind = r < 0.1 ? 'meeting' : r < 0.25 ? 'followup' : 'todo';
    items.push({
      id: `p${k}`,
      kind,
      title: `压测事项 ${k} · ${kind === 'meeting' ? '评审会' : '处理 MRP 跑批与报表'}`,
      urgency: rnd() < 0.15 ? 'urgent' : rnd() < 0.3 ? 'soon' : 'normal',
      scope: rnd() < 0.2 ? 'life' : 'work',
      date: rnd() < 0.03 ? undefined : day(off),
      ...(kind === 'meeting' ? { time: `${pad(9 + Math.floor(rnd() * 9))}:${rnd() < 0.5 ? '00' : '30'}`, remind: [10] } : {}),
      ...(kind === 'followup' ? { person: people[k % people.length], mode: rnd() < 0.5 ? 'inform' : 'dispatch' } : {}),
      ...(rnd() < 0.1 ? { dueDate: day(off + Math.floor(rnd() * 5)) } : {}),
      ...(rnd() < 0.08 ? { deferCount: 1 + Math.floor(rnd() * 4) } : {}),
      status: past ? (rnd() < 0.9 ? 'done' : 'open') : rnd() < 0.05 ? 'dropped' : 'open',
      ...(past ? { doneAt: stamp } : {}),
      order: k,
      createdAt: stamp,
      updatedAt: stamp,
    });
  }
  const routines = Array.from({ length: 30 }, (_, k) => ({
    id: `pr${k}`,
    title: `压测例行 ${k}`,
    scope: k % 3 ? 'work' : 'life',
    rule: k % 4 === 0 ? { type: 'daily' } : k % 4 === 1 ? { type: 'workday' } : k % 4 === 2 ? { type: 'weekly', daysOfWeek: [1 + (k % 5)] } : { type: 'monthlyDay', monthDay: 1 + (k % 28) },
    ...(k % 2 ? { time: `${pad(8 + (k % 12))}:00` } : {}),
    startDate: day(-300),
    order: k,
    createdAt: stamp,
    updatedAt: stamp,
  }));
  const routineLogs = [];
  for (let k = 0; routineLogs.length < 2000; k++) {
    const rid = `pr${k % 30}`;
    const date = day(-1 - Math.floor(k / 30));
    routineLogs.push({ id: `${rid}:${date}`, routineId: rid, date, status: 'done', doneAt: stamp, createdAt: stamp, updatedAt: stamp });
  }
  const habits = Array.from({ length: 6 }, (_, k) => ({ id: `ph${k}`, title: `压测习惯 ${k}`, kind: k % 3 ? 'do' : 'avoid', startDate: day(-200), order: k, createdAt: stamp, updatedAt: stamp }));
  const { buildSeedBundle } = await import('/src/seed/seedData.ts');
  await s.replaceAllData({ ...buildSeedBundle(fmt(today)), workItems: items, routines, routineLogs, dayMarks: [], habits, habitLogs: [] });
  const st = window.__store.getState();
  const { buildBackupJSON } = await import('/src/lib/backup.ts');
  return { items: Object.keys(st.workItems).length, routines: Object.keys(st.routines).length, logs: Object.keys(st.routineLogs).length, json: buildBackupJSON(st.exportBundle(), st.settings) };
}, N_ITEMS);
await page.waitForTimeout(1500); // 让 500ms 防抖落库跑完，别和测量抢主线程
console.log(`数据：事项 ${counts.items} · 例行 ${counts.routines} · 例行记录 ${counts.logs}${PROD ? ' → 导入生产版' : ''}`);

let cold = [];
if (PROD) {
  // 用产品自己的「导入 JSON 备份」落进生产版 IndexedDB（生产版没有 __store）
  const fixture = join(mkdtempSync(join(tmpdir(), 'yearflow-desk-perf-')), 'desk-stress.json');
  writeFileSync(fixture, counts.json);
  await page.goto(`${BASE}/settings`, { waitUntil: 'networkidle' });
  page.once('dialog', (d) => void d.accept());
  await page.locator('input[type=file][accept*=json]').setInputFiles(fixture);
  await page.waitForTimeout(4000);
  // 冷启动：reload 之后重新 hydrate + 派生 + 渲染，计时基准是导航开始（performance.timeOrigin）
  for (let k = 0; k < RUNS; k++) {
    await page.goto(`${BASE}/desk`, { waitUntil: 'commit' });
    cold.push(
      await page.evaluate(async () => {
        for (;;) {
          if (document.querySelector('.dk-day.today .dk-row')) break;
          await new Promise((r) => requestAnimationFrame(r));
        }
        await new Promise((r) => requestAnimationFrame(r));
        return performance.now();
      }),
    );
  }
}

/** 在页面里：做一个动作，等到 done() 成立，再等下一帧画完，返回毫秒 */
const timeIt = (action, until) =>
  page.evaluate(
    ([a, u]) =>
      new Promise((resolve) => {
        const act = new Function(a);
        const ok = new Function(u);
        const t0 = performance.now();
        const finish = () => requestAnimationFrame(() => setTimeout(() => resolve(performance.now() - t0), 0));
        const obs = new MutationObserver(() => {
          if (ok()) {
            obs.disconnect();
            finish();
          }
        });
        obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true });
        act();
      }),
    [action, until],
  );
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

const mount = [];
for (let k = 0; k < RUNS; k++) {
  await page.goto(`${BASE}/settings`);
  await page.waitForSelector('a');
  await page.waitForTimeout(PROD ? 800 : 300);
  mount.push(await timeIt(`[...document.querySelectorAll('a')].find((x) => x.textContent.trim() === '工作台').click()`, `return !!document.querySelector('.dk-day.today .dk-row')`));
}
await page.waitForTimeout(300);

const week = [];
for (let k = 0; k < RUNS * 2; k++) {
  const key = k % 2 ? 'ArrowLeft' : 'ArrowRight';
  const before = await page.evaluate(() => document.querySelector('.dk-board > .dk-day')?.getAttribute('data-day'));
  week.push(
    await timeIt(
      `document.dispatchEvent(new KeyboardEvent('keydown', { key: '${key}', bubbles: true }))`,
      `return document.querySelector('.dk-board > .dk-day')?.getAttribute('data-day') !== ${JSON.stringify(before)}`,
    ),
  );
}
const month = [];
for (let k = 0; k < RUNS * 2; k++) {
  const toMonth = k % 2 === 0;
  month.push(
    await timeIt(
      `document.dispatchEvent(new KeyboardEvent('keydown', { key: '${toMonth ? 'm' : 'w'}', bubbles: true }))`,
      toMonth ? `return !!document.querySelector('.dk-mc')` : `return !!document.querySelector('.dk-board > .dk-day.today')`,
    ),
  );
}

const rows = [
  ...(PROD ? [['冷启动（打开 /desk 到今天那列画出，含 hydrate）', cold, 1000]] : []),
  ['首屏（点「工作台」到今天那列画出）', mount, LIMIT.mount],
  ['翻周 ← / →', week, LIMIT.week],
  ['周 ↔ 月', month, LIMIT.month],
];
let fail = 0;
console.log(PROD ? '── 生产构建' : '── vite dev（读数偏慢，门槛以 --prod 为准）');
for (const [name, xs, lim] of rows) {
  const m = median(xs);
  const ok = m < lim;
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}：中位 ${m.toFixed(0)}ms（门槛 ${lim}ms）· 各次 ${xs.map((x) => x.toFixed(0)).join(' / ')}`);
}
if (errors.length) console.log('页面错误', errors.slice(0, 3));
await browser.close();
process.exit(fail || errors.length ? 1 : 0);
