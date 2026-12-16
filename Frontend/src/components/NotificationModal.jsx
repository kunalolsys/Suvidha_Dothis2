import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { useDispatch, useSelector } from "react-redux";
import NotificationList from "./NotificationList";
import { Bell, CheckCheck, Sparkles, X } from "lucide-react";
import { fetchNotifications } from "../redux/slices/notification/notificationSlice";
import { markAllNotificationsRead } from "../lib/socket";
import { useSocket } from "../context/SocketContext";

const TABS = ["View all", "Unread"];

const NotificationModal = ({ open, onClose }) => {
  const [activeTab, setActiveTab] = useState("View all");
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedNotification, setSelectedNotification] = useState(null);
  const [isVisible, setIsVisible] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  const dispatch = useDispatch();
  const notificationState = useSelector((state) => state.notifications);
  const { setUnreadCount, socket } = useSocket();

  // Smooth mount & unmount transition control
  useEffect(() => {
    if (open) {
      setIsMounted(true);
      const raf = requestAnimationFrame(() => {
        requestAnimationFrame(() => setIsVisible(true));
      });
      return () => cancelAnimationFrame(raf);
    } else {
      setIsVisible(false);
      const timer = setTimeout(() => setIsMounted(false), 200);
      return () => clearTimeout(timer);
    }
  }, [open]);

  useEffect(() => {
    if (!socket) return;

    const handleNotification = () => {
      dispatch(fetchNotifications());
    };

    socket.on("notification", handleNotification);

    return () => {
      socket.off("notification", handleNotification);
    };
  }, [socket, dispatch]);

  useEffect(() => {
    if (open) dispatch(fetchNotifications());
  }, [open, dispatch]);

  // Escape key close handler (ignores Escape when inner detail modal is open)
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && !detailModalOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, detailModalOpen, onClose]);

  const handleNotificationClick = (notification) => {
    if (selectedNotification?._id === notification._id) return;
    setSelectedNotification(notification);
    setDetailModalOpen(true);
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead();
      setUnreadCount(0);
      dispatch(fetchNotifications());
    } catch (error) {
      console.error("Mark all read failed:", error);
    }
  };

  const unreadCount = notificationState.unreadCount || 0;
  const totalCount = (notificationState.notifications || []).length;

  const filteredNotifications = (() => {
    const all = notificationState.notifications || [];
    if (activeTab === "Mentions")
      return all.filter((n) => n.type === "MENTION");
    if (activeTab === "Unread") return all.filter((n) => !n.isRead);
    return all;
  })();

  if (!isMounted || typeof document === "undefined") return null;

  return createPortal(
    <div
      onClick={onClose}
      style={{
        transition: "opacity 200ms ease, backdrop-filter 200ms ease",
        opacity: isVisible ? 1 : 0,
      }}
      className="fixed inset-0 z-[1050] flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          transition:
            "transform 260ms cubic-bezier(0.16, 1, 0.3, 1), opacity 200ms ease",
          transform: isVisible
            ? "translateY(0px) scale(1)"
            : "translateY(14px) scale(0.97)",
          opacity: isVisible ? 1 : 0,
        }}
        className="w-full max-w-3xl max-h-[84vh] rounded-2xl bg-white shadow-[0_24px_60px_-15px_rgba(15,23,42,0.35)] border border-slate-200/90 flex flex-col overflow-hidden"
      >
        {/* ── Top Gradient Header ─────────────────────────────────────── */}
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-5 py-4 text-white">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 border border-white/15 shadow-inner">
                <Bell className="h-5 w-5 text-indigo-300" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-indigo-400" />
                  </span>
                )}
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold tracking-tight text-white">
                    Notifications
                  </h2>
                  {unreadCount > 0 ? (
                    <span className="rounded-full bg-indigo-500/25 border border-indigo-400/35 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-200">
                      {unreadCount} unread
                    </span>
                  ) : (
                    <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
                      All caught up
                    </span>
                  )}
                </div>
                <p className="text-[11.5px] text-slate-300 mt-0.5">
                  Stay updated on task assignments, approvals, and SLA alerts
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-slate-200 hover:text-white transition-all cursor-pointer"
              aria-label="Close notifications"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* ── Filter Tabs & Bulk Action Bar ───────────────────────────── */}
        <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 bg-slate-50/90 backdrop-blur-xs border-b border-slate-200/80 px-5 py-2.5">
          {/* Segmented Pill Tabs */}
          <div className="inline-flex items-center rounded-xl bg-slate-200/70 p-1 gap-1">
            {TABS.map((tab) => {
              const count = tab === "Unread" ? unreadCount : totalCount;
              const active = activeTab === tab;

              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150 cursor-pointer ${
                    active
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <span>{tab}</span>
                  {count > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                        active
                          ? "bg-indigo-100 text-indigo-700"
                          : "bg-slate-300/70 text-slate-700"
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Mark All Read Button */}
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/80 hover:bg-indigo-100 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition-colors cursor-pointer"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              <span>Mark all as read</span>
            </button>
          )}
        </div>

        {/* ── Scrollable Notification Feed ────────────────────────────── */}
        <div className="flex-1 overflow-y-auto bg-white">
          {notificationState.status === "loading" ? (
            <div className="p-5 space-y-3 animate-pulse">
              {[1, 2, 3, 4].map((row) => (
                <div
                  key={row}
                  className="flex items-start gap-3.5 rounded-xl border border-slate-100 bg-slate-50/60 p-3.5"
                >
                  <div className="h-9 w-9 rounded-xl bg-slate-200 shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-2/3 rounded bg-slate-200" />
                    <div className="h-2.5 w-1/2 rounded bg-slate-200/70" />
                  </div>
                  <div className="h-2.5 w-12 rounded bg-slate-200" />
                </div>
              ))}
            </div>
          ) : filteredNotifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
              <div className="relative mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-500">
                <Bell className="h-6 w-6" />
                <Sparkles className="h-3.5 w-3.5 text-amber-500 absolute -top-1 -right-1" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">
                {activeTab === "Unread"
                  ? "No unread notifications"
                  : "No notifications yet"}
              </h3>
              <p className="mt-1 max-w-xs text-xs text-slate-500">
                {activeTab === "Unread"
                  ? "You've read all your recent alerts. Switch to 'View all' to see past activity."
                  : "When tasks are assigned, updated, or overdue, your alerts will appear right here."}
              </p>
            </div>
          ) : (
            <NotificationList
              notifications={filteredNotifications}
              onNotificationClick={handleNotificationClick}
              detailModalOpen={detailModalOpen}
              setDetailModalOpen={setDetailModalOpen}
              selectedNotification={selectedNotification}
              setSelectedNotification={setSelectedNotification}
            />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default NotificationModal;
