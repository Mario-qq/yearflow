/**
 * 工作台派生（DESK_SPEC §三/§七）：某天出现哪些例行、顺延与拖延、紧急度提档、跟进按人聚合、挪动目标日。
 * 全部纯函数、不入库；单测见 desk.test.ts。周一为一周之首（负责人的手工周历是周一~周日）。
 */
import type {
  DayMark,
  Routine,
  RoutineLog,
  RoutineRule,
  Urgency,
  WorkItem,
} from "../../types/domain";
import { diffDays, fmtDay, toDay } from "../date";

// ── 日历 ─────────────────────────────────────────────────────────────────

export const weekMonday = (date: string): string =>
  fmtDay(toDay(date).startOf("isoWeek"));
export const addDays = (date: string, n: number): string =>
  fmtDay(toDay(date).add(n, "day"));

/** 休/班标记优先；没有标记时周一~周五为工作日 */
export function isWorkday(
  date: string,
  marks: Record<string, DayMark>,
): boolean {
  const m = marks[date];
  if (m && !m.deletedAt) return m.type === "work";
  const dow = toDay(date).day();
  return dow !== 0 && dow !== 6;
}

// ── 例行 ─────────────────────────────────────────────────────────────────

/** 规则本身是否命中这一天（不看暂停/起止/工作日范围） */
export function ruleHits(
  rule: RoutineRule,
  date: string,
  marks: Record<string, DayMark>,
): boolean {
  const d = toDay(date);
  switch (rule.type) {
    case "daily":
      return true;
    case "workday":
      return isWorkday(date, marks);
    case "weekly":
      return rule.daysOfWeek.includes(d.day());
    case "monthlyDay": {
      const last = d.daysInMonth();
      const target =
        rule.monthDay === -1 ? last : Math.min(rule.monthDay, last); // 31 号在小月落到月末
      return d.date() === target;
    }
    case "monthlyNth": {
      if (d.day() !== rule.weekday) return false;
      if (rule.nth === -1) return d.date() + 7 > d.daysInMonth();
      return Math.ceil(d.date() / 7) === rule.nth;
    }
  }
}

/** 例行在这一天是否该出现：未暂停、在起止范围内、规则命中；工作类还要求是工作日 */
const WD_CN = ["日", "一", "二", "三", "四", "五", "六"];
const NTH_CN: Record<number, string> = {
  1: "第 1 个",
  2: "第 2 个",
  3: "第 3 个",
  4: "第 4 个",
  5: "第 5 个",
  [-1]: "最后一个",
};

/** 规则的中文说法：「每周一、三」「每月 5 号」「每月最后一个周五」（例行列表、编辑卡用） */
export function ruleLabel(rule: RoutineRule): string {
  switch (rule.type) {
    case "daily":
      return "每天";
    case "workday":
      return "每个工作日";
    case "weekly": {
      const days = [...rule.daysOfWeek].sort(
        (a, b) => ((a + 6) % 7) - ((b + 6) % 7),
      ); // 周一在前
      return days.length === 7
        ? "每天"
        : `每周${days.map((d) => WD_CN[d]).join("、")}`;
    }
    case "monthlyDay":
      return rule.monthDay === -1 ? "每月最后一天" : `每月 ${rule.monthDay} 号`;
    case "monthlyNth":
      return `每月${NTH_CN[rule.nth] ?? `第 ${rule.nth} 个`}周${WD_CN[rule.weekday]}`;
  }
}

export function routineActiveOn(
  r: Routine,
  date: string,
  marks: Record<string, DayMark>,
): boolean {
  if (r.deletedAt || r.paused) return false;
  if (date < r.startDate || (r.endDate && date > r.endDate)) return false;
  if (r.scope === "work" && !isWorkday(date, marks)) return false;
  return ruleHits(r.rule, date, marks);
}

export const routineLogId = (routineId: string, date: string): string =>
  `${routineId}:${date}`;

