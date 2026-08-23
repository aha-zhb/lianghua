import { getAiModelMaxOutputTokens, ServerConfigError } from "@/server/env";
import type { AiTask } from "@/server/domain";
import { getAiTaskConfig } from "@/server/ai/ai-task-config";
import { resolveAiRuntimeConfig, type AiRuntimeConfig } from "@/server/ai/ai-runtime-config";
import { getAiSkill } from "@/server/ai/skills";
import { ApiError } from "@/server/http/api-response";
import { runChunkedCodeProcessing, shouldUseChunkedCodeProcessing } from "@/server/ai/code-chunking";
import { runMockAiProvider, runMockAiProviderStream } from "@/server/ai/providers/mock-provider";
import { runOpenAiCompatibleProvider, runOpenAiCompatibleProviderStream } from "@/server/ai/providers/openai-compatible-provider";
import type { AiProviderAttachment, AiProviderInput, AiProviderResult, AiProviderStreamCallbacks, AiProviderStreamResult } from "@/server/ai/providers/types";
import { ApiDocumentKnowledgeBaseError, retrieveApiDocumentContext } from "@/server/ai/api-document-retrieval";
import { formatProviderResultAsMarkdown } from "@/server/ai/streaming-markdown-result";
import {
  withConversationStrategyCodeMetadata,
  type ConversationStrategyCodeArtifact
} from "@/server/ai/conversation-strategy-code";

export async function runAiProvider(
  task: AiTask,
  conversationContext?: string,
  progressReporter?: AiProviderInput["progressReporter"],
  attachments?: AiProviderAttachment[],
  referenceStrategyCode?: ConversationStrategyCodeArtifact
): Promise<AiProviderResult> {
  const skill = getAiSkill(task.type);
  const config = getAiTaskConfig(task.type);
  const runtimeConfig = applyTaskModelRouting(await readRuntimeConfig(), config);

  if (shouldUseChunkedCodeProcessing({ task, config })) {
    const input = createChunkingInput({
      task,
      skill,
      config,
      conversationContext,
      referenceStrategyCode,
      attachments,
      progressReporter
    });

    return withConversationStrategyCodeMetadata(
      await runChunkedCodeProcessing(input, async (chunkInput) => runSingleAiProvider(runtimeConfig, {
        ...chunkInput,
        apiDocumentContext: await readApiDocumentContext({
          task: chunkInput.task,
          skill: chunkInput.skill,
          config: chunkInput.config,
          conversationContext: buildApiRetrievalContext(chunkInput.conversationContext, chunkInput.referenceStrategyCode),
          modelMaxOutputTokens: runtimeConfig.modelMaxOutputTokens
        })
      })),
      referenceStrategyCode
    );
  }

  const apiDocumentContext = await readApiDocumentContext({
    task,
    skill,
    config,
    conversationContext: buildApiRetrievalContext(conversationContext, referenceStrategyCode),
    modelMaxOutputTokens: runtimeConfig.modelMaxOutputTokens
  });
  const input = {
    task,
    skill,
    config,
    conversationContext,
    referenceStrategyCode,
    attachments,
    apiDocumentContext,
    progressReporter
  };

  return withConversationStrategyCodeMetadata(
    await runSingleAiProvider(runtimeConfig, input),
    referenceStrategyCode
  );
}

