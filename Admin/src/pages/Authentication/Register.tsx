import React, { useState } from "react";
import classnames from "classnames";
import { Link, Navigate } from "react-router-dom";
import { createSelector } from "reselect";

// assets
import logo from "../../assets/login-icons/Devflow-Logo.png";
import eyeIcon from "../../assets/images/auth-login/eye.svg";

// hooks
import { useProfile, useRedux } from "../../hooks/index";
// actions
import { registerUser } from "../../redux/actions";

import AuthSplitLayout from "../../components/AuthSplitLayout";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PASSWORD_RULES = [
  { label: "8 characters", test: (value: string) => value.length >= 8 },
  { label: "At least 1 number", test: (value: string) => /\d/.test(value) },
  {
    label: "At least 1 lowercase and uppercase",
    test: (value: string) => /[a-z]/.test(value) && /[A-Z]/.test(value),
  },
];

const Register = () => {
  const { dispatch, useAppSelector } = useRedux();
  const registerState = createSelector(
    (state: any) => state.Register,
    state => ({
      user: state.user,
      registrationError: state.registrationError,
      regLoading: state.loading,
    }),
  );
  const { user, registrationError, regLoading } = useAppSelector(registerState);

  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const { userProfile, loading } = useProfile();
  if (userProfile && !loading) {
    return <Navigate to={{ pathname: "/dashboard" }} />;
  }

  const passwordChecks = PASSWORD_RULES.map(rule => ({ ...rule, met: rule.test(password) }));
  const canSubmit =
    EMAIL_PATTERN.test(email.trim()) &&
    name.trim().length > 0 &&
    passwordChecks.every(check => check.met) &&
    acceptedTerms &&
    !regLoading;

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    dispatch(registerUser({ email: email.trim(), username: name.trim(), password }));
  };

  return (
    <AuthSplitLayout>
      <div className="auth-card__header">
        <img src={logo} alt="DevFlow" className="auth-card__logo" />
        <h1 className="auth-card__title">Create an account</h1>
      </div>

      {user ? (
        <p className="auth-card__notice auth-card__notice--success" role="status">
          Account created. Check your inbox to confirm your email, then log in.
        </p>
      ) : null}
      {registrationError ? (
        <p className="auth-card__notice auth-card__notice--error" role="alert">
          {String(registrationError)}
        </p>
      ) : null}

      <form className="auth-card__form" onSubmit={onSubmit} noValidate>
        <div className="auth-card__fields">
          <label className="visually-hidden" htmlFor="register-email">
            Email
          </label>
          <input
            id="register-email"
            type="email"
            className="auth-pill auth-pill--input"
            placeholder="e.g., name@company.com"
            autoComplete="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
          />

          <label className="visually-hidden" htmlFor="register-name">
            Full name
          </label>
          <input
            id="register-name"
            type="text"
            className="auth-pill auth-pill--input"
            placeholder="e.g., Priya Sharma"
            autoComplete="name"
            value={name}
            onChange={e => setName(e.target.value)}
          />

          <div className="auth-pill auth-pill--input auth-pill--with-action">
            <label className="visually-hidden" htmlFor="register-password">
              Password
            </label>
            <input
              id="register-password"
              type={showPassword ? "text" : "password"}
              placeholder="Create a password"
              autoComplete="new-password"
              aria-describedby="register-password-rules"
              value={password}
              onChange={e => setPassword(e.target.value)}
            />
            <button
              type="button"
              className="auth-pill__action"
              onClick={() => setShowPassword(shown => !shown)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
            >
              {showPassword ? (
                <i className="bx bx-hide" />
              ) : (
                <img src={eyeIcon} alt="" width="16" height="16" />
              )}
            </button>
          </div>

          <div className="auth-card__rules" id="register-password-rules">
            <p>Your password must contain</p>
            <ul>
              {passwordChecks.map(check => (
                <li key={check.label} className={classnames({ "is-met": check.met })}>
                  <span className="auth-card__rule-dot" aria-hidden="true" />
                  {check.label}
                  <span className="visually-hidden">{check.met ? " (done)" : " (not yet)"}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <label className="auth-card__terms">
          <input
            type="checkbox"
            checked={acceptedTerms}
            onChange={e => setAcceptedTerms(e.target.checked)}
          />
          <span className="auth-card__checkbox" aria-hidden="true">
            <i className="bx bx-check" />
          </span>
          <span>
            I accept the <u>terms of service</u> &amp; <u>privacy policy</u>
          </span>
        </label>

        <button type="submit" className="auth-pill auth-pill--primary" disabled={!canSubmit}>
          {regLoading ? "Creating account..." : "Create account"}
        </button>
      </form>

      <p className="auth-card__footer">
        <Link to="/auth-login" className="auth-card__footer-link">
          Go back
        </Link>
      </p>
    </AuthSplitLayout>
  );
};

export default Register;
