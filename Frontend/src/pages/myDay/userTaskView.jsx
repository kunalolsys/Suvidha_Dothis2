import React, { useState, useCallback, useEffect, useMemo } from "react";
import api from "../../lib/api";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { Select } from "antd";
import {
  ArrowLeft,
  RefreshCcw,
  Search,
  X,
  CheckCircle2,
  Clock,
  Calendar,
  AlertCircle,
  ListChecks,
  ChevronRight,
  RotateCcw,
  GitBranch,
  Building2,
} from "lucide-react";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Table,
} from "../../components/ui/table";

/* ─── Design tokens ────────────────────────────────────────────────────────── */
const C = {
  bg: "#F8FAFC",
  card: "#FFFFFF",
  surf: "#F8FAFC",
  border: "#E2E8F0",
  border2: "#CBD5E1",
  accent: "#2563EB",
  accentL: "#EFF6FF",
  accentB: "#BFDBFE",
  green: "#059669",
  greenL: "#ECFDF5",
  greenB: "#A7F3D0",
  amber: "#D97706",
  amberL: "#FFFBEB",
  amberB: "#FDE68A",
  red: "#DC2626",
  redL: "#FEF2F2",
  redB: "#FECACA",
  purple: "#7C3AED",
  purpleL: "#F5F3FF",
  slate: "#64748B",
  slate2: "#94A3B8",
  text: "#0F172A",
  text2: "#334155",
};

const STATUS = {
  Completed: {
    bg: C.greenL,
    border: C.greenB,
    text: C.green,
    dot: C.green,
    label: "Completed",
  },
  Pending: {
    bg: C.amberL,
    border: C.amberB,
    text: C.amber,
    dot: C.amber,
    label: "Pending",
  },
  Upcoming: {
    bg: C.accentL,
    border: C.accentB,
    text: C.accent,
    dot: C.accent,
    label: "Upcoming",
  },
  Overdue: {
    bg: C.redL,
    border: C.redB,
    text: C.red,
    dot: C.red,
    label: "Overdue",
  },
  "In Progress": {
    bg: C.purpleL,
    border: "#DDD6FE",
    text: C.purple,
    dot: C.purple,
    label: "In Progress",
  },
};
const getStatus = (s) => STATUS[s] || STATUS.Pending;

const fmt = (iso) =>
  iso
    ? new Date(iso).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "—";

const fmtTime = (iso) =>
  iso
    ? new Date(iso).toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

const delayDays = (due) => {
  if (!due) return null;
  return Math.round((new Date() - new Date(due)) / 86400000);
};

/* ─── Pill badge ────────────────────────────────────────────────────────────── */
const Pill = ({ children, bg, text, border, dot, size = "sm" }) => (
  <span
    style={{
      display: "inline-flex",
      alignItems: "center",
      gap: "5px",
      padding: size === "sm" ? "3px 9px" : "5px 12px",
      borderRadius: "20px",
      fontSize: size === "sm" ? "11px" : "12px",
      fontWeight: 600,
      background: bg,
      color: text,
      border: `1px solid ${border}`,
      whiteSpace: "nowrap",
    }}
  >
    {dot && (
      <span
        style={{
          width: 6,
          height: 6,
          borderRadius: "50%",
          background: dot,
          flexShrink: 0,
        }}
      />
    )}
    {children}
  </span>
);

/* ─── Checklist progress bar ────────────────────────────────────────────────── */
const ChecklistBar = ({ items }) => {
  if (!items?.length)
    return <span style={{ fontSize: 12, color: C.slate2 }}>—</span>;
  const done = items.filter((i) => i.isCompleted).length;
  const pct = Math.round((done / items.length) * 100);
  return (
    <div
      style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 96 }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontSize: 11,
          color: C.slate,
        }}
      >
        <span>
          {done}/{items.length} done
        </span>
        <span
          style={{ fontWeight: 700, color: pct === 100 ? C.green : C.text }}
        >
          {pct}%
        </span>
      </div>
      <div
        style={{
          height: 5,
          background: C.border,
          borderRadius: 3,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: "100%",
            borderRadius: 3,
            transition: "width 0.5s ease",
            width: `${pct}%`,
            background: pct === 100 ? C.green : pct >= 50 ? C.accent : C.amber,
          }}
        />
      </div>
    </div>
  );
};

