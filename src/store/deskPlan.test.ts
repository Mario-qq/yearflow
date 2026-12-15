import { describe, expect, it } from "vitest";
import type { DayMark, Routine, RoutineLog, WorkItem } from "../types/domain";
import {
  planEditItem,
  planPatchRoutine,
  planMarkPersonSaid,
  planMove,
  planPatchItems,
  planSetDayMark,
  planSkipOccurrence,
  planToggleItem,
  planToggleOccurrence,
  planSetFocus,
  followFocus,
  withFocus,
  withScope,
} from "./deskPlan";
import { invertChange, type Change } from "./types";

const T0 = "2026-10-01T00:00:00.000Z";
const NOW = "2026-10-16T09:00:00.000Z";

const wi = (id: string, p: Partial<WorkItem> = {}): WorkItem => ({
  id,
  kind: "todo",
  title: id,
  urgency: "normal",
  scope: "work",
  status: "open",
  order: 0,
  createdAt: T0,
  updatedAt: T0,
  ...p,
});
const routine: Routine = {
  id: "r",
  title: "巡检",
  scope: "work",
  rule: { type: "weekly", daysOfWeek: [3] },
  startDate: "2026-01-01",
  order: 0,
  createdAt: T0,
  updatedAt: T0,
};

const state = (
  p: { items?: WorkItem[]; logs?: RoutineLog[]; marks?: DayMark[] } = {},
) => ({
  workItems: Object.fromEntries((p.items ?? []).map((e) => [e.id, e])),
  routines: { r: routine },
  routineLogs: Object.fromEntries((p.logs ?? []).map((e) => [e.id, e])),
  dayMarks: Object.fromEntries((p.marks ?? []).map((e) => [e.id, e])),
});

const after = (c: Change) => (c.type === "put" ? c.after : null);

describe("事项", () => {
  it("勾选 open → done 记 doneAt；再勾回 open 去掉 doneAt", () => {
    const done = after(
      planToggleItem(state({ items: [wi("a")] }), "a", NOW)[0],
    ) as WorkItem;
    expect(done).toMatchObject({ status: "done", doneAt: NOW, updatedAt: NOW });
    const back = after(
      planToggleItem(state({ items: [done] }), "a", NOW)[0],
    ) as WorkItem;
    expect(back.status).toBe("open");
    expect("doneAt" in back).toBe(false);
  });

  it("拖过期的事项今天做完：挪到完成当天，保留拖延记录", () => {
    const late = after(
      planToggleItem(
        state({ items: [wi("a", { date: "2026-10-10" })] }),
        "a",
        NOW,
      )[0],
    ) as WorkItem;
    expect(late).toMatchObject({
      status: "done",
      date: "2026-10-16",
      deferCount: 1,
    });
    const more = after(
      planToggleItem(
        state({ items: [wi("a", { date: "2026-10-10", deferCount: 3 })] }),
        "a",
        NOW,
      )[0],
    ) as WorkItem;
    expect(more.deferCount).toBe(3);
  });

  it("不做了也记 doneAt；未知 id 忽略", () => {
    const cs = planPatchItems(
      state({ items: [wi("a")] }),
      ["a", "nope"],
      { status: "dropped" },
      NOW,
    );
    expect(cs).toHaveLength(1);
    expect(after(cs[0])).toMatchObject({ status: "dropped", doneAt: NOW });
  });

  it("patch 里给 undefined = 删掉字段（清除截止日）", () => {
    const cs = planPatchItems(
      state({ items: [wi("a", { dueDate: "2026-10-20" })] }),
      ["a"],
      { dueDate: undefined },
      NOW,
    );
    expect("dueDate" in (after(cs[0]) as WorkItem)).toBe(false);
  });

  it("某人的未完成跟进全部标为已说，别人的与已完成的不动", () => {
    const fu = (
      id: string,
      person: string,
      status: WorkItem["status"] = "open",
    ) => wi(id, { kind: "followup", person, mode: "inform", status });
    const cs = planMarkPersonSaid(
      state({
        items: [fu("1", "张经理"), fu("2", "张经理", "done"), fu("3", "王芳")],
      }),
      "张经理",
      NOW,
    );
    expect(cs.map((c) => (after(c) as WorkItem).id)).toEqual(["1"]);
  });
});

