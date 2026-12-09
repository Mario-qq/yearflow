/**
 * 今日时间线（v4 视觉 V3，DESK_SPEC 第十三节第 6 条）：会议与定时例行按开始时刻钉在一条轴上，带「现在」。
 * 纯函数只算位置（百分比）与标签朝向/可用宽度，组件只管画。今天没有定时事项 ⇒ 返回 null（时间线不出现）。
 */

export interface TimelineEvent {
  /** 行的选择键（itemKey / occKey），点时间线上的点 = 选中那一行 */
  key: string;
  /** HH:mm */
  time: string;
  title: string;
  kind: 'meeting' | 'routine';
  done: boolean;
}

export interface TimelinePlaced extends TimelineEvent {
  /** 轴上位置 0–100（%） */
  x: number;
  /** 标签在轴上方还是下方（相邻交错，免得挤在一起） */
  side: 'up' | 'down';
  /** 标签从点往哪边展开：靠右端的往左展开，免得出界 */
  anchor: 'start' | 'end';
  /** 标签可用宽度（%）：到同一侧下一个标签（或轴端）为止 */
  room: number;
}

export interface TimelineLayout {
  /** 轴起止（从 00:00 起的分钟数） */
  start: number;
  end: number;
  events: TimelinePlaced[];
  /** 「现在」位置（%）；不在轴范围内 ⇒ null */
  now: number | null;
  /** 轴上方已过去那段的长度（%）：0–100 */
  elapsed: number;
}

/** 默认轴：08:30–20:30（工作日的白天）；事项落在外面就按半小时向外扩 */
export const TL_START = 8 * 60 + 30;
export const TL_END = 20 * 60 + 30;
/** 轴两端给最早/最晚事项留的余量（分钟） */
export const TL_PAD = 30;
/** 标签靠右端多少（%）以内改为往左展开 */
export const TL_END_ZONE = 80;

export const hmToMin = (hm: string): number => {
  const [h, m] = hm.split(':').map(Number);
  return h * 60 + m;
};

const floor30 = (m: number) => Math.floor(m / 30) * 30;
const ceil30 = (m: number) => Math.ceil(m / 30) * 30;

/** oneRow：只占一行（今天卡头里）——标签全在轴同一侧排开，不再上下交错 */
export function timelineLayout(events: TimelineEvent[], nowHm: string | null, oneRow = false): TimelineLayout | null {
  const list = events.filter((e) => /^\d{1,2}:\d{2}$/.test(e.time));
  if (list.length === 0) return null;
  const sorted = [...list].sort((a, b) => hmToMin(a.time) - hmToMin(b.time) || a.title.localeCompare(b.title));
  const first = hmToMin(sorted[0].time);
  const last = hmToMin(sorted[sorted.length - 1].time);
  const start = Math.max(0, Math.min(TL_START, floor30(first - TL_PAD)));
  const end = Math.min(24 * 60, Math.max(TL_END, ceil30(last + TL_PAD)));
  const pct = (m: number) => ((m - start) / (end - start)) * 100;

  const placed: TimelinePlaced[] = sorted.map((e, i) => {
    const x = pct(hmToMin(e.time));
    return { ...e, x, side: oneRow || i % 2 === 0 ? 'up' : 'down', anchor: x > TL_END_ZONE ? 'end' : 'start', room: 0 };
  });
  for (const p of placed) {
    const same = placed.filter((q) => q.side === p.side);
    const k = same.indexOf(p);
    // 往右展开的标签让到同侧下一个点；两个标签相向展开（前者往右、后者往左）时各分一半
    if (p.anchor === 'start') {
      const next = same[k + 1];
      p.room = !next ? 100 - p.x : next.anchor === 'end' ? (next.x - p.x) / 2 : next.x - p.x;
    } else {
      const prev = same[k - 1];
      p.room = !prev ? p.x : prev.anchor === 'start' ? (p.x - prev.x) / 2 : p.x - prev.x;
    }
  }

  const nowMin = nowHm ? hmToMin(nowHm) : null;
  const now = nowMin !== null && nowMin >= start && nowMin <= end ? pct(nowMin) : null;
  const elapsed = nowMin === null ? 0 : Math.min(100, Math.max(0, pct(nowMin)));
  return { start, end, events: placed, now, elapsed };
}
