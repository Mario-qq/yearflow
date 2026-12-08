/**
 * 工作台像素回归（v4 视觉 V1 起每阶段用）：固定时钟 + 固定示例数据，截 N 个场景 × 深浅主题，
 * 与基线逐像素比对（在 Chrome 里用 canvas 比，不引新依赖）。
 * 前置：vite dev（preview_start yearflow-dev）。
 *   node scripts/check-desk-pixels.mjs baseline [端口]   # 截基线到 screenshots/desk-v4/baseline（本机不提交）
 *   node scripts/check-desk-pixels.mjs compare  [端口]   # 截当前到 screenshots/desk-v4/current，逐张比对，差异图写 diff/
 * 纯重构（V1 令牌收口）要求 0 像素差；后续阶段用它看「哪里变了」。
 */
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';

const MODE = process.argv[2] ?? 'compare';
const PORT = process.argv[3] ?? '5173';
const BASE = `http://localhost:${PORT}`;
const ROOT = 'screenshots/desk-v4';
const OUT = `${ROOT}/${MODE === 'baseline' ? 'baseline' : 'current'}`;
mkdirSync(OUT, { recursive: true });
mkdirSync(`${ROOT}/diff`, { recursive: true });

const THU = '2026-10-22';
const at = (hm) => new Date(`${THU}T${hm}:00`);

async function seed(page, theme) {
  await page.goto(`${BASE}/settings`);
  await page.waitForFunction(() => window.__store?.getState().hydrated);
  await page.evaluate(async (theme) => {
    const s = window.__store.getState();
    s.updateSettings({ theme, desk: { ...s.settings.desk, studyGoalIds: [] } });
    const today = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const t0 = fmt(today);
    const dow = (today.getDay() + 6) % 7;
    const D = (n) => {
      const d = new Date(today);
      d.setDate(d.getDate() - dow + n);
      return fmt(d);
    };
    const stamp = new Date().toISOString();
    let seq = 0;
    const it = (o) => ({ id: `w${seq++}`, kind: 'todo', urgency: 'normal', scope: 'work', status: 'open', order: seq, createdAt: `${o.date ?? t0}T08:00:00.000Z`, updatedAt: stamp, ...o });
    const done = { status: 'done', doneAt: stamp };
    const items = [
      it({ title: '整理 MRP 跑批慢的 sqexplain 结论', date: D(0), ...done }),
      it({ title: '回复采购 apmt540 报错原因', date: D(0), ...done }),
      it({ title: '核对 9 月月结差异', date: D(0), ...done }),
      it({ title: '给 PM 发 ARM 范围确认邮件', date: D(0), ...done }),
      it({ title: '整理 TIPTOP 常见报错', date: D(0), ...done }),
      it({ title: '更新 ARM 退货配置检查表', date: D(0), urgency: 'soon', deferCount: 3 }),
      it({ kind: 'followup', title: 'MRP 跑批优化进度：已降到 40 分钟', person: '张经理', mode: 'inform', date: D(1), ...done }),
      it({ title: '确认 cmrp810 索引方案', date: D(1), ...done }),
      it({ title: '写出货异常需求文档初稿', date: D(1), ...done, important: true }),
      it({ title: '取快递', date: D(1), ...done, scope: 'life' }),
      it({ title: 'SAP 迁移会议纪要发群', date: D(2), ...done }),
      it({ title: '测试新报表 cxmr 的输出格式', date: D(2) }),
      it({ title: '修复出货单过帐失败（客户急单）', date: t0, urgency: 'urgent', dueDate: t0, important: true, focusOn: t0 }),
      it({ title: '汇总周会材料', date: t0, urgency: 'soon', dueDate: t0, focusOn: t0 }),
      it({ title: '审 cpmi310 客制改动的代码，重点看单身维护的锁表逻辑和 cl_err 的处理是否一致', date: t0, important: true }),
      it({ kind: 'followup', title: '下周六晚停机窗口', person: '张经理', mode: 'inform', date: t0 }),
      it({ kind: 'followup', title: 'cmrp810 索引脚本', person: '李工', mode: 'dispatch', date: t0, urgency: 'urgent' }),
      it({ title: '回复 IT 部门的权限申请', date: t0, ...done }),
      it({ title: '预约年度体检', date: t0, scope: 'life' }),
      it({ title: '给妈妈打电话', date: t0, scope: 'life', ...done }),
      it({ title: '给车做保养', date: D(5), scope: 'life' }),
      it({ title: '准备 SAP MM 练习数据', date: D(4) }),
      it({ title: 'ARM 跨公司退货联调', date: D(7), urgency: 'soon' }),
      it({ title: '研究 Informix 统计信息自动更新' }),
      it({ kind: 'meeting', title: '项目周会', time: '10:00', remind: [10], date: t0, ...done }),
      it({ kind: 'meeting', title: 'SAP 迁移方案评审', time: '16:00', remind: [10], date: t0, important: true }),
      it({ kind: 'meeting', title: '1:1 · 张经理', time: '17:30', remind: [10], date: t0 }),
      it({ title: '更新 ARM 退货配置检查表 v2', date: D(4), urgency: 'urgent' }),
      it({ kind: 'followup', title: '确认停机窗口回执', person: '王总', mode: 'inform', date: D(4) }),
      it({ title: '整理下周会议议程', date: D(4) }),
      it({ title: '旧方案的兼容测试', date: t0, status: 'dropped' }),
    ];
    const r = (id, title, rule, o = {}) => ({ id, title, scope: 'work', rule, startDate: D(-30), order: seq++, createdAt: stamp, updatedAt: stamp, ...o });
    const routines = [
      r('r1', '检查 MRP 夜间批次结果', { type: 'workday' }, { time: '09:00' }),
      r('r3', '系统巡检', { type: 'weekly', daysOfWeek: [3] }),
      r('r5', '打篮球', { type: 'weekly', daysOfWeek: [6] }, { scope: 'life' }),
      r('r7', '健身 30 分钟', { type: 'daily' }, { scope: 'life', time: '20:00' }),
    ];
    const logs = [0, 1, 2].map((n) => ({ id: `r1:${D(n)}`, routineId: 'r1', date: D(n), status: 'done', doneAt: stamp, doneOn: D(n), createdAt: stamp, updatedAt: stamp }));
    const { buildSeedBundle } = await import('/src/seed/seedData.ts');
    const ago = (n) => {
      const d = new Date(today);
      d.setDate(d.getDate() - n);
      return fmt(d);
    };
    const h = (id, o) => ({ id, kind: 'do', startDate: ago(30), order: Number(id.slice(1)), createdAt: stamp, updatedAt: stamp, ...o });
    const habits = [
      h('h1', { title: '冲牙', icon: '🦷', cue: '刷完牙后', time: '21:30' }),
      h('h2', { title: '不吃热食', icon: '🧊', kind: 'avoid', cue: '吃饭时' }),
      h('h3', { title: '喝够 8 杯水', icon: '💧' }),
      h('h4', { title: '午休闭眼 10 分钟' }),
    ];
    const hl = (hid, date, status) => ({ id: `${hid}:${date}`, habitId: hid, date, status, createdAt: stamp, updatedAt: stamp });
    const habitLogs = [...[2, 3, 4, 5].map((n) => hl('h1', ago(n), 'done')), hl('h2', ago(5), 'slip'), ...[0, 1, 2].map((n) => hl('h3', ago(n), 'done')), hl('h4', ago(3), 'done')];
    const dayMarks = [{ id: D(5), date: D(5), type: 'work', updatedAt: stamp }];
    await s.replaceAllData({ ...buildSeedBundle(t0), workItems: items, routines, routineLogs: logs, dayMarks, habits, habitLogs });
    const st = window.__store.getState();
    const g = Object.values(st.goals).find((x) => !x.archived);
    st.updateSettings({ desk: { ...st.settings.desk, studyGoalIds: [g.id], anchor: { text: '午饭后', time: '12:30' } } });
  }, theme);
  await page.waitForTimeout(800); // 设置 500ms 防抖落库
}

