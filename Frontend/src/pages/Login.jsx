import React, { useState } from "react";
import { Mail, Lock, LogIn, Zap, Key, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import Cookies from "js-cookie";
import { useNavigate, Link } from "react-router-dom";
import { useDispatch } from "react-redux";
import { setCurrentUser } from "../redux/slices/user/userSlice";
import { setPermissions } from "../redux/slices/permissions/permissionSlice";
import { loginUser } from "../lib/authAPI";

const Login = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [formData, setFormData] = useState({
    loginId: "",
    password: "",
  });
  const redirectPath = localStorage.getItem("redirectAfterLogin");

  const handleChange = (e) => {
    const { id, value } = e.target;
    setFormData((prev) => ({ ...prev, [id]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const res = await loginUser(formData);
      setIsLoading(false);
      if (res?.data?.success) {
        toast.success(res.data.message || "Login successful");

        dispatch(setCurrentUser(res.data.user));

        // Store session metadata in cookies
        Cookies.set("isLoggedIn", "true", { path: "/" });
        Cookies.set("name", res.data.user?.name || "", { path: "/" });
        Cookies.set("email", res.data.user?.email || "", { path: "/" });
        Cookies.set("empCode", res.data.user?.employeeCode || "", {
          path: "/",
        });

        const userRole =
          typeof res.data.role === "string"
            ? res.data.role
            : res.data.user?.role?.displayName ||
              res.data.user?.role?.name ||
              "Employee";

        Cookies.set("role", userRole, { path: "/" });
        Cookies.set("token", res.data.accessToken || "", { path: "/" });
        Cookies.set("userId", res.data.user?._id || "", { path: "/" });
        Cookies.set(
          "departmentName",
          JSON.stringify(res.data.user?.department || []),
          { path: "/" },
        );

        // Dispatches permissions directly to Redux store
        dispatch(
          setPermissions({
            permissions: res.data?.permissions || [],
            isSuper: userRole.toLowerCase().includes("super"),
          }),
        );

        if (redirectPath) {
          navigate(redirectPath);
          localStorage.removeItem("redirectAfterLogin");
        } else {
          navigate("/dashboard");
        }
      }
    } catch (err) {
      setIsLoading(false);
      if (err?.response) {
        if (err.response.status === 403) {
          toast.error(
            err.response.data?.message ||
              "Your account is inactive. Please contact administrator.",
          );
        } else if (err.response.status === 401) {
          toast.error("Incorrect email/mobile or password");
        } else if (err.response.status === 400) {
          toast.error(
            err.response.data?.message ||
              "Please provide valid email/mobile and password",
          );
        } else {
          toast.error(err.response.data?.message || "Something went wrong");
        }
      } else {
        toast.error("Network error. Please try again.");
      }
    }
  };

  return (
    <div
      style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
      className="relative min-h-screen bg-[#f4f7fc] flex items-center justify-center p-4 sm:p-6 antialiased overflow-hidden selection:bg-indigo-500 selection:text-white"
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap');
        .font-display { font-family: 'Plus Jakarta Sans', 'Inter', sans-serif; }
        @keyframes floatSlow {
          0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
          50% { transform: translate3d(18px, -20px, 0) scale(1.05); }
        }
        @keyframes floatReverse {
          0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
          50% { transform: translate3d(-18px, 16px, 0) scale(1.04); }
        }
        .orb-slow { animation: floatSlow 14s ease-in-out infinite; }
        .orb-reverse { animation: floatReverse 18s ease-in-out infinite; }
      `}</style>

      {/* ── LAYER 1: SOFT DAYLIGHT MESH GRADIENT ─────────────────────── */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_12%_15%,rgba(199,210,254,0.65),transparent_45%),radial-gradient(circle_at_88%_85%,rgba(186,230,253,0.7),transparent_48%),radial-gradient(circle_at_80%_12%,rgba(221,214,254,0.55),transparent_40%),linear-gradient(180deg,#f8faff_0%,#eef3fb_55%,#f5f7fc_100%)]"
      />

      {/* ── LAYER 2: SUBTLE MASKED ARCHITECTURAL GRID ────────────────── */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(99,102,241,0.06)_1px,transparent_1px),linear-gradient(to_bottom,rgba(99,102,241,0.06)_1px,transparent_1px)] bg-[size:36px_36px] [mask-image:radial-gradient(ellipse_80%_70%_at_50%_50%,#000_50%,transparent_100%)]"
      />

      {/* ── LAYER 3: PASTEL FLOATING ORBS & LIGHT ORBITAL RINGS ──────── */}
      <div
        aria-hidden="true"
        className="orb-slow pointer-events-none absolute -top-28 -left-24 h-[420px] w-[420px] rounded-full bg-indigo-300/35 blur-[95px]"
      />
      <div
        aria-hidden="true"
        className="orb-reverse pointer-events-none absolute -bottom-32 -right-24 h-[460px] w-[460px] rounded-full bg-sky-300/35 blur-[105px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-[740px] w-[740px] rounded-full border border-indigo-300/30"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-[1020px] w-[1020px] rounded-full border border-blue-300/20"
      />

      {/* ── MAIN SPLIT LOGIN CARD ────────────────────────────────────── */}
      <div className="relative z-10 w-full max-w-[960px] grid grid-cols-1 lg:grid-cols-12 bg-white rounded-[28px] border border-slate-200/90 shadow-[0_28px_70px_-18px_rgba(30,41,59,0.14),0_0_0_1px_rgba(255,255,255,0.8)] overflow-hidden">
        {/* ── LEFT PANEL: BRAND + LIVE WORKSPACE PREVIEW ─────────────── */}
        <div className="hidden lg:flex lg:col-span-5 relative flex-col justify-between bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 p-8 text-white overflow-hidden">
          {/* Subtle Grid & Luminous Orbs */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:28px_28px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-16 -right-16 h-56 w-56 rounded-full bg-cyan-500/20 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-20 -left-16 h-60 w-60 rounded-full bg-indigo-500/30 blur-3xl"
          />

          {/* Brand Header */}
          <div className="relative z-10 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 via-blue-500 to-indigo-600 shadow-lg shadow-blue-500/30 ring-1 ring-white/20">
                <Zap className="w-4 h-4 text-white" fill="white" />
              </div>
              <span className="font-display text-lg font-bold tracking-[-0.02em] text-white">
                Dothis2_2.0
              </span>
            </div>

            <span className="rounded-full bg-white/10 border border-white/15 px-2.5 py-0.5 text-[10px] font-semibold tracking-wider uppercase text-cyan-300">
              v2.0
            </span>
          </div>

          {/* Center Headline + Glass Live Preview Card */}
          <div className="relative z-10 my-auto py-6 space-y-5">
            <div>
              <h2 className="font-display text-[23px] font-bold leading-[1.28] tracking-[-0.025em] text-white">
                Command your team&apos;s daily execution.
              </h2>
              <p className="text-[13px] font-normal text-slate-300/90 leading-[1.6] mt-2.5">
                Delegations, recurring schedules, department sync, and
                compliance tracking in one unified workspace.
              </p>
            </div>

            {/* Mini Glassmorphic Product Preview Card */}
            <div className="rounded-2xl border border-white/15 bg-white/[0.06] backdrop-blur-md p-4 shadow-xl space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold tracking-wide text-slate-200">
                  Live Operations Pulse
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 border border-emerald-400/30 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Active
                </span>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between rounded-xl bg-slate-950/50 border border-white/10 px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-cyan-400" />
                    <span className="text-[11.5px] font-medium text-slate-200">
                      Task Buckets &amp; Delegation
                    </span>
                  </div>
                  <span className="text-[10.5px] font-semibold text-cyan-300">
                    Real-Time
                  </span>
                </div>

                <div className="flex items-center justify-between rounded-xl bg-slate-950/50 border border-white/10 px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-indigo-400" />
                    <span className="text-[11.5px] font-medium text-slate-200">
                      Department &amp; Holiday Calendar
                    </span>
                  </div>
                  <span className="text-[10.5px] font-semibold text-indigo-300">
                    Auto-Synced
                  </span>
                </div>

                <div className="flex items-center justify-between rounded-xl bg-slate-950/50 border border-white/10 px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-purple-400" />
                    <span className="text-[11.5px] font-medium text-slate-200">
                      Role-Based Permissions
                    </span>
                  </div>
                  <span className="text-[10.5px] font-semibold text-purple-300">
                    Enforced
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Security Footer */}
          <div className="relative z-10 flex items-center justify-between text-[11px] font-medium text-slate-400 border-t border-white/10 pt-3.5">
            <span>Enterprise Workspace</span>
            <span className="text-slate-300 font-semibold">SSL Secured</span>
          </div>
        </div>

        {/* ── RIGHT PANEL: SIGN-IN FORM ──────────────────────────────── */}
        <div className="lg:col-span-7 p-7 sm:p-11 flex flex-col justify-center bg-white">
          {/* Mobile-only Brand Header */}
          <div className="flex lg:hidden items-center justify-center gap-2.5 mb-6">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-700 shadow-md shadow-indigo-600/25">
              <Zap className="w-4 h-4 text-white" fill="white" />
            </div>
            <span className="font-display text-xl font-bold text-slate-900 tracking-[-0.02em]">
              Dothis2_2.0
            </span>
          </div>

          {/* Heading */}
          <div className="mb-7">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200/70 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-indigo-700 mb-2.5">
              Workspace Access
            </span>
            <h1 className="font-display text-[26px] sm:text-[28px] font-bold text-slate-900 leading-tight tracking-[-0.025em]">
              Welcome back
            </h1>
            <p className="text-[13px] font-normal text-slate-500 leading-relaxed mt-1">
              Sign in with your registered email address or mobile number
            </p>
          </div>

          {/* Form Section */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Email / Mobile Input */}
            <div>
              <label
                htmlFor="loginId"
                className="block text-[12.5px] font-semibold text-slate-700 tracking-[-0.005em] mb-1.5"
              >
                Email Address or Mobile
              </label>
              <div className="relative group">
                <div className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none">
                  <Mail className="w-4 h-4 text-slate-400 group-focus-within:text-indigo-600 transition-colors" />
                </div>
                <input
                  id="loginId"
                  type="text"
                  placeholder="name@company.com or 9876543210"
                  value={formData.loginId}
                  onChange={handleChange}
                  required
                  className="w-full h-11 pl-10 pr-4 bg-white border border-slate-200/90 hover:border-slate-300 rounded-xl text-[13.5px] font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-400 shadow-2xs focus:outline-none focus:ring-3 focus:ring-indigo-500/15 focus:border-indigo-600 transition-all"
                />
              </div>
            </div>

            {/* Password Input */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="password"
                  className="block text-[12.5px] font-semibold text-slate-700 tracking-[-0.005em]"
                >
                  Password
                </label>
                <Link
                  to="/reset-password"
                  className="group inline-flex items-center gap-1 text-[12px] font-semibold text-indigo-600 hover:text-indigo-700 transition-colors"
                >
                  <Key className="w-3 h-3 transition-transform duration-200 group-hover:rotate-12" />
                  <span>Forgot password?</span>
                </Link>
              </div>

              <div className="relative group">
                <div className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none">
                  <Lock className="w-4 h-4 text-slate-400 group-focus-within:text-indigo-600 transition-colors" />
                </div>

                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  value={formData.password}
                  onChange={handleChange}
                  required
                  minLength={6}
                  className="w-full h-11 pl-10 pr-10 bg-white border border-slate-200/90 hover:border-slate-300 rounded-xl text-[13.5px] font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-400 shadow-2xs focus:outline-none focus:ring-3 focus:ring-indigo-500/15 focus:border-indigo-600 transition-all"
                />

                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Submission Button */}
            <div className="pt-1.5">
              <button
                type="submit"
                disabled={isLoading}
                className={`w-full h-11 flex items-center justify-center px-5 rounded-xl text-[13.5px] font-semibold tracking-[0.005em] text-white border border-white/15 shadow-lg transition-all duration-200 cursor-pointer
              ${
                isLoading
                  ? "bg-slate-400 cursor-not-allowed opacity-75 shadow-none"
                  : "bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-700 shadow-indigo-600/20 hover:opacity-95 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-indigo-600/25 active:translate-y-0 focus:outline-none focus:ring-3 focus:ring-indigo-500/30"
              }`}
              >
                {isLoading ? (
                  <span className="flex items-center">
                    <svg
                      className="animate-spin -ml-1 mr-2.5 h-4 w-4 text-white"
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                    >
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                      />
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                      />
                    </svg>
                    Signing in...
                  </span>
                ) : (
                  <span className="flex items-center">
                    <LogIn className="w-4 h-4 mr-2" />
                    Sign In Securely
                  </span>
                )}
              </button>
            </div>
          </form>

          {/* Subtle Security Footer */}
          <div className="mt-7 pt-5 border-t border-slate-100 flex items-center justify-between text-[11.5px] font-medium text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              256-bit Encrypted Session
            </span>
            <Link
              to="/reset-password"
              className="font-semibold text-slate-500 hover:text-indigo-600 transition-colors"
            >
              Reset credentials →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
