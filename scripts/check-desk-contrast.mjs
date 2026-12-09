/**
 * 工作台文字对比度审计（WCAG 2.1 AA，v4 视觉 V5）：深浅主题各扫一遍周历、月历、待处理抽屉、新建卡、收尾面板、人物卡里所有带字的元素，
 * 算「前景色（乘上祖先 opacity）」对「祖先背景逐层叠出来的实色」的对比度。
 * 门槛：正文 4.5:1；大字（≥24px，或 ≥18.66px 且加粗）3:1。
 * 豁免（WCAG 1.4.3 允许）：不在本月的日期格（.out）、拖动中的残影、点开人物卡时故意压暗的其余行（.dim）、禁用控件、aria-hidden 的装饰（如 @人 头像里的首字，名字就写在旁边）。
 * 纯符号（▶ ⚙ ＋ ▾）按 1.4.11 非文字 3:1。
 * 渐变背景按其底色算（今天卡顶的环境光只有 13% 主色，影响很小）。
 * 前置：preview_start yearflow-dev。跑法：node scripts/check-desk-contrast.mjs [端口]
 */
import { chromium } from 'playwright';
import { seedDesk } from './lib/desk-seed.mjs';

const PORT = process.argv[2] ?? '5173';
const BASE = `http://localhost:${PORT}`;

const browser = await chromium.launch({ channel: 'chrome' });
let fails = 0;
for (const theme of ['light', 'dark']) {
  for (const view of ['week', 'month', 'drawer', 'quickadd', 'shutdown', 'person']) {
    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const page = await ctx.newPage();
    await page.clock.setFixedTime(new Date('2026-10-22T15:00:00'));
    await seedDesk(page, BASE, theme);
    await page.waitForTimeout(700);
    await page.goto(`${BASE}/desk`);
    await page.waitForSelector('.dk-day.today');
    if (view === 'month') {
      await page.keyboard.press('m');
      await page.waitForSelector('.dk-mc');
    }
    if (view === 'drawer') {
      await page.keyboard.press('i');
      await page.waitForSelector('.dk-drawer');
    }
    if (view === 'quickadd') {
      await page.locator('.dk-fab').click();
      await page.keyboard.type('明天 !! 给 @李工 下发 #SAP 索引脚本');
    }
    if (view === 'shutdown') await page.getByRole('button', { name: '收尾今天' }).click();
    if (view === 'person') {
      await page.locator('.dk-day.today .dk-who', { hasText: '张经理' }).click();
      await page.waitForSelector('.dk-pop');
    }
    await page.waitForTimeout(300);
    const bad = await page.evaluate(() => {
      const parse = (c) => {
        let m = c.match(/^rgba?\(([^)]+)\)$/);
        if (m) {
          const [r, g, b, a = '1'] = m[1].split(/[\s,/]+/).filter(Boolean);
          return [Number(r), Number(g), Number(b), Number(a)];
        }
        m = c.match(/^color\(srgb ([^)]+)\)$/);
        if (m) {
          const [r, g, b, , a = '1'] = m[1].replace('/', ' / ').split(/\s+/).filter(Boolean);
          return [Number(r) * 255, Number(g) * 255, Number(b) * 255, Number(a)];
        }
        return null;
      };
      const over = (top, under) => {
        const a = top[3];
        return [0, 1, 2].map((i) => top[i] * a + under[i] * (1 - a)).concat(1);
      };
      const lum = ([r, g, b]) => {
        const f = (v) => {
          v /= 255;
          return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        };
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
      };
      const ratio = (a, b) => {
        const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
        return (x + 0.05) / (y + 0.05);
      };
      const bgOf = (el) => {
        const chain = [];
        for (let e = el; e; e = e.parentElement) chain.unshift(e);
        let bg = parse(getComputedStyle(document.documentElement).backgroundColor) ?? [255, 255, 255, 1];
        if (bg[3] < 1) bg = over(bg, [255, 255, 255, 1]);
        for (const e of chain) {
          const c = parse(getComputedStyle(e).backgroundColor);
          if (c && c[3] > 0) bg = over(c, bg);
        }
        return bg;
      };
      const out = [];
      const seen = new Set();
      for (const el of document.querySelectorAll('.dk *')) {
        const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
        if (!own) continue;
        if (el.closest('.out, .ghosted, .dim, [disabled], [aria-hidden="true"]')) continue; // .dim = 点开某人时其余行故意压暗（临时聚焦）
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === 'hidden') continue;
        let fg = parse(cs.color);
        if (!fg) continue;
        let op = 1;
        for (let e = el; e; e = e.parentElement) op *= Number(getComputedStyle(e).opacity);
        if (op < 0.05) continue;
        fg = [fg[0], fg[1], fg[2], fg[3] * op];
        const bg = bgOf(el);
        const solid = over(fg, bg);
        const k = ratio(solid, bg);
        // 底是纯渐变（背景色透明）的按钮算不出实色，跳过（目前只有新建浮钮的主色渐变）
        const gradOnly = [el, el.parentElement].some((e) => e && getComputedStyle(e).backgroundImage !== 'none' && (parse(getComputedStyle(e).backgroundColor)?.[3] ?? 0) === 0);
        if (gradOnly) continue;
        const size = parseFloat(cs.fontSize);
        const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
        // 纯符号（▶ ⚙ ＋ ▾）算图形，按 1.4.11 非文字对比度 3:1
        const glyph = /^[^\p{L}\p{N}]+$/u.test(el.textContent.trim());
        const need = large || glyph ? 3 : 4.5;
        if (k >= need) continue;
        const cls = (e) => (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : e.tagName.toLowerCase());
        const path = `${cls(el.parentElement)} > ${cls(el)}`;
        const key = `${path}|${cs.color}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ path, text: el.textContent.trim().slice(0, 18), ratio: Number(k.toFixed(2)), need, size, color: cs.color });
      }
      return out.sort((a, b) => a.ratio - b.ratio);
    });
    console.log(`\n── ${theme} · ${view}：${bad.length ? `${bad.length} 处不达标` : '全部达标'}`);
    for (const b of bad) console.log(`FAIL  ${b.ratio}:1（要 ${b.need}）${b.size}px  ${b.path}「${b.text}」 ${b.color}`);
    fails += bad.length;
    await ctx.close();
  }
}
await browser.close();
console.log(fails ? `\n共 ${fails} 处不达标` : '\n全部达标');
process.exit(fails ? 1 : 0);
