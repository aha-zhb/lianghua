import type { NextRequest } from "next/server";
import { registerWithPassword } from "@/server/auth/auth-service";
import { setSessionCookie } from "@/server/auth/session";
import { ok, withApiHandler } from "@/server/http/api-response";
import { getClientIp, getStringField, readJsonObject } from "@/server/http/request";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  return withApiHandler(async (requestId) => {
    const body = await readJsonObject(request);
    const data = await registerWithPassword({ phone: getStringField(body, "phone"), password: getStringField(body, "password"), inviteCode: getStringField(body, "inviteCode", false), acceptedLegal: body.acceptedLegal === true, requestId, requestIp: getClientIp(request), userAgent: request.headers.get("user-agent") });
    const response = ok(data, requestId);
    setSessionCookie(response, data.user.id);
    return response;
  });
}
