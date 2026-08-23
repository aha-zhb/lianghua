import type { NextRequest } from "next/server";
import { startConversionEvaluation } from "@/server/ai/conversion-evaluation";
import { requireLocalConversionEvaluationUser } from "@/server/admin/local-conversion-evaluation-auth";
import { ok, withApiHandler } from "@/server/http/api-response";
import { getStringField, readJsonObject } from "@/server/http/request";
import { isLocalConversionEvaluationEnabled } from "@/server/env";
import { ApiError } from "@/server/http/api-response";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return withApiHandler(async (requestId) => {
    if (!isLocalConversionEvaluationEnabled()) {
      throw new ApiError("NOT_FOUND", "资源不存在", 404);
    }
    await requireLocalConversionEvaluationUser();
    const body = await readJsonObject(request);
    const testSetId = getStringField(body, "testSetId");
    return ok(await startConversionEvaluation(testSetId), requestId);
  });
}
