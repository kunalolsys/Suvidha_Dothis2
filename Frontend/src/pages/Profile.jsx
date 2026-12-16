import React, { useState, useEffect, useRef } from "react";
import {
  Save,
  Eye,
  EyeOff,
  ArrowLeft,
  User,
  Mail,
  Phone,
  Building2,
  Shield,
  Bell,
  CheckCircle2,
  XCircle,
  Calendar,
  Clock,
  Lock,
  Loader2,
  AlertCircle,
  Upload,
  Camera,
} from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import Cookies from "js-cookie";
import api from "../lib/api";
import { updateProfile } from "../redux/slices/profile/profileSlice";
import { useDispatch, useSelector } from "react-redux";

/* ─── Helpers ─────────────────────────────────────────────────────────────── */
const getInitials = (name = "") =>
  name
    .split(" ")
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

const fmtDate = (iso) =>
  iso
    ? new Date(iso).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "—";

const resolvePhotoUrl = (photo) => {
  if (!photo || typeof photo !== "string") return null;
  return photo.startsWith("http")
    ? photo
    : `${import.meta.env.VITE_API_BASE_URL}${photo}`;
};

/* ─── FieldLabel ──────────────────────────────────────────────────────────── */
const FieldLabel = ({ children, required, badge }) => (
  <div className="flex items-center justify-between mb-1.5">
    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
      {children}
      {required && <span className="text-rose-500 ml-0.5">*</span>}
    </label>
    {badge && (
      <span className="text-[10px] font-semibold text-indigo-600 bg-indigo-50 border border-indigo-200/70 px-1.5 py-0.2 rounded">
        {badge}
      </span>
    )}
  </div>
);

/* ─── Controlled editable input ───────────────────────────────────────────── */
const EditInput = ({
  icon: Icon,
  type = "text",
  placeholder,
  value,
  onChange,
  right,
  disabled,
}) => (
  <div
    className={`flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 h-10 shadow-2xs transition-all focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/15 ${
      disabled ? "bg-slate-50 opacity-70 cursor-not-allowed" : ""
    }`}
  >
    {Icon && (
      <Icon size={15} className="text-slate-400 shrink-0 transition-colors" />
    )}
    <input
      type={type}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      disabled={disabled}
      className="flex-1 border-none outline-none bg-transparent text-xs font-medium text-slate-900 placeholder:text-slate-400 disabled:cursor-not-allowed"
    />
    {right}
  </div>
);

/* ─── Read-only field ─────────────────────────────────────────────────────── */
const ReadField = ({ icon: Icon, value }) => (
  <div className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 h-10">
    {Icon && <Icon size={15} className="text-slate-400 shrink-0" />}
    <span className="text-xs font-medium text-slate-600 flex-1 truncate">
      {value || "—"}
    </span>
    <Lock size={12} className="text-slate-400 shrink-0" />
  </div>
);

/* ─── Status pill ─────────────────────────────────────────────────────────── */
const StatusPill = ({ on, label }) => (
  <span
    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
      on
        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
        : "bg-slate-100 text-slate-600 border-slate-200"
    }`}
  >
    {on ? <CheckCircle2 size={11} /> : <XCircle size={11} />}
    {label}
  </span>
);

/* ─── Preference row ──────────────────────────────────────────────────────── */
const PrefRow = ({ icon: Icon, label, sub, on }) => (
  <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 hover:bg-white transition-colors">
    <div className="flex items-center gap-3">
      <div
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
          on
            ? "bg-indigo-50 border-indigo-200 text-indigo-600"
            : "bg-slate-100 border-slate-200 text-slate-400"
        }`}
      >
        <Icon size={16} />
      </div>
      <div>
        <div className="text-xs font-bold text-slate-800">{label}</div>
        <div className="text-[11px] text-slate-500 mt-0.5">{sub}</div>
      </div>
    </div>
    <StatusPill on={on} label={on ? "Enabled" : "Disabled"} />
  </div>
);

