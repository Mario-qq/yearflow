/**
 * 头部（一行到底、不折行）：左边今日脉搏（收尾/要事/@人，只留要人动手的；「紧急处理完」「年度计划还剩」
 * 负责人判没用已删；人际的提醒负责人嫌太显眼，收进工具条「人际」按钮的角标）。
 * v4（负责人 12-09）：日历小牌与「星期 · 第几周」收掉——今天那一列已有大号日期与周次。
 * 右边学习卡 + 一张安静的统计卡（同高并排）：本周节奏（完成进度 vs 工作时间进度，取代被挤坏的每天小柱——每天的量看各列负载条）、
 * 学习周目标点阵、最近两个里程碑倒计时（甘特联动，保留紧迫感）。
 */
import { useMemo } from 'react';
import { useStore } from '../store/useStore';
import { diffDays } from '../lib/date';
import { addDays, followupsByPerson, shutdownDue, weekMonday, weekPace, type WeekPace } from '../lib/derive/desk';
import { goalColor } from '../lib/colors';
import { personColor } from './constants';
import { useNowHm, type DayData } from './useDeskData';
import { useDeskUi } from './uiStore';
import type { WorkItem } from '../types/domain';
import type { StudyView } from './study';
import { StudyCard, StudyDots } from './StudyCard';

const PACE_WORD = (p: WeekPace): string =>
  p.state === 'idle' ? '本周还没排事' : p.state === 'ahead' ? `超前 ${p.delta}%` : p.state === 'behind' ? `落后 ${-p.delta}%` : '正合适';

export function DeskHero({ today, items, dayOf, study }: { today: string; items: WorkItem[]; dayOf: (d: string) => DayData; study: StudyView }) {
  const milestones = useStore((s) => s.milestones);
  const goals = useStore((s) => s.goals);
  const marks = useStore((s) => s.dayMarks);
  const shutdownAt = useStore((s) => s.settings.desk.shutdownAt);
  const doneOn = useDeskUi((s) => s.shutdownDoneOn);
  const nowHm = useNowHm();

  const t = dayOf(today);
  const top = useMemo(() => followupsByPerson(items, today)[0], [items, today]);
  const openPerson = (e: React.MouseEvent<HTMLButtonElement>, name: string) => {
    const r = e.currentTarget.getBoundingClientRect();
    useDeskUi.getState().set({ person: { name, left: r.left, top: r.bottom }, personLit: name });
  };
  const focus = t.focus;
  const focusLeft = focus.filter((i) => i.status === 'open').length;
  const openLeft = t.day.rolled.length + t.day.open.length;
  const sdDue = shutdownDue({ nowHm, at: shutdownAt, today, doneOn, marks });

  const monday = weekMonday(today);
  const week = Array.from({ length: 7 }, (_, n) => dayOf(addDays(monday, n)).count);
  const pace = weekPace(monday, today, nowHm, week, marks);

  const nextMs = useMemo(
    () =>
      Object.values(milestones)
        .filter((m) => !m.achieved && m.date >= today && goals[m.goalId] && !goals[m.goalId].archived)
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(0, 2),
    [milestones, goals, today],
  );

  return (
    <section className="dk-hero">
      <div className="dk-h-main">
        <div className="dk-h-txt">
          <div className="dk-h-say">
            {sdDue && (
              <span className="sd">
                <i style={{ '--c': 'var(--accent)' } as React.CSSProperties} />
                <button type="button" onClick={() => useDeskUi.getState().set({ shutdown: true })}>
                  该收尾了
                </button>
                {openLeft ? (
                  <>
                    还有 <b className="tnum">{openLeft}</b> 件没做完要安排
                  </>
                ) : (
                  '今天的都做完了'
                )}
              </span>
            )}
            {doneOn === today && (
              <span>
                <i style={{ '--c': 'var(--success)' } as React.CSSProperties} />
                今天已收工
              </span>
            )}
            {focus.length > 0 && (
              <span>
                <i style={{ '--c': focusLeft ? 'var(--accent)' : 'var(--success)' } as React.CSSProperties} />
                {focusLeft ? (
                  <>
                    要事还剩 <b className="tnum">{focusLeft}</b> / {focus.length}
                  </>
                ) : (
                  `${focus.length} 件要事都做完了`
                )}
              </span>
            )}
            {top && (
              <span>
                <i style={{ '--c': personColor(top.person) } as React.CSSProperties} />
                <button
                  type="button"
                  onClick={(e) => openPerson(e, top.person)}
                >
                  {top.person}
                </button>
                那有 {top.items.length} 件要说
              </span>
            )}
            {!sdDue && doneOn !== today && focus.length === 0 && !top && <span className="calm">按计划推进就好</span>}
          </div>
        </div>
      </div>

      <div className="dk-h-side">
        <div className="dk-h-study">
          <StudyCard v={study} today={today} dots={false} />
        </div>
        <div className="dk-stats">
          <div
            className={`dk-stat pace ${pace.state}`}
            title={`本周完成 ${pace.done} / ${pace.total} 件（${pace.donePct}%）；工作日时间已过 ${pace.timePct}%（休/班标记算在内，今天按 9:00–18:00）`}
          >
            <div className="k">
              本周节奏 <em>{PACE_WORD(pace)}</em>
            </div>
            <div className="dk-pace" aria-hidden>
              <span>完成</span>
              <i style={{ '--w': `${pace.donePct}%` } as React.CSSProperties} />
              <b className="tnum">
                {pace.done}
                <small>/{pace.total}</small>
              </b>
              <span>时间</span>
              <i className="t" style={{ '--w': `${pace.timePct}%` } as React.CSSProperties} />
              <b className="tnum">{pace.timePct}%</b>
            </div>
          </div>
          {study.configured && (
            <div className="dk-stat">
              <div className="k">学习</div>
              <div className="v">
                <StudyDots v={study} />
              </div>
            </div>
          )}
          {nextMs.length > 0 && (
            <div className="dk-stat">
              <div className="k">里程碑</div>
              {nextMs.map((m) => (
                <div key={m.id} className="dk-ms" style={{ '--c': goalColor(goals[m.goalId].color) } as React.CSSProperties} title={`${goals[m.goalId].name} · ${m.date}`}>
                  <i>◆</i>
                  <span>{m.name}</span>
                  <em className="tnum">{diffDays(m.date, today)} 天</em>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
