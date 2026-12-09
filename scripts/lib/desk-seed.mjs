/**
 * 工作台自查共用的示例数据（v4 视觉起）：固定在某个周四 15:00 看的一周——过去三天做完的清单、今天的要事 / 会议 / 跟进 / 顺延 /
 * 不做了、周五周六的安排、例行（含补做）、4 个习惯（连上 / 断了 / 破过）、周六补班标记、学习目标已设。
 * 调用前先 page.clock.setFixedTime(new Date('2026-10-22T15:00:00'))，否则「今天」是真实日期。
 * 用在 check-desk-pixels.mjs、check-desk-contrast.mjs。
 */
export async function seedDesk(page, BASE, theme) {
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