const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
const FREEZE = '*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}';

async function open(theme, w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(at('15:00'));
  page.on('pageerror', (e) => errors.push(e.message));
  await seed(page, theme);
  await page.waitForTimeout(700);
  await page.goto(`${BASE}/desk`);
  await page.waitForSelector('.dk-day.today');
  await page.addStyleTag({ content: FREEZE });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  return { ctx, page };
}

const row = (p, t) => p.locator('.dk-day.today .dk-row', { hasText: t });
/** 场景：在已打开的周历上做的操作。每个场景独立开页，互不影响 */
const SCENES = {
  week: async () => {},
  month: async (p) => {
    await p.keyboard.press('m');
    await p.waitForSelector('.dk-mc');
  },
  weekendOpen: async (p) => {
    await p.locator('.dk-wk').click();
  },
  drawer: async (p) => {
    await p.keyboard.press('i');
    await p.waitForSelector('.dk-drawer');
  },
  quickadd: async (p) => {
    await p.locator('.dk-fab').click();
    await p.keyboard.type('明天 !! 给 @李工 下发 #SAP 索引脚本');
  },
  rowMenu: async (p) => {
    await row(p, '测试新报表').click({ button: 'right', position: { x: 60, y: 10 } });
    await p.waitForSelector('.dk-menu');
  },
  selection: async (p) => {
    await row(p, '测试新报表').click({ position: { x: 60, y: 10 } });
    await row(p, '下周六晚').click({ modifiers: ['Control'], position: { x: 60, y: 10 } });
  },
  person: async (p) => {
    await p.locator('.dk-day.today .dk-who', { hasText: '张经理' }).click();
    await p.waitForSelector('.dk-pop');
  },
  dayMenu: async (p) => {
    const d = p.locator('.dk-day.today');
    await d.hover();
    await d.locator('.dk-dh-menu').click();
    await p.waitForSelector('.dk-menu');
  },
  shutdown: async (p) => {
    await p.getByRole('button', { name: '收尾今天' }).click();
    await p.waitForTimeout(150);
  },
  hover: async (p) => {
    await row(p, 'cmrp810').hover({ position: { x: 60, y: 10 } });
  },
};
const MATRIX = [];
for (const theme of ['dark', 'light']) {
  for (const s of Object.keys(SCENES)) MATRIX.push({ theme, w: 1920, h: 1080, s });
  MATRIX.push({ theme, w: 1440, h: 900, s: 'week' });
  MATRIX.push({ theme, w: 1280, h: 800, s: 'week' });
}

