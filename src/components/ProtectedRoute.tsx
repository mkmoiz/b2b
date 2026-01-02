import type { ReactElement } from "react";
import { Navigate } from "react-router-dom";
import { useAuthStore } from "../store/authStore";

type Props = {
  children: ReactElement;
  role?: "ADMIN" | "TRAINER";
};

export const ProtectedRoute = ({ children, role }: Props) => {
  const user = useAuthStore((state) => state.user);
  const isCheckingAuth = useAuthStore((state) => state.isCheckingAuth);

  if (isCheckingAuth) {
    return <div className="mx-auto w-full max-w-6xl px-6 py-10 text-sm uppercase tracking-[0.3em] text-[var(--muted)]">Checking session...</div>;
  }

  if (!user) {
    return <Navigate to="/" replace />;
  }

  if (role && user.role !== role) {
    return <Navigate to="/" replace />;
  }

  return children;
};
