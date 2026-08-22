"use client";

import Image from "next/image";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, CircleDollarSign, LockKeyhole, Phone, X } from "lucide-react";

type CurrentUserData = {
  user: {
    id: string;
    phone: string;
    displayName: string;
    inviteCode: string;
    status: string;
    createdAt: string;
    lastLoginAt: string;
  };
  creditAccount: {
    balance: number;
    totalEarned: number;
    totalSpent: number;
    version: number;
    updatedAt: string;
  };
  membership?: {
    betaVip?: {
      active: boolean;
      startsAt: string | null;
      endsAt: string | null;
      label: string;
    };
  } | null;
  inviteReward?: {
    granted: boolean;
    inviterUserId: string | null;
    points: number;
    duplicated: boolean;
  };
};

type ApiResponse<T> =
  | {
      success: true;
      data: T;
      requestId: string;
    }
  | {
      success: false;
      error: {
        code: string;
        message: string;
      };
      requestId: string;
    };

type LoginModalProps = {
  initialInviteCode?: string | null;
  open: boolean;
  onClose: () => void;
  onLoginSuccess: (data: CurrentUserData) => void;
};

export function LoginModal({ onClose, onLoginSuccess, open }: LoginModalProps) {
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [registering, setRegistering] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [acceptedLegal, setAcceptedLegal] = useState(false);
  const [legalError, setLegalError] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  useEffect(() => {
    if (open) {
      setAcceptedLegal(false);
      setLegalError("");
    }
  }, [open]);

  if (!open) {
    return null;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!acceptedLegal) {
      setLegalError("请先阅读并同意用户协议和隐私政策");
      return;
    }

    setLegalError("");
    setLoggingIn(true);

    try {
      const response = await fetch(registering ? "/api/v1/auth/register" : "/api/v1/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          phone,
          password: password || undefined,
          acceptedLegal
        })
      });
      const payload = (await response.json()) as ApiResponse<CurrentUserData>;

      if (!payload.success) {
        setError(payload.error.message);
        return;
      }

      onLoginSuccess(payload.data);
    } catch {
      setError("登录失败，请稍后再试");
    } finally {
      setLoggingIn(false);
    }
  }

  return (
    <div className="lq-modal-backdrop" role="presentation">
      <section aria-labelledby="login-modal-title" aria-modal="true" className="lq-modal" role="dialog">
        <button aria-label="关闭登录弹窗" className="lq-icon-button lq-modal-close" onClick={onClose} type="button">
          <X aria-hidden="true" size={18} />
        </button>

        <div className="lq-modal-head">
          <Image
            alt="LightQuant LQ logo"
            className="lq-modal-logo"
            height={34}
            priority
            src="/lightquant/lightquant-app-icon.png"
            width={34}
          />
          <h2 className="lq-modal-title" id="login-modal-title">
            登录 / 注册
          </h2>
          <p className="lq-modal-subtitle">
            <CircleDollarSign aria-hidden="true" size={14} />
            使用手机号和密码登录；新用户可直接注册
          </p>
        </div>

        <form className="lq-form" onSubmit={handleSubmit}>
          <label className="lq-field-group" htmlFor="login-phone">
            <span className="lq-field-label">手机号</span>
            <span className="lq-field">
              <Phone aria-hidden="true" size={16} />
              <input
                autoComplete="tel"
                id="login-phone"
                name="phone"
                onChange={(event) => setPhone(event.target.value)}
                placeholder="请输入手机号"
                type="tel"
                value={phone}
              />
            </span>
          </label>

          <label className="lq-field-group" htmlFor="login-password">
            <span className="lq-field-label">密码</span>
            <span className="lq-field">
              <LockKeyhole aria-hidden="true" size={16} />
              <input autoComplete={registering ? "new-password" : "current-password"} id="login-password" minLength={8} onChange={(event) => setPassword(event.target.value)} placeholder="8-128 位密码" required type="password" value={password} />
            </span>
          </label>

          <div className="lq-legal-consent">
            <div className="lq-legal-consent-line">
              <label className="lq-legal-consent-check">
                <input
                  checked={acceptedLegal}
                  onChange={(event) => {
                    setAcceptedLegal(event.target.checked);

                    if (event.target.checked) {
                      setLegalError("");
                    }
                  }}
                  type="checkbox"
                />
                <span>我已阅读并同意</span>
              </label>
              <a href="/legal/user-agreement" rel="noreferrer" target="_blank">
                《用户协议》
              </a>
              <span>和</span>
              <a href="/legal/privacy-policy" rel="noreferrer" target="_blank">
                《隐私政策》
              </a>
            </div>
            {legalError ? <div className="lq-legal-consent-error">{legalError}</div> : null}
          </div>

          {message ? <div className="lq-modal-message">{message}</div> : null}
          {error ? <div className="lq-modal-error">{error}</div> : null}

          <button className="lq-modal-primary" disabled={loggingIn} type="submit">
            <ArrowRight aria-hidden="true" size={17} />
            {loggingIn ? "处理中..." : registering ? "注册并登录" : "登录"}
          </button>
          <button className="lq-code-button" onClick={() => setRegistering((value) => !value)} type="button">
            {registering ? "已有账号？去登录" : "没有账号？注册"}
          </button>
        </form>

      </section>
    </div>
  );
}