export interface RoutineOccurrence {
  routine: Routine;
  /** 规则算出的原日期（RoutineLog 的主键日期） */
  origDate: string;
  log?: RoutineLog;
  status: "open" | "done" | "skipped";
  /** 漏做的周常/月常挂到今天补做，或改期后没做完顺延到今天 */
  makeup: boolean;
  /** 从别的日子「这一次改到」这天的 */
  movedIn: boolean;
}

/** 漏做可以补到什么时候：周常到本周日、月常到月底；日常/工作日不补 */
function makeupWindowStart(rule: RoutineRule, today: string): string | null {
  if (rule.type === "weekly") return weekMonday(today);
  if (rule.type === "monthlyDay" || rule.type === "monthlyNth")
    return fmtDay(toDay(today).startOf("month"));
  return null;
}

const liveLog = (
  logs: Record<string, RoutineLog>,
  id: string,
): RoutineLog | undefined => {
  const l = logs[id];
  return l && !l.deletedAt ? l : undefined;
};

/**
 * 某天出现的例行：
 * ① 规则命中这天、且这一次没被改走的；
 * ② 从别的日子改到这天的（moved → movedTo）；
 * ③ 只在今天：本周漏做的周常、本月漏做的月常（补做）；改期后没做完的也顺延到今天。
 * 在今天补做完的，今天照样显示（已完成），不会凭空消失。
 */
export function routineOccurrencesOn(
  date: string,
  today: string,
  routines: Routine[],
  logs: Record<string, RoutineLog>,
  marks: Record<string, DayMark>,
): RoutineOccurrence[] {
  const out: RoutineOccurrence[] = [];
  const byId = new Map(
    routines.filter((r) => !r.deletedAt).map((r) => [r.id, r]),
  );

  for (const r of byId.values()) {
    if (!routineActiveOn(r, date, marks)) continue;
    const log = liveLog(logs, routineLogId(r.id, date));
    if (log?.status === "moved") continue;
    out.push({
      routine: r,
      origDate: date,
      log,
      status: log ? (log.status as "done" | "skipped") : "open",
      makeup: false,
      movedIn: false,
    });
  }

  for (const log of Object.values(logs)) {
    if (log.deletedAt || log.status !== "moved" || !log.movedTo) continue;
    const r = byId.get(log.routineId);
    if (!r) continue;
    const done = Boolean(log.doneAt);
    const here = log.movedTo === date;
    const rolled = date === today && log.movedTo < today && !done;
    if (here || rolled)
      out.push({
        routine: r,
        origDate: log.date,
        log,
        status: done ? "done" : "open",
        makeup: rolled,
        movedIn: true,
      });
  }

  if (date === today) {
    for (const r of byId.values()) {
      const from = makeupWindowStart(r.rule, today);
      if (!from) continue;
      for (let d = from; d < today; d = addDays(d, 1)) {
        if (!routineActiveOn(r, d, marks)) continue;
        const log = liveLog(logs, routineLogId(r.id, d));
        if (!log)
          out.push({
            routine: r,
            origDate: d,
            status: "open",
            makeup: true,
            movedIn: false,
          });
        else if (log.status === "done" && log.doneOn === today)
          out.push({
            routine: r,
            origDate: d,
            log,
            status: "done",
            makeup: true,
            movedIn: false,
          });
      }
    }
  }

  return out.sort(
    (a, b) =>
      (a.routine.time ?? "99:99").localeCompare(b.routine.time ?? "99:99") ||
      a.routine.order - b.routine.order ||
      a.origDate.localeCompare(b.origDate),
  );
}

// ── 事项 ─────────────────────────────────────────────────────────────────

export const URGENCY_RANK: Record<Urgency, number> = {
  urgent: 2,
  soon: 1,
  normal: 0,
};

/** 显示用紧急度：已过截止 ⇒ 紧急；明天及以前截止 ⇒ 至少尽快。只影响显示，不改数据 */
export function effectiveUrgency(item: WorkItem, today: string): Urgency {
  if (item.status !== "open" || !item.dueDate) return item.urgency;
  if (item.dueDate < today) return "urgent";
  if (diffDays(item.dueDate, today) <= 1 && item.urgency === "normal")
    return "soon";
  return item.urgency;
}

