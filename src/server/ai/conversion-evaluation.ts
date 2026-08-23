import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { getAiTaskConfig } from "@/server/ai/ai-task-config";
import { runAiProvider } from "@/server/ai/ai-provider";
import { validateGeneratedCodeArtifact } from "@/server/ai/code-artifact";
import { assessConversionQuality } from "@/server/ai/conversion-quality";
import type { AiTask } from "@/server/domain";

type GoldenCase = { id: string; name: string; sourcePlatform: "JoinQuant"; targetPlatform: "QMT" | "PTrade"; focus: string; sourceFile: string };
type EvaluationIssue = { id: string; severity: string; message: string };
export type ConversionEvalCaseResult = { id: string; caseId: string; caseName: string; targetPlatform: string; score: number; status: "pass" | "warn" | "block"; issues: EvaluationIssue[]; generatedCodeSha: string | null; createdAt: string };
export type ConversionEvalRunSummary = { id: string; testSetId: string; skillVersion: string; model: string | null; status: "RUNNING" | "SUCCEEDED"; totalScore: number | null; passCount: number; warnCount: number; blockCount: number; startedAt: string; finishedAt: string | null; createdAt: string; caseResults: ConversionEvalCaseResult[] };

const LOCAL_STORE_PATH = join(process.cwd(), ".lightquant", "conversion-evaluations.json");
const runningTestSets = new Set<string>();

export const CONVERSION_EVAL_TEST_SETS = [{
  id: "jq-core-v1",
  name: "聚宽核心转换集 v1",
  description: "4 条历史真实策略，覆盖 ETF 轮动、网格、止损与小市值策略。",
  cases: [
    { id: "jq-qmt-etf-core-rotation", name: "ETF 核心资产动量轮动", sourcePlatform: "JoinQuant", targetPlatform: "QMT", focus: "日频调度、动量计算、ETF 换仓", sourceFile: "本地文件/01_历史已有策略/量化相关/2024年度精选策略1/3.【回顾3】ETF策略之核心资产轮动.txt" },
    { id: "jq-ptrade-etf-grid", name: "ETF 网格交易策略", sourcePlatform: "JoinQuant", targetPlatform: "PTrade", focus: "分钟行情、网格下单、盘后状态更新", sourceFile: "本地文件/01_历史已有策略/量化相关/2025年度精选策略/84.ETF网格交易策略.txt" },
    { id: "jq-qmt-small-cap-scalping", name: "小市值剥头皮策略", sourcePlatform: "JoinQuant", targetPlatform: "QMT", focus: "分钟数据、涨跌停过滤、基本面筛选、定时买卖", sourceFile: "本地文件/01_历史已有策略/量化相关/2024年度精选策略1/20.有赚就好-小市值剥头皮改进 2年3.86%回撤.txt" },
    { id: "jq-ptrade-etf-stop-loss", name: "带止损的核心资产轮动", sourcePlatform: "JoinQuant", targetPlatform: "PTrade", focus: "双时点调度、ETF 轮动、止损与仓位控制", sourceFile: "本地文件/01_历史已有策略/量化相关/聚宽2026年精选/22带上止损的核心资产轮动才更安心，低回撤，高收益率.txt" }
  ] satisfies GoldenCase[]
}] as const;

export function getConversionEvalTestSet(testSetId: string) {
  return CONVERSION_EVAL_TEST_SETS.find((item) => item.id === testSetId) ?? null;
}

export async function listConversionEvalRuns(testSetId = CONVERSION_EVAL_TEST_SETS[0].id) {
  const runs = await readLocalRuns();
  return runs.filter((item) => item.testSetId === testSetId).sort((left, right) => right.createdAt.localeCompare(left.createdAt)).slice(0, 20);
}

