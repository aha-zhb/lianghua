"use client";

import { BarChart3, CreditCard, FileText, Gift, LogOut, ShieldCheck } from "lucide-react";

type CreditActionPopoverProps = {
  monthlyExpiresAt?: string | null;
  monthlyPlanName?: string | null;
  onClose: () => void;
  onOpenInvite: () => void;
  onOpenRecharge: () => void;
  onOpenStatement: () => void;
  onLogout: () => void;
  onOpenAdmin: () => void;
  open: boolean;
  paymentFeatureEnabled?: boolean;
  showAdminEntry?: boolean;
  userDisplayName?: string | null;
};

export function CreditActionPopover({
  monthlyExpiresAt = null,
  monthlyPlanName = null,
  onClose,
  onLogout,
  onOpenAdmin,
  onOpenInvite,
  onOpenRecharge,
  onOpenStatement,
  open,
  paymentFeatureEnabled = false,
  showAdminEntry = false,
  userDisplayName = null
}: CreditActionPopoverProps) {
  if (!open) {
    return null;
  }

  const monthlyDate = monthlyExpiresAt ? formatDateOnly(monthlyExpiresAt) : "";
  const monthlyTone = monthlyPlanName === "月卡 Pro" ? "blue" : "green";

  return (
    <>
      <button
        aria-label="关闭积分操作菜单"
        className="fixed inset-0 z-30 cursor-default bg-transparent"
        onClick={onClose}
        type="button"
      />
      <div
        className="absolute bottom-[calc(100%+12px)] left-0 z-40 w-full overflow-hidden rounded-xl border border-outline-variant bg-paper p-xs shadow-modal"
        role="menu"
      >
        <div className="mb-xs flex items-center gap-sm border-b border-steel/30 px-sm py-sm">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-primary text-caption-bold text-on-primary">{(userDisplayName || "我").slice(0, 1).toUpperCase()}</span>
          <div className="min-w-0"><p className="m-0 text-body-emphasis text-ink">{userDisplayName || "账户"}</p><p className="m-0 truncate text-caption-sm text-secondary">{monthlyPlanName && monthlyDate ? `${monthlyPlanName} · ${monthlyDate}` : "查看账户与常用操作"}</p></div>
        </div>
        {paymentFeatureEnabled ? (
          <button
            className="flex w-full items-center gap-sm rounded-lg px-sm py-sm text-left text-body-emphasis text-primary transition-colors hover:bg-primary-soft"
            onClick={onOpenRecharge}
            role="menuitem"
            type="button"
          >
            <CreditCard aria-hidden="true" size={20} strokeWidth={1.8} />
            充值积分
          </button>
        ) : null}
        <button
          className="flex w-full items-center gap-sm rounded-lg px-sm py-sm text-left text-body-emphasis text-secondary transition-colors hover:bg-surface-container-low hover:text-primary"
          onClick={onOpenInvite}
          role="menuitem"
          type="button"
        >
          <Gift aria-hidden="true" size={20} strokeWidth={1.8} />
          邀请好友
        </button>
        <button
          className="flex w-full items-center gap-sm rounded-lg px-sm py-sm text-left text-body-emphasis text-secondary transition-colors hover:bg-surface-container-low hover:text-primary"
          onClick={onOpenStatement}
          role="menuitem"
          type="button"
        >
          <FileText aria-hidden="true" size={20} strokeWidth={1.8} />
          积分流水
        </button>
        {showAdminEntry ? <>
          <div className="lq-credit-menu-divider" aria-hidden="true" />
          <button
            className="flex w-full items-center gap-sm rounded-lg px-sm py-sm text-left text-body-emphasis text-secondary transition-colors hover:bg-surface-container-low hover:text-primary"
            onClick={onOpenAdmin}
            role="menuitem"
            type="button"
          >
            <ShieldCheck aria-hidden="true" size={20} strokeWidth={1.8} />
            管理后台
            <BarChart3 aria-hidden="true" className="ml-auto text-outline" size={17} strokeWidth={1.8} />
          </button>
        </> : null}
        <div className="lq-credit-menu-divider" aria-hidden="true" />
        <button
          className="flex w-full items-center gap-sm rounded-lg px-sm py-sm text-left text-body-emphasis text-secondary transition-colors hover:bg-surface-container-low hover:text-primary"
          onClick={onLogout}
          role="menuitem"
          type="button"
        >
          <LogOut aria-hidden="true" size={20} strokeWidth={1.8} />
          退出登录
        </button>
      </div>
    </>
  );
}

function formatDateOnly(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  })
    .format(date)
    .replace(/\//g, "-");
}
