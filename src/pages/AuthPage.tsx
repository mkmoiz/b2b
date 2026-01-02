import { useEffect, useMemo, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "../store/authStore";
import {
  Building2,
  ChevronRight,
  Dumbbell,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  User,
  Zap
} from "lucide-react";

type Role = "admin" | "trainer";
type Mode = "login" | "register";

const roleCopy = {
  admin: {
    label: "Administrator",
    headline: "Command Center",
    hint: "Manage inventory, approve trainers, and oversee pricing tiers.",
    icon: ShieldCheck,
    color: "from-indigo-500 to-purple-600",
    shadow: "shadow-[0_18px_45px_rgba(99,102,241,0.35)]",
  },
  trainer: {
    label: "Trainer Partner",
    headline: "Pro Marketplace",
    hint: "Access wholesale pricing, bulk supplements, and rapid restocks.",
    icon: Dumbbell,
    color: "from-emerald-500 to-teal-600",
    shadow: "shadow-[0_18px_45px_rgba(16,185,129,0.32)]",
  }
};

export const AuthPage = () => {
  const navigate = useNavigate();
  const { user, loginAdmin, loginTrainer, registerTrainer, isLoading, error, clearError } = useAuthStore();

  const [role, setRole] = useState<Role>("admin");
  const [mode, setMode] = useState<Mode>("login");
  const [localError, setLocalError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const [form, setForm] = useState({
    identifier: "",
    accessId: "",
    email: "",
    password: "",
    confirmPassword: "",
    name: "",
    gymName: "",
    phone: ""
  });

  const isLogin = mode === "login";
  const roleMeta = useMemo(() => roleCopy[role], [role]);
  const RoleIcon = roleMeta.icon;

  useEffect(() => {
    if (role === "admin") setMode("login");
    clearError();
    setLocalError(null);
  }, [role, clearError]);

  useEffect(() => {
    if (user?.role === "ADMIN") navigate("/admin");
    if (user?.role === "TRAINER") navigate("/trainer");
  }, [navigate, user]);

  const updateField = (field: keyof typeof form) => (event: ChangeEvent<HTMLInputElement>) => {
    if (localError || error) {
      clearError();
      setLocalError(null);
    }
    setForm((prev) => ({ ...prev, [field]: event.target.value }));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setLocalError(null);

    try {
      if (role === "admin") {
        await loginAdmin(form.identifier.trim(), form.password);
        navigate("/admin");
        return;
      }

      if (isLogin) {
        await loginTrainer(form.identifier.trim(), form.password);
        navigate("/trainer");
        return;
      }

      if (form.password !== form.confirmPassword) {
        setLocalError("Passwords do not match.");
        return;
      }

      await registerTrainer({
        accessId: form.accessId || undefined,
        email: form.email,
        password: form.password,
        name: form.name,
        gymName: form.gymName || undefined,
        phone: form.phone || undefined
      });
      navigate("/trainer");
    } catch (e) {
      // Error is handled in store, but we can log if needed
    }
  };

  return (
    <div className="min-h-screen w-full  text-[var(--text)] flex items-center justify-center p-4 relative overflow-hidden transition-colors">
      {/* Background kept clean to align with navbar */}

      <main className="relative z-10 w-full max-w-5xl grid lg:grid-cols-[1.2fr_0.8fr] rounded-3xl border border-[var(--stroke)] bg-[var(--card)] shadow-[var(--shadow)] backdrop-blur-2xl overflow-hidden">

        {/* Left Section: Form */}
        <section className="p-8 md:p-12 lg:p-16 flex flex-col justify-center">

          {/* Header */}
          <div className="mb-8">
            <div className="flex items-center gap-2 mb-4">
               <div className={`p-2 rounded-xl bg-gradient-to-br ${roleMeta.color} shadow-lg shadow-indigo-500/20`}>
                 <RoleIcon className="text-white w-5 h-5" />
               </div>
               <span className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--muted)]">
                 {roleMeta.label} Access
               </span>
            </div>
            <h1 className="text-3xl md:text-4xl font-bold text-[var(--text)] mb-2">
              {isLogin ? "Welcome Back" : "Join the Network"}
            </h1>
            <p className="text-[var(--muted)] text-sm md:text-base">
              {isLogin ? "Enter your credentials to access the dashboard." : roleMeta.hint}
            </p>
          </div>

          {/* Role Switcher */}
          <div className="bg-[var(--card-alt)] p-1.5 rounded-2xl border border-[var(--stroke)] flex relative mb-8 backdrop-blur shadow-sm">
             {/* Animated Slider Background */}
            <div
              className={`absolute top-1.5 bottom-1.5 rounded-xl bg-gradient-to-r ${roleMeta.color} ${roleMeta.shadow} transition-all duration-300 ease-out`}
              style={{
                left: role === "admin" ? "0.375rem" : "50%",
                width: "calc(50% - 0.375rem)"
              }}
            />
            <button
              onClick={() => setRole("admin")}
              className={`relative z-10 flex-1 py-2.5 text-xs font-bold uppercase tracking-wider transition-colors duration-300 ${role === "admin" ? "text-white" : "text-[var(--muted)] hover:text-[var(--text)]"}`}
            >
              Admin
            </button>
            <button
              onClick={() => setRole("trainer")}
              className={`relative z-10 flex-1 py-2.5 text-xs font-bold uppercase tracking-wider transition-colors duration-300 ${role === "trainer" ? "text-white" : "text-[var(--muted)] hover:text-[var(--text)]"}`}
            >
              Trainer
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className={`grid gap-5 ${!isLogin && "md:grid-cols-2"}`}>

              {!isLogin && (
                <>
                  <InputGroup
                    icon={Building2}
                    placeholder="Prime Strength Studio"
                    value={form.gymName}
                    onChange={updateField("gymName")}
                    label="Business Name"
                  />
                  <InputGroup
                    icon={User}
                    placeholder="John Doe"
                    value={form.name}
                    onChange={updateField("name")}
                    label="Contact Name"
                  />
                  <InputGroup
                    icon={Phone}
                    type="tel"
                    placeholder="+91 98765 43210"
                    value={form.phone}
                    onChange={updateField("phone")}
                    label="Phone"
                  />
                  <InputGroup
                    icon={Zap}
                    placeholder="Requested ID (Optional)"
                    value={form.accessId}
                    onChange={updateField("accessId")}
                    label="Preferred Access ID"
                  />
                </>
              )}

              <div className={!isLogin ? "md:col-span-2" : ""}>
                <InputGroup
                  icon={Mail}
                  type={isLogin ? "text" : "email"}
                  placeholder={isLogin ? "admin / trainer@gym.com" : "business@gym.com"}
                  value={isLogin ? form.identifier : form.email}
                  onChange={updateField(isLogin ? "identifier" : "email")}
                  label={isLogin ? "Access ID or Email" : "Business Email"}
                />
              </div>

              <div className="relative md:col-span-2">
                <InputGroup
                  icon={Lock}
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  value={form.password}
                  onChange={updateField("password")}
                  label="Password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-[34px] text-[var(--muted)] hover:text-[var(--text)] transition-colors"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>

              {!isLogin && (
                 <div className="md:col-span-2">
                  <InputGroup
                    icon={Lock}
                    type="password"
                    placeholder="••••••••"
                    value={form.confirmPassword}
                    onChange={updateField("confirmPassword")}
                    label="Confirm Password"
                  />
                 </div>
              )}
            </div>

            {/* Error Message */}
            {(localError || error) && (
              <div className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-600 animate-in fade-in slide-in-from-top-2 dark:text-red-200">
                <div className="w-1.5 h-1.5 rounded-full bg-red-500" />
                {localError || error}
              </div>
            )}

            {/* Actions */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={isLoading}
                className={`group relative w-full overflow-hidden rounded-xl p-4 transition-all hover:scale-[1.01] active:scale-[0.99] disabled:opacity-70 disabled:pointer-events-none`}
              >
                <div className={`absolute inset-0 bg-gradient-to-r ${roleMeta.color} opacity-90 transition-opacity group-hover:opacity-100`} />
                <div className="absolute inset-0 bg-gradient-to-br from-white/20 to-transparent opacity-0 group-hover:opacity-20 transition-opacity" />

                <span className="relative flex items-center justify-center gap-2 text-sm font-bold uppercase tracking-widest text-white">
                  {isLoading ? (
                    <span className="animate-pulse">Processing...</span>
                  ) : (
                    <>
                      {isLogin ? "Ignite Session" : "Request Access"}
                      <ChevronRight size={16} />
                    </>
                  )}
                </span>
              </button>
            </div>

            {/* Footer Toggles */}
            <div className="flex items-center justify-between text-xs font-medium text-[var(--muted)] mt-4">
              {role === "trainer" ? (
                <button
                  type="button"
                  onClick={() => setMode(isLogin ? "register" : "login")}
                  className="hover:text-[var(--text)] transition-colors"
                >
                  {isLogin ? "No account? Apply now" : "Already have an ID?"}
                </button>
              ) : (
                <span className="opacity-50">Admin Access Only</span>
              )}
              <a href="#" className="hover:text-[var(--text)] transition-colors">Help Center</a>
            </div>
          </form>
        </section>

        {/* Right Section: Visual / Marketing */}
        <aside className="relative hidden lg:flex flex-col justify-between bg-[var(--card-alt)] p-12 overflow-hidden border-l border-[var(--stroke)]">
           {/* Decorative Elements */}
           <div className={`absolute top-0 right-0 w-[600px] h-[600px] bg-gradient-to-b ${roleMeta.color} opacity-10 blur-[120px] rounded-full`} />
           <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-10 dark:hidden" />

           <div className="relative z-10">
             <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[var(--stroke)] bg-white/10 backdrop-blur-md text-[10px] font-bold uppercase tracking-widest text-[var(--muted)] mb-6">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Live Network
             </div>
             <h2 className="text-4xl font-bold text-[var(--text)] leading-tight mb-4">
               {roleMeta.headline}
             </h2>
             <p className="text-[var(--muted)] leading-relaxed max-w-sm">
               MetaXchron Trade provides the infrastructure for modern gyms.
               Experience automated fulfillment, locked pricing tiers, and premium support.
             </p>
           </div>

           {/* Metrics Cards */}
           <div className="relative z-10 grid grid-cols-2 gap-4 mt-12">
              <MetricCard label="Fulfillment" value="24h" sub="Avg Time" />
              <MetricCard label="Inventory" value="120+" sub="SKUs Ready" />
              <MetricCard label="Efficiency" value="3x" sub="Restock Rate" />
              <MetricCard label="Savings" value="15%" sub="Bulk Tier" />
           </div>

           {/* Bottom Credit */}
           <div className="relative z-10 mt-auto pt-12 text-[10px] uppercase tracking-widest text-[var(--muted)]">
             © 2026 MetaXchron Systems
           </div>
        </aside>

      </main>
    </div>
  );
};

// --- Helper Components for Cleaner Code ---

const InputGroup = ({ label, icon: Icon, className = "", ...props }: any) => (
  <div className={`space-y-1.5 ${className}`}>
    <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)] ml-1">
      {label}
    </label>
    <div className="relative group">
      <div className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)] group-focus-within:text-[color:var(--accent-primary)] transition-colors">
        <Icon size={16} />
      </div>
      <input
        className="w-full bg-[var(--card-alt)] border border-[var(--stroke)] text-[var(--text)] text-sm rounded-xl py-3 pl-10 pr-4 outline-none transition-all
        focus:border-[color:var(--accent-primary)] focus:bg-[var(--card)] focus:shadow-[0_0_0_4px_var(--accent-soft)]
        placeholder:text-[color:var(--muted)]"
        {...props}
      />
    </div>
  </div>
);

const MetricCard = ({ label, value, sub }: { label: string, value: string, sub: string }) => (
  <div className="rounded-2xl border border-[var(--stroke)] bg-[var(--card)] p-4 backdrop-blur-sm shadow-sm transition-colors hover:bg-white/10">
    <div className="text-2xl font-bold text-[var(--text)] mb-1">{value}</div>
    <div className="text-[10px] uppercase tracking-wider text-[var(--muted)] font-semibold">{label}</div>
    <div className="text-[10px] text-[var(--muted)] mt-0.5">{sub}</div>
  </div>
);
