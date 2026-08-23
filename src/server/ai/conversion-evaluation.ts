import { randomUUID } from "node:crypto";
import { getAiTaskConfig } from "@/server/ai/ai-task-config";
import { runAiProvider } from "@/server/ai/ai-provider";
import { validateGeneratedCodeArtifact } from "@/server/ai/code-artifact";
import { assessConversionQuality } from "@/server/ai/conversion-quality";
import type { AiTask } from "@/server/domain";
import { getPrismaClient } from "@/server/repositories/database/prisma-client";

type GoldenCase = {
  id: string;
  name: string;
  sourcePlatform: "JoinQuant";
  targetPlatform: "QMT" | "PTrade";
  focus: string;
  sourceCode: string;
};

type EvaluationIssue = { id: string; severity: string; message: string };

export const CONVERSION_EVAL_TEST_SETS = [{
  id: "jq-core-v1",
  name: "聚宽核心转换集 v1",
  description: "2 条固定用例，覆盖基础调度、行情数据和下单。",
  cases: [
    {
      id: "jq-qmt-basic-order",
      name: "QMT 基础调度与下单",
      sourcePlatform: "JoinQuant",
      targetPlatform: "QMT",
      focus: "初始化、日频调度、行情与下单",
      sourceCode: [
        "def initialize(context):",
        "    set_benchmark('000300.XSHG')",
        "    run_daily(rebalance, time='09:35')",
        "",
        "def rebalance(context):",
        "    bars = attribute_history('510300.XSHG', 5, '1d', ['close'])",
        "    if bars['close'][-1] > bars['close'].mean():",
        "        order_target_value('510300.XSHG', context.portfolio.total_value)"
      ].join("\n")
    },
    {
      id: "jq-ptrade-basic-order",
      name: "PTrade 基础调度与下单",
      sourcePlatform: "JoinQuant",
      targetPlatform: "PTrade",
      focus: "初始化、日频调度、行情与下单",
      sourceCode: [
        "def initialize(context):",
        "    run_daily(rebalance, time='09:35')",
        "",
        "def rebalance(context):",
        "    price = get_price('000001.XSHE', count=5, frequency='1d', fields=['close'])",
        "    if price['close'].iloc[-1] > price['close'].mean():",
        "        order_target_value('000001.XSHE', 10000)"
      ].join("\n")
    }
  ] satisfies GoldenCase[]
}] as const;

export type ConversionEvalRunSummary = Awaited<ReturnType<typeof listConversionEvalRuns>>[number];

export function getConversionEvalTestSet(testSetId: string) {
  return CONVERSION_EVAL_TEST_SETS.find((item) => item.id === testSetId) ?? null;
}

export async function listConversionEvalRuns(testSetId = CONVERSION_EVAL_TEST_SETS[0].id) {
  return getPrismaClient().conversionEvalRun.findMany({
    where: { testSetId },
    include: { caseResults: { orderBy: { createdAt: "asc" } } },
    orderBy: { createdAt: "desc" },
    take: 20
  });
}

export async function startConversionEvaluation(testSetId: string) {
  const testSet = getConversionEvalTestSet(testSetId);

  if (!testSet) {
    throw new Error("测试集不存在。");
  }

  const db = getPrismaClient();
  const running = await db.conversionEvalRun.findFirst({
    where: { testSetId, status: "RUNNING" },
    select: { id: true }
  });

  if (running) {
    throw new Error("该测试集已有测试在运行，请等待完成后再试。");
  }
  const startedAt = new Date();
  const skillVersion = getAiTaskConfig("code_conversion").skillVersion;
  const run = await db.conversionEvalRun.create({
    data: {
      testSetId,
      skillVersion,
      status: "RUNNING",
      startedAt,
      createdAt: startedAt
    }
  });

  let passCount = 0;
  let warnCount = 0;
  let blockCount = 0;
  let model: string | null = null;
  const scores: number[] = [];

  for (const item of testSet.cases) {
    const createdAt = new Date();
    let status: "pass" | "warn" | "block" = "block";
    let score = 0;
    let issues: EvaluationIssue[] = [];
    let generatedCodeSha: string | null = null;

    try {
      const task = createEvaluationTask(item, run.id, createdAt.toISOString());
      const result = await runAiProvider(task);
      model = model ?? result.model;
      const report = await assessConversionQuality({
        sourcePlatform: item.sourcePlatform,
        targetPlatform: item.targetPlatform,
        sourceCode: item.sourceCode,
        generatedCode: result.generatedCode,
        prompt: task.prompt
      });
      status = report.status;
      score = report.status === "pass" ? 100 : report.status === "warn" ? 70 : 0;
      issues = report.issues;
      generatedCodeSha = result.generatedCode ? validateGeneratedCodeArtifact({ task, code: result.generatedCode }).contentSha256 : null;
    } catch (error) {
      issues = [{ id: "evaluation_provider_failed", severity: "block", message: error instanceof Error ? error.message : "模型调用失败。" }];
    }

    scores.push(score);
    if (status === "pass") passCount += 1;
    else if (status === "warn") warnCount += 1;
    else blockCount += 1;

    await db.conversionEvalCaseResult.create({
      data: { runId: run.id, caseId: item.id, caseName: item.name, targetPlatform: item.targetPlatform, score, status, issues, generatedCodeSha, createdAt }
    });
  }

  return db.conversionEvalRun.update({
    where: { id: run.id },
    data: {
      model,
      status: "SUCCEEDED",
      totalScore: scores.reduce((sum, score) => sum + score, 0) / scores.length,
      passCount,
      warnCount,
      blockCount,
      finishedAt: new Date()
    },
    include: { caseResults: { orderBy: { createdAt: "asc" } } }
  });
}

function createEvaluationTask(item: GoldenCase, runId: string, now: string): AiTask {
  return {
    id: `conversion-eval-${runId}-${item.id}`,
    userId: "conversion-eval-internal",
    conversationId: null,
    type: "code_conversion",
    status: "RUNNING",
    scopeStatus: "in_scope",
    sourcePlatform: item.sourcePlatform,
    targetPlatform: item.targetPlatform,
    prompt: "请完整转换为目标平台可运行策略代码。保留原有调度、数据、下单和参数语义；不要添加收益承诺。",
    inputCode: item.sourceCode,
    inputFileId: null,
    costPoints: 0,
    clientRequestId: `conversion-eval-${randomUUID()}`,
    requestId: `conversion-eval-${randomUUID()}`,
    errorCode: null,
    errorMessage: null,
    startedAt: now,
    finishedAt: null,
    createdAt: now,
    updatedAt: now
  };
}
