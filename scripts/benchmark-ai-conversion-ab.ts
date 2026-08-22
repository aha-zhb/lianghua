import { readFile } from "node:fs/promises";
import path from "node:path";
import { getAiTaskConfig } from "../src/server/ai/ai-task-config";
import { retrieveApiDocumentContext } from "../src/server/ai/api-document-retrieval";
import { assessConversionQuality } from "../src/server/ai/conversion-quality";
import { runOpenAiCompatibleProviderStream } from "../src/server/ai/providers/openai-compatible-provider";
import { getAiSkill } from "../src/server/ai/skills";
import type { AiTask } from "../src/server/domain";
import type { AiProviderInput } from "../src/server/ai/providers/types";

const MODELS = ["deepseek-v4-pro", "deepseek-v4-flash"] as const;
const DEFAULT_FIXTURE = "本地测试策略/输出的策略/红利_QMT.txt";

void main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});

async function main() {
  const apiKey = process.env.LIGHTQUANT_BENCHMARK_API_KEY?.trim() ||
    process.env.LIGHTQUANT_AI_API_KEY?.trim() ||
    process.env.DEEPSEEK_API_KEY?.trim();

  if (!apiKey) {
    throw new Error("缺少 LIGHTQUANT_BENCHMARK_API_KEY；基准脚本不会读取 .env.local，请从安全的运行环境显式注入测试 Key。");
  }

  const baseUrl = process.env.LIGHTQUANT_BENCHMARK_BASE_URL?.trim() || "https://api.deepseek.com";
  const iterations = readIterations(process.env.LIGHTQUANT_BENCHMARK_ITERATIONS);
  const fixturePath = path.resolve(process.cwd(), process.env.LIGHTQUANT_BENCHMARK_FIXTURE?.trim() || DEFAULT_FIXTURE);
  const sourceCode = await readFile(fixturePath, "utf8");
  const results: BenchmarkResult[] = [];

  console.log(JSON.stringify({
    event: "benchmark_start",
    fixture: path.relative(process.cwd(), fixturePath),
    sourceCharacters: sourceCode.length,
    sourceLines: sourceCode.split(/\r?\n/).length,
    iterations,
    models: MODELS,
    thinkingMode: getAiTaskConfig("code_conversion").thinkingMode,
    note: "源码和 API Key 不会写入日志"
  }));

  for (let iteration = 1; iteration <= iterations; iteration += 1) {
    const order = iteration % 2 === 1 ? MODELS : [...MODELS].reverse();

    for (const model of order) {
      const result = await runCase({ apiKey, baseUrl, model, sourceCode, iteration });
      results.push(result);
      console.log(JSON.stringify({ event: "benchmark_case", ...result }));
    }
  }

  console.log(JSON.stringify({
    event: "benchmark_summary",
    results: MODELS.map((model) => summarize(model, results.filter((item) => item.model === model)))
  }, null, 2));
}

