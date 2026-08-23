"use client";

import { useMemo, useState } from "react";
import { AdminTable, StatusPill, Td, Th } from "@/app/admin/AdminShell";

type TestSet = { id: string; name: string; description: string; caseCount: number; cases: Array<{ name: string; targetPlatform: string; focus: string }> };
type EvalRun = {
  id: string; testSetId: string; skillVersion: string; model: string | null; status: string; totalScore: number | null;
  passCount: number; warnCount: number; blockCount: number; createdAt: string;
  caseResults: Array<{ id: string; caseName: string; targetPlatform: string; score: number; status: string; issues: unknown }>;
};

export function ConversionEvaluationCenter({ initialRuns, testSets }: { initialRuns: EvalRun[]; testSets: TestSet[] }) {
  const [runs, setRuns] = useState(initialRuns);
  const [testSetId, setTestSetId] = useState(testSets[0]?.id ?? "");
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState("");
  const selectedSet = testSets.find((item) => item.id === testSetId);
  const latest = runs[0] ?? null;
  const previous = runs[1] ?? null;
  const scoreChange = latest?.totalScore != null && previous?.totalScore != null ? latest.totalScore - previous.totalScore : null;
  const trend = useMemo(() => [...runs].reverse().filter((item) => item.totalScore != null), [runs]);

  async function start() {
    setRunning(true);
    setMessage("正在转换并检查固定用例，请勿重复提交。");
    try {
      const response = await fetch("/api/v1/admin/conversion-evaluations", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ testSetId })
      });
      const payload = await response.json() as { success: boolean; data?: EvalRun; error?: { message?: string } };
      if (!response.ok || !payload.success || !payload.data) throw new Error(payload.error?.message || "发起测试失败。");
      setRuns((current) => [payload.data!, ...current.filter((item) => item.id !== payload.data!.id)]);
      setMessage("本次测试已完成。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "发起测试失败。");
    } finally {
      setRunning(false);
    }
  }

  return <div className="space-y-lg">
    <section className="rounded-lg border border-steel/40 bg-paper p-md shadow-sm">
      <h2 className="text-body-emphasis text-ink">发起转换测评</h2>
      <p className="mt-xs text-caption-md text-secondary">使用固定用例调用当前转换能力并执行静态质量检查；不会扣除用户积分。</p>
      <div className="mt-md flex flex-wrap items-end gap-sm">
        <label className="grid gap-xxs text-caption-bold text-secondary" htmlFor="conversion-test-set">测试集
          <select className="h-10 min-w-60 rounded-md border border-steel/50 bg-paper px-sm text-body-md text-ink outline-none focus:border-primary" id="conversion-test-set" onChange={(event) => setTestSetId(event.target.value)} value={testSetId}>
            {testSets.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <button className="h-10 rounded-md bg-primary px-md text-button-md text-on-primary disabled:cursor-not-allowed disabled:opacity-60" disabled={running || !selectedSet} onClick={() => void start()} type="button">
          {running ? "测试中…" : "开始测试"}
        </button>
      </div>
      {selectedSet ? <><p className="mt-sm text-caption-md text-secondary">{selectedSet.description} 共 {selectedSet.caseCount} 条用例。</p><details className="mt-sm rounded-md bg-surface-container-low px-sm py-xs text-caption-md text-secondary"><summary className="cursor-pointer text-caption-bold text-ink">查看测试用例</summary><ul className="mt-xs space-y-xxs pl-md">{selectedSet.cases.map((item) => <li key={item.name}>{item.name}（聚宽 → {item.targetPlatform}）：{item.focus}</li>)}</ul></details></> : null}
      {message ? <p aria-live="polite" className="mt-sm text-caption-md text-secondary">{message}</p> : null}
    </section>

    <section className="rounded-lg border border-steel/40 bg-paper p-md shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-sm"><div><h2 className="text-body-emphasis text-ink">本次结果</h2><p className="mt-xxs text-caption-md text-secondary">{latest ? `运行于 ${formatDate(latest.createdAt)}` : "尚未有测试记录"}</p></div>
        {latest?.totalScore != null ? <div className="text-right"><div className="text-display-xs font-semibold text-ink">{formatScore(latest.totalScore)}</div><div className={`text-caption-md ${scoreChange == null ? "text-secondary" : scoreChange >= 0 ? "text-emerald-700" : "text-bloom-deep"}`}>{scoreChange == null ? "首个基线" : `较上次 ${scoreChange >= 0 ? "+" : ""}${formatScore(scoreChange)}`}</div></div> : null}</div>
      {latest ? <><div className="mt-md grid gap-sm sm:grid-cols-3"><Metric label="通过" value={latest.passCount} tone="good" /><Metric label="警告" value={latest.warnCount} tone="warn" /><Metric label="失败" value={latest.blockCount} tone="bad" /></div>
        <div className="mt-md"><AdminTable><thead><tr><Th>用例</Th><Th>目标平台</Th><Th>得分</Th><Th>状态</Th><Th>简要问题</Th></tr></thead><tbody>{latest.caseResults.map((item) => <tr key={item.id}><Td>{item.caseName}</Td><Td>{item.targetPlatform}</Td><Td>{formatScore(item.score)}</Td><Td><StatusPill tone={tone(item.status)}>{item.status}</StatusPill></Td><Td>{issueText(item.issues)}</Td></tr>)}</tbody></AdminTable></div></> : <Empty text="选择测试集后点击“开始测试”，这里会保留本次结果。" />}
    </section>

    <section className="rounded-lg border border-steel/40 bg-paper p-md shadow-sm"><h2 className="text-body-emphasis text-ink">历史趋势</h2><p className="mt-xxs text-caption-md text-secondary">仅比较相同测试集的记录；得分反映静态质量门禁，不代表收益或实盘效果。</p>
      {trend.length ? <><TrendChart runs={trend} /><AdminTable><thead><tr><Th>时间</Th><Th>版本</Th><Th>模型</Th><Th>总分</Th><Th>通过 / 警告 / 失败</Th></tr></thead><tbody>{runs.map((item) => <tr key={item.id}><Td>{formatDate(item.createdAt)}</Td><Td>{item.skillVersion}</Td><Td>{item.model ?? "-"}</Td><Td>{item.totalScore == null ? "-" : formatScore(item.totalScore)}</Td><Td>{item.passCount} / {item.warnCount} / {item.blockCount}</Td></tr>)}</tbody></AdminTable></> : <Empty text="暂无历史测试记录。" />}
    </section>
  </div>;
}

