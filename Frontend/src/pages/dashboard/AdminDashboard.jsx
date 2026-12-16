import React, { useState, useEffect, useMemo } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  Users,
  CheckCircle,
  Clock,
  ChevronRight,
  ClipboardList,
  TriangleAlert,
  CalendarCheck2,
  Settings,
  Award,
  Calendar,
  RefreshCcw,
  ArrowUpRight,
  Layers,
  Activity,
  CheckCircle2,
  BarChart3,
  Trophy,
  Building2,
} from "lucide-react";
import Cookies from "js-cookie";

import StatCard from "../../components/dashboard/StatCard";
import { Card } from "../../components/ui/card";
import TimeFilterButtons from "../../components/dashboard/TimeFilterButtons ";
import { ChartPieDonutText } from "../../components/dashboard/ChartPieDonutText";
import { fetchTasksWithStats } from "../../redux/slices/task/taskSlice";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "../../components/ui/dialog";
import { Button } from "../../components/ui/button";
import dayjs from "dayjs";
import api from "../../lib/api";
import { useNavigate } from "react-router-dom";
import { formatDate } from "../../lib/utilFunctions";

/* ─── Lightweight Skeleton Helpers ─── */
const StatCardSkeleton = () => (
  <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs animate-pulse">
    <div className="flex items-center justify-between">
      <div className="space-y-2.5 flex-1">
        <div className="h-3.5 w-24 rounded-md bg-slate-200/80" />
        <div className="h-7 w-16 rounded-md bg-slate-200" />
      </div>
      <div className="h-10 w-10 rounded-xl bg-slate-100 shrink-0" />
    </div>
  </div>
);

const DonutChartSkeleton = () => (
  <div className="flex flex-col items-center justify-center h-[320px] gap-6 animate-pulse">
    <div className="relative flex items-center justify-center h-44 w-44 rounded-full border-[18px] border-slate-200/80">
      <div className="flex flex-col items-center gap-1.5">
        <div className="h-6 w-14 rounded-md bg-slate-200" />
        <div className="h-3 w-16 rounded-md bg-slate-100" />
      </div>
    </div>
    <div className="flex items-center gap-4">
      <div className="h-3 w-16 rounded-full bg-slate-200/80" />
      <div className="h-3 w-16 rounded-full bg-slate-200/80" />
      <div className="h-3 w-16 rounded-full bg-slate-200/80" />
    </div>
  </div>
);

const DeadlineItemSkeleton = () => (
  <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 animate-pulse">
    <div className="flex items-start justify-between gap-3">
      <div className="flex-1 space-y-2">
        <div className="flex items-center gap-2">
          <div className="h-4 w-44 rounded-md bg-slate-200" />
          <div className="h-4 w-16 rounded-full bg-slate-200/70" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-3 w-24 rounded-md bg-slate-200/70" />
          <div className="h-3 w-14 rounded-md bg-slate-100" />
        </div>
      </div>
      <div className="space-y-1.5 flex flex-col items-end shrink-0">
        <div className="h-3.5 w-20 rounded-md bg-slate-200" />
        <div className="h-3 w-12 rounded-md bg-slate-200/70" />
      </div>
    </div>
  </div>
);