const names = [];
async function capture(m) {
  const { ctx, page } = await open(m.theme, m.w, m.h);
  try {
    if (m.s !== 'hover') await page.mouse.move(m.w - 2, m.h - 2);
    await SCENES[m.s](page);
    if (!['hover', 'dayMenu'].includes(m.s) && !(await page.locator('.dk-menu').count())) await page.mouse.move(m.w - 2, m.h - 2);
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${OUT}/${nameOf(m)}` });
    return true;
  } catch (e) {
    errors.push(`${nameOf(m)}: ${e.message.split('\n')[0]}`);
    return false;
  } finally {
    await ctx.close();
  }
}
const nameOf = (m) => `${m.s}-${m.theme}-${m.w}.png`;
for (const m of MATRIX) if (await capture(m)) names.push(nameOf(m));

let fails = 0;
if (MODE !== 'baseline') {
  const page = await (await browser.newContext()).newPage();
  for (const n of names) {
    const bp = `${ROOT}/baseline/${n}`;
    if (!existsSync(bp)) {
      console.log(`SKIP  ${n}（无基线）`);
      continue;
    }
    const diffOf = () => page.evaluate(
      async ([a, b]) => {
        const load = (src) =>
          new Promise((ok) => {
            const i = new Image();
            i.onload = () => ok(i);
            i.src = src;
          });
        const [ia, ib] = await Promise.all([load(a), load(b)]);
        if (ia.width !== ib.width || ia.height !== ib.height) return { diff: -1 };
        const c = document.createElement('canvas');
        c.width = ia.width;
        c.height = ia.height;
        const x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(ia, 0, 0);
        const da = x.getImageData(0, 0, c.width, c.height);
        x.drawImage(ib, 0, 0);
        const db = x.getImageData(0, 0, c.width, c.height);
        const out = x.createImageData(c.width, c.height);
        let diff = 0;
        let [minX, minY, maxX, maxY] = [1e9, 1e9, -1, -1];
        for (let i = 0; i < da.data.length; i += 4) {
          const d = Math.abs(da.data[i] - db.data[i]) + Math.abs(da.data[i + 1] - db.data[i + 1]) + Math.abs(da.data[i + 2] - db.data[i + 2]);
          const g = (db.data[i] + db.data[i + 1] + db.data[i + 2]) / 9;
          if (d > 0) {
            diff++;
            const p = i / 4;
            const px = p % c.width;
            const py = (p / c.width) | 0;
            minX = Math.min(minX, px);
            maxX = Math.max(maxX, px);
            minY = Math.min(minY, py);
            maxY = Math.max(maxY, py);
            out.data.set([255, 0, 80, 255], i);
          } else out.data.set([g, g, g, 255], i);
        }
        x.putImageData(out, 0, 0);
        return { diff, box: diff ? [minX, minY, maxX, maxY] : null, png: diff ? c.toDataURL('image/png') : null };
      },
      [`data:image/png;base64,${readFileSync(bp).toString('base64')}`, `data:image/png;base64,${readFileSync(`${OUT}/${n}`).toString('base64')}`],
    );
    let r = await diffOf();
    // 浮层定位偶有一帧时序抖动（基线自比也会出现）：有差异就重截一次再判，两次都差才算差
    if (r.diff !== 0 && (await capture(MATRIX.find((m) => nameOf(m) === n)))) r = await diffOf();
    const ok = r.diff === 0;
    if (!ok) fails++;
    if (r.png) writeFileSync(`${ROOT}/diff/${n}`, Buffer.from(r.png.split(',')[1], 'base64'));
    console.log(`${ok ? 'PASS' : 'DIFF'}  ${n}${ok ? '' : `  — ${r.diff < 0 ? '尺寸不同' : `${r.diff} px，范围 ${r.box.join(',')}`}`}`);
  }
}
await browser.close();
if (errors.length) console.log('ERRORS', errors);
console.log(MODE === 'baseline' ? `基线 ${names.length} 张 → ${OUT}` : `${names.length - fails}/${names.length} 张一致`);
process.exit(errors.length || fails ? 1 : 0);
