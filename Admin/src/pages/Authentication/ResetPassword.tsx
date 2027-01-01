import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import AuthSplitLayout from "../../components/AuthSplitLayout";
import AuthField from "../../components/AuthField";
import Logo from "../../components/Logo";

const BACKEND_URL = String(import.meta.env.VITE_BACKEND_URL || "").replace(/\/$/, "");
const MIN_PASSWORD = 8;

/** Opened from the "Reset your DevFlow password" email: /auth-reset-password?token=... */
const ResetPassword = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (password.length < MIN_PASSWORD) return setError(`Use at least ${MIN_PASSWORD} characters.`);
    if (password !== confirm) return setError("The passwords don't match.");
    setLoading(true);
    try {
      const res = await fetch(`${BACKEND_URL}/auth/reset-password`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data?.error === "string" && data.error.includes(" ") ? data.error : "Could not reset your password.");
        return;
      }
      setDone(true);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitLayout>
      <div className="auth-card__header auth-card__header--tight">
        <Logo size={48} title="DevFlow" className="auth-card__logo" />
        <h1 className="auth-card__title">Choose a new password</h1>
        <p className="auth-card__subtitle">Set a new password for your DevFlow account.</p>
      </div>

      {!token && (
        <p className="auth-card__notice auth-card__notice--error" role="alert">
          This reset link is incomplete. Request a new one.
        </p>
      )}
      {error && (
        <p className="auth-card__notice auth-card__notice--error" role="alert">
          {error}
        </p>
      )}
      {done ? (
        <>
          <p className="auth-card__notice auth-card__notice--success" role="status">
            Your password has been changed.
          </p>
          <Link to="/auth-login" className="auth-pill auth-pill--primary">
            Sign in
          </Link>
        </>
      ) : (
        <form className="auth-card__form" onSubmit={onSubmit} noValidate>
          <div className="auth-card__fields">
            <AuthField
              id="new-password"
              label="New password"
              type="password"
              autoComplete="new-password"
              placeholder={`New password, at least ${MIN_PASSWORD} characters`}
              value={password}
              onChange={e => setPassword(e.target.value)}
            />
            <AuthField
              id="confirm-password"
              label="Confirm new password"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={e => setConfirm(e.target.value)}
            />
          </div>
          <button type="submit" className="auth-pill auth-pill--primary auth-card__submit" disabled={!token || loading}>
            {loading ? "Saving..." : "Save new password"}
          </button>
        </form>
      )}

      <p className="auth-card__footer">
        Link expired?
        <Link to="/auth-recoverpw" className="auth-card__footer-link">
          Send a new one
        </Link>
      </p>
    </AuthSplitLayout>
  );
};

export default ResetPassword;