const AdminDashboard = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { currentUser } = useSelector((state) => state.users);

  const isAdmin =
    currentUser?.role?.name === "Admin" || currentUser?.role?.name === "Owner";
  const redirectPath = isAdmin ? "/my-day/view" : "/my-day/mytasks";

  const [userCount, setUserCount] = useState(0);
  const [fmsCounts, setFmsCounts] = useState({
    upcoming: 0,
    ongoing: 0,
    completed: 0,
    onhold: 0,
    stopped: 0,
    total: 0,
  });
  const [isDescriptionDialogOpen, setIsDescriptionDialogOpen] = useState(false);
  const [fullDescription, setFullDescription] = useState("");
  const [allTaskForDashboard, setAllTaskForDashboard] = useState(null);
  const [filterType, setFilterType] = useState("all");

  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [fmsLoading, setFmsLoading] = useState(true);

  const fetchTasksForDashboard = async (filterType) => {
    setDashboardLoading(true);
    try {
      const res = await dispatch(
        fetchTasksWithStats({
          filterType,
          userId: currentUser?._id,
          role: currentUser?.role?.name,
        }),
      ).unwrap();
      setAllTaskForDashboard(res);
    } catch (error) {
      console.log(error);
    } finally {
      setDashboardLoading(false);
    }
  };

  useEffect(() => {
    fetchTasksForDashboard(filterType);
  }, [filterType, currentUser]);

  const dynamicStats = useMemo(() => {
    const counts = allTaskForDashboard?.counts || {};
    const totalTasks = allTaskForDashboard?.total || 0;
    const completedTasks = counts.Completed || 0;
    const pendingTasks = counts.Pending || 0;
    const overdueTasks = counts.Overdue || 0;
    const todaysTasks = allTaskForDashboard?.todayCount || 0;

    return {
      totalTasks,
      completedTasks,
      pendingTasks,
      todaysTasks,
      overdueTasks,
    };
  }, [allTaskForDashboard]);

  const upcomingTasks = useMemo(() => {
    if (!allTaskForDashboard?.data) return [];

    const now = dayjs();
    const next3Days = dayjs().add(3, "day");

    return allTaskForDashboard.data.filter((task) => {
      if (!task.dueDate) return false;

      const due = dayjs(task.dueDate);

      return (
        due.isAfter(now) &&
        due.isBefore(next3Days) &&
        task.status !== "Completed"
      );
    });
  }, [allTaskForDashboard]);

  const sortedUpcoming = useMemo(() => {
    return [...upcomingTasks].sort(
      (a, b) => new Date(a.dueDate) - new Date(b.dueDate),
    );
  }, [upcomingTasks]);

  // Department-wise task distribution derived from existing dashboard data
  const departmentBreakdown = useMemo(() => {
    const list = allTaskForDashboard?.data;
    if (!Array.isArray(list) || list.length === 0) return [];

    const map = {};
    list.forEach((t) => {
      const dept = t.departmentOfAssignToUser?.name || "General";
      if (!map[dept]) {
        map[dept] = {
          name: dept,
          completed: 0,
          pending: 0,
          overdue: 0,
          total: 0,
        };
      }
      map[dept].total += 1;
      if (t.status === "Completed") map[dept].completed += 1;
      else if (t.status === "Overdue") map[dept].overdue += 1;
      else map[dept].pending += 1;
    });

    return Object.values(map)
      .sort((a, b) => b.total - a.total)
      .slice(0, 6);
  }, [allTaskForDashboard]);

  // 7-day due-date workload forecast derived from existing dashboard data
  const weeklyDueForecast = useMemo(() => {
    const list = Array.isArray(allTaskForDashboard?.data)
      ? allTaskForDashboard.data
      : [];
    const days = Array.from({ length: 7 }, (_, i) => {
      const date = dayjs().add(i, "day");
      const key = date.format("YYYY-MM-DD");
      const count = list.filter(
        (t) =>
          t.dueDate &&
          t.status !== "Completed" &&
          dayjs(t.dueDate).format("YYYY-MM-DD") === key,
      ).length;
      return {
        key,
        label: i === 0 ? "Today" : date.format("ddd"),
        fullDate: date.format("DD MMM"),
        count,
      };
    });
    const maxCount = Math.max(...days.map((d) => d.count), 1);
    return days.map((d) => ({
      ...d,
      heightPct: Math.max((d.count / maxCount) * 100, d.count > 0 ? 18 : 6),
    }));
  }, [allTaskForDashboard]);

  const [topPerformers, setTopPerformers] = useState([]);
  const handleGetReport = async () => {
    try {
      const payload = {
        period: "yearly",
      };

      const response = await api.post(`/mis/report`, payload);
      setTopPerformers(response.data.topPerformers || []);
    } catch (error) {
      console.log(error);
    }
  };

  useEffect(() => {
    handleGetReport();
    fetchActiveUserCount();
    fetchInstanceCount();
  }, []);

  const fetchActiveUserCount = async () => {
    try {
      const response = await api.get(`/setup/users/user-count`);
      setUserCount(response.data.totalUser);
    } catch (error) {
      console.log(error);
    }
  };

  const fetchInstanceCount = async () => {
    setFmsLoading(true);
    try {
      const response = await api.get(`/fms/instances-count`);
      const data = response.data.data;
      setFmsCounts({
        upcoming: data.upcoming,
        ongoing: data.ongoing,
        completed: data.completed,
        onhold: data.onhold,
        stopped: data.stopped,
        total: data.total,
      });
    } catch (error) {
      console.log(error);
    } finally {
      setFmsLoading(false);
    }
  };

  const [modules, setModules] = useState([]);
  useEffect(() => {
    const fetch_ = async () => {
      try {
        const res = await api.get("/setup/modules/list");
        const data = res.data?.data ?? res.data;
        setModules(Array.isArray(data) ? data : (data?.modules ?? []));
      } catch (e) {
        console.log(e?.response?.data?.message || "Failed to load modules");
      }
    };
    fetch_();
  }, []);

  const role = Cookies.get("role") || "";
  const isSuper = role === "Super";
  const isAdminRole = role === "Admin";
  const isModuleEnabled = (moduleKey) => {
    if (isSuper) return true;
    return modules.some((m) => m.moduleKey === moduleKey && m.isEnabled);
  };

  const fmsOn = isModuleEnabled("FMS_ENGINE");

  const overduePercentage =
    dynamicStats.totalTasks > 0
      ? (dynamicStats.overdueTasks / dynamicStats.totalTasks) * 100
      : 0;

  const completionRate =
    dynamicStats.totalTasks > 0
      ? Math.round(
          (dynamicStats.completedTasks / dynamicStats.totalTasks) * 100,
        )
      : 0;

  const pendingRate =
    dynamicStats.totalTasks > 0
      ? Math.round((dynamicStats.pendingTasks / dynamicStats.totalTasks) * 100)
      : 0;

  return (
    <div
      style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
      className="min-h-screen bg-slate-50/80 p-4 sm:p-6 space-y-5 antialiased"
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap');
        .dash-display { font-family: 'Plus Jakarta Sans', 'Inter', sans-serif; }
      `}</style>

      {/* ── Page Header & Time Filters ───────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-5 py-3.5 shadow-2xs">
        <div className="flex items-center flex-wrap gap-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <span>Workspace</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="dash-display text-slate-900 font-bold text-sm tracking-[-0.015em]">
              Executive Dashboard
            </span>
          </div>

          {userCount > 0 && (
            <span className="ml-1 inline-flex items-center gap-1.5 rounded-full bg-indigo-50/80 border border-indigo-200/70 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
              <Users className="w-3 h-3 text-indigo-600" />
              <span>{userCount} Active Users</span>
            </span>
          )}

          {dashboardLoading && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 border border-slate-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
              <RefreshCcw className="h-3 w-3 animate-spin text-indigo-600" />
              <span>Syncing...</span>
            </span>
          )}
        </div>

        <TimeFilterButtons
          filterType={filterType}
          setFilterType={setFilterType}
        />
      </div>

      {/* ── Overdue Alert Strip ──────────────────────────────────────── */}
      <div
        role="button"
        tabIndex={0}
        onClick={() =>
          navigate(redirectPath, {
            state: {
              source: "overdue",
            },
          })
        }
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            navigate(redirectPath, { state: { source: "overdue" } });
          }
        }}
        className="group relative overflow-hidden rounded-2xl border border-rose-200/90 bg-gradient-to-r from-rose-50 via-red-50/70 to-white p-4 sm:px-5 shadow-2xs hover:shadow-md hover:border-rose-300 transition-all duration-200 cursor-pointer"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-100 border border-rose-200/80 text-rose-600 shrink-0 group-hover:scale-105 transition-transform">
              <TriangleAlert className="h-5 w-5" />
            </div>

            <div>
              <div className="flex items-center gap-2">
                <p className="dash-display text-[11.5px] font-bold uppercase tracking-wider text-rose-700">
                  Total Overdue Tasks
                </p>
                {!dashboardLoading && dynamicStats.totalTasks > 0 && (
                  <span className="rounded-full bg-white border border-rose-200 px-2 py-0.5 text-[10px] font-bold text-rose-600">
                    {overduePercentage.toFixed(1)}% of total
                  </span>
                )}
              </div>

              {dashboardLoading ? (
                <div className="mt-1.5 h-6 w-16 rounded-md bg-rose-200/80 animate-pulse" />
              ) : (
                <div className="flex items-baseline gap-2 mt-0.5">
                  <p className="dash-display text-2xl font-extrabold text-rose-600 tracking-tight">
                    {dynamicStats.overdueTasks}
                  </p>
                  <span className="text-xs font-medium text-slate-500">
                    tasks require immediate attention
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 self-start sm:self-center rounded-xl bg-white border border-rose-200/90 px-3 py-1.5 text-xs font-semibold text-rose-700 shadow-2xs group-hover:bg-rose-600 group-hover:text-white group-hover:border-rose-600 transition-colors">
            <span>Review Overdue</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-3 w-full bg-rose-200/70 rounded-full h-1.5 overflow-hidden">
          {dashboardLoading ? (
            <div className="bg-rose-400/70 h-1.5 rounded-full w-1/3 animate-pulse" />
          ) : (
            <div
              className="bg-gradient-to-r from-rose-500 to-red-600 h-1.5 rounded-full transition-all duration-500"
              style={{ width: `${Math.min(overduePercentage, 100)}%` }}
            />
          )}
        </div>
      </div>

      {/* ── Primary KPI Stats Row ────────────────────────────────────── */}
      <div
        className={`grid grid-cols-1 sm:grid-cols-2 ${
          fmsOn && isAdminRole ? "lg:grid-cols-5" : "lg:grid-cols-4"
        } gap-4`}
      >
        {dashboardLoading ? (
          <>
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </>
        ) : (
          <>
            <StatCard
              title="Total Tasks"
              value={dynamicStats.totalTasks}
              icon={ClipboardList}
              color="blue"
              path={redirectPath}
              source="total"
            />
            <StatCard
              title="Completed Tasks"
              value={dynamicStats.completedTasks}
              icon={CheckCircle}
              color="green"
              path={redirectPath}
              source="completed"
            />
            <StatCard
              title="Pending Tasks"
              value={dynamicStats.pendingTasks}
              icon={Clock}
              color="yellow"
              path={redirectPath}
              source="pending"
            />
            <StatCard
              title="Today's Tasks"
              value={dynamicStats.todaysTasks}
              icon={CalendarCheck2}
              color="purple"
              path={redirectPath}
            />
          </>
        )}

        {fmsOn &&
          isAdminRole &&
          (fmsLoading ? (
            <StatCardSkeleton />
          ) : (
            <StatCard
              title="Ongoing FMS"
              value={fmsCounts.ongoing}
              icon={Settings}
              color="yellow"
              path={"/fms-engine/upcoming"}
              source="ongoing"
            />
          ))}
      </div>

      {/* ── Task Health Segmented Bar + 7-Day Due Forecast Chart ─────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Overall Task Health Breakdown Bar */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600">
                  <Activity className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="dash-display text-sm font-bold text-slate-900 tracking-[-0.01em]">
                    Task Execution Health
                  </h3>
                  <p className="text-[11.5px] text-slate-500">
                    Ratio of completed, pending &amp; overdue workloads
                  </p>
                </div>
              </div>

              <span className="rounded-full bg-indigo-50 border border-indigo-200/70 px-2.5 py-0.5 text-xs font-bold text-indigo-700">
                {completionRate}% Efficiency
              </span>
            </div>

            {/* Segmented Multi-Color Bar */}
            <div className="mt-4 h-3.5 w-full rounded-full bg-slate-100 overflow-hidden flex p-0.5 gap-0.5">
              {dynamicStats.totalTasks > 0 ? (
                <>
                  {completionRate > 0 && (
                    <div
                      style={{ width: `${completionRate}%` }}
                      title={`Completed: ${completionRate}%`}
                      className="h-full rounded-l-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-500"
                    />
                  )}
                  {pendingRate > 0 && (
                    <div
                      style={{ width: `${pendingRate}%` }}
                      title={`Pending: ${pendingRate}%`}
                      className="h-full bg-gradient-to-r from-amber-400 to-orange-400 transition-all duration-500"
                    />
                  )}
                  {overduePercentage > 0 && (
                    <div
                      style={{ width: `${Math.max(overduePercentage, 2)}%` }}
                      title={`Overdue: ${overduePercentage.toFixed(1)}%`}
                      className="h-full rounded-r-full bg-gradient-to-r from-rose-500 to-red-600 transition-all duration-500"
                    />
                  )}
                </>
              ) : (
                <div className="h-full w-full rounded-full bg-slate-200/70" />
              )}
            </div>
          </div>

          {/* Legend Metrics */}
          <div className="mt-4 pt-3.5 border-t border-slate-100 grid grid-cols-3 gap-3">
            <div className="flex items-center justify-between rounded-xl bg-slate-50/80 border border-slate-200/60 px-3 py-2">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                <span className="text-xs font-medium text-slate-600">
                  Completed
                </span>
              </div>
              <span className="dash-display text-xs font-bold text-slate-900">
                {completionRate}%
              </span>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-slate-50/80 border border-slate-200/60 px-3 py-2">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                <span className="text-xs font-medium text-slate-600">
                  Pending
                </span>
              </div>
              <span className="dash-display text-xs font-bold text-slate-900">
                {pendingRate}%
              </span>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-slate-50/80 border border-slate-200/60 px-3 py-2">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                <span className="text-xs font-medium text-slate-600">
                  Overdue
                </span>
              </div>
              <span className="dash-display text-xs font-bold text-slate-900">
                {overduePercentage.toFixed(0)}%
              </span>
            </div>
          </div>
        </div>

        {/* 7-Day Due Forecast Column Chart */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 border border-blue-100 text-blue-600">
                <BarChart3 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="dash-display text-sm font-bold text-slate-900 tracking-[-0.01em]">
                  7-Day Due Forecast
                </h3>
                <p className="text-[11.5px] text-slate-500">
                  Upcoming open deadlines by day
                </p>
              </div>
            </div>
          </div>

          <div className="mt-2 h-28 flex items-end justify-between gap-2 pt-4 px-1">
            {weeklyDueForecast.map((day) => (
              <div
                key={day.key}
                className="flex-1 flex flex-col items-center gap-1.5 group"
              >
                <span className="text-[10.5px] font-bold text-slate-700 opacity-85 group-hover:text-indigo-600 transition-colors">
                  {day.count}
                </span>
                <div className="w-full h-16 flex items-end justify-center rounded-lg bg-slate-100/80 p-1">
                  <div
                    style={{ height: `${day.heightPct}%` }}
                    title={`${day.fullDate}: ${day.count} tasks due`}
                    className={`w-full rounded-md transition-all duration-300 ${
                      day.label === "Today"
                        ? "bg-gradient-to-t from-indigo-600 to-blue-500 shadow-xs"
                        : day.count > 0
                          ? "bg-gradient-to-t from-blue-500/80 to-cyan-400/90 group-hover:from-indigo-600 group-hover:to-blue-500"
                          : "bg-slate-200/70"
                    }`}
                  />
                </div>
                <span
                  className={`text-[10.5px] font-semibold ${
                    day.label === "Today"
                      ? "text-indigo-600 font-bold"
                      : "text-slate-500"
                  }`}
                >
                  {day.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── FMS Pipeline Overview Strip (Shown when FMS_ENGINE is active) ─ */}
      {fmsOn && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:px-5 shadow-2xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-600">
                <Layers className="w-3.5 h-3.5" />
              </div>
              <h3 className="dash-display text-xs font-bold uppercase tracking-wider text-slate-800">
                FMS Execution Pipeline
              </h3>
            </div>

            <button
              type="button"
              onClick={() => navigate("/fms-engine/upcoming")}
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer self-start sm:self-auto"
            >
              <span>Manage Workflows</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div className="rounded-xl border border-slate-200/70 bg-slate-50/70 px-3.5 py-2.5">
              <p className="text-[11px] font-medium text-slate-500">
                Total Instances
              </p>
              <p className="dash-display text-lg font-extrabold text-slate-900 mt-0.5">
                {fmsLoading ? "—" : fmsCounts.total}
              </p>
            </div>
            <div className="rounded-xl border border-blue-200/70 bg-blue-50/50 px-3.5 py-2.5">
              <p className="text-[11px] font-medium text-blue-700">Ongoing</p>
              <p className="dash-display text-lg font-extrabold text-blue-700 mt-0.5">
                {fmsLoading ? "—" : fmsCounts.ongoing}
              </p>
            </div>
            <div className="rounded-xl border border-amber-200/70 bg-amber-50/50 px-3.5 py-2.5">
              <p className="text-[11px] font-medium text-amber-700">Upcoming</p>
              <p className="dash-display text-lg font-extrabold text-amber-700 mt-0.5">
                {fmsLoading ? "—" : fmsCounts.upcoming}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/50 px-3.5 py-2.5">
              <p className="text-[11px] font-medium text-emerald-700">
                Completed
              </p>
              <p className="dash-display text-lg font-extrabold text-emerald-700 mt-0.5">
                {fmsLoading ? "—" : fmsCounts.completed}
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1 rounded-xl border border-slate-200/70 bg-slate-50/70 px-3.5 py-2.5">
              <p className="text-[11px] font-medium text-slate-500">On Hold</p>
              <p className="dash-display text-lg font-extrabold text-slate-700 mt-0.5">
                {fmsLoading ? "—" : fmsCounts.onhold}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── Analytics & Upcoming Deadlines Grid ──────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Performance Donut Card */}
        <div className="lg:col-span-5">
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs hover:shadow-md p-5 transition-all duration-300 h-full flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-50 border border-purple-100 text-purple-600">
                    <Award className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="dash-display text-sm font-bold text-slate-900 tracking-[-0.01em]">
                      Your Performance
                    </h2>
                    <p className="text-[11.5px] text-slate-500">
                      Task distribution &amp; completion ratio
                    </p>
                  </div>
                </div>

                {!dashboardLoading && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200/80 px-2.5 py-1 text-xs font-bold text-emerald-700">
                    {completionRate}% Done
                  </span>
                )}
              </div>

              {dashboardLoading ? (
                <DonutChartSkeleton />
              ) : (
                <ChartPieDonutText record={allTaskForDashboard} />
              )}
            </div>

            {/* Bottom Summary Pills */}
            {/* {!dashboardLoading && (
              <div className="mt-4 pt-3.5 border-t border-slate-100 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-emerald-50/70 border border-emerald-100 px-2 py-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                    Completed
                  </p>
                  <p className="dash-display text-sm font-extrabold text-emerald-800 mt-0.5">
                    {dynamicStats.completedTasks}
                  </p>
                </div>
                <div className="rounded-xl bg-amber-50/70 border border-amber-100 px-2 py-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700">
                    Pending
                  </p>
                  <p className="dash-display text-sm font-extrabold text-amber-800 mt-0.5">
                    {dynamicStats.pendingTasks}
                  </p>
                </div>
                <div className="rounded-xl bg-rose-50/70 border border-rose-100 px-2 py-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-rose-700">
                    Overdue
                  </p>
                  <p className="dash-display text-sm font-extrabold text-rose-800 mt-0.5">
                    {dynamicStats.overdueTasks}
                  </p>
                </div>
              </div>
            )} */}
          </div>
        </div>

        {/* Upcoming Deadlines Card */}
        <Card className="lg:col-span-7 h-[550px] rounded-2xl border border-slate-200/80 bg-white shadow-2xs hover:shadow-md transition-all duration-300 overflow-hidden">
          <div className="flex h-full flex-col p-5">
            {/* Header */}
            <div className="mb-4 flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 border border-rose-100 text-rose-600">
                  <Calendar className="h-5 w-5" />
                </div>

                <div>
                  <h2 className="dash-display text-sm font-bold text-slate-900 tracking-[-0.01em]">
                    Upcoming Deadlines
                  </h2>
                  <p className="text-[11.5px] text-slate-500">
                    Tasks approaching due date within next 3 days
                  </p>
                </div>
              </div>

              {dashboardLoading ? (
                <div className="h-6 w-10 rounded-full bg-rose-100 animate-pulse" />
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200/80 px-3 py-1 text-xs font-bold text-rose-600">
                  {sortedUpcoming.length} Due Soon
                </span>
              )}
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto pr-1 space-y-2.5 custom-scrollbar">
              {dashboardLoading ? (
                <>
                  <DeadlineItemSkeleton />
                  <DeadlineItemSkeleton />
                  <DeadlineItemSkeleton />
                  <DeadlineItemSkeleton />
                </>
              ) : sortedUpcoming.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center px-4">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 border border-emerald-100 text-emerald-600">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>

                  <p className="dash-display text-sm font-bold text-slate-800">
                    No upcoming deadlines
                  </p>

                  <p className="mt-1 text-xs text-slate-500 max-w-xs">
                    All tasks due in the next 72 hours are clear or already
                    completed.
                  </p>
                </div>
              ) : (
                sortedUpcoming.map((task) => {
                  const daysLeft = dayjs(task.dueDate).diff(dayjs(), "day");
                  const isUrgent = daysLeft <= 0;

                  return (
                    <div
                      key={task._id}
                      className={`group rounded-xl border p-3.5 transition-all duration-200 hover:shadow-sm ${
                        isUrgent
                          ? "border-rose-200/90 bg-gradient-to-r from-rose-50/80 to-white hover:border-rose-300"
                          : "border-slate-200/80 bg-slate-50/40 hover:bg-white hover:border-indigo-200"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        {/* Left */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center flex-wrap gap-2">
                            <p className="truncate text-xs sm:text-[13.5px] font-bold text-slate-900">
                              {task.title}
                            </p>

                            {task.departmentOfAssignToUser?.name && (
                              <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 border border-slate-200/80">
                                {task.departmentOfAssignToUser.name}
                              </span>
                            )}
                          </div>

                          <div className="mt-1.5 flex items-center flex-wrap gap-2 text-[11px] text-slate-500">
                            <span className="font-medium text-slate-700">
                              {task.assignedTo?.name || "Unassigned"}
                            </span>
                            <span className="text-slate-300">•</span>
                            <span className="font-mono text-[10.5px] bg-slate-100 px-1.5 py-0.5 rounded text-slate-600">
                              {task.TaskId}
                            </span>
                          </div>
                        </div>

                        {/* Right */}
                        <div className="text-right shrink-0">
                          <p className="text-xs font-semibold text-slate-700">
                            {formatDate(task.dueDate)}
                          </p>

                          <span
                            className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                              daysLeft <= 0
                                ? "bg-rose-100 text-rose-700"
                                : daysLeft <= 2
                                  ? "bg-amber-100 text-amber-700"
                                  : "bg-emerald-100 text-emerald-700"
                            }`}
                          >
                            {daysLeft <= 0 ? "Due Today" : `${daysLeft}d left`}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </Card>
      </div>

      {/* ── Department Workload Chart & Top Performers Leaderboard ──── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Department Workload Stacked Bar Chart */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 border border-blue-100 text-blue-600">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="dash-display text-sm font-bold text-slate-900 tracking-[-0.01em]">
                    Department Workload Distribution
                  </h3>
                  <p className="text-[11.5px] text-slate-500">
                    Task volume &amp; status breakdown across departments
                  </p>
                </div>
              </div>

              <div className="hidden sm:flex items-center gap-3 text-[11px] font-medium text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  Done
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-amber-400" />
                  Pending
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-rose-500" />
                  Overdue
                </span>
              </div>
            </div>

            {departmentBreakdown.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                No department task breakdown available for this filter.
              </div>
            ) : (
              <div className="space-y-3.5">
                {departmentBreakdown.map((dept) => {
                  const donePct = (dept.completed / dept.total) * 100;
                  const pendPct = (dept.pending / dept.total) * 100;
                  const overPct = (dept.overdue / dept.total) * 100;

                  return (
                    <div key={dept.name} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800 truncate max-w-[60%]">
                          {dept.name}
                        </span>
                        <div className="flex items-center gap-2 text-[11px] text-slate-500">
                          <span className="text-emerald-600 font-semibold">
                            {dept.completed} done
                          </span>
                          <span>•</span>
                          <span className="font-bold text-slate-700">
                            {dept.total} total
                          </span>
                        </div>
                      </div>

                      <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex gap-0.5">
                        {donePct > 0 && (
                          <div
                            style={{ width: `${donePct}%` }}
                            className="h-full bg-emerald-500 rounded-l-full transition-all duration-500"
                          />
                        )}
                        {pendPct > 0 && (
                          <div
                            style={{ width: `${pendPct}%` }}
                            className="h-full bg-amber-400 transition-all duration-500"
                          />
                        )}
                        {overPct > 0 && (
                          <div
                            style={{ width: `${overPct}%` }}
                            className="h-full bg-rose-500 rounded-r-full transition-all duration-500"
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Top Performers Leaderboard Card */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 border border-amber-100 text-amber-600">
                  <Trophy className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="dash-display text-sm font-bold text-slate-900 tracking-[-0.01em]">
                    Top Performers
                  </h3>
                  <p className="text-[11.5px] text-slate-500">
                    Yearly MIS execution leaders
                  </p>
                </div>
              </div>

              <span className="rounded-full bg-amber-50 border border-amber-200/70 px-2.5 py-0.5 text-[10.5px] font-bold text-amber-700">
                Yearly MIS
              </span>
            </div>

            {!Array.isArray(topPerformers) || topPerformers.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                Leaderboard metrics will appear once MIS report data is ready.
              </div>
            ) : (
              <div className="space-y-2.5">
                {topPerformers.slice(0, 5).map((person, index) => {
                  const name =
                    person.name ||
                    person.userName ||
                    person.user?.name ||
                    `Member ${index + 1}`;
                  const score = Math.round(
                    person.completionRate ??
                      person.score ??
                      person.percentage ??
                      0,
                  );

                  const rankBadge =
                    index === 0
                      ? "bg-amber-100 text-amber-800 border-amber-300"
                      : index === 1
                        ? "bg-slate-200 text-slate-700 border-slate-300"
                        : index === 2
                          ? "bg-orange-100 text-orange-800 border-orange-300"
                          : "bg-slate-50 text-slate-500 border-slate-200";

                  return (
                    <div
                      key={person._id || name + index}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/70 bg-slate-50/50 px-3 py-2.5 hover:bg-white hover:border-indigo-200 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border text-[11px] font-extrabold ${rankBadge}`}
                        >
                          #{index + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-800 truncate">
                            {name}
                          </p>
                          {person.department && (
                            <p className="text-[10.5px] text-slate-400 truncate">
                              {person.department}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="w-16 h-1.5 rounded-full bg-slate-200 overflow-hidden hidden sm:block">
                          <div
                            style={{ width: `${Math.min(score, 100)}%` }}
                            className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-blue-500"
                          />
                        </div>
                        <span className="dash-display text-xs font-extrabold text-indigo-700 min-w-[36px] text-right">
                          {score}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Description dialog — unchanged ─────────────────────────────── */}
      <Dialog
        open={isDescriptionDialogOpen}
        onOpenChange={setIsDescriptionDialogOpen}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Full Description</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <p className="text-sm text-gray-700">{fullDescription}</p>
          </div>
          <DialogFooter>
            <Button onClick={() => setIsDescriptionDialogOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminDashboard;
