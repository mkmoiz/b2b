import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { Routes, Route, Link } from "react-router-dom";
import { Moon, Sun } from "lucide-react";
import { AuthPage } from "./pages/AuthPage";
import { AdminDashboard } from "./pages/AdminDashboard";
import { TrainerDashboard } from "./pages/TrainerDashboard";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { useAuthStore } from "./store/authStore";

type Theme = "light" | "dark";

type TrainerSummary = {
  totalOrders: number;
  totalSpent: number;
};

const getInitialTheme = (): Theme => {
  if (typeof window === "undefined") return "light";
  const stored = localStorage.getItem("theme");
  if (stored === "light" || stored === "dark") return stored;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
};

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:4010/api";

const formatCurrency = (value: number) => `INR ${Number(value || 0).toLocaleString("en-IN")}`;

function App() {
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const checkAuth = useAuthStore((state) => state.checkAuth);
  const [trainerSummary, setTrainerSummary] = useState<TrainerSummary>({ totalOrders: 0, totalSpent: 0 });
  const [summaryLoading, setSummaryLoading] = useState(false);

  const layoutMax = user?.role === "TRAINER" ? "max-w-[1440px]" : "max-w-6xl";

  const themeStyles = useMemo(() => {
    const isTrainer = user?.role === "TRAINER";
    return {
      "--accent-primary": isTrainer ? "#11b6d0" : "#ff6b3d",
      "--accent-secondary": isTrainer ? "#4ade80" : "#ffb347",
      "--accent-soft": isTrainer ? "rgba(17, 182, 208, 0.18)" : "rgba(255, 107, 61, 0.18)"
    } as CSSProperties;
  }, [user]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("theme", theme);
  }, [theme]);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    let active = true;
    const loadSummary = async () => {
      if (!user || user.role !== "TRAINER") {
        setTrainerSummary({ totalOrders: 0, totalSpent: 0 });
        setSummaryLoading(false);
        return;
      }
      setSummaryLoading(true);
      try {
        const response = await fetch(`${API_BASE_URL}/trainer/summary`, {
          credentials: "include"
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(data.message || "Unable to load summary");
        }
        if (!active) return;
        setTrainerSummary({
          totalOrders: Number(data.totalOrders || 0),
          totalSpent: Number(data.totalSpent || 0)
        });
      } catch {
        if (active) {
          setTrainerSummary({ totalOrders: 0, totalSpent: 0 });
        }
      } finally {
        if (active) setSummaryLoading(false);
      }
    };
    loadSummary();
    return () => {
      active = false;
    };
  }, [user?.accessId, user?.role]);

  return (
    <div className="relative min-h-screen overflow-hidden bg-[var(--bg)] text-[var(--text)]" style={themeStyles}>
      <div className="grain pointer-events-none absolute inset-0 z-0 dark:hidden" />
      <div className="pointer-events-none absolute -top-36 -left-24 h-[380px] w-[380px] rounded-full bg-[radial-gradient(circle,var(--accent-primary)_0%,transparent_68%)] opacity-70 blur-[90px] float-slow dark:hidden" />
      <div
        className="pointer-events-none absolute -bottom-40 right-[-40px] h-[420px] w-[420px] rounded-full bg-[radial-gradient(circle,var(--accent-secondary)_0%,transparent_65%)] opacity-60 blur-[100px] float-slow dark:hidden"
        style={{ animationDelay: "1.4s" }}
      />

      <header className="relative z-10 w-full bg-[var(--bg)] px-4 py-6">
        <div
          className={`mx-auto w-full ${layoutMax} rounded-3xl border border-[var(--stroke)] bg-[var(--bg)] shadow-[var(--shadow)]`}
        >
          <div className="px-6 py-4">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="flex flex-wrap items-center gap-4">
                <Link to="/" className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] text-xs font-semibold text-[var(--text)] shadow-sm">
                    MXC
                  </span>
                  <span>
                    <span className="block text-sm font-semibold">MetaXchron</span>
                    <span className="block text-xs text-[var(--muted)]">B2B Commerce Suite</span>
                  </span>
                </Link>
              <nav className="flex flex-wrap items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.3em] text-[var(--muted)]">
                <Link to="/" className="transition hover:text-[color:var(--accent-primary)]">
                  Portal
                </Link>
                {user?.role === "ADMIN" && (
                  <Link to="/admin" className="transition hover:text-[color:var(--accent-primary)]">
                    Admin
                  </Link>
                )}
                {user?.role === "TRAINER" && (
                  <Link to="/trainer" className="transition hover:text-[color:var(--accent-primary)]">
                    Trainer
                  </Link>
                )}
              </nav>
            </div>
              <div className="flex flex-wrap items-center gap-4 md:justify-end">
                {user?.role === "TRAINER" && (
                  <div className="flex items-center gap-4 rounded-2xl border border-[var(--stroke)] bg-[var(--card-alt)] px-4 py-2">
                    <div>
                      <div className="text-[10px] uppercase tracking-[0.3em] text-[var(--muted)]">Total Spent</div>
                      <div className="text-sm font-semibold">
                        {summaryLoading ? "..." : formatCurrency(trainerSummary.totalSpent)}
                      </div>
                    </div>
                    <div className="h-8 w-px bg-[var(--stroke)]" />
                    <div>
                      <div className="text-[10px] uppercase tracking-[0.3em] text-[var(--muted)]">Total Orders</div>
                      <div className="text-sm font-semibold">
                        {summaryLoading ? "..." : trainerSummary.totalOrders}
                      </div>
                    </div>
                  </div>
                )}
                <div className="text-right">
                  <div className="text-sm font-semibold">{user?.accessId || "Secure Portal"}</div>
                  <div className="text-xs text-[var(--muted)]">
                    {user?.role ? `${user.role.toLowerCase()} account` : "Sign in to continue"}
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={theme === "dark"}
                  aria-label="Toggle theme"
                  onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                  className="rounded-full border border-[var(--stroke)] bg-[var(--card-alt)] p-1.5 text-[var(--muted)] transition hover:text-[var(--text)]"
                >
                  <span className="relative flex h-7 w-14 items-center rounded-full border border-[var(--stroke)] bg-[var(--card)] shadow-inner transition">
                    <span className="absolute left-1 text-[var(--muted)]">
                      <Sun className="h-3.5 w-3.5" />
                    </span>
                    <span className="absolute right-1 text-[var(--muted)]">
                      <Moon className="h-3.5 w-3.5" />
                    </span>
                    <span
                      className={`relative flex h-6 w-6 items-center justify-center rounded-full border border-[var(--stroke)] bg-[color:var(--accent-primary)] text-white transition ${
                        theme === "dark" ? "translate-x-7" : "translate-x-1"
                      }`}
                    >
                      {theme === "dark" ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
                    </span>
                  </span>
                </button>
                {user && (
                  <button
                    type="button"
                    onClick={logout}
                    className="rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.3em] text-[var(--muted)] transition hover:text-[var(--text)]"
                  >
                    Logout
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </header>

      <Routes>
        <Route path="/" element={<AuthPage />} />
        <Route
          path="/admin"
          element={
            <ProtectedRoute role="ADMIN">
              <AdminDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/trainer"
          element={
            <ProtectedRoute role="TRAINER">
              <TrainerDashboard />
            </ProtectedRoute>
          }
        />
      </Routes>
    </div>
  );
}

export default App;