async function runCase(input: {
  apiKey: string;
  baseUrl: string;
  model: typeof MODELS[number];
  sourceCode: string;
  iteration: number;
}): Promise<BenchmarkResult> {
  const task = createTask(input.model, input.iteration, input.sourceCode);
  const config = getAiTaskConfig(task.type);
  const skill = getAiSkill(task.type);
  const startedAt = Date.now();
  const apiDocumentContext = await retrieveApiDocumentContext({
    task,
    config,
    skill,
    modelMaxOutputTokens: 393216
  });
  const providerInput: AiProviderInput = {
    task,
    config,
    skill,
    apiDocumentContext
  };
  const stream = await runOpenAiCompatibleProviderStream(providerInput, {
    runtimeConfig: {
      provider: "deepseek",
      baseUrl: input.baseUrl,
      apiKey: input.apiKey,
      model: input.model,
      modelMaxOutputTokens: 393216,
      supportsVision: false,
      source: "env",
      activeProfileId: null,
      activeProfileName: null,
      apiKeyEnvName: "LIGHTQUANT_AI_API_KEY",
      apiKeySecretId: null,
      apiKeySource: "env"
    }
  });
  const quality = await assessConversionQuality({
    sourcePlatform: task.sourcePlatform,
    targetPlatform: task.targetPlatform,
    sourceCode: task.inputCode ?? "",
    generatedCode: stream.result.generatedCode,
    finalAnswerMarkdown: stream.finalAnswerMarkdown,
    prompt: task.prompt
  });
  const report = readRecord(stream.result.reportJson);

  return {
    iteration: input.iteration,
    model: input.model,
    durationMs: Date.now() - startedAt,
    retrievalDurationMs: apiDocumentContext.metadata.retrievalDurationMs,
    documentCharacters: apiDocumentContext.metadata.documentContextCharacterCount,
    promptTokens: stream.result.tokenUsage.promptTokens,
    completionTokens: stream.result.tokenUsage.completionTokens,
    totalTokens: stream.result.tokenUsage.totalTokens,
    outputTokenLimit: readNumber(report?.outputTokenLimit),
    generatedCodeCharacters: stream.result.generatedCode?.length ?? 0,
    finishReason: readText(report?.finishReason) ?? readText(report?.finish_reason),
    qualityStatus: quality.status,
    blockingIssueCount: quality.issues.filter((issue) => issue.severity === "block").length,
    warningIssueCount: quality.issues.filter((issue) => issue.severity === "warn").length
  };
}

function createTask(model: string, iteration: number, inputCode: string): AiTask {
  const now = new Date().toISOString();

  return {
    id: `benchmark-${model}-${iteration}`,
    userId: "benchmark-user",
    conversationId: null,
    type: "code_conversion",
    status: "RUNNING",
    scopeStatus: "in_scope",
    sourcePlatform: "QMT 内置 Python",
    targetPlatform: "PTrade",
    prompt: "保持原策略意图、选股、买卖、仓位、调度与风控语义，将完整策略转换为可运行的 PTrade 代码。",
    inputCode,
    inputFileId: null,
    costPoints: 0,
    clientRequestId: `benchmark-client-${model}-${iteration}`,
    requestId: `benchmark-request-${model}-${iteration}`,
    errorCode: null,
    errorMessage: null,
    startedAt: now,
    finishedAt: null,
    createdAt: now,
    updatedAt: now
  };
}

type BenchmarkResult = {
  iteration: number;
  model: typeof MODELS[number];
  durationMs: number;
  retrievalDurationMs: number;
  documentCharacters: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  outputTokenLimit: number | null;
  generatedCodeCharacters: number;
  finishReason: string | null;
  qualityStatus: "pass" | "warn" | "block";
  blockingIssueCount: number;
  warningIssueCount: number;
};

function summarize(model: typeof MODELS[number], items: BenchmarkResult[]) {
  const durations = items.map((item) => item.durationMs).sort((a, b) => a - b);

  return {
    model,
    runs: items.length,
    medianDurationMs: median(durations),
    averageDurationMs: Math.round(average(durations)),
    averagePromptTokens: Math.round(average(items.map((item) => item.promptTokens))),
    averageCompletionTokens: Math.round(average(items.map((item) => item.completionTokens))),
    quality: {
      pass: items.filter((item) => item.qualityStatus === "pass").length,
      warn: items.filter((item) => item.qualityStatus === "warn").length,
      block: items.filter((item) => item.qualityStatus === "block").length
    }
  };
}

function readIterations(value: string | undefined) {
  const parsed = Number(value ?? "3");
  return Number.isInteger(parsed) && parsed > 0 && parsed <= 10 ? parsed : 3;
}

function average(values: number[]) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function median(values: number[]) {
  if (!values.length) return 0;
  const middle = Math.floor(values.length / 2);
  return values.length % 2 === 1 ? values[middle] : Math.round((values[middle - 1] + values[middle]) / 2);
}

function readRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function readNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function readText(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}