describe("编辑事项", () => {
  const s = state({
    items: [
      wi("a", { date: "2026-10-16", dueDate: "2026-10-20", goalId: "g" }),
      wi("f", { kind: "followup", person: "张经理", mode: "dispatch" }),
    ],
  });
  it("一次改多个字段 = 一条 put；显式 undefined 删字段", () => {
    const cs = planEditItem(
      s,
      "a",
      {
        title: " 新标题 ",
        note: "备注",
        dueDate: undefined,
        goalId: undefined,
      },
      NOW,
    );
    expect(cs).toHaveLength(1);
    const a = after(cs[0]) as WorkItem;
    expect(a).toMatchObject({ title: "新标题", note: "备注", updatedAt: NOW });
    expect("dueDate" in a || "goalId" in a).toBe(false);
  });
  it("改排期日按挪动口径：往后 deferCount+1，往前不加", () => {
    expect(
      (after(planEditItem(s, "a", { date: "2026-10-19" }, NOW)[0]) as WorkItem)
        .deferCount,
    ).toBe(1);
    expect(
      "deferCount" in
        (after(
          planEditItem(s, "a", { date: "2026-10-15" }, NOW)[0],
        ) as WorkItem),
    ).toBe(false);
  });
  it("待办 ⇄ 跟进：改成待办去掉对象；改成跟进没写对象仍是待办；写了对象缺省待告知", () => {
    const t = after(planEditItem(s, "f", { kind: "todo" }, NOW)[0]) as WorkItem;
    expect(t.kind).toBe("todo");
    expect("person" in t || "mode" in t).toBe(false);
    expect(
      planEditItem(s, "a", { kind: "followup", person: "  " }, NOW),
    ).toEqual([]);
    expect(
      after(planEditItem(s, "a", { kind: "followup", person: "王芳" }, NOW)[0]),
    ).toMatchObject({ kind: "followup", person: "王芳", mode: "inform" });
  });
  it("什么都没变 ⇒ 不进撤销栈；标题清空 ⇒ 保留原标题", () => {
    expect(
      planEditItem(s, "a", { title: "a", urgency: "normal" }, NOW),
    ).toEqual([]);
    expect(planEditItem(s, "a", { title: "   " }, NOW)).toEqual([]);
  });
});

describe("改例行", () => {
  it("显式 undefined 删字段（清除时间、恢复暂停）", () => {
    const r = {
      ...state(),
      routines: { r: { ...routine, time: "09:00", paused: true } },
    };
    const a = after(
      planPatchRoutine(
        r,
        "r",
        { time: undefined, paused: undefined, title: "周巡检" },
        NOW,
      )[0],
    ) as Routine;
    expect(a).toMatchObject({ title: "周巡检", updatedAt: NOW });
    expect("time" in a || "paused" in a).toBe(false);
  });
});

