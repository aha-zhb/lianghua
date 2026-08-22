import { randomUUID } from "crypto";
import { ensureGuestAiTrial } from "@/server/credits/credit-service";
import { getSession, isConversionGuestSession } from "@/server/auth/session";
import { getRepository, withRepositoryTransaction } from "@/server/repositories";

export type ConversionUser = {
  userId: string;
  isGuest: boolean;
  createdGuest: boolean;
};

export async function resolveGuestAiUser(requestId: string): Promise<ConversionUser> {
  const session = await getSession();

  if (session) {
    if (isConversionGuestSession(session)) {
      const existingGuest = await getRepository().findUserById(session.userId);

      // mock 数据模式重启后会清空内存用户，但浏览器仍可能带着旧游客 Cookie。
      // 此时创建新游客并由调用方刷新 Cookie，避免后续任务落到不存在的 userId。
      if (!existingGuest) {
        return createGuestAiUser(requestId);
      }
    }

    return {
      userId: session.userId,
      isGuest: isConversionGuestSession(session),
      createdGuest: false
    };
  }

  return createGuestAiUser(requestId);
}

async function createGuestAiUser(requestId: string): Promise<ConversionUser> {
  const now = new Date().toISOString();
  const user = await withRepositoryTransaction(async () => {
    const repository = getRepository();
    const suffix = randomUUID().replace(/-/g, "").slice(0, 12);
    const created = await repository.createUser({
      phone: `visitor-${suffix}`,
      displayName: "游客 AI 试用",
      inviteCode: `G${suffix}`,
      referredBy: null,
      createdAt: now,
      lastLoginAt: now
    });

    await ensureGuestAiTrial(created.id, requestId);
    return created;
  });

  return {
    userId: user.id,
    isGuest: true,
    createdGuest: true
  };
}