/* ─── Delay chip ────────────────────────────────────────────────────────────── */
const DelayChip = ({ task }) => {
  if (task.status === "Completed") {
    if (!task.completedAt || !task.dueDate) return null;
    const diff = Math.round(
      (new Date(task.completedAt) - new Date(task.dueDate)) / 86400000,
    );
    if (diff <= 0)
      return (
        <span style={{ fontSize: 11, fontWeight: 600, color: C.green }}>
          ✓ On time
        </span>
      );
    return (
      <span style={{ fontSize: 11, fontWeight: 600, color: C.amber }}>
        +{diff}d late
      </span>
    );
  }
  if (task.status === "Upcoming") return null;
  const d = delayDays(task.dueDate);
  if (d === null) return null;
  if (d > 0)
    return (
      <span style={{ fontSize: 11, fontWeight: 700, color: C.red }}>
        ⚠ {d}d overdue
      </span>
    );
  if (d === 0)
    return (
      <span style={{ fontSize: 11, fontWeight: 600, color: C.amber }}>
        Due today
      </span>
    );
  return (
    <span style={{ fontSize: 11, color: C.slate2 }}>{Math.abs(d)}d left</span>
  );
};

/* ─── Task Detail Drawer ────────────────────────────────────────────────────── */
const TaskDrawer = ({ task, onClose }) => {
  if (!task) return null;
  const st = getStatus(task.status);
  const checkDone = task.checklist?.filter((c) => c.isCompleted).length || 0;
  const checkTotal = task.checklist?.length || 0;

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(15,23,42,0.45)",
        zIndex: 1000,
        display: "flex",
        justifyContent: "flex-end",
        backdropFilter: "blur(2px)",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 500,
          background: C.card,
          height: "100%",
          overflowY: "auto",
          boxShadow: "-8px 0 40px rgba(0,0,0,0.15)",
          display: "flex",
          flexDirection: "column",
          animation: "slideIn 0.25s ease",
        }}
      >
        {/* Drawer header */}
        <div
          style={{
            padding: "20px 24px",
            borderBottom: `1px solid ${C.border}`,
            background: st.bg,
            position: "sticky",
            top: 0,
            zIndex: 1,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "flex-start",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <div style={{ flex: 1 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  marginBottom: 8,
                }}
              >
                <Pill bg={st.bg} text={st.text} border={st.border} dot={st.dot}>
                  {st.label}
                </Pill>
                <span
                  style={{
                    fontFamily: "monospace",
                    fontSize: 12,
                    color: C.slate,
                    background: C.card,
                    border: `1px solid ${C.border}`,
                    padding: "2px 8px",
                    borderRadius: 6,
                    fontWeight: 700,
                  }}
                >
                  {task.TaskId}
                </span>
              </div>
              <h2
                className="uth-display"
                style={{
                  fontSize: 17,
                  fontWeight: 800,
                  color: C.text,
                  margin: 0,
                  lineHeight: 1.35,
                }}
              >
                {task.title}
              </h2>
            </div>
            <button
              onClick={onClose}
              style={{
                background: "rgba(255,255,255,0.8)",
                border: `1px solid ${C.border}`,
                borderRadius: 8,
                cursor: "pointer",
                color: C.slate,
                width: 30,
                height: 30,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Drawer body */}
        <div
          style={{
            padding: "20px 24px",
            flex: 1,
            display: "flex",
            flexDirection: "column",
            gap: 20,
          }}
        >
          {/* Description */}
          <div
            style={{
              background: C.surf,
              border: `1px solid ${C.border}`,
              borderRadius: 12,
              padding: "14px 16px",
            }}
          >
            <div
              style={{
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: "0.8px",
                textTransform: "uppercase",
                color: C.slate2,
                marginBottom: 6,
              }}
            >
              Description
            </div>
            <p
              style={{
                fontSize: 13,
                color: C.text2,
                lineHeight: 1.7,
                margin: 0,
              }}
            >
              {task.description || "No description provided."}
            </p>
          </div>

          {/* Key dates grid */}
          <div
            style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}
          >
            {[
              { label: "Start Date", val: fmt(task.startDate) },
              { label: "Due Date", val: fmt(task.dueDate) },
              {
                label: "Completed At",
                val: task.completedAt
                  ? `${fmt(task.completedAt)} ${fmtTime(task.completedAt)}`
                  : "—",
              },
              {
                label: "Task End Days",
                val: task.taskEndDays
                  ? `${task.taskEndDays} day${task.taskEndDays > 1 ? "s" : ""}`
                  : "—",
              },
            ].map(({ label, val }) => (
              <div
                key={label}
                style={{
                  background: C.surf,
                  border: `1px solid ${C.border}`,
                  borderRadius: 10,
                  padding: "10px 14px",
                }}
              >
                <div
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    letterSpacing: "0.7px",
                    textTransform: "uppercase",
                    color: C.slate2,
                    marginBottom: 3,
                  }}
                >
                  {label}
                </div>
                <div style={{ fontSize: 13, fontWeight: 600, color: C.text }}>
                  {val}
                </div>
              </div>
            ))}
          </div>

          {/* People */}
          <div>
            <div
              style={{
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: "0.8px",
                textTransform: "uppercase",
                color: C.slate2,
                marginBottom: 8,
              }}
            >
              People
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {[
                { role: "Assigned To", user: task.assignedTo },
                { role: "Assigned By", user: task.assignedBy },
              ].map(
                ({ role, user }) =>
                  user && (
                    <div
                      key={role}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        background: C.surf,
                        border: `1px solid ${C.border}`,
                        borderRadius: 10,
                        padding: "10px 14px",
                      }}
                    >
                      <div
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: "50%",
                          flexShrink: 0,
                          background: `linear-gradient(135deg, ${C.accent}, #4F46E5)`,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 13,
                          fontWeight: 800,
                          color: "#fff",
                        }}
                      >
                        {(user.name || "?").charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div
                          style={{
                            fontSize: 13,
                            fontWeight: 600,
                            color: C.text,
                          }}
                        >
                          {user.name || "—"}
                        </div>
                        <div style={{ fontSize: 11, color: C.slate }}>
                          {role} · {user.email}
                        </div>
                      </div>
                    </div>
                  ),
              )}
            </div>
          </div>

          {/* Department */}
          {task.departmentOfAssignToUser && (
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  letterSpacing: "0.8px",
                  textTransform: "uppercase",
                  color: C.slate2,
                }}
              >
                Department
              </div>
              <Pill bg={C.accentL} text={C.accent} border={C.accentB}>
                <Building2 className="w-3 h-3" />
                {task.departmentOfAssignToUser.name}
              </Pill>
            </div>
          )}

          {/* Checklist */}
          {task.checklist?.length > 0 && (
            <div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: 10,
                }}
              >
                <div
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    letterSpacing: "0.8px",
                    textTransform: "uppercase",
                    color: C.slate2,
                  }}
                >
                  Checklist
                </div>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    color: checkDone === checkTotal ? C.green : C.slate,
                  }}
                >
                  {checkDone}/{checkTotal} completed
                </span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {task.checklist.map((item, i) => (
                  <div
                    key={item._id || i}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      padding: "9px 12px",
                      borderRadius: 9,
                      background: item.isCompleted ? C.greenL : C.surf,
                      border: `1px solid ${item.isCompleted ? C.greenB : C.border}`,
                    }}
                  >
                    <div
                      style={{
                        width: 16,
                        height: 16,
                        borderRadius: "50%",
                        flexShrink: 0,
                        background: item.isCompleted ? C.green : "transparent",
                        border: `2px solid ${item.isCompleted ? C.green : C.border2}`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      {item.isCompleted && (
                        <span
                          style={{
                            color: "#fff",
                            fontSize: 9,
                            fontWeight: 700,
                          }}
                        >
                          ✓
                        </span>
                      )}
                    </div>
                    <span
                      style={{
                        fontSize: 13,
                        color: item.isCompleted ? C.green : C.text2,
                        textDecoration: item.isCompleted
                          ? "line-through"
                          : "none",
                      }}
                    >
                      {item.text}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Dependency info */}
          {task.isDependent && task.dependencyConfig?.taskDependent && (
            <div
              style={{
                background: "#FFF7ED",
                border: `1px solid ${C.amberB}`,
                borderRadius: 10,
                padding: "12px 16px",
              }}
            >
              <div
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  color: C.amber,
                  letterSpacing: "0.8px",
                  textTransform: "uppercase",
                  marginBottom: 4,
                }}
              >
                Dependency
              </div>
              <div style={{ fontSize: 13, color: "#92400E" }}>
                Linked to parent task ·{" "}
                {task.dependencyConfig.startTimeSetting?.replace(/-/g, " ")}
              </div>
            </div>
          )}

          {/* Reopen info */}
          {task.isReopen && (
            <div
              style={{
                background: C.redL,
                border: `1px solid ${C.redB}`,
                borderRadius: 10,
                padding: "12px 16px",
              }}
            >
              <div
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  color: C.red,
                  letterSpacing: "0.8px",
                  textTransform: "uppercase",
                  marginBottom: 4,
                }}
              >
                Reopened
              </div>
              {task.reopenedReason && (
                <div style={{ fontSize: 13, color: "#991B1B" }}>
                  {task.reopenedReason}
                </div>
              )}
            </div>
          )}

          {/* Metadata footer */}
          <div
            style={{
              marginTop: "auto",
              padding: "14px 0 0",
              borderTop: `1px solid ${C.border}`,
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            <div style={{ fontSize: 11, color: C.slate2 }}>
              Created: {fmt(task.createdAt)} {fmtTime(task.createdAt)}
            </div>
            <div style={{ fontSize: 11, color: C.slate2 }}>
              Last updated: {fmt(task.updatedAt)} {fmtTime(task.updatedAt)}
            </div>
            <div style={{ fontSize: 11, color: C.slate2 }}>
              Type: {task.taskType?.replace("Task", "") || "—"}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════════════════════
   MAIN PAGE
═══════════════════════════════════════════════════════════════════════════ */
const UserTaskHistory = () => {
  const { userId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const userName = location.state?.userName;
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [typeFilter, setTypeFilter] = useState("All");
  const [sortBy, setSortBy] = useState("dueDate");
  const [sortDir, setSortDir] = useState("desc");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;

  const fetchTasks = useCallback(async () => {
    if (!userId) return;
    try {
      setLoading(true);
      setError(null);
      const res = await api.post("/tasks/filter", {
        userId,
        filters: {
          taskType: typeFilter === "Recurring" ? "recurring" : "All",
        },
        limit: 100000,
      });
      setTasks(res.data.data || []);
    } catch {
      setError("Failed to load tasks");
    } finally {
      setLoading(false);
    }
  }, [userId, typeFilter]);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  // ── Derived stats ──────────────────────────────────────────────────────────
  const stats = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter((t) => t.status === "Completed").length;
    const overdue = tasks.filter((t) => {
      if (t.status === "Completed") return false;
      return (
        t.status === "Overdue" ||
        (t.dueDate && new Date(t.dueDate) < new Date())
      );
    }).length;
    const pending = tasks.filter((t) => t.status === "Pending").length;
    const upcoming = tasks.filter((t) => t.status === "Upcoming").length;
    const pct = total ? Math.round((completed / total) * 100) : 0;
    return { total, completed, overdue, pending, upcoming, pct };
  }, [tasks]);

  // ── Filtered + sorted tasks ────────────────────────────────────────────────
  const filtered = useMemo(() => {
    let out = [...tasks];
    if (statusFilter !== "All") {
      if (statusFilter === "Overdue") {
        out = out.filter(
          (t) =>
            t.status !== "Completed" &&
            (t.status === "Overdue" ||
              (t.dueDate && new Date(t.dueDate) < new Date())),
        );
      } else {
        out = out.filter((t) => t.status === statusFilter);
      }
    }
    if (typeFilter !== "All")
      out = out.filter((t) => t.taskType?.includes(typeFilter));
    if (search) {
      const q = search.toLowerCase();
      out = out.filter(
        (t) =>
          t.title?.toLowerCase().includes(q) ||
          t.TaskId?.toLowerCase().includes(q) ||
          t.description?.toLowerCase().includes(q) ||
          t.departmentOfAssignToUser?.name?.toLowerCase().includes(q),
      );
    }
    out.sort((a, b) => {
      let va = a[sortBy],
        vb = b[sortBy];
      if (!va) return 1;
      if (!vb) return -1;
      if (sortBy === "title") {
        va = va.toLowerCase();
        vb = vb.toLowerCase();
        return sortDir === "asc" ? va.localeCompare(vb) : vb.localeCompare(va);
      }
      va = new Date(va);
      vb = new Date(vb);
      return sortDir === "asc" ? va - vb : vb - va;
    });
    return out;
  }, [tasks, statusFilter, typeFilter, search, sortBy, sortDir]);

  const paginated = filtered;

  const toggleSort = (col) => {
    if (sortBy === col) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortBy(col);
      setSortDir("desc");
    }
    setPage(1);
  };

  const SortIcon = ({ col }) => {
    if (sortBy !== col) return <span className="opacity-40 ml-1">↕</span>;
    return (
      <span className="text-indigo-300 ml-1">
        {sortDir === "asc" ? "↑" : "↓"}
      </span>
    );
  };

  const hasActiveFilters =
    statusFilter !== "All" || typeFilter !== "All" || search.trim() !== "";

  const resetAllFilters = () => {
    setSearch("");
    setStatusFilter("All");
    setTypeFilter("All");
    setSortBy("dueDate");
    setSortDir("desc");
    setPage(1);
  };

  /* ─── Error ───────────────────────────────────────────────────────────── */
  if (error)
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center max-w-sm shadow-sm">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <AlertCircle className="w-5 h-5" />
          </div>
          <div className="text-base font-bold text-slate-900 mb-1">
            Failed to load task history
          </div>
          <div className="text-xs text-slate-500 mb-5">{error}</div>
          <div className="flex items-center justify-center gap-2">
            <button
              onClick={() => navigate("/reports/mis")}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Back to MIS
            </button>
            <button
              onClick={fetchTasks}
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    );

  /* ─── Main render ─────────────────────────────────────────────────────── */
  return (
    <div
      style={{
        minHeight: "100vh",
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
      }}
      className="bg-slate-50/80 p-4 sm:p-6 antialiased"
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap');
        .uth-display { font-family: 'Plus Jakarta Sans', 'Inter', sans-serif; }
        @keyframes fadeUp{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
        @keyframes slideIn{from{transform:translateX(100%)}to{transform:translateX(0)}}
      `}</style>

      <div className="mx-auto space-y-5">
        {/* ── Executive Header Card ─────────────────────────────────────── */}
        <div
          style={{ animation: "fadeUp 0.25s ease" }}
          className="rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-6 py-5 text-white shadow-sm"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-base font-extrabold text-white shadow-sm ring-1 ring-white/20">
                {(userName || "U").charAt(0).toUpperCase()}
              </div>
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="uth-display text-lg sm:text-xl font-bold tracking-tight text-white m-0">
                    {userName ? `${userName}'s Tasks` : "User Task History"}
                  </h1>
                  {!loading && (
                    <span className="rounded-full bg-white/10 border border-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-200">
                      {stats.pct}% Completion
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-300 mt-0.5">
                  Complete task timeline, SLA status, and checklist details
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => navigate("/reports/mis")}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 px-3.5 py-2 text-xs font-semibold text-white transition-all cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to MIS</span>
              </button>

              <button
                type="button"
                onClick={fetchTasks}
                disabled={loading}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 disabled:opacity-60 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-all cursor-pointer"
              >
                <RefreshCcw
                  className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
                />
                <span>{loading ? "Refreshing..." : "Refresh"}</span>
              </button>
            </div>
          </div>
        </div>

        {/* ── Stats strip ───────────────────────────────────────────────── */}
        <div
          style={{ animation: "fadeUp 0.3s ease" }}
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3"
        >
          {[
            {
              label: "Total",
              val: stats.total,
              color: C.accent,
              bg: C.accentL,
              border: C.accentB,
              filter: "All",
              Icon: ListChecks,
            },
            {
              label: "Completed",
              val: stats.completed,
              color: C.green,
              bg: C.greenL,
              border: C.greenB,
              filter: "Completed",
              Icon: CheckCircle2,
            },
            {
              label: "Pending",
              val: stats.pending,
              color: C.amber,
              bg: C.amberL,
              border: C.amberB,
              filter: "Pending",
              Icon: Clock,
            },
            {
              label: "Upcoming",
              val: stats.upcoming,
              color: C.purple,
              bg: C.purpleL,
              border: "#DDD6FE",
              filter: "Upcoming",
              Icon: Calendar,
            },
            {
              label: "Overdue",
              val: stats.overdue,
              color: C.red,
              bg: C.redL,
              border: C.redB,
              filter: "Overdue",
              Icon: AlertCircle,
            },
          ].map(({ label, val, color, bg, border, filter, Icon }) => {
            const isActive = statusFilter === filter;
            return (
              <div
                key={label}
                onClick={() => {
                  setStatusFilter(isActive ? "All" : filter);
                  setPage(1);
                }}
                style={{
                  background: isActive ? bg : C.card,
                  border: `1px solid ${isActive ? border : C.border}`,
                  boxShadow: isActive
                    ? `0 4px 16px ${color}18`
                    : "0 1px 3px rgba(15,23,42,0.04)",
                }}
                className="rounded-xl p-4 cursor-pointer transition-all hover:-translate-y-0.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11.5px] font-semibold text-slate-500">
                      {label}
                    </div>
                    {loading ? (
                      <div className="mt-1.5 h-7 w-12 rounded-md bg-slate-200/80 animate-pulse" />
                    ) : (
                      <div
                        className="uth-display text-2xl font-extrabold mt-0.5 leading-tight"
                        style={{ color }}
                      >
                        {val}
                      </div>
                    )}
                  </div>
                  <div
                    style={{ background: bg, color }}
                    className="flex h-8 w-8 items-center justify-center rounded-lg shrink-0"
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                </div>

                {label === "Total" && (
                  <div className="mt-2.5">
                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        style={{
                          width: loading ? "0%" : `${stats.pct}%`,
                          background: C.green,
                        }}
                        className="h-full rounded-full transition-all duration-500"
                      />
                    </div>
                    <div className="text-[10.5px] text-slate-400 mt-1 font-medium">
                      {loading ? "Calculating..." : `${stats.pct}% complete`}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* ── Filters + search ──────────────────────────────────────────── */}
        <div
          style={{ animation: "fadeUp 0.35s ease" }}
          className="bg-white border border-slate-200/90 rounded-xl p-3.5 shadow-2xs flex items-center flex-wrap gap-2.5"
        >
          {/* Search */}
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 h-9 flex-1 min-w-[220px] focus-within:border-blue-400 focus-within:bg-white transition-colors">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by title, ID, description, department…"
              className="border-none outline-none bg-transparent text-xs text-slate-800 flex-1 placeholder:text-slate-400"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Status filter */}
          <Select
            value={statusFilter}
            onChange={(value) => {
              setStatusFilter(value);
              setPage(1);
            }}
            style={{ width: 155, height: 36 }}
            options={[
              { label: "All Status", value: "All" },
              { label: "Completed", value: "Completed" },
              { label: "Pending", value: "Pending" },
              { label: "Upcoming", value: "Upcoming" },
              { label: "Overdue", value: "Overdue" },
            ]}
          />

          {/* Type filter */}
          <Select
            value={typeFilter}
            onChange={(value) => {
              setTypeFilter(value);
              setPage(1);
            }}
            style={{ width: 155, height: 36 }}
            options={[
              { label: "All Types", value: "All" },
              { label: "Delegation", value: "Delegation" },
              { label: "Recurring", value: "Recurring" },
            ]}
          />

          {/* Sort */}
          <Select
            value={`${sortBy}:${sortDir}`}
            onChange={(value) => {
              const [col, dir] = value.split(":");
              setSortBy(col);
              setSortDir(dir);
              setPage(1);
            }}
            style={{ width: 165, height: 36 }}
            options={[
              { label: "Due Date ↓", value: "dueDate:desc" },
              { label: "Due Date ↑", value: "dueDate:asc" },
              { label: "Created ↓", value: "createdAt:desc" },
              { label: "Created ↑", value: "createdAt:asc" },
              { label: "Title A–Z", value: "title:asc" },
              { label: "Title Z–A", value: "title:desc" },
            ]}
          />

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 h-9 text-xs font-semibold text-slate-600 cursor-pointer"
            >
              <X className="w-3 h-3" />
              Clear
            </button>
          )}

          <div className="text-xs font-medium text-slate-500 ml-auto px-1">
            {loading
              ? "Loading..."
              : `${filtered.length} task${filtered.length !== 1 ? "s" : ""}`}
          </div>
        </div>

        {/* ── Table ─────────────────────────────────────────────────────── */}
        <div style={{ animation: "fadeUp 0.4s ease" }}>
          <Table
            storageKey="user-tasks-overview-table"
            isLoading={loading}
            loadingText="Loading user task history..."
            emptyMessage="No tasks found — Try adjusting your filters"
            defaultRows={10}
            fixedHeight={true}
          >
            <TableHeader>
              <TableRow>
                <TableHead pin="left" columnLabel="#" className="w-[46px]">
                  #
                </TableHead>

                <TableHead
                  pin="left"
                  columnLabel="Task ID"
                  className="min-w-[110px]"
                >
                  Task ID
                </TableHead>

                <TableHead columnLabel="Title" className="min-w-[260px]">
                  <span
                    onClick={() => toggleSort("title")}
                    className="inline-flex items-center cursor-pointer select-none"
                  >
                    Title <SortIcon col="title" />
                  </span>
                </TableHead>

                <TableHead columnLabel="Department" className="min-w-[140px]">
                  Department
                </TableHead>

                <TableHead columnLabel="Created" className="min-w-[120px]">
                  <span
                    onClick={() => toggleSort("createdAt")}
                    className="inline-flex items-center cursor-pointer select-none"
                  >
                    Created <SortIcon col="createdAt" />
                  </span>
                </TableHead>

                <TableHead columnLabel="Due" className="min-w-[130px]">
                  <span
                    onClick={() => toggleSort("dueDate")}
                    className="inline-flex items-center cursor-pointer select-none"
                  >
                    Due <SortIcon col="dueDate" />
                  </span>
                </TableHead>

                <TableHead
                  pin="right"
                  columnLabel="Status"
                  className="min-w-[115px]"
                >
                  Status
                </TableHead>

                <TableHead columnLabel="Checklist" className="min-w-[115px]">
                  Checklist
                </TableHead>

                <TableHead
                  pin="right"
                  columnLabel="Details"
                  className="w-[46px] text-right"
                />
              </TableRow>
            </TableHeader>

            <TableBody>
              {paginated.map((task, idx) => {
                const st = getStatus(task.status);
                const rowNum = (page - 1) * PAGE_SIZE + idx + 1;

                return (
                  <TableRow
                    key={task._id}
                    onClick={() => setSelected(task)}
                    className="cursor-pointer"
                    style={{
                      background: task.isReopen ? "#FFFBEB" : undefined,
                    }}
                  >
                    {/* Row num */}
                    <TableCell className="text-[11px] text-slate-400 font-medium">
                      {rowNum}
                    </TableCell>

                    {/* Task ID */}
                    <TableCell>
                      <span
                        style={{
                          fontFamily: "monospace",
                          fontSize: 11,
                          background: C.accentL,
                          color: C.accent,
                          padding: "2px 7px",
                          borderRadius: 6,
                          border: `1px solid ${C.accentB}`,
                          fontWeight: 700,
                          display: "inline-block",
                        }}
                      >
                        {task.TaskId}
                      </span>
                    </TableCell>

                    {/* Title + description */}
                    <TableCell>
                      <div className="max-w-[290px]">
                        <div className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-900">
                          <span className="truncate">{task.title}</span>
                          {task.isReopen && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] bg-amber-50 text-amber-700 border border-amber-200 rounded px-1.5 py-0.5 shrink-0 font-bold">
                              <RotateCcw className="w-2.5 h-2.5" />
                              Reopened
                            </span>
                          )}
                          {task.isDependent && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] bg-purple-50 text-purple-700 border border-purple-200 rounded px-1.5 py-0.5 shrink-0 font-bold">
                              <GitBranch className="w-2.5 h-2.5" />
                              Dep.
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                          {task.description || "—"}
                        </div>
                      </div>
                    </TableCell>

                    {/* Department */}
                    <TableCell>
                      <span className="text-[11.5px] text-slate-600 font-medium">
                        {task.departmentOfAssignToUser?.name || "—"}
                      </span>
                    </TableCell>

                    {/* Created */}
                    <TableCell className="text-[11.5px] text-slate-500">
                      {fmt(task.createdAt)}
                    </TableCell>

                    {/* Due */}
                    <TableCell>
                      <div
                        className="text-[11.5px] font-semibold"
                        style={{
                          color:
                            task.status !== "Completed" &&
                            task.dueDate &&
                            new Date(task.dueDate) < new Date()
                              ? C.red
                              : C.text2,
                        }}
                      >
                        {fmt(task.dueDate)}
                      </div>
                      <DelayChip task={task} />
                    </TableCell>

                    {/* Status */}
                    <TableCell>
                      <Pill
                        bg={st.bg}
                        text={st.text}
                        border={st.border}
                        dot={st.dot}
                      >
                        {st.label}
                      </Pill>
                    </TableCell>

                    {/* Checklist */}
                    <TableCell>
                      <ChecklistBar items={task.checklist} />
                    </TableCell>

                    {/* Arrow */}
                    <TableCell className="text-right">
                      <ChevronRight className="w-4 h-4 text-slate-400 inline-block" />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* ── Task detail drawer ─────────────────────────────────────────── */}
      {selected && (
        <TaskDrawer task={selected} onClose={() => setSelected(null)} />
      )}
    </div>
  );
};

export default UserTaskHistory;
