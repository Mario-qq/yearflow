/**
 * 今日时间线（v4 今日舞台）：今天卡头那一行里的一条细轴（v4.2 起只占一行，标签贴在点右边），会议（圆点）与定时例行（方块）按开始时刻钉上去，
 * 已过去那段用主色填，红色「现在」胶囊每 30 秒走一格。今天没有定时事项就不画轴。
 * 点轴上的点 = 选中下面那一行并滚到看得见（不另开交互，和行的单击选中同一套）。
 */
import { useMemo } from 'react';
import { timelineLayout, type TimelineEvent } from '../lib/derive/deskTimeline';
import { itemKey, occKey } from './keys';
import { useNowHm, type DayData } from './useDeskData';
import { useDeskUi } from './uiStore';

function pick(key: string) {
  useDeskUi.getState().set({ sel: new Set([key]), lastKey: key, menu: null });
  document.querySelector(`.dk-day.today [data-key="${CSS.escape(key)}"]`)?.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

export function TodayTimeline({ data }: { data: DayData }) {
  const nowHm = useNowHm();
  const { date, day, occ } = data;
  const events = useMemo<TimelineEvent[]>(
    () => [
      // 只认排在今天的会议（顺延来的旧会议，时刻已经没有意义）
      ...[...day.open, ...day.done]
        .filter((i) => i.kind === 'meeting' && i.time && i.date === date)
        .map((i) => ({ key: itemKey(i.id), time: i.time!, title: i.title, kind: 'meeting' as const, done: i.status === 'done' })),
      ...occ
        .filter((o) => o.routine.time && o.status !== 'skipped')
        .map((o) => ({ key: occKey(o.routine.id, o.origDate), time: o.routine.time!, title: o.routine.title, kind: 'routine' as const, done: o.status === 'done' })),
    ],
    [day.open, day.done, occ, date],
  );
  const l = useMemo(() => timelineLayout(events, nowHm, true), [events, nowHm]);
  // 没有定时事项：卡头那行留空（占住弹性位置，把 ＋ ⋯ 推到右边）
  if (!l) return <span className="dk-grow" />;
  const next = l.events.find((e) => !e.done && (l.now === null || e.x >= l.now));
  return (
    <div className="dk-tl row" role="group" aria-label={`今天的时间线：${l.events.map((e) => `${e.time} ${e.title}${e.done ? '（已完成）' : ''}`).join('，')}`}>
      <div className="dk-tl-ax" aria-hidden />
      <div className="dk-tl-past" style={{ width: `${l.elapsed}%` }} aria-hidden />
      {l.events.map((e) => (
        <button
          key={e.key}
          type="button"
          className={['dk-tl-ev', e.kind, e.done ? 'done' : '', e === next ? 'next' : '', e.side, e.anchor].join(' ')}
          style={{ '--x': `${e.x}%`, '--room': `${e.room}%` } as React.CSSProperties}
          title={`${e.time} ${e.title}${e.done ? ' · 已完成' : ''}`}
          onClick={(ev) => {
            ev.stopPropagation();
            pick(e.key);
          }}
        >
          <i className="mk" aria-hidden />
          <span className="lb">
            <b className="tnum">{e.time}</b>
            {e.title}
          </span>
        </button>
      ))}
      {l.now !== null && (
        <div className="dk-tl-now" style={{ '--x': `${l.now}%` } as React.CSSProperties} aria-hidden>
          <b>现在</b>
        </div>
      )}
    </div>
  );
}