describe("挪动", () => {
  it("事项与例行一起挪，一条命令；例行记成「这一次改期」", () => {
    const s = state({
      items: [wi("a", { date: "2026-10-16", dueDate: "2026-10-17" })],
    });
    const { changes, pastDue, moved } = planMove(
      s,
      [
        { type: "item", id: "a" },
        { type: "routine", routineId: "r", origDate: "2026-10-21" },
      ],
      () => "2026-10-22",
      NOW,
    );
    expect(moved).toBe(2);
    expect(pastDue).toBe(1);
    expect(after(changes[0])).toMatchObject({
      date: "2026-10-22",
      deferCount: 1,
    });
    expect(after(changes[1])).toEqual({
      id: "r:2026-10-21",
      routineId: "r",
      date: "2026-10-21",
      status: "moved",
      movedTo: "2026-10-22",
      createdAt: NOW,
      updatedAt: NOW,
    });
  });

  it("挪回原日 = 删掉改期记录；例行不能进待处理；做完的这一次不挪", () => {
    const moved: RoutineLog = {
      id: "r:2026-10-21",
      routineId: "r",
      date: "2026-10-21",
      status: "moved",
      movedTo: "2026-10-22",
      createdAt: T0,
      updatedAt: T0,
    };
    const key = {
      type: "routine" as const,
      routineId: "r",
      origDate: "2026-10-21",
    };
    expect(
      planMove(state({ logs: [moved] }), [key], () => "2026-10-21", NOW)
        .changes,
    ).toEqual([{ table: "routineLogs", type: "delete", before: moved }]);
    expect(planMove(state(), [key], () => null, NOW).moved).toBe(0);
    const done: RoutineLog = { ...moved, status: "done", movedTo: undefined };
    expect(
      planMove(state({ logs: [done] }), [key], () => "2026-10-23", NOW).moved,
    ).toBe(0);
  });

  it("没变化的不产生变更（已在目标日、待处理放回待处理）", () => {
    const s = state({ items: [wi("a", { date: "2026-10-19" }), wi("b")] });
    const r = planMove(
      s,
      [
        { type: "item", id: "a" },
        { type: "item", id: "b" },
      ],
      (k) => (k.type === "item" && k.id === "a" ? "2026-10-19" : null),
      NOW,
    );
    expect(r.moved).toBe(0);
  });

  it("撤销挪动 = 原样回到挪动前", () => {
    const before = wi("a", { date: "2026-10-16" });
    const { changes } = planMove(
      state({ items: [before] }),
      [{ type: "item", id: "a" }],
      () => "2026-10-19",
      NOW,
    );
    const undo = invertChange(changes[0]);
    expect(undo.type === "put" && undo.after).toEqual(before);
  });
});

describe("例行的一次", () => {
  it("无记录 → 完成（记实际在哪天做的）；再点 → 删掉记录", () => {
    const [c] = planToggleOccurrence(
      state(),
      "r",
      "2026-10-14",
      "2026-10-16",
      NOW,
    );
    const log = after(c) as RoutineLog;
    expect(log).toMatchObject({
      id: "r:2026-10-14",
      status: "done",
      doneOn: "2026-10-16",
      doneAt: NOW,
    });
    expect(
      planToggleOccurrence(
        state({ logs: [log] }),
        "r",
        "2026-10-14",
        "2026-10-16",
        NOW,
      ),
    ).toEqual([{ table: "routineLogs", type: "delete", before: log }]);
  });

  it("改期记录上勾选只切换 doneAt，仍保留改期", () => {
    const moved: RoutineLog = {
      id: "r:2026-10-21",
      routineId: "r",
      date: "2026-10-21",
      status: "moved",
      movedTo: "2026-10-22",
      createdAt: T0,
      updatedAt: T0,
    };
    const done = after(
      planToggleOccurrence(
        state({ logs: [moved] }),
        "r",
        "2026-10-21",
        "2026-10-22",
        NOW,
      )[0],
    ) as RoutineLog;
    expect(done).toMatchObject({
      status: "moved",
      movedTo: "2026-10-22",
      doneAt: NOW,
      doneOn: "2026-10-22",
    });
    const undone = after(
      planToggleOccurrence(
        state({ logs: [done] }),
        "r",
        "2026-10-21",
        "2026-10-22",
        NOW,
      )[0],
    ) as RoutineLog;
    expect("doneAt" in undone).toBe(false);
  });

  it("跳过与取消跳过；跳过过的再勾选算完成", () => {
    const skipped = after(
      planSkipOccurrence(state(), "r", "2026-10-14", NOW)[0],
    ) as RoutineLog;
    expect(skipped.status).toBe("skipped");
    expect(
      planSkipOccurrence(state({ logs: [skipped] }), "r", "2026-10-14", NOW)[0]
        .type,
    ).toBe("delete");
    expect(
      after(
        planToggleOccurrence(
          state({ logs: [skipped] }),
          "r",
          "2026-10-14",
          "2026-10-16",
          NOW,
        )[0],
      ),
    ).toMatchObject({ status: "done" });
  });
});