/** 排序：紧急度 → 重要（同紧急度里重要的在前）→ 会议按开始时间（排在没时间的前面）→ 截止日 → 创建顺序 */
export function compareItems(a: WorkItem, b: WorkItem, today: string): number {
  return (
    URGENCY_RANK[effectiveUrgency(b, today)] -
      URGENCY_RANK[effectiveUrgency(a, today)] ||
    Number(Boolean(b.important)) - Number(Boolean(a.important)) ||
    (a.kind === "meeting" && a.time ? a.time : "~").localeCompare(
      b.kind === "meeting" && b.time ? b.time : "~",
    ) ||
    (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") ||
    a.order - b.order
  );
}

const live = (i: WorkItem) => !i.deletedAt;

export interface DayItems {
  /** 只在今天：过去没做完、顺延过来的（按紧急度排） */
  rolled: WorkItem[];
  open: WorkItem[];
  done: WorkItem[];
  /** 「不做了」的：不计入完成数，折在「已完成」里可找回（再勾一次回到未完成） */
  dropped: WorkItem[];
}

export function itemsOnDay(
  items: WorkItem[],
  date: string,
  today: string,
): DayItems {
  return dayItemsFrom(
    indexItemsByDate(items),
    rolledItems(items, today),
    date,
    today,
  );
}

/** 按排期日建索引（周历 7 天 / 月历 42 天共用一次扫描）；待处理与已删除不进索引 */
export function indexItemsByDate(items: WorkItem[]): Map<string, WorkItem[]> {
  const map = new Map<string, WorkItem[]>();
  for (const i of items) {
    if (!live(i) || !i.date) continue;
    const list = map.get(i.date);
    if (list) list.push(i);
    else map.set(i.date, [i]);
  }
  return map;
}

/** 过去没做完、顺延到今天的事项（按紧急度排） */
export function rolledItems(items: WorkItem[], today: string): WorkItem[] {
  return items
    .filter(
      (i) =>
        live(i) &&
        i.status === "open" &&
        i.date !== undefined &&
        i.date < today,
    )
    .sort((a, b) => compareItems(a, b, today));
}

export function dayItemsFrom(
  index: Map<string, WorkItem[]>,
  rolled: WorkItem[],
  date: string,
  today: string,
): DayItems {
  const own = index.get(date) ?? [];
  return {
    rolled: date === today ? rolled : [],
    open: own
      .filter((i) => i.status === "open")
      .sort((a, b) => compareItems(a, b, today)),
    done: own.filter((i) => i.status === "done"),
    dropped: own.filter((i) => i.status === "dropped"),
  };
}

export interface DayCount {
  done: number;
  total: number;
}

/**
 * 日卡计数（卡头「3/10」与进度线、头部本周统计共用）。
 * 过去的日子只算做完的（没做完的事项已挂到今天，漏掉的例行就是漏了）⇒ total = done；
 * 今天和以后 = 做完 + 没做完（今天含顺延来的）。跳过的例行与「不做了」的事项两边都不算。
 */
export function dayCount(
  date: string,
  today: string,
  day: DayItems,
  occ: RoutineOccurrence[],
): DayCount {
  const done = day.done.length + occ.filter((o) => o.status === "done").length;
  if (date < today) return { done, total: done };
  const open =
    day.open.length +
    day.rolled.length +
    occ.filter((o) => o.status === "open").length;
  return { done, total: done + open };
}

// ── 日胶囊负载条（v4 视觉 V2，DESK_SPEC 第十三节第 5 条）──────────────────

/** 负载条一格的状态：做完 / 紧急 / 尽快 / 没做 / 空余（今天和以后至少铺满 LOAD_MIN_CELLS 格，看得出余量） */
export type LoadCell = "done" | "urgent" | "soon" | "open" | "free";
export type LoadLevel = "light" | "normal" | "full";

/** 今天和以后至少画几格（不足的画成空余格） */
export const LOAD_MIN_CELLS = 10;
/** 最多画几格：再多就按比例压缩，免得一格细成一根线 */
export const LOAD_MAX_CELLS = 24;
/** 没做的 ≤ 这个数 ⇒「还有余量」 */
export const LOAD_LIGHT_MAX = 3;
/** 没做的 ≥ 这个数 ⇒「排满了」 */
export const LOAD_FULL_MIN = 8;

export interface DayLoad {
  done: number;
  urgent: number;
  soon: number;
  /** 普通紧急度的没做件数 */
  normal: number;
  /** 没做合计（urgent + soon + normal） */
  open: number;
  /** 过去的日子：没做完、已挂到今天的事项件数（不画进格子） */
  carried: number;
  level: LoadLevel;
  /** 从左到右：做完 → 紧急 → 尽快 → 没做 → 空余 */
  cells: LoadCell[];
}

/** 按比例把各段压进 max 格（最大余数法；有件数的段至少 1 格） */
function squeeze(
  parts: [LoadCell, number][],
  max: number,
): [LoadCell, number][] {
  const total = parts.reduce((s, [, n]) => s + n, 0);
  if (total <= max) return parts;
  const live = parts.filter(([, n]) => n > 0);
  const raw = live.map(([c, n]) => [c, (n / total) * max] as const);
  const out = raw.map(
    ([c, x]) => [c, Math.max(1, Math.floor(x))] as [LoadCell, number],
  );
  let left = max - out.reduce((s, [, n]) => s + n, 0);
  const byRem = raw
    .map(([, x], i) => [i, x - Math.floor(x)] as const)
    .sort((a, b) => b[1] - a[1]);
  for (let k = 0; left > 0 && k < byRem.length; k++, left--)
    out[byRem[k][0]][1]++;
  for (let i = out.length - 1; left < 0 && i >= 0; i--) {
    while (left < 0 && out[i][1] > 1) {
      out[i][1]--;
      left++;
    }
  }
  return out;
}

/**
 * 某天的负载：口径与 dayCount 一致（事项 + 例行；跳过的例行、「不做了」的事项都不算）。
 * 过去的日子只画做完的格子，没做完的记在 carried（它们已挂到今天）。紧急度按显示口径（effectiveUrgency）。
 */
export function dayLoad(
  date: string,
  today: string,
  day: DayItems,
  occ: RoutineOccurrence[],
): DayLoad {
  const done = day.done.length + occ.filter((o) => o.status === "done").length;
  if (date < today) {
    return {
      done,
      urgent: 0,
      soon: 0,
      normal: 0,
      open: 0,
      carried: day.open.length,
      level: "light",
      cells: squeeze([["done", done]], LOAD_MAX_CELLS).flatMap(([c, n]) =>
        Array<LoadCell>(n).fill(c),
      ),
    };
  }
  let urgent = 0;
  let soon = 0;
  let normal = occ.filter((o) => o.status === "open").length;
  for (const i of [...day.rolled, ...day.open]) {
    const u = effectiveUrgency(i, today);
    if (u === "urgent") urgent++;
    else if (u === "soon") soon++;
    else normal++;
  }
  const open = urgent + soon + normal;
  const level: LoadLevel =
    open >= LOAD_FULL_MIN
      ? "full"
      : open <= LOAD_LIGHT_MAX
        ? "light"
        : "normal";
  const parts = squeeze(
    [
      ["done", done],
      ["urgent", urgent],
      ["soon", soon],
      ["open", normal],
    ],
    LOAD_MAX_CELLS,
  );
  const cells = parts.flatMap(([c, n]) => Array<LoadCell>(n).fill(c));
  while (cells.length < LOAD_MIN_CELLS) cells.push("free");
  return { done, urgent, soon, normal, open, carried: 0, level, cells };
}

// ── 节奏对比（v4 V4 头部「周脉」）：本周完成进度 vs 本周工作时间进度 ───────────────

/** 一天的工作时段（算「今天过去了多少」用）；时段外按 0 / 1 计 */
export const PACE_WORK_START = 9 * 60;
export const PACE_WORK_END = 18 * 60;
/** 完成比时间超前 ≥ 这么多个百分点 ⇒「超前」；落后 ≥ PACE_BEHIND ⇒「落后」；其余「正合适」 */
export const PACE_AHEAD = 5;
export const PACE_BEHIND = 10;

export type PaceState = "ahead" | "onTrack" | "behind" | "idle";

export interface WeekPace {
  done: number;
  total: number;
  /** 完成进度 0–100 */
  donePct: number;
  /** 工作时间进度 0–100：本周工作日里已过去的部分（今天按 9:00–18:00 线性） */
  timePct: number;
  /** donePct − timePct（百分点，取整） */
  delta: number;
  /** 本周没排事 ⇒ idle */
  state: PaceState;
}

/**
 * 本周节奏：时间只数工作日（遵守休/班标记），所以周末不会让人凭空「落后」；
 * 本周全是休息日时按自然日算。完成口径同周统计（dayCount 相加）。
 */
export function weekPace(
  monday: string,
  today: string,
  nowHm: string,
  counts: DayCount[],
  marks: Record<string, DayMark>,
): WeekPace {
  const done = counts.reduce((s, c) => s + c.done, 0);
  const total = counts.reduce((s, c) => s + c.total, 0);
  const days = Array.from({ length: 7 }, (_, n) =>
    fmtDay(toDay(monday).add(n, "day")),
  );
  const work = days.filter((d) => isWorkday(d, marks));
  const span = work.length ? work : days;
  const [h, m] = nowHm.split(":").map(Number);
  const todayFrac = Math.min(
    1,
    Math.max(
      0,
      (h * 60 + m - PACE_WORK_START) / (PACE_WORK_END - PACE_WORK_START),
    ),
  );
  const elapsed = span.reduce(
    (s, d) => s + (d < today ? 1 : d === today ? todayFrac : 0),
    0,
  );
  const timePct = Math.round((elapsed / span.length) * 100);
  const donePct = total ? Math.round((done / total) * 100) : 0;
  const delta = donePct - timePct;
  const state: PaceState =
    total === 0
      ? "idle"
      : delta >= PACE_AHEAD
        ? "ahead"
        : delta <= -PACE_BEHIND
          ? "behind"
          : "onTrack";
  return { done, total, donePct, timePct, delta, state };
}

// ── 要事（Ivy Lee：每天最多 3 件必须做完的）────────────────────────────

export const MAX_FOCUS = 3;

/** 这件此刻摆在 date 那天吗：排在那天的；今天还含过去没做完、顺延过来的 */
export const isPlacedOn = (
  item: WorkItem,
  date: string,
  today: string,
): boolean =>
  item.date === date ||
  (date === today &&
    item.status === "open" &&
    item.date !== undefined &&
    item.date < today);

/**
 * 这件是不是 date 那天的要事：focusOn = 那天，而且此刻确实摆在那天（「不做了」、删了的不算）。
 * 「摆在那天」这一条是唯一口径：挪走了的事项哪怕还留着旧的 focusOn，也既不显示、也不占那天的名额。
 */
export const isFocusOn = (
  item: WorkItem,
  date: string,
  today: string,
): boolean =>
  item.focusOn === date &&
  item.status !== "dropped" &&
  !item.deletedAt &&
  isPlacedOn(item, date, today);

/** date 那天已有几件要事（上限判断、「0/2」计数共用这一个口径） */
export const focusCountOn = (
  items: Iterable<WorkItem>,
  date: string,
  today: string,
): number => {
  let n = 0;
  for (const i of items) if (isFocusOn(i, date, today)) n++;
  return n;
};

/** 这件此刻是哪天的要事（不是要事 / focusOn 已对不上 = null） */
export const focusDayOf = (item: WorkItem, today: string): string | null =>
  item.focusOn && isFocusOn(item, item.focusOn, today) ? item.focusOn : null;

/** 事项该在哪天当要事：排在以后的 = 那天；今天、顺延来的 = 今天；待处理的 = null（不能当要事） */
export const focusDateFor = (item: WorkItem, today: string): string | null =>
  !item.date ? null : item.date > today ? item.date : today;

/** date 之后的下一个工作日（遵守休/班标记；收尾时「挪到下个工作日」用） */
export function nextWorkday(
  date: string,
  marks: Record<string, DayMark>,
): string {
  let d = addDays(date, 1);
  for (let n = 0; n < 31 && !isWorkday(d, marks); n++) d = addDays(d, 1);
  return d;
}

/** 该不该提醒收尾：设了时间、今天是工作日、到点了、今天还没点过「收工」 */
export function shutdownDue(p: {
  nowHm: string;
  at?: string;
  today: string;
  doneOn: string | null;
  marks: Record<string, DayMark>;
}): boolean {
  return (
    Boolean(p.at) &&
    p.nowHm >= p.at! &&
    p.doneOn !== p.today &&
    isWorkday(p.today, p.marks)
  );
}

/** 待处理 = 未完成且还没排日子 */
export function pendingItems(items: WorkItem[], today: string): WorkItem[] {
  return items
    .filter((i) => live(i) && i.status === "open" && !i.date)
    .sort((a, b) => compareItems(a, b, today));
}

/** 过期顺延了几天（没顺延 = 0） */
export function rolledDays(item: WorkItem, today: string): number {
  return item.status === "open" && item.date && item.date < today
    ? diffDays(today, item.date)
    : 0;
}

/** 拖延信号：被往后挪 ≥3 次，或过期顺延 ≥3 天 */
export function isStale(item: WorkItem, today: string): boolean {
  return (
    item.status === "open" &&
    ((item.deferCount ?? 0) >= 3 || rolledDays(item, today) >= 3)
  );
}

export interface PersonGroup {
  person: string;
  items: WorkItem[];
  /** 最久那件挂了几天（从创建日算） */
  oldestDays: number;
}

/** 未完成跟进按人聚合（人物卡、今日脉搏用）：件数多的在前，同件数挂得久的在前 */
export function followupsByPerson(
  items: WorkItem[],
  today: string,
): PersonGroup[] {
  const map = new Map<string, WorkItem[]>();
  for (const i of items) {
    if (!live(i) || i.kind !== "followup" || i.status !== "open" || !i.person)
      continue;
    const list = map.get(i.person) ?? [];
    list.push(i);
    map.set(i.person, list);
  }
  return [...map.entries()]
    .map(([person, list]) => {
      const sorted = list.sort((a, b) =>
        a.createdAt.localeCompare(b.createdAt),
      );
      return {
        person,
        items: sorted,
        oldestDays: Math.max(
          0,
          diffDays(today, sorted[0].createdAt.slice(0, 10)),
        ),
      };
    })
    .sort(
      (a, b) => b.items.length - a.items.length || b.oldestDays - a.oldestDays,
    );
}

// ── 挪动 ─────────────────────────────────────────────────────────────────

export type MoveHow = "tomorrow" | "nextMonday" | "sameDayNextWeek";

/** 挪动的起点：过期顺延的、待处理的都按今天算 */
export const moveBase = (date: string | undefined, today: string): string =>
  date && date >= today ? date : today;

export function moveTarget(
  how: MoveHow,
  date: string | undefined,
  today: string,
): string {
  const base = moveBase(date, today);
  if (how === "tomorrow") return addDays(base, 1);
  if (how === "nextMonday") return addDays(weekMonday(base), 7);
  return addDays(base, 7);
}

/**
 * 挪一件事项：只改 date，不碰紧急度与截止日；往后挪 deferCount + 1（往前、进待处理不加）。
 * pastDue = 挪到了截止日之后（UI 提示一次）。
 */
export function moveItem(
  item: WorkItem,
  to: string | null,
  stamp: string,
): { item: WorkItem; pastDue: boolean } {
  const next: WorkItem = { ...item, updatedAt: stamp };
  if (to === null) delete next.date;
  else next.date = to;
  if (to !== null && item.date !== undefined && to > item.date)
    next.deferCount = (item.deferCount ?? 0) + 1;
  return {
    item: next,
    pastDue: to !== null && item.dueDate !== undefined && to > item.dueDate,
  };
}