export async function startConversionEvaluation(testSetId: string) {
  const testSet = getConversionEvalTestSet(testSetId);
  if (!testSet) throw new Error("测试集不存在。");
  if (runningTestSets.has(testSetId)) throw new Error("该测试集已有测试在运行，请等待完成后再试。");

  runningTestSets.add(testSetId);
  const now = new Date().toISOString();
  const run: ConversionEvalRunSummary = {
    id: randomUUID(), testSetId, skillVersion: getAiTaskConfig("code_conversion").skillVersion, model: null,
    status: "RUNNING", totalScore: null, passCount: 0, warnCount: 0, blockCount: 0,
    startedAt: now, finishedAt: null, createdAt: now, caseResults: []
  };

  try {
    for (const item of testSet.cases) {
      const sourceCode = await readHistoricalSource(item);
      const result = await evaluateCase(item, sourceCode, run);
      run.caseResults.push(result);
      if (result.status === "pass") run.passCount += 1;
      else if (result.status === "warn") run.warnCount += 1;
      else run.blockCount += 1;
    }
    run.totalScore = run.caseResults.reduce((sum, item) => sum + item.score, 0) / run.caseResults.length;
    run.status = "SUCCEEDED";
    run.finishedAt = new Date().toISOString();
    const runs = await readLocalRuns();
    await writeLocalRuns([run, ...runs.filter((item) => item.id !== run.id)].slice(0, 100));
    return run;
  } finally {
    runningTestSets.delete(testSetId);
  }
}

async function evaluateCase(item: GoldenCase, sourceCode: string, run: ConversionEvalRunSummary): Promise<ConversionEvalCaseResult> {
  const createdAt = new Date().toISOString();
  let status: ConversionEvalCaseResult["status"] = "block";
  let score = 0;
  let issues: EvaluationIssue[] = [];
  let generatedCodeSha: string | null = null;

  try {
    const task = createEvaluationTask(item, sourceCode, run.id, createdAt);
    const result = await runAiProvider(task);
    run.model = run.model ?? result.model;
    const report = await assessConversionQuality({ sourcePlatform: item.sourcePlatform, targetPlatform: item.targetPlatform, sourceCode, generatedCode: result.generatedCode, prompt: task.prompt });
    status = report.status;
    score = status === "pass" ? 100 : status === "warn" ? 70 : 0;
    issues = report.issues;
    generatedCodeSha = result.generatedCode ? validateGeneratedCodeArtifact({ task, code: result.generatedCode }).contentSha256 : null;
  } catch (error) {
    issues = [{ id: "evaluation_provider_failed", severity: "block", message: error instanceof Error ? error.message : "模型调用失败。" }];
  }

  return { id: randomUUID(), caseId: item.id, caseName: item.name, targetPlatform: item.targetPlatform, score, status, issues, generatedCodeSha, createdAt };
}

async function readLocalRuns(): Promise<ConversionEvalRunSummary[]> {
  try {
    const raw = await readFile(LOCAL_STORE_PATH, "utf8");
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value as ConversionEvalRunSummary[] : [];
  } catch (error) {
    if (isMissingFileError(error)) return [];
    throw error;
  }
}

async function writeLocalRuns(runs: ConversionEvalRunSummary[]) {
  await mkdir(dirname(LOCAL_STORE_PATH), { recursive: true });
  const temporaryPath = `${LOCAL_STORE_PATH}.${randomUUID()}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify(runs, null, 2)}\n`, "utf8");
  await rename(temporaryPath, LOCAL_STORE_PATH);
}

function isMissingFileError(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";
}

async function readHistoricalSource(item: GoldenCase) {
  try {
    return await readFile(join(process.cwd(), item.sourceFile), "utf8");
  } catch {
    throw new Error(`测试用例源文件不可读取：${item.name}`);
  }
}

function createEvaluationTask(item: GoldenCase, sourceCode: string, runId: string, now: string): AiTask {
  return { id: `conversion-eval-${runId}-${item.id}`, userId: "conversion-eval-internal", conversationId: null, type: "code_conversion", status: "RUNNING", scopeStatus: "in_scope", sourcePlatform: item.sourcePlatform, targetPlatform: item.targetPlatform, prompt: "请完整转换为目标平台可运行策略代码。保留原有调度、数据、下单和参数语义；不要添加收益承诺。", inputCode: sourceCode, inputFileId: null, costPoints: 0, clientRequestId: `conversion-eval-${randomUUID()}`, requestId: `conversion-eval-${randomUUID()}`, errorCode: null, errorMessage: null, startedAt: now, finishedAt: null, createdAt: now, updatedAt: now };
}
