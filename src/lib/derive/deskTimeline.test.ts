import { describe, expect, it } from 'vitest';
import { TL_END, TL_START, hmToMin, timelineLayout, type TimelineEvent } from './deskTimeline';

const ev = (time: string, title = time, p: Partial<TimelineEvent> = {}): TimelineEvent => ({ key: `k:${time}:${title}`, time, title, kind: 'meeting', done: false, ...p });

describe('今日时间线', () => {
  it('没有定时事项 ⇒ 不出现', () => {
    expect(timelineLayout([], '15:00')).toBeNull();
    expect(timelineLayout([ev('')], '15:00')).toBeNull();
  });

  it('默认轴 08:30–20:30；位置按分钟线性；标签上下交错', () => {
    const l = timelineLayout([ev('16:00'), ev('10:00'), ev('17:30')], '15:00')!;
    expect([l.start, l.end]).toEqual([TL_START, TL_END]);
    expect(l.events.map((e) => e.time)).toEqual(['10:00', '16:00', '17:30']);
    expect(l.events.map((e) => e.side)).toEqual(['up', 'down', 'up']);
    expect(l.events[0].x).toBeCloseTo(((600 - 510) / 720) * 100, 6);
    expect(l.now).toBeCloseTo(((900 - 510) / 720) * 100, 6);
    expect(l.elapsed).toBeCloseTo(l.now!, 6);
  });

  it('事项落在默认轴外 ⇒ 按半小时向外扩、留 30 分钟余量', () => {
    const l = timelineLayout([ev('07:10'), ev('21:45')], null)!;
    expect(l.start).toBe(hmToMin('06:30'));
    expect(l.end).toBe(hmToMin('22:30'));
    expect(l.now).toBeNull();
    expect(l.elapsed).toBe(0);
  });

  it('「现在」在轴外 ⇒ 不画现在线；已过去那段截到 0 或 100', () => {
    expect(timelineLayout([ev('10:00')], '07:00')).toMatchObject({ now: null, elapsed: 0 });
    expect(timelineLayout([ev('10:00')], '23:00')).toMatchObject({ now: null, elapsed: 100 });
  });

  it('靠右端的标签往左展开；标签宽度让到同侧下一个，相向时各分一半', () => {
    const l = timelineLayout([ev('09:00'), ev('12:00'), ev('15:00'), ev('20:00')], null)!;
    const [a, b, c, d] = l.events;
    expect([a.side, b.side, c.side, d.side]).toEqual(['up', 'down', 'up', 'down']);
    expect(a.anchor).toBe('start');
    expect(d.anchor).toBe('end');
    expect(a.room).toBeCloseTo(c.x - a.x, 6); // 同侧下一个往右展开 ⇒ 让到它的点
    expect(b.room).toBeCloseTo((d.x - b.x) / 2, 6); // 同侧下一个往左展开 ⇒ 各一半
    expect(d.room).toBeCloseTo((d.x - b.x) / 2, 6);
    expect(c.room).toBeCloseTo(100 - c.x, 6); // 同侧没有下一个 ⇒ 到轴端
  });

  it('同一时刻按标题排序，结果稳定', () => {
    const l = timelineLayout([ev('10:00', '乙'), ev('10:00', '甲')], null)!;
    expect(l.events.map((e) => e.title)).toEqual(['乙', '甲'].sort((x, y) => x.localeCompare(y)));
  });
});