/* ═══════════════════════════════════════════════════════════════════════════
   MAIN COMPONENT
═══════════════════════════════════════════════════════════════════════════ */
const Profile = () => {
  const userId = Cookies.get("userId");
  const dispatch = useDispatch();
  const profileUser = useSelector((state) => state.profile.user);
  const profileLoading = useSelector((state) => state.profile.loading);

  const [user, setUser] = useState(null);
  const [fetchLoading, setFetchLoading] = useState(true);
  const [fetchError, setFetchError] = useState(null);
  const fileRef = useRef();

  const [profilePreview, setProfilePreview] = useState(null);
  const [profileFile, setProfileFile] = useState(null);
  const [form, setForm] = useState({
    name: "",
    password: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);

  // ── Fetch user on mount ──────────────────────────────────────────────────
  useEffect(() => {
    if (!userId) {
      setFetchError("No user session found. Please log in again.");
      setFetchLoading(false);
      return;
    }

    const fetchUser = async () => {
      try {
        setFetchLoading(true);
        setFetchError(null);
        const res = await api.get(`/users/${userId}`);
        const data = res.data?.data || res.data;
        setUser(data);
        setForm({
          name: data?.name || "",
          password: "",
        });
        setProfilePreview(resolvePhotoUrl(data?.profilePhoto));
      } catch (err) {
        const msg = err?.response?.data?.message || "Failed to load profile";
        setFetchError(msg);
        toast.error(msg);
      } finally {
        setFetchLoading(false);
      }
    };

    fetchUser();
  }, [userId]);

  useEffect(() => {
    if (profileUser) {
      setUser(profileUser);
      setForm((prev) => ({
        ...prev,
        name: profileUser.name || "",
      }));

      const photoUrl = resolvePhotoUrl(profileUser.profilePhoto);
      if (photoUrl) {
        setProfilePreview(photoUrl);
      }
    }
  }, [profileUser]);

  const handleProfileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Photo must be under 2 MB");
      return;
    }
    setProfileFile(file);
    setProfilePreview(URL.createObjectURL(file));
  };

  const handleChange = (field) => (e) =>
    setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const handleSave = async () => {
    if (!form.name.trim()) {
      toast.error("Full name is required");
      return;
    }

    try {
      setSaving(true);
      const res = await dispatch(
        updateProfile({
          form,
          profileFile,
          currentUser: user,
        }),
      );

      if (updateProfile.fulfilled.match(res)) {
        toast.success("Profile updated successfully");
        setForm((prev) => ({
          ...prev,
          password: "",
        }));
        setProfileFile(null);
      } else {
        toast.error(res.payload || "Failed to update profile");
      }
    } finally {
      setSaving(false);
    }
  };

  const isSubmitting = saving || Boolean(profileLoading);

  const displayDept = Array.isArray(user?.department)
    ? user.department.map((d) => d?.name || d).join(", ")
    : user?.department?.name || user?.department || "—";

  const displayRole = user?.role?.name || user?.role || "—";
  const displayShift = user?.assignShift?.name || user?.assignShift || null;
  const displayManager = user?.reportingManager?.name || null;

  /* ── Loading ──────────────────────────────────────────────────────────── */
  if (fetchLoading) {
    return (
      <div className="min-h-screen bg-slate-50/80 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 size={28} className="animate-spin text-indigo-600" />
          <span className="text-xs font-medium text-slate-500">
            Loading your profile…
          </span>
        </div>
      </div>
    );
  }

  /* ── Error ────────────────────────────────────────────────────────────── */
  if (fetchError) {
    return (
      <div className="min-h-screen bg-slate-50/80 p-6 flex items-center justify-center">
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center max-w-md shadow-sm space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
            <AlertCircle size={24} />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Couldn't load profile
            </h2>
            <p className="text-xs text-slate-500 mt-1">{fetchError}</p>
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex h-9 items-center justify-center rounded-xl bg-slate-900 hover:bg-indigo-600 px-5 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  /* ── Main render ──────────────────────────────────────────────────────── */
  return (
    <div
      style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
      className="min-h-screen bg-slate-50/80 p-4 sm:p-6 antialiased"
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap');
        .prof-display { font-family: 'Plus Jakarta Sans', 'Inter', sans-serif; }
      `}</style>

      <div className=" mx-auto space-y-5">
        {/* ── 1. EXECUTIVE DARK HEADER & PROFILE IDENTITY CARD ─────────── */}
        <div className="rounded-2xl border border-slate-200/80 bg-white shadow-2xs overflow-hidden">
          {/* Dark Gradient Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-6 py-5 text-white">
            <div className="flex items-center gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 border border-white/15">
                <User size={20} className="text-indigo-300" />
              </div>
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="prof-display text-lg sm:text-xl font-bold tracking-tight text-white">
                    My Profile
                  </h1>
                  <span className="rounded-full bg-indigo-500/20 border border-indigo-400/30 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-200">
                    Account Settings
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-0.5">
                  Manage your personal information, profile photo, and security
                  credentials
                </p>
              </div>
            </div>

            <Link
              to="/dashboard"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 px-3.5 text-xs font-semibold text-white transition-colors self-start sm:self-auto"
            >
              <ArrowLeft size={14} />
              <span>Dashboard</span>
            </Link>
          </div>

          {/* Identity & Avatar Strip */}
          <div className="p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
              {/* Avatar Upload Block */}
              <div className="flex flex-col items-center gap-2 shrink-0">
                <div
                  onClick={() => fileRef.current?.click()}
                  title="Click to upload profile photo"
                  className="group relative h-24 w-24 rounded-2xl cursor-pointer overflow-hidden border-2 border-slate-200 bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center shadow-sm hover:border-indigo-400 transition-all"
                >
                  {profilePreview ? (
                    <img
                      src={profilePreview}
                      alt={user?.name || "Profile"}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="text-center text-white">
                      <span className="prof-display text-xl font-extrabold block">
                        {getInitials(user?.name) || "U"}
                      </span>
                      <span className="text-[9.5px] font-semibold uppercase tracking-wider text-indigo-100 flex items-center justify-center gap-1 mt-0.5">
                        <Camera size={10} /> Upload
                      </span>
                    </div>
                  )}

                  {/* Hover Overlay */}
                  <div className="absolute inset-0 bg-slate-900/50 flex flex-col items-center justify-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity text-white">
                    <Upload size={18} />
                    <span className="text-[10px] font-semibold">Change</span>
                  </div>
                </div>

                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleProfileChange}
                />

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="rounded-lg border border-indigo-200 bg-indigo-50/80 hover:bg-indigo-100 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 transition-colors cursor-pointer"
                  >
                    Change Photo
                  </button>
                </div>
                <span className="text-[10px] text-slate-400 text-center">
                  PNG, JPG, SVG • Max 2 MB
                </span>
              </div>

              {/* User Details */}
              <div className="space-y-2.5">
                <div>
                  <h2 className="prof-display text-xl font-extrabold text-slate-900 tracking-tight">
                    {user?.name || "—"}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {user?.email || "—"}
                  </p>
                </div>

                {/* Role, Dept, Status Pills */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 border border-indigo-200/80 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
                    <Shield size={11} />
                    {displayRole}
                  </span>

                  {Array.isArray(user?.department) &&
                    user.department.length > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        <Building2 size={11} className="text-slate-500" />
                        {displayDept}
                      </span>
                    )}

                  <StatusPill
                    on={user?.isActive}
                    label={user?.isActive ? "Active" : "Inactive"}
                  />
                </div>

                {/* Extra Metadata Chips */}
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {user?.employeeCode && (
                    <span className="rounded-md bg-slate-100 border border-slate-200/70 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
                      {user.employeeCode}
                    </span>
                  )}
                  {displayShift && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-50 border border-slate-200/70 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                      <Clock size={11} className="text-slate-400" />
                      {displayShift}
                    </span>
                  )}
                  {displayManager && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-50 border border-slate-200/70 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                      <User size={11} className="text-slate-400" />
                      Reports to: {displayManager}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Date Tiles */}
            <div className="flex items-center gap-3 shrink-0">
              {[
                {
                  label: "Member since",
                  value: fmtDate(user?.createdAt),
                  icon: Calendar,
                },
                {
                  label: "Last updated",
                  value: fmtDate(user?.updatedAt),
                  icon: Clock,
                },
              ].map(({ label, value, icon: Icon }) => (
                <div
                  key={label}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 text-center min-w-[120px]"
                >
                  <Icon size={14} className="mx-auto text-indigo-500 mb-1" />
                  <div className="text-xs font-bold text-slate-900">
                    {value}
                  </div>
                  <div className="text-[10.5px] font-medium text-slate-400 mt-0.5">
                    {label}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── 2. PERSONAL INFORMATION CARD ─────────────────────────────── */}
        <div className="rounded-2xl border border-slate-200/80 bg-white shadow-2xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="prof-display text-sm font-bold text-slate-900">
                Personal Information
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Update your editable profile details and save your changes
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 border border-slate-200/70 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 self-start sm:self-auto">
              <Lock size={11} className="text-slate-400" />
              Locked fields are admin-managed
            </span>
          </div>

          <div className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Editable: Full Name */}
              <div>
                <FieldLabel required badge="Editable">
                  Full Name
                </FieldLabel>
                <EditInput
                  icon={User}
                  value={form.name}
                  onChange={handleChange("name")}
                  placeholder="Enter your full name"
                />
              </div>

              {/* Editable: New Password */}
              <div>
                <FieldLabel badge="Editable">New Password</FieldLabel>
                <EditInput
                  icon={Lock}
                  type={showPassword ? "text" : "password"}
                  value={form.password}
                  onChange={handleChange("password")}
                  placeholder="Leave blank to keep current password"
                  right={
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer flex items-center"
                    >
                      {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  }
                />
              </div>

              {/* Read-only: Email */}
              <div>
                <FieldLabel>Email Address</FieldLabel>
                <ReadField icon={Mail} value={user?.email} />
              </div>

              {/* Read-only: Phone */}
              <div>
                <FieldLabel>Phone Number</FieldLabel>
                <ReadField icon={Phone} value={user?.phone} />
              </div>

              {/* Read-only: Alternative Email */}
              <div>
                <FieldLabel>Alternative Email</FieldLabel>
                <ReadField icon={Mail} value={user?.secondaryEmail} />
              </div>

              {/* Read-only: Department */}
              <div>
                <FieldLabel>Department</FieldLabel>
                <ReadField icon={Building2} value={displayDept} />
              </div>

              {/* Read-only: Role */}
              <div>
                <FieldLabel>Role</FieldLabel>
                <ReadField icon={Shield} value={displayRole} />
              </div>
            </div>

            {/* Save Footer */}
            <div className="mt-6 pt-5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-slate-500 flex items-center gap-1.5">
                <Lock size={12} className="text-slate-400 shrink-0" />
                <span>
                  Email, phone, department, role and shift can only be modified
                  by an administrator
                </span>
              </p>

              <button
                type="button"
                onClick={handleSave}
                disabled={isSubmitting}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-indigo-600 disabled:opacity-50 px-5 text-xs font-bold text-white shadow-sm transition-colors cursor-pointer shrink-0"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Saving Changes…</span>
                  </>
                ) : (
                  <>
                    <Save size={14} />
                    <span>Save Changes</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* ── 3. NOTIFICATION PREFERENCES CARD ─────────────────────────── */}
        <div className="rounded-2xl border border-slate-200/80 bg-white shadow-2xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/60">
            <h2 className="prof-display text-sm font-bold text-slate-900">
              Notification Preferences
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Alert channels configured for your account by your administrator
            </p>
          </div>

          <div className="p-6 space-y-3">
            <PrefRow
              icon={Bell}
              label="Email Notifications"
              sub="Receive task updates, workflow alerts, and reminders via email"
              on={!!user?.isEmailNotificationEnabled}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default Profile;
