import { getSessionUserId } from "@/server/auth/session";
import { isLocalConversionEvaluationEnabled } from "@/server/env";
import { ApiError } from "@/server/http/api-response";

// This release-check feature is intentionally available to any signed-in local user.
// Production is rejected before this check and retains the normal admin boundary.
export async function requireLocalConversionEvaluationUser() {
  if (!isLocalConversionEvaluationEnabled()) {
    throw new ApiError("NOT_FOUND", "资源不存在", 404);
  }

  const userId = await getSessionUserId();
  if (!userId) {
    throw new ApiError("UNAUTHORIZED", "请先登录", 401);
  }

  return { user: { id: userId, phone: "本地账号" } };
}
