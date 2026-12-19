import React, { useEffect } from "react";
import { Link } from "react-router-dom";

// hooks
import { useRedux } from "../../hooks/index";

// components
import AuthSplitLayout from "../../components/AuthSplitLayout";
import withRouter from "../../components/withRouter";

// actions
import { logoutUser } from "../../redux/actions";

import { isDemoMode, usesShowcaseBackend } from "../../demo";
import logo from "../../assets/login-icons/Devflow-Logo.png";

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "";

const Logout = () => {
  const { dispatch } = useRedux();

  useEffect(() => {
    dispatch(logoutUser());
    if (usesShowcaseBackend) {
      // End the Express session without leaving the page.
      fetch(`${BACKEND_URL.replace(/\/$/, "")}/auth/logout.php`, {
        method: "POST",
        credentials: "include",
      }).catch(() => {});
      return;
    }
    if (BACKEND_URL && !isDemoMode) {
      window.location.href = `${BACKEND_URL.replace(/\/$/, "")}/auth/logout.php`;
    }
  }, [dispatch]);

  return (
    <AuthSplitLayout>
      <div className="auth-card__header auth-card__header--tight">
        <span className="auth-card__status">
          <img src={logo} alt="DevFlow" className="auth-card__logo" />
          <span className="auth-card__status-badge" aria-hidden="true">
            <i className="bx bx-check" />
          </span>
        </span>
        <h1 className="auth-card__title">You've been signed out</h1>
        <p className="auth-card__subtitle">
          Your session has ended safely. Thanks for using DevFlow, see you next time.
        </p>
      </div>

      <Link to="/auth-login" className="auth-pill auth-pill--primary">
        Sign in again
      </Link>

      <p className="auth-card__hint">
        <i className="bx bx-shield-quarter" />
        On a shared computer? Close this tab to keep your account secure.
      </p>

      <p className="auth-card__footer">
        New to DevFlow?
        <Link to="/auth-register" className="auth-card__footer-link">
          Create an account
        </Link>
      </p>
    </AuthSplitLayout>
  );
};

export default withRouter(Logout);