describe("休/班标记", () => {
  it("设、改、清；同类型重复设置不产生变更", () => {
    const [c] = planSetDayMark(state(), "2026-10-10", "work", NOW);
    const mark = after(c) as DayMark;
    expect(mark).toEqual({
      id: "2026-10-10",
      date: "2026-10-10",
      type: "work",
      updatedAt: NOW,
    });
    expect(
      planSetDayMark(state({ marks: [mark] }), "2026-10-10", "work", NOW),
    ).toEqual([]);
    expect(
      after(
        planSetDayMark(state({ marks: [mark] }), "2026-10-10", "off", NOW)[0],
      ),
    ).toMatchObject({ type: "off" });
    expect(
      planSetDayMark(state({ marks: [mark] }), "2026-10-10", null, NOW)[0].type,
    ).toBe("delete");
    expect(planSetDayMark(state(), "2026-10-10", null, NOW)).toEqual([]);
  });
});

describe("v3：要事上限、拖进另一区改范围", () => {
  const D = "2026-10-16";
  it("每天最多 3 件：超出的不设、over 计数；已经是要事的不重复算", () => {
    const s = state({
      items: [
        wi("a", { date: D, focusOn: D }),
        wi("b", { date: D, focusOn: D }),
        wi("c", { date: D }),
        wi("d", { date: D }),
        wi("x", { date: D, focusOn: D, status: "dropped" }),
      ],
    });
    const r = planSetFocus(s, ["a", "c", "d"], D, NOW, D);
    expect(r.changes.map((c) => after(c)?.id)).toEqual(["c"]);
    expect(r.over).toBe(1);
    expect((after(r.changes[0]) as WorkItem).focusOn).toBe(D);
  });
  it("移出要事 = 删掉 focusOn 字段（不留 undefined 键）；本来就不是的不产生变更", () => {
    const s = state({ items: [wi("a", { focusOn: D }), wi("b")] });
    const r = planSetFocus(s, ["a", "b"], null, NOW, D);
    expect(r.changes).toHaveLength(1);
    expect("focusOn" in (after(r.changes[0]) as WorkItem)).toBe(false);
  });
  it("挪动 + 改范围合成同一条变更；同一天换区 = 只改范围；例行不改", () => {
    const s = state({
      items: [
        wi("a", { date: D }),
        wi("b", { date: D, scope: "life" }),
        wi("c", { date: D }),
      ],
    });
    const moved = planMove(
      s,
      [{ type: "item", id: "a" }],
      () => "2026-10-19",
      NOW,
    ).changes;
    const out = withScope(
      s,
      [
        { type: "item", id: "a" },
        { type: "item", id: "b" },
        { type: "item", id: "c" },
        { type: "routine", routineId: "r", origDate: D },
      ],
      moved,
      "life",
      NOW,
    );
    expect(out).toHaveLength(2);
    expect(after(out[0])).toMatchObject({
      id: "a",
      date: "2026-10-19",
      scope: "life",
    });
    expect(after(out[1])).toMatchObject({ id: "c", date: D, scope: "life" });
  });

  it("拖进要事区：挪动 + 设要事合成一条；守每天上限；拖出 = 移出要事；例行不管", () => {
    const N = "2026-10-19";
    const s = state({
      items: [
        wi("a", { date: D }),
        wi("b", { date: N }),
        wi("f1", { date: N, focusOn: N }),
        wi("f2", { date: N, focusOn: N }),
        wi("x", { date: D }),
      ],
    });
    const keys = [
      { type: "item" as const, id: "a" },
      { type: "item" as const, id: "b" },
      { type: "routine" as const, routineId: "r", origDate: D },
    ];
    const moved = planMove(s, [keys[0]], () => N, NOW).changes;
    const r = withFocus(s, keys, moved, N, NOW, D);
    expect(r.over).toBe(1); // 那天已有 2 件，只剩 1 个位子
    expect(r.changes).toHaveLength(1);
    expect(after(r.changes[0])).toMatchObject({ id: "a", date: N, focusOn: N });
    // 已是那天要事的在那天要事区里拖动：不占第二个位子、没有变更
    expect(withFocus(s, [{ type: "item", id: "f1" }], [], N, NOW, D)).toEqual({
      changes: [],
      over: 0,
    });
    // 拖出要事区：移出；本来就不是要事的不动
    const out = withFocus(
      s,
      [
        { type: "item", id: "f1" },
        { type: "item", id: "x" },
      ],
      [],
      null,
      NOW,
      D,
    );
    expect(out.changes).toHaveLength(1);
    expect(after(out.changes[0])).toMatchObject({
      id: "f1",
      focusOn: undefined,
    });
  });
});

