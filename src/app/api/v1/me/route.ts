import { getCurrentUserProfile } from "@/server/auth/auth-service";
import { getSession, isConversionGuestSession } from "@/server/auth/session";
import { ApiError, ok, withApiHandler } from "@/server/http/api-response";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return withApiHandler(async (requestId) => {
    const session = await getSession();
    const userId = session?.userId ?? null;

    if (!userId || isConversionGuestSession(session)) {
      throw new ApiError("UNAUTHORIZED", "请先登录", 401);
    }

    return ok(await getCurrentUserProfile(userId), requestId);
  });
}
