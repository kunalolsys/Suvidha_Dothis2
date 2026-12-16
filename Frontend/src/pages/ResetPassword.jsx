import React, { useState, useEffect } from "react";
import {
  Mail,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Lock,
  Zap,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import api from "../lib/api";

const ResetPassword = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");

  const [email, setEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [emailSent, setEmailSent] = useState(false);

  const isPasswordResetPhase = !!token;

  useEffect(() => {
    if (isPasswordResetPhase) {
      // Token present: proceed to show password reset fields
    }
  }, [isPasswordResetPhase]);

  const handleSendResetEmail = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const res = await api.post(`/auth/forgot-password`, { email });
      if (res.data.success) {
        toast.success(res.data.message || "Password reset link has been sent.");
        setEmailSent(true);

        // --- FOR LOCAL TESTING ONLY: Display the token ---
        if (import.meta.env.DEV && res.data.token) {
          toast.info(`Local Test Token: ${res.data.token}`, {
            duration: 10000,
          });
        }
      } else {
        toast.error(res.data.message || "Failed to send reset email.");
      }
    } catch (err) {
      setEmailSent(false);
      if (err.response && err.response.status === 404) {
        toast.error("Email not exist");
      } else {
        toast.error(
          err.response?.data?.message ||
            "Error sending reset email. Please try again.",
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }
    if (newPassword.length < 6) {
      toast.error("Password must be at least 6 characters long.");
      return;
    }

    setIsLoading(true);

    // --- FOR LOCAL TESTING ONLY ---
    if (import.meta.env.DEV && token === "local-test-token") {
      setTimeout(() => {
        setIsLoading(false);
        toast.success(
          "Password reset successfully! Please log in with your new password.",
        );
        navigate("/");
      }, 1000);
      return;
    }
    // --- END LOCAL TESTING ONLY ---

    try {
      const res = await api.post(`/auth/reset-password`, {
        token,
        newPassword,
      });
      toast.success(
        res.data.message ||
          "Password reset successfully! Please log in with your new password.",
      );
      navigate("/");
    } catch (err) {
      toast.error(
        err.response?.data?.message ||
          "Error resetting password. Please try again.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  const passwordsMismatch =
    confirmPassword.length > 0 && newPassword !== confirmPassword;
  const passwordsMatch =
    confirmPassword.length >= 6 && newPassword === confirmPassword;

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

      {/* ── MAIN SPLIT RESET CARD ────────────────────────────────────── */}
      <div className="relative z-10 w-full max-w-[960px] grid grid-cols-1 lg:grid-cols-12 bg-white rounded-[28px] border border-slate-200/90 shadow-[0_28px_70px_-18px_rgba(30,41,59,0.14),0_0_0_1px_rgba(255,255,255,0.8)] overflow-hidden">
        {/* ── LEFT PANEL: SECURITY & RECOVERY FLOW ─────────────────── */}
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
              Security
            </span>
          </div>

          {/* Center Headline + Dynamic Recovery Step Card */}
          <div className="relative z-10 my-auto py-6 space-y-5">
            <div>
              <h2 className="font-display text-[23px] font-bold leading-[1.28] tracking-[-0.025em] text-white">
                Protected credential recovery.
              </h2>
              <p className="text-[13px] font-normal text-slate-300/90 leading-[1.6] mt-2.5">
                Verify your registered email address and set a strong new
                password to restore workspace access.
              </p>
            </div>

            {/* Live Recovery Steps Card */}
            <div className="rounded-2xl border border-white/15 bg-white/[0.06] backdrop-blur-md p-4 shadow-xl space-y-2.5">
              <div className="flex items-center justify-between pb-1">
                <span className="text-[11px] font-semibold tracking-wide text-slate-200">
                  Verification Pipeline
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-cyan-400/15 border border-cyan-400/30 px-2 py-0.5 text-[10px] font-semibold text-cyan-300">
                  Step {isPasswordResetPhase ? "2 of 2" : "1 of 2"}
                </span>
              </div>

              <div
                className={`flex items-center justify-between rounded-xl border px-3 py-2.5 transition-colors ${
                  !isPasswordResetPhase
                    ? "bg-indigo-500/20 border-cyan-400/40"
                    : "bg-slate-950/50 border-white/10"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isPasswordResetPhase || emailSent
                        ? "bg-emerald-400"
                        : "bg-cyan-400 animate-pulse"
                    }`}
                  />
                  <span className="text-[11.5px] font-medium text-slate-200">
                    1. Identity &amp; Email Verification
                  </span>
                </div>
                <span className="text-[10.5px] font-semibold text-cyan-300">
                  {isPasswordResetPhase || emailSent ? "Verified" : "Active"}
                </span>
              </div>

              <div
                className={`flex items-center justify-between rounded-xl border px-3 py-2.5 transition-colors ${
                  isPasswordResetPhase
                    ? "bg-indigo-500/20 border-cyan-400/40"
                    : "bg-slate-950/50 border-white/10"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isPasswordResetPhase
                        ? "bg-cyan-400 animate-pulse"
                        : "bg-slate-500"
                    }`}
                  />
                  <span className="text-[11.5px] font-medium text-slate-200">
                    2. Create Strong Password
                  </span>
                </div>
                <span className="text-[10.5px] font-semibold text-indigo-300">
                  {isPasswordResetPhase ? "In Progress" : "Pending"}
                </span>
              </div>
            </div>
          </div>

          {/* Bottom Security Footer */}
          <div className="relative z-10 flex items-center justify-between text-[11px] font-medium text-slate-400 border-t border-white/10 pt-3.5">
            <span>Single-Use Token Link</span>
            <span className="text-slate-300 font-semibold">256-bit SSL</span>
          </div>
        </div>

        {/* ── RIGHT PANEL: RESET PASSWORD FORM ─────────────────────── */}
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
              <ShieldCheck className="w-3.5 h-3.5" />
              {isPasswordResetPhase
                ? "Set New Credentials"
                : "Account Recovery"}
            </span>
            <h1 className="font-display text-[26px] sm:text-[28px] font-bold text-slate-900 leading-tight tracking-[-0.025em]">
              Reset Password
            </h1>
            <p className="text-[13px] font-normal text-slate-500 leading-relaxed mt-1">
              {!isPasswordResetPhase
                ? emailSent
                  ? "We've sent a password reset link to your inbox."
                  : "Enter your registered email address to receive a password reset link"
                : "Create a strong new password (minimum 6 characters) for your account"}
            </p>
          </div>

          {!isPasswordResetPhase ? (
            <form onSubmit={handleSendResetEmail} className="space-y-4">
              <div>
                <label
                  htmlFor="reset-email"
                  className="block text-[12.5px] font-semibold text-slate-700 tracking-[-0.005em] mb-1.5"
                >
                  Email Address
                </label>
                <div className="relative group">
                  <div className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none">
                    <Mail className="w-4 h-4 text-slate-400 group-focus-within:text-indigo-600 transition-colors" />
                  </div>
                  <input
                    id="reset-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={emailSent}
                    placeholder="name@company.com"
                    className="w-full h-11 pl-10 pr-4 bg-white border border-slate-200/90 hover:border-slate-300 disabled:bg-slate-50 disabled:text-slate-500 rounded-xl text-[13.5px] font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-400 shadow-2xs focus:outline-none focus:ring-3 focus:ring-indigo-500/15 focus:border-indigo-600 transition-all"
                  />
                </div>
              </div>

              {emailSent && (
                <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3.5 py-2.5 text-[12px] text-emerald-800">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    Reset instructions sent to{" "}
                    <strong className="font-semibold">{email}</strong>. Please
                    check your inbox and spam folder.
                  </span>
                </div>
              )}

              <div className="pt-1">
                <button
                  type="submit"
                  disabled={isLoading || emailSent}
                  className={`w-full h-11 flex items-center justify-center gap-2 px-5 rounded-xl text-[13.5px] font-semibold tracking-[0.005em] text-white border border-white/15 shadow-lg transition-all duration-200 cursor-pointer
                    ${
                      isLoading || emailSent
                        ? "bg-slate-400 cursor-not-allowed opacity-80 shadow-none"
                        : "bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-700 shadow-indigo-600/20 hover:opacity-95 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-indigo-600/25 active:translate-y-0 focus:outline-none focus:ring-3 focus:ring-indigo-500/30"
                    }`}
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Sending Link...</span>
                    </>
                  ) : emailSent ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Reset Link Sent</span>
                    </>
                  ) : (
                    <>
                      <span>Send Reset Link</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleResetPassword} className="space-y-4">
              {/* New Password Field */}
              <div>
                <label
                  htmlFor="new-password"
                  className="block text-[12.5px] font-semibold text-slate-700 tracking-[-0.005em] mb-1.5"
                >
                  New Password
                </label>
                <div className="relative group">
                  <div className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none">
                    <Lock className="w-4 h-4 text-slate-400 group-focus-within:text-indigo-600 transition-colors" />
                  </div>
                  <input
                    id="new-password"
                    type={showPassword ? "text" : "password"}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-11 pl-10 pr-10 bg-white border border-slate-200/90 hover:border-slate-300 rounded-xl text-[13.5px] font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-400 shadow-2xs focus:outline-none focus:ring-3 focus:ring-indigo-500/15 focus:border-indigo-600 transition-all"
                  />
                  <button
                    type="button"
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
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

              {/* Confirm Password Field */}
              <div>
                <label
                  htmlFor="confirm-password"
                  className="block text-[12.5px] font-semibold text-slate-700 tracking-[-0.005em] mb-1.5"
                >
                  Confirm Password
                </label>
                <div className="relative group">
                  <div className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none">
                    <Lock className="w-4 h-4 text-slate-400 group-focus-within:text-indigo-600 transition-colors" />
                  </div>
                  <input
                    id="confirm-password"
                    type={showConfirmPassword ? "text" : "password"}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className={`w-full h-11 pl-10 pr-10 bg-white border rounded-xl text-[13.5px] font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-400 shadow-2xs focus:outline-none focus:ring-3 transition-all ${
                      passwordsMismatch
                        ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/15"
                        : "border-slate-200/90 hover:border-slate-300 focus:border-indigo-600 focus:ring-indigo-500/15"
                    }`}
                  />
                  <button
                    type="button"
                    aria-label={
                      showConfirmPassword ? "Hide password" : "Show password"
                    }
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>

                {passwordsMismatch && (
                  <p className="flex items-center gap-1 text-[11.5px] font-medium text-rose-600 mt-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Passwords do not match</span>
                  </p>
                )}

                {passwordsMatch && (
                  <p className="flex items-center gap-1 text-[11.5px] font-medium text-emerald-600 mt-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Passwords match</span>
                  </p>
                )}
              </div>

              <div className="pt-1.5">
                <button
                  type="submit"
                  disabled={
                    isLoading ||
                    newPassword !== confirmPassword ||
                    newPassword.length < 6
                  }
                  className={`w-full h-11 flex items-center justify-center gap-2 px-5 rounded-xl text-[13.5px] font-semibold tracking-[0.005em] text-white border border-white/15 shadow-lg transition-all duration-200 cursor-pointer
                    ${
                      isLoading ||
                      newPassword !== confirmPassword ||
                      newPassword.length < 6
                        ? "bg-slate-400 cursor-not-allowed opacity-75 shadow-none"
                        : "bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-700 shadow-indigo-600/20 hover:opacity-95 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-indigo-600/25 active:translate-y-0 focus:outline-none focus:ring-3 focus:ring-indigo-500/30"
                    }`}
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Resetting Password...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span>Reset Password</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* Back to Login Footer */}
          <div className="mt-7 pt-5 border-t border-slate-100 flex items-center justify-between text-[11.5px] font-medium text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              256-bit Encrypted Session
            </span>
            <Link
              to="/"
              className="group inline-flex items-center gap-1.5 font-semibold text-slate-600 hover:text-indigo-600 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5 transition-transform duration-200 group-hover:-translate-x-0.5" />
              <span>Back to Login</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ResetPassword;