export async function runAiProviderStream(
  task: AiTask,
  conversationContext?: string,
  callbacks?: AiProviderStreamCallbacks,
  attachments?: AiProviderAttachment[],
  referenceStrategyCode?: ConversationStrategyCodeArtifact,
  progressReporter?: AiProviderInput["progressReporter"],
  abortSignal?: AbortSignal
): Promise<AiProviderStreamResult> {
  const skill = getAiSkill(task.type);
  const config = getAiTaskConfig(task.type);
  const runtimeConfig = applyTaskModelRouting(await readRuntimeConfig(), config);

  if (shouldUseChunkedCodeProcessing({ task, config })) {
    const input = createChunkingInput({
      task,
      skill,
      config,
      conversationContext,
      referenceStrategyCode,
      attachments,
      progressReporter,
      abortSignal
    });
    const result = withConversationStrategyCodeMetadata(
      await runChunkedCodeProcessing(input, async (chunkInput) => runSingleAiProvider(runtimeConfig, {
        ...chunkInput,
        apiDocumentContext: await readApiDocumentContext({
          task: chunkInput.task,
          skill: chunkInput.skill,
          config: chunkInput.config,
          conversationContext: buildApiRetrievalContext(chunkInput.conversationContext, chunkInput.referenceStrategyCode),
          modelMaxOutputTokens: runtimeConfig.modelMaxOutputTokens
        })
      })),
      referenceStrategyCode
    );

    return {
      result,
      visibleThinking: "",
      finalAnswerMarkdown: formatProviderResultAsMarkdown(result, task)
    };
  }

  const apiDocumentContext = await readApiDocumentContext({
    task,
    skill,
    config,
    conversationContext: buildApiRetrievalContext(conversationContext, referenceStrategyCode),
    modelMaxOutputTokens: runtimeConfig.modelMaxOutputTokens
  });
  const input = {
    task,
    skill,
    config,
    conversationContext,
    referenceStrategyCode,
    attachments,
    apiDocumentContext,
    progressReporter,
    abortSignal
  };

  if (runtimeConfig.provider === "mock") {
    const stream = await runMockAiProviderStream(input, callbacks, {
      model: runtimeConfig.model
    });

    return {
      ...stream,
      result: withConversationStrategyCodeMetadata(stream.result, referenceStrategyCode)
    };
  }

  const stream = await runOpenAiCompatibleProviderStream(input, {
    runtimeConfig
  }, callbacks);

  return {
    ...stream,
    result: withConversationStrategyCodeMetadata(stream.result, referenceStrategyCode)
  };
}

function createChunkingInput(input: Omit<AiProviderInput, "apiDocumentContext">): AiProviderInput {
  return {
    ...input,
    // 分段任务会在每个代码段内重新检索文档；此占位值不会进入模型请求。
    apiDocumentContext: {
      text: "",
      metadata: {
        taskId: input.task.id,
        taskType: input.task.type,
        sourcePlatform: input.task.sourcePlatform,
        targetPlatform: input.task.targetPlatform,
        detectedApiNames: [],
        matchedSymbolCount: 0,
        matchedChunkCount: 0,
        normalizedFallbackCount: 0,
        includedApiNames: [],
        documentContextCharacterCount: 0,
        estimatedDocumentTokens: 0,
        documentCompressionApplied: false,
        retrievalDurationMs: 0,
        documentBudgetCharacters: 0,
        outputTokenReserve: 0,
        officialGuidanceCount: 0,
        historicalGuidanceCount: 0
      }
    }
  };
}

function runSingleAiProvider(runtimeConfig: AiRuntimeConfig, input: AiProviderInput) {
  if (runtimeConfig.provider === "mock") {
    return runMockAiProvider(input, {
      model: runtimeConfig.model
    });
  }

  return runOpenAiCompatibleProvider(input, {
    runtimeConfig
  });
}

export function applyTaskModelRouting(runtimeConfig: AiRuntimeConfig, config: ReturnType<typeof getAiTaskConfig>): AiRuntimeConfig {
  const modelOverride = runtimeConfig.provider === "deepseek"
    ? config.deepseekModelOverride?.trim()
    : "";

  if (!modelOverride || modelOverride === runtimeConfig.model) {
    return runtimeConfig;
  }

  return {
    ...runtimeConfig,
    model: modelOverride,
    modelMaxOutputTokens: getAiModelMaxOutputTokens(runtimeConfig.provider, modelOverride)
  };
}

async function readRuntimeConfig() {
  try {
    return await resolveAiRuntimeConfig();
  } catch (error) {
    if (error instanceof ServerConfigError) {
      throw new ApiError("AI_PROVIDER_CONFIG_ERROR", "AI 服务配置不可用", 500);
    }

    throw error;
  }
}

async function readApiDocumentContext(input: Parameters<typeof retrieveApiDocumentContext>[0]) {
  try {
    return await retrieveApiDocumentContext(input);
  } catch (error) {
    if (error instanceof ApiDocumentKnowledgeBaseError) {
      throw new ApiError("AI_PROVIDER_CONFIG_ERROR", "API 文档知识库配置不可用", 500);
    }

    throw error;
  }
}

function buildApiRetrievalContext(
  conversationContext?: string,
  referenceStrategyCode?: ConversationStrategyCodeArtifact
) {
  const referenceCode = referenceStrategyCode?.source === "current_input"
    ? undefined
    : referenceStrategyCode?.code;

  return [conversationContext, referenceCode].filter(Boolean).join("\n\n") || undefined;
}
