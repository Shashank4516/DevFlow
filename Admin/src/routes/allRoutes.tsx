/*
pages
*/
import React, { Suspense, lazy } from "react";
import Login from "../pages/Authentication/Login";
import LoginCallback from "../pages/Authentication/LoginCallback";
import Logout from "../pages/Authentication/Logout";
import Register from "../pages/Authentication/Register";
import RecoverPassword from "../pages/Authentication/RecoverPassword";
import ResetPassword from "../pages/Authentication/ResetPassword";
import ChangePassword from "../pages/Authentication/ChangePassword";
import LockScreen from "../pages/Authentication/LockScreen";

// dashboard
import Dashboard from "../pages/Dashboard/index";
import StarterPage from "../pages/StarterPage/index";

// The landing page is its own chunk, so the app never downloads it (or its animations).
const Landing = lazy(() => import("../pages/Landing/index"));

interface RouteProps {
  path: string;
  component: any;
  exact?: boolean;
}

const publicRoutes: Array<RouteProps> = [
  {
    path: "/",
    component: (
      <Suspense fallback={null}>
        <Landing />
      </Suspense>
    ),
  },
  { path: "/auth-login", component: <Login /> },
  { path: "/login/callback", component: <LoginCallback /> },
  { path: "/auth-register", component: <Register /> },
  { path: "/auth-recoverpw", component: <RecoverPassword /> },
  { path: "/auth-reset-password", component: <ResetPassword /> },
  { path: "/auth-changepassword", component: <ChangePassword /> },
  { path: "/auth-lock-screen", component: <LockScreen /> },
  { path: "/logout", component: <Logout /> },
];

const privateRoutes: Array<RouteProps> = [
  { path: "/pages-starter", component: <StarterPage /> },
  { path: "/dashboard", component: <Dashboard /> },
];

export { publicRoutes, privateRoutes };