function Metric({ label, value, tone }: { label: string; value: number; tone: "good" | "warn" | "bad" }) { const colors = { good: "text-emerald-700", warn: "text-amber-700", bad: "text-bloom-deep" }; return <div className="rounded-md bg-surface-container-low px-md py-sm"><div className="text-caption-sm text-secondary">{label}</div><div className={`mt-xxs text-display-xs font-semibold ${colors[tone]}`}>{value}</div></div>; }
function Empty({ text }: { text: string }) { return <p className="mt-md rounded-md bg-surface-container-low px-md py-md text-caption-md text-secondary">{text}</p>; }
function tone(status: string): "good" | "warn" | "bad" { return status === "pass" ? "good" : status === "warn" ? "warn" : "bad"; }
function formatScore(value: number) { return value.toLocaleString("zh-CN", { maximumFractionDigits: 1 }); }
function formatDate(value: string) { return new Intl.DateTimeFormat("zh-CN", { dateStyle: "short", timeStyle: "short" }).format(new Date(value)); }
function issueText(value: unknown) { if (!Array.isArray(value) || value.length === 0) return "-"; const first = value[0]; return typeof first === "object" && first && "message" in first ? String(first.message) : "存在检查问题"; }
function TrendChart({ runs }: { runs: EvalRun[] }) { const points = runs.map((item, index) => `${runs.length === 1 ? 50 : 8 + (84 * index) / (runs.length - 1)},${92 - ((item.totalScore ?? 0) * 0.84)}`).join(" "); return <div className="mt-md rounded-md bg-surface-container-low p-sm"><svg aria-label="总分趋势图" className="h-32 w-full" role="img" viewBox="0 0 100 100" preserveAspectRatio="none"><line x1="0" x2="100" y1="92" y2="92" stroke="currentColor" className="text-steel" strokeWidth="1" /><polyline fill="none" points={points} stroke="currentColor" className="text-primary" strokeWidth="2.5" vectorEffect="non-scaling-stroke" /></svg></div>; }
