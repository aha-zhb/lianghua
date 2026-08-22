import type { NextRequest } from "next/server";
import { loginWithPassword, loginWithSmsCode } from "@/server/auth/auth-service";
import { setSessionCookie } from "@/server/auth/session";
import { ok, withApiHandler } from "@/server/http/api-response";
import { getClientIp, getStringField, readJsonObject } from "@/server/http/request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return withApiHandler(async (requestId) => {
    const body = await readJsonObject(request);
    const password = getStringField(body, "password", false);
    const data = password ? await loginWithPassword({ phone: getStringField(body, "phone"), password }) : await loginWithSmsCode({
      phone: getStringField(body, "phone"),
      code: getStringField(body, "code"),
      inviteCode: getStringField(body, "inviteCode", false),
      requestId,
      acceptedLegal: body.acceptedLegal === true,
      requestIp: getClientIp(request),
      userAgent: request.headers.get("user-agent")
    });
    const response = ok(data, requestId);

    setSessionCookie(response, data.user.id);

    return response;
  });
}
