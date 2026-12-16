import React, { useEffect, useState } from "react";
import {
  LogOut,
  User,
  ChevronDown,
  Menu,
  Maximize,
  Minimize,
  ShieldCheck,
  PanelLeft,
  PanelTop,
  Zap,
} from "lucide-react";
import Cookies from "js-cookie";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { useDispatch, useSelector } from "react-redux";
import NotificationBadge from "./NotificationBadge";
import NotificationModal from "./NotificationModal";
import { logoutUser } from "../lib/authAPI";
import { getProfile } from "../redux/slices/profile/profileSlice";
import { fetchModules } from "../redux/slices/moduleSetting/moduleSlice";

const Navbar = ({
  navLayout = "left",
  onChangeNavLayout,
  onToggleMobileMenu,
}) => {
  const dispatch = useDispatch();
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const { user } = useSelector((state) => state.profile);
  const { company } = useSelector((state) => state.company || {});

  useEffect(() => {
    dispatch(getProfile());
  }, [dispatch]);

  useEffect(() => {
    dispatch(fetchModules());
  }, [dispatch]);

  const userName = user?.name || Cookies.get("name") || "User";
  const userEmail = user?.email || Cookies.get("email") || "user@example.com";
  const userInitial = userName.charAt(0).toUpperCase();
  const role = Cookies.get("role") || "";

  const handleLogout = async () => {
    await logoutUser();
    Object.keys(Cookies.get()).forEach((cookieName) => {
      Cookies.remove(cookieName);
    });
    toast.success("Logged out successfully!");
  };

  const [isFullscreen, setIsFullscreen] = useState(false);

  const toggleFullscreen = async () => {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  };

  useEffect(() => {
    const handleChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };

    document.addEventListener("fullscreenchange", handleChange);
    return () => document.removeEventListener("fullscreenchange", handleChange);
  }, []);

  const roleColors = {
    Owner: "bg-rose-50 text-rose-700 border-rose-200/80",
    Admin: "bg-blue-50 text-blue-700 border-blue-200/80",
    "Sr. Manager": "bg-purple-50 text-purple-700 border-purple-200/80",
    Manager: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
    Member: "bg-slate-100 text-slate-700 border-slate-200/80",
  };

  return (
    <header className="bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 py-2 shadow-md shadow-slate-900/[0.06] sticky top-0 z-30">
      <div className="flex items-center justify-between gap-4">
        {/* Left Side - Mobile Trigger, Brand (when Top mode), & Role Badge */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleMobileMenu}
            aria-label="Toggle Menu"
            className="lg:hidden p-2 rounded-lg border border-slate-200/80 bg-white hover:bg-slate-50 text-slate-600 transition-colors cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>

          {/* Show Brand Mark in Navbar when Top Navigation Mode is Active */}
          {navLayout === "top" && (
            <Link
              to="/dashboard"
              className="flex items-center gap-2.5 pr-2 border-r border-slate-200/80"
            >
              <div
                className={`rounded-lg overflow-hidden flex items-center justify-center shrink-0 ${
                  company?.logo
                    ? "w-8 h-8 bg-white"
                    : "w-8 h-8 bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-700 shadow-xs"
                }`}
              >
                {company?.logo ? (
                  <img
                    src={
                      company.logo.startsWith("http")
                        ? company.logo
                        : `${import.meta.env.VITE_API_BASE_URL}${company.logo}`
                    }
                    alt={company.softwareName}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <Zap className="w-4 h-4 text-white" fill="white" />
                )}
              </div>
              <span className="font-bold text-slate-900 text-base tracking-tight hidden sm:inline">
                {company?.softwareName || "Dothis2_2.0"}
              </span>
            </Link>
          )}

          {/* Role Badge */}
          {role && (
            <span
              className={`inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-full font-semibold border shadow-2xs ${
                roleColors[role] ||
                "bg-slate-100 text-slate-700 border-slate-200/80"
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>{role || "No Role"}</span>
            </span>
          )}
        </div>

        {/* Right Side - Layout Switcher, Fullscreen, Notifications & Profile */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          {/* Sidebar Position Switcher (Left vs Top) */}
          {onChangeNavLayout && (
            <div
              role="group"
              aria-label="Navigation Layout Switcher"
              className="hidden lg:inline-flex items-center rounded-lg border border-slate-200/90 bg-slate-100/80 p-0.5 shadow-2xs"
            >
              <button
                type="button"
                onClick={() => onChangeNavLayout("left")}
                title="Left Sidebar Layout"
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                  navLayout === "left"
                    ? "bg-white text-indigo-700 shadow-2xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <PanelLeft className="w-3.5 h-3.5" />
                <span>Left</span>
              </button>

              <button
                type="button"
                onClick={() => onChangeNavLayout("top")}
                title="Top Navigation Layout"
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                  navLayout === "top"
                    ? "bg-white text-indigo-700 shadow-2xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <PanelTop className="w-3.5 h-3.5" />
                <span>Top</span>
              </button>
            </div>
          )}

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
            aria-label={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
            className="p-2 rounded-lg border border-slate-200/80 bg-slate-50/70 hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
          >
            {isFullscreen ? <Minimize size={17} /> : <Maximize size={17} />}
          </button>

          {/* Notification Badge */}
          <NotificationBadge onClick={() => setShowNotifications(true)} />

          {/* Subtle Divider */}
          <div className="hidden sm:block h-5 w-px bg-slate-200/90 mx-0.5" />

          {/* Profile Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsProfileOpen(!isProfileOpen)}
              className={`flex items-center gap-2.5 pl-1.5 pr-2.5 py-1 rounded-full border transition-all cursor-pointer ${
                isProfileOpen
                  ? "bg-slate-100/90 border-slate-300/80 shadow-2xs"
                  : "bg-slate-50/70 hover:bg-slate-100/80 border-slate-200/80"
              }`}
            >
              <div className="w-7 h-7 rounded-full overflow-hidden flex items-center justify-center shrink-0 ring-2 ring-indigo-100">
                {user?.profilePhoto ? (
                  <img
                    src={
                      user.profilePhoto.startsWith("http")
                        ? user.profilePhoto
                        : `${import.meta.env.VITE_API_BASE_URL}${user.profilePhoto}`
                    }
                    alt={user?.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-700 rounded-full flex items-center justify-center">
                    <span className="text-white text-xs font-bold">
                      {userInitial}
                    </span>
                  </div>
                )}
              </div>

              <span className="hidden sm:inline text-xs font-semibold text-slate-800 max-w-[160px] truncate">
                Welcome, {userName}!
              </span>

              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-200 ${
                  isProfileOpen ? "rotate-180 text-indigo-600" : ""
                }`}
              />
            </button>

            {/* Profile Dropdown Menu */}
            {isProfileOpen && (
              <div className="absolute right-0 mt-2 w-60 bg-white rounded-2xl shadow-[0_20px_50px_-12px_rgba(15,23,42,0.18)] border border-slate-200/90 overflow-hidden z-50">
                <div className="flex items-center gap-3 bg-slate-50/80 px-4 py-3 border-b border-slate-200/80">
                  <div className="w-9 h-9 rounded-full overflow-hidden flex items-center justify-center shrink-0 ring-2 ring-white shadow-2xs">
                    {user?.profilePhoto ? (
                      <img
                        src={
                          user.profilePhoto.startsWith("http")
                            ? user.profilePhoto
                            : `${import.meta.env.VITE_API_BASE_URL}${user.profilePhoto}`
                        }
                        alt={user?.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-700 flex items-center justify-center">
                        <span className="text-white text-xs font-bold">
                          {userInitial}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {userName}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {userEmail}
                    </p>
                  </div>
                </div>

                <div className="p-1.5">
                  <Link
                    to="/profile"
                    onClick={() => setIsProfileOpen(false)}
                    className="flex items-center gap-2.5 w-full px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:text-indigo-700 hover:bg-indigo-50/70 rounded-xl transition-colors"
                  >
                    <User className="w-4 h-4 text-indigo-600" />
                    <span>My Profile</span>
                  </Link>
                </div>

                <div className="p-1.5 border-t border-slate-100 bg-slate-50/60">
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex items-center gap-2.5 w-full px-3 py-2 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Logout</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Notification Modal */}
      <NotificationModal
        open={showNotifications}
        onClose={() => setShowNotifications(false)}
      />

      {/* Backdrop Overlay for Dropdowns */}
      {(isProfileOpen || showNotifications) && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => {
            setIsProfileOpen(false);
            setShowNotifications(false);
          }}
        />
      )}
    </header>
  );
};

export default Navbar;