import React from "react";
import { Navigate } from "react-router-dom";

import { useProfile } from "../hooks/index";
import { AppSkeleton } from "../components/Skeleton";
import { useSessionRestore } from "../contexts/SessionRestore.Context";

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "";

const AuthProtected = (props: any) => {
  const { userProfile, loading } = useProfile();
  const { sessionCheckDone } = useSessionRestore();

  if (BACKEND_URL && !sessionCheckDone) {
    return <AppSkeleton />;
  }

  if (!userProfile && loading) {
    return <Navigate to={{ pathname: "/auth-login" }} />;
  }

  return <>{props.children}</>;
};

export { AuthProtected };