describe("要事跟着事项走（挪动 / 改日子不留看不见却占名额的旧 focusOn）", () => {
  const D = "2026-10-16";
  const N = "2026-10-17";
  const mv = (s: ReturnType<typeof state>, ids: string[], to: string | null) =>
    followFocus(
      s,
      planMove(
        s,
        ids.map((id) => ({ type: "item" as const, id })),
        () => to,
        NOW,
      ).changes,
      D,
    );

  it("截图场景：今天 3 件要事挪 1 件到明天 ⇒ 它成了明天的要事，今天腾出位子能再设一件", () => {
    const s = state({
      items: [
        wi("a", { date: D, focusOn: D }),
        wi("b", { date: D, focusOn: D }),
        wi("c", { date: D, focusOn: D }),
        wi("d", { date: D }),
      ],
    });
    const r = mv(s, ["a"], N);
    expect(r.unfocused).toBe(0);
    expect(after(r.changes[0])).toMatchObject({ id: "a", date: N, focusOn: N });
    const next = state({
      items: [
        after(r.changes[0]) as WorkItem,
        s.workItems.b,
        s.workItems.c,
        s.workItems.d,
      ],
    });
    const set = planSetFocus(next, ["d"], D, NOW, D);
    expect(set.over).toBe(0);
    expect(after(set.changes[0])).toMatchObject({ id: "d", focusOn: D });
  });
  it("挪过去那天已满 3 件 ⇒ 移出要事并计数；进待处理 ⇒ 移出要事", () => {
    const full = [1, 2, 3].map((n) => wi(`f${n}`, { date: N, focusOn: N }));
    const s = state({ items: [wi("a", { date: D, focusOn: D }), ...full] });
    const r = mv(s, ["a"], N);
    expect(r.unfocused).toBe(1);
    expect("focusOn" in (after(r.changes[0]) as WorkItem)).toBe(false);
    const p = mv(
      state({ items: [wi("a", { date: D, focusOn: D })] }),
      ["a"],
      null,
    );
    expect(p.unfocused).toBe(1);
    expect("focusOn" in (after(p.changes[0]) as WorkItem)).toBe(false);
  });
  it("一次挪多件只占剩下的位子；旧的对不上的 focusOn 挪动时顺手清掉、不算移出", () => {
    const s = state({
      items: [
        wi("a", { date: D, focusOn: D }),
        wi("b", { date: D, focusOn: D }),
        wi("f", { date: N, focusOn: N }),
        wi("f2", { date: N, focusOn: N }),
        wi("stale", { date: D, focusOn: "2026-10-10" }),
      ],
    });
    const r = mv(s, ["a", "b", "stale"], N);
    expect(r.unfocused).toBe(1);
    expect(r.changes.map((c) => (after(c) as WorkItem).focusOn)).toEqual([
      N,
      undefined,
      undefined,
    ]);
  });
  it("顺延来的要事挪回今天以前的日子 = 仍是今天的要事", () => {
    const s = state({ items: [wi("a", { date: "2026-10-14", focusOn: D })] });
    const r = mv(s, ["a"], "2026-10-15");
    expect(after(r.changes[0])).toMatchObject({
      date: "2026-10-15",
      focusOn: D,
    });
  });
});
