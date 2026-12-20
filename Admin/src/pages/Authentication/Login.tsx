import React, { useEffect, useRef, useState } from "react";
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { createSelector } from "reselect";

// assets
import logo from "../../assets/login-icons/Devflow-Logo.png";
import googleLogo from "../../assets/images/auth-login/google-logo.svg";

// hooks
import { useProfile, useRedux } from "../../hooks/index";
// actions
import { loginUser, setSettingsFromAuthUser } from "../../redux/actions";

// Firebase helper for native Google sign-in (used when backend is not set)
import { getFirebaseBackend } from "../../helpers/firebase_helper";

import { isDemoMode } from "../../demo";
import AuthSplitLayout from "../../components/AuthSplitLayout";

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEMO_USER = { email: "example@mail.com", password: "123456" };

const Login = () => {
  const { dispatch, useAppSelector } = useRedux();
  const loginState = createSelector(
    (state: any) => state.Login,
    state => ({
      isUserLogin: state.isUserLogin,
      error: state.error,
      loginLoading: state.loading,
      isUserLogout: state.isUserLogout,
    }),
  );
  const { isUserLogin, error, loginLoading, isUserLogout } =
    useAppSelector(loginState);

  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [redirectUrl, setRedirectUrl] = useState("/dashboard");
  const urlError = searchParams.get("error");
  const urlErrorDescription = searchParams.get("error_description");

  useEffect(() => {
    setRedirectUrl(location.state?.from ? location.state.from.pathname : "/dashboard");
  }, [location]);
  useEffect(() => {
    if (isUserLogin && !loginLoading && !isUserLogout) navigate(redirectUrl);
  }, [isUserLogin, navigate, loginLoading, isUserLogout, redirectUrl]);

  // Email first, then the password, as two steps of one form.
  const [step, setStep] = useState<"email" | "password">("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);

  const [googleLoading, setGoogleLoading] = useState(false);
  const [providerError, setProviderError] = useState<string | null>(null);

  useEffect(() => {
    if (step === "password") passwordRef.current?.focus();
  }, [step]);

  const { userProfile, loading } = useProfile();
  if (userProfile && !loading) {
    return <Navigate to={{ pathname: redirectUrl }} />;
  }

  const emailIsValid = EMAIL_PATTERN.test(email.trim());
  const canContinue =
    step === "email"
      ? emailIsValid && acceptedTerms
      : password.length > 0 && !loginLoading;

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!canContinue) return;
    if (step === "email") {
      setStep("password");
      return;
    }
    dispatch(loginUser({ email: email.trim(), password }));
  };

  // Redirect before React can navigate to the dashboard.
  const handleGitHubSignIn = () => {
    if (isDemoMode) {
      dispatch(loginUser(DEMO_USER));
      return;
    }
    if (!BACKEND_URL) {
      setProviderError("Backend URL not set. Add VITE_BACKEND_URL to .env.");
      return;
    }
    window.location.href = `${BACKEND_URL.replace(/\/$/, "")}/auth/github/index.php`;
  };

  const handleGoogleSignIn = async () => {
    if (isDemoMode) {
      dispatch(loginUser(DEMO_USER));
      return;
    }
    setProviderError(null);
    if (BACKEND_URL) {
      window.location.href = `${BACKEND_URL.replace(/\/$/, "")}/auth/google/index.php`;
      return;
    }
    setGoogleLoading(true);
    try {
      const firebaseBackend = getFirebaseBackend();
      if (firebaseBackend) {
        const result = await firebaseBackend.signInWithGoogle();
        if (result?.basicDetails)
          dispatch(setSettingsFromAuthUser(result.basicDetails));
        navigate(redirectUrl);
      }
    } catch (err: any) {
      setProviderError(err || "Google sign-in failed");
    } finally {
      setGoogleLoading(false);
    }
  };

  const notices: Array<{ tone: "error" | "success"; text: string }> = [];
  if (error) notices.push({ tone: "error", text: String(error) });
  if (providerError) notices.push({ tone: "error", text: providerError });
  if (searchParams.get("verified") === "1") {
    notices.push({
      tone: "success",
      text: "Your email is confirmed. You can sign in now.",
    });
  }
  if (urlError === "verify_link_invalid") {
    notices.push({
      tone: "error",
      text: "This confirmation link is invalid or has expired. Sign in and ask for a new one.",
    });
  } else if (urlError && !providerError) {
    notices.push({
      tone: "error",
      text: `${urlError.startsWith("github_") ? "GitHub" : "Google"} sign-in failed: ${urlError}${
        urlErrorDescription ? ` (${urlErrorDescription})` : ""
      }`,
    });
  }

  return (
    <AuthSplitLayout>
      <div className="auth-card__header">
        <img src={logo} alt="DevFlow" className="auth-card__logo" />
        <h1 className="auth-card__title">Log into your account</h1>
      </div>

      {notices.map(notice => (
        <p
          key={notice.text}
          className={`auth-card__notice auth-card__notice--${notice.tone}`}
          role={notice.tone === "error" ? "alert" : "status"}
        >
          {notice.text}
        </p>
      ))}

      <div className="auth-card__providers">
        <button
          type="button"
          className="auth-pill auth-pill--provider"
          onClick={handleGoogleSignIn}
          disabled={googleLoading}
        >
          <span className="auth-pill__icon auth-pill__icon--google">
            <img src={googleLogo} alt="" width="17.4335" height="17.79" />
          </span>
          {googleLoading ? "Signing in..." : "Continue with Google"}
        </button>
        <button
          type="button"
          className="auth-pill auth-pill--provider"
          onClick={handleGitHubSignIn}
        >
          <span className="auth-pill__icon">
            <i className="bx bxl-github" />
          </span>
          Continue with GitHub
        </button>
      </div>

      <div className="auth-card__divider">
        <span>OR</span>
      </div>

      <form className="auth-card__form" onSubmit={onSubmit} noValidate>
        <label className="visually-hidden" htmlFor="login-email">
          Email
        </label>
        <input
          id="login-email"
          type="email"
          className="auth-pill auth-pill--input"
          placeholder="e.g., name@company.com"
          autoComplete="email"
          value={email}
          readOnly={step === "password"}
          onChange={e => setEmail(e.target.value)}
        />

        {step === "email" ? (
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
        ) : (
          <div className="auth-card__password">
            <label className="visually-hidden" htmlFor="login-password">
              Password
            </label>
            <input
              id="login-password"
              ref={passwordRef}
              type="password"
              className="auth-pill auth-pill--input"
              placeholder="Password"
              autoComplete="current-password"
              value={password}
              onChange={e => setPassword(e.target.value)}
            />
            <div className="auth-card__password-links">
              <button
                type="button"
                className="auth-card__link"
                onClick={() => {
                  setStep("email");
                  setPassword("");
                }}
              >
                Use a different email
              </button>
              <Link to="/auth-recoverpw" className="auth-card__link">
                Forgot password?
              </Link>
            </div>
          </div>
        )}

        <button
          type="submit"
          className="auth-pill auth-pill--primary"
          disabled={!canContinue}
        >
          {step === "password" && loginLoading ? "Signing in..." : "Continue"}
        </button>
      </form>

      <p className="auth-card__footer">
        Don't have an account?
        <Link to="/auth-register" className="auth-card__footer-link">
          Create one
        </Link>
      </p>
    </AuthSplitLayout>
  );
};

export default Login;
