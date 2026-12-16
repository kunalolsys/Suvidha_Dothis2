import {
  Download,
  Filter,
  TrendingUp,
  Crown,
  AlertTriangle,
  RefreshCcw,
  RotateCcw,
  BarChart3,
  Users,
  Calendar,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Card } from "../../components/ui/card";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Table,
} from "../../components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";
import { useSelector } from "react-redux";
import api from "../../lib/api";
import { DatePicker, Select as AntdSelect } from "antd";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "../../components/ui/button";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { EyeFilled } from "@ant-design/icons";

const { RangePicker } = DatePicker;

const PerformerSkeleton = () => (
  <div className="space-y-3 animate-pulse">
    {[1, 2, 3].map((i) => (
      <div
        key={i}
        className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 p-3.5"
      >
        <div className="flex items-center gap-3">
          <div className="h-7 w-7 rounded-lg bg-slate-200" />
          <div className="space-y-1.5">
            <div className="h-3.5 w-28 rounded bg-slate-200" />
            <div className="h-2.5 w-16 rounded bg-slate-200/70" />
          </div>
        </div>
        <div className="space-y-1.5 flex flex-col items-end">
          <div className="h-4 w-12 rounded bg-slate-200" />
          <div className="h-2 w-20 rounded bg-slate-200/70" />
        </div>
      </div>
    ))}
  </div>
);

const MisReports = () => {
  const { currentUser } = useSelector((state) => state.users);
  const navigate = useNavigate();
  const [selectedDoer, setSelectedDoer] = useState("all");
  const [selectedManager, setSelectedManager] = useState("all");
  const [selectedSrManager, setSelectedSrManager] = useState("all");

  const [doers, setDoers] = useState([]);
  const [managers, setManagers] = useState([]);
  const [srManagers, setSrManagers] = useState([]);

  const [dateRange, setDateRange] = useState([null, null]);
  const [interval, setInterval] = useState("yearly");

  const [taskDetails, setTaskDetails] = useState([]);
  const [allTasks, setAllTasks] = useState([]);
  const [summary, setSummary] = useState({});
  const [topPerformers, setTopPerformers] = useState([]);
  const [lowPerformers, setLowPerformers] = useState([]);
  const [reportLoading, setReportLoading] = useState(true);

  const handleChange = (dates) => {
    setDateRange(dates);
  };

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const response = await api.get("/setup/users/allUsers");
        const users = response.data?.data || [];

        const managersList = users.filter((u) => u.role?.name === "manager");
        const srManagersList = users.filter(
          (u) => u.role?.name === "sr._manager",
        );

        setDoers(users);
        setManagers(managersList);
        setSrManagers(srManagersList);
      } catch (error) {
        console.log(error);
      }
    };

    if (currentUser?._id) {
      fetchUsers();
    }
  }, [currentUser]);

  const handleGetReport = async (overrideParams = {}) => {
    setReportLoading(true);
    try {
      const activeInterval = overrideParams.interval ?? interval;
      const activeDates =
        overrideParams.dateRange !== undefined
          ? overrideParams.dateRange
          : dateRange;
      const activeDoer = overrideParams.selectedDoer ?? selectedDoer;
      const activeManager = overrideParams.selectedManager ?? selectedManager;
      const activeSrManager =
        overrideParams.selectedSrManager ?? selectedSrManager;

      const payload = {
        period: activeInterval,
        startDate: activeDates?.[0]?.format("YYYY-MM-DD"),
        endDate: activeDates?.[1]?.format("YYYY-MM-DD"),
        srManagerId: activeSrManager !== "all" ? activeSrManager : undefined,
        managerId: activeManager !== "all" ? activeManager : undefined,
        memberIds: activeDoer !== "all" ? [activeDoer] : [],
      };

      const response = await api.post("/mis/report", payload);

      setTaskDetails(response.data.reports || []);
      setAllTasks(response.data.tasks || []);
      setSummary(response.data.summary || {});
      setTopPerformers(response.data.topPerformers || []);
      setLowPerformers(response.data.lowPerformers || []);
    } catch (error) {
      console.log(error);
      toast.error("Failed to fetch report");
    } finally {
      setReportLoading(false);
    }
  };

  useEffect(() => {
    handleGetReport();
  }, [interval]);

  const handleResetFilters = () => {
    setInterval("yearly");
    setDateRange([null, null]);
    setSelectedDoer("all");
    setSelectedManager("all");
    setSelectedSrManager("all");
    handleGetReport({
      interval: "yearly",
      dateRange: [null, null],
      selectedDoer: "all",
      selectedManager: "all",
      selectedSrManager: "all",
    });
  };

  const exportToCSV = (data, fileName = "MIS_Report.csv") => {
    if (!data?.length) {
      toast.error("No record found");
      return;
    }

    const formattedData = data.map((item, index) => ({
      "Sr No": index + 1,
      "User Name": item.userName,
      Role: item.role,
      Departments: item.departments?.join(", "),
      "Total Tasks": item.totalTasks,
      Completed: item.completed,
      Pending: item.pending,
      Upcoming: item.upcoming,
      Overdue: item.overdue,
      Delayed: item.delayed,
      "Completion Rate %": item.completionRate,
      "On Time Rate %": item.onTimeRate,
      "Overdue Rate %": item.overdueRate,
    }));

    const headers = Object.keys(formattedData[0]);

    const csvRows = [
      headers.join(","),
      ...formattedData.map((row) =>
        headers.map((field) => `"${row[field] ?? ""}"`).join(","),
      ),
    ];

    const csvString = csvRows.join("\n");

    const blob = new Blob([csvString], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;
    link.setAttribute("download", fileName);

    document.body.appendChild(link);

    link.click();

    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const getRateBadgeClass = (val) => {
    const num = Number(val) || 0;
    if (num >= 80 || (num < 0 && num >= -30)) {
      return "bg-emerald-50 text-emerald-700 border border-emerald-200/80";
    }
    if (num >= 50 || (num < 0 && num >= -70)) {
      return "bg-amber-50 text-amber-700 border border-amber-200/80";
    }
    return "bg-rose-50 text-rose-700 border border-rose-200/80";
  };

  return (
    <div
      style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
      className="min-h-screen bg-slate-50/80 p-4 sm:p-6 space-y-6 antialiased"
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap');
        .mis-display { font-family: 'Plus Jakarta Sans', 'Inter', sans-serif; }
      `}</style>

      {/* ── HEADER & FILTER PANEL ─────────────────────────────────────── */}
      <div className="rounded-2xl border border-slate-200/80 bg-white shadow-2xs overflow-hidden">
        {/* Top Gradient Banner */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-6 py-5 text-white">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 border border-white/15 backdrop-blur-xs shrink-0">
              <BarChart3 className="h-5 w-5 text-indigo-300" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="mis-display text-lg sm:text-xl font-bold tracking-tight text-white">
                  MIS Performance Reports
                </h1>
                <span className="rounded-full bg-indigo-500/20 border border-indigo-400/30 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-200 capitalize">
                  {interval}
                </span>
                {reportLoading && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-slate-200">
                    <RefreshCcw className="h-3 w-3 animate-spin" />
                    Updating...
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-300">
                Team productivity, SLA adherence, and completion rate analytics
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleResetFilters}
              className="h-9 bg-white/10 hover:bg-white/20 text-white border-white/20 text-xs font-semibold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
              Reset
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => exportToCSV(taskDetails)}
              className="h-9 bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-semibold shadow-sm cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 mr-1.5" />
              Export CSV
            </Button>
          </div>
        </div>

        {/* Filter Controls Row */}
        <div className="p-4 sm:px-6 bg-slate-50/60 border-t border-slate-100">
          <div className="flex flex-wrap items-end gap-3.5">
            {/* Interval */}
            <div className="min-w-[165px] space-y-1.5">
              <label className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <Filter className="w-3 h-3 text-indigo-500" />
                Interval
              </label>
              <Select value={interval} onValueChange={setInterval}>
                <SelectTrigger className="h-9 rounded-lg border-slate-200 bg-white text-xs font-medium text-slate-800 shadow-2xs">
                  <SelectValue placeholder="Interval" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="weekly" className="text-xs">
                    Weekly
                  </SelectItem>
                  <SelectItem value="monthly" className="text-xs">
                    Monthly
                  </SelectItem>
                  <SelectItem value="quarterly" className="text-xs">
                    Quarterly
                  </SelectItem>
                  <SelectItem value="yearly" className="text-xs">
                    Yearly
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Date Range */}
            <div className="min-w-[250px] space-y-1.5">
              <label className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <Calendar className="w-3 h-3 text-indigo-500" />
                Date Range
              </label>
              <RangePicker
                value={dateRange}
                onChange={handleChange}
                format="DD MMM YYYY"
                className="w-full h-9 !rounded-lg !border-slate-200 !text-xs shadow-2xs"
              />
            </div>

            {/* Member (Searchable) */}
            <div className="min-w-[210px] space-y-1.5">
              <label className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <Users className="w-3 h-3 text-indigo-500" />
                Member
              </label>
              <AntdSelect
                showSearch
                allowClear
                placeholder="All Members"
                className="w-full"
                style={{ height: 36 }}
                value={selectedDoer === "all" ? undefined : selectedDoer}
                onChange={(val) => setSelectedDoer(val || "all")}
                optionFilterProp="label"
                options={[
                  { value: "all", label: "All Members" },
                  ...doers.map((item) => ({
                    value: item._id,
                    label: item.name,
                  })),
                ]}
              />
            </div>

            <Button
              type="button"
              onClick={() => handleGetReport()}
              disabled={reportLoading}
              className="h-9 px-5 rounded-lg bg-slate-900 hover:bg-indigo-600 text-white text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
            >
              {reportLoading ? (
                <>
                  <RefreshCcw className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  Loading...
                </>
              ) : (
                "Get Report"
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* ── TOP & LOW PERFORMERS LEADERBOARD ──────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* TOP PERFORMERS */}
        <Card className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 border border-amber-200/70 text-amber-600">
                <Crown className="w-4 h-4" />
              </div>
              <div>
                <h2 className="mis-display font-bold text-base text-slate-900 tracking-[-0.01em]">
                  Top Performers
                </h2>
                <p className="text-[11.5px] text-slate-500">
                  Highest task completion leaders
                </p>
              </div>
            </div>

            <span className="rounded-full bg-emerald-50 border border-emerald-200/80 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
              {topPerformers?.length || 0} Leaders
            </span>
          </div>

          {reportLoading ? (
            <PerformerSkeleton />
          ) : topPerformers?.length > 0 ? (
            <div className="space-y-2.5">
              {topPerformers.map((item, index) => {
                const rankStyle =
                  index === 0
                    ? "bg-amber-100 text-amber-800 border-amber-300"
                    : index === 1
                      ? "bg-slate-200 text-slate-700 border-slate-300"
                      : index === 2
                        ? "bg-orange-100 text-orange-800 border-orange-300"
                        : "bg-slate-100 text-slate-600 border-slate-200";

                const rateVal = Math.min(
                  Math.max(Math.abs(Number(item.completionRate) || 0), 0),
                  100,
                );

                return (
                  <div
                    key={item.userId || index}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/70 bg-slate-50/40 p-3 hover:bg-white hover:border-emerald-200 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs font-extrabold ${rankStyle}`}
                      >
                        #{index + 1}
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 truncate">
                          {item.userName}
                        </h3>
                        <span className="inline-block mt-0.5 rounded-md bg-slate-100 px-2 py-0.5 text-[10.5px] font-medium text-slate-600">
                          {item.role}
                        </span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="mis-display text-sm font-extrabold text-emerald-600">
                        {item.completionRate}%
                      </p>
                      <div className="mt-1 w-24 h-1.5 rounded-full bg-slate-200/80 overflow-hidden ml-auto">
                        <div
                          style={{ width: `${rateVal}%` }}
                          className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500"
                        />
                      </div>
                      <p className="text-[10.5px] text-slate-400 mt-0.5">
                        Completion Rate
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-10 text-center text-xs text-slate-400">
              No top performers found for this period
            </div>
          )}
        </Card>

        {/* LOW PERFORMERS */}
        <Card className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 border border-rose-200/70 text-rose-600">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <h2 className="mis-display font-bold text-base text-slate-900 tracking-[-0.01em]">
                  Needs Attention
                </h2>
                <p className="text-[11.5px] text-slate-500">
                  Members with highest overdue task ratios
                </p>
              </div>
            </div>

            <span className="rounded-full bg-rose-50 border border-rose-200/80 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
              {lowPerformers?.length || 0} Flagged
            </span>
          </div>

          {reportLoading ? (
            <PerformerSkeleton />
          ) : lowPerformers?.length > 0 ? (
            <div className="space-y-2.5">
              {lowPerformers.map((item, index) => {
                const overdueVal = Math.min(
                  Math.max(Math.abs(Number(item.overdueRate) || 0), 0),
                  100,
                );

                return (
                  <div
                    key={item.userId || index}
                    className="flex items-center justify-between gap-3 rounded-xl border border-rose-100/90 bg-rose-50/25 p-3 hover:bg-white hover:border-rose-200 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-rose-200 bg-rose-100/80 text-xs font-extrabold text-rose-700">
                        #{index + 1}
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 truncate">
                          {item.userName}
                        </h3>
                        <span className="inline-block mt-0.5 rounded-md bg-white border border-slate-200/80 px-2 py-0.5 text-[10.5px] font-medium text-slate-600">
                          {item.role}
                        </span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="mis-display text-sm font-extrabold text-rose-600">
                        {item.overdueRate}%
                      </p>
                      <div className="mt-1 w-24 h-1.5 rounded-full bg-rose-100 overflow-hidden ml-auto">
                        <div
                          style={{ width: `${overdueVal}%` }}
                          className="h-full rounded-full bg-gradient-to-r from-rose-500 to-red-600"
                        />
                      </div>
                      <p className="text-[10.5px] text-slate-400 mt-0.5">
                        Overdue Rate
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-10 text-center text-xs text-slate-400">
              No low performers found for this period
            </div>
          )}
        </Card>
      </div>

      {/* ── PERFORMANCE OVERVIEW BAR CHART ────────────────────────────── */}
      <Card className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-5 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div>
              <h2 className="mis-display font-bold text-base text-slate-900 tracking-[-0.01em]">
                Performance Overview
              </h2>
              <p className="text-[11.5px] text-slate-500">
                User-by-user completion benchmark comparison
              </p>
            </div>
          </div>

          {/* Color Threshold Legend */}
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-600">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200/70 px-2.5 py-0.5 text-emerald-700">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Strong (&ge; -30%)
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200/70 px-2.5 py-0.5 text-amber-700">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              Moderate (-31% to -70%)
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 border border-rose-200/70 px-2.5 py-0.5 text-rose-700">
              <span className="h-2 w-2 rounded-full bg-rose-500" />
              Critical (&lt; -70%)
            </span>
          </div>
        </div>

        {/* Horizontal Scroll Wrapper — preserves your exact chart logic intact */}
        <div className="w-full overflow-x-auto pb-2">
          <div
            style={{
              width: `${Math.max(100, taskDetails.length * 70)}px`,
              minWidth: "100%",
              height: "360px",
            }}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={taskDetails}
                margin={{ top: 10, right: 20, left: 0, bottom: 45 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />

                <XAxis
                  dataKey="userName"
                  tick={{ fontSize: 11, fill: "#475569" }}
                  interval={0}
                  angle={-35}
                  textAnchor="end"
                  height={60}
                />

                <YAxis
                  domain={[-100, 0]}
                  reversed={true}
                  ticks={[0, -25, -50, -75, -100]}
                  tick={{ fontSize: 11, fill: "#64748b" }}
                />

                <RechartsTooltip
                  contentStyle={{
                    borderRadius: "12px",
                    border: "1px solid #e2e8f0",
                    boxShadow: "0 10px 15px -3px rgba(15, 23, 42, 0.08)",
                    fontSize: "12px",
                  }}
                  formatter={(value) => [`${value}%`, "Completion Rate"]}
                />

                <Bar
                  dataKey="completionRate"
                  radius={[8, 8, 0, 0]}
                  maxBarSize={36}
                >
                  {taskDetails.map((entry, index) => (
                    <Cell
                      key={index}
                      fill={
                        entry.completionRate >= -30
                          ? "#22c55e"
                          : entry.completionRate >= -70
                            ? "#eab308"
                            : "#ef4444"
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </Card>

      {/* ── USER PERFORMANCE REPORT TABLE ─────────────────────────────── */}
      <Card className="rounded-2xl border border-slate-200/80 bg-white shadow-2xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="mis-display text-base font-bold text-slate-900 tracking-[-0.01em]">
              User Performance Report
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Detailed user-wise productivity, SLA compliance, and task counts
            </p>
          </div>

          <span className="self-start sm:self-auto rounded-full bg-slate-100 border border-slate-200/80 px-3 py-1 text-xs font-semibold text-slate-700">
            {taskDetails.length} Users
          </span>
        </div>

        <div className="p-4">
          <Table
            storageKey="mis-report-table"
            isLoading={reportLoading}
            loadingText="Generating user performance report..."
            emptyMessage="No report data found"
            defaultRows={10}
            fixedHeight={true}
          >
            <TableHeader>
              <TableRow>
                <TableHead
                  pin="left"
                  columnLabel="Sr. No."
                  className="min-w-[60px]"
                >
                  Sr. No.
                </TableHead>

                <TableHead
                  pin="left"
                  columnLabel="Doer"
                  className="min-w-[220px]"
                >
                  Doer
                </TableHead>

                <TableHead columnLabel="Role" className="min-w-[120px]">
                  Role
                </TableHead>

                <TableHead columnLabel="Departments" className="min-w-[180px]">
                  Departments
                </TableHead>

                <TableHead columnLabel="Total" className="text-center">
                  Total
                </TableHead>

                <TableHead columnLabel="Completed" className="text-center">
                  Completed
                </TableHead>

                <TableHead columnLabel="On Time" className="text-center">
                  On Time
                </TableHead>

                <TableHead columnLabel="Delayed" className="text-center">
                  Delayed
                </TableHead>

                <TableHead columnLabel="Pending" className="text-center">
                  Pending
                </TableHead>

                <TableHead columnLabel="Upcoming" className="text-center">
                  Upcoming
                </TableHead>

                <TableHead columnLabel="Overdue" className="text-center">
                  Overdue
                </TableHead>

                <TableHead
                  columnLabel="Overall Completion %"
                  className="text-center"
                >
                  Overall Completion %
                </TableHead>

                <TableHead columnLabel="On Time %" className="text-center">
                  On Time %
                </TableHead>

                <TableHead columnLabel="Not On Time %" className="text-center">
                  Not On Time %
                </TableHead>

                <TableHead
                  pin="right"
                  columnLabel="Actions"
                  className="text-center"
                >
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {Array.isArray(taskDetails) &&
                taskDetails.map((item, index) => {
                  const completionRate = item.completionRate || 0;
                  const onTimeRate =
                    item.onTimeCompletionRate || item.onTimeRate || 0;
                  const delayedRate = item.delayedCompletionRate || 0;

                  return (
                    <TableRow key={item.userId || index}>
                      {/* SR */}
                      <TableCell className="font-medium text-slate-500">
                        {index + 1}
                      </TableCell>

                      {/* USER */}
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="font-semibold text-slate-900">
                            {item.userName || "-"}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {item.email || "-"}
                          </span>
                        </div>
                      </TableCell>

                      {/* ROLE */}
                      <TableCell>
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/70 text-[11px] font-semibold">
                          {item.role || "-"}
                        </span>
                      </TableCell>

                      {/* DEPARTMENT */}
                      <TableCell>
                        <div className="text-xs text-slate-700">
                          {Array.isArray(item.departments)
                            ? item.departments.join(", ")
                            : item.departments || "-"}
                        </div>
                      </TableCell>

                      {/* TOTAL */}
                      <TableCell className="text-center font-bold text-slate-900">
                        {item.totalTasks || 0}
                      </TableCell>

                      {/* COMPLETED */}
                      <TableCell className="text-center">
                        <span className="font-semibold text-emerald-700">
                          {item.completed || 0}
                        </span>
                      </TableCell>

                      {/* ON TIME */}
                      <TableCell className="text-center">
                        <span className="font-semibold text-teal-700">
                          {item.doneOnTime || 0}
                        </span>
                      </TableCell>

                      {/* DELAYED */}
                      <TableCell className="text-center">
                        <span className="font-semibold text-amber-700">
                          {item.delayed || 0}
                        </span>
                      </TableCell>

                      {/* PENDING */}
                      <TableCell className="text-center">
                        <span className="font-semibold text-slate-700">
                          {item.pending || 0}
                        </span>
                      </TableCell>

                      {/* UPCOMING */}
                      <TableCell className="text-center">
                        <span className="font-semibold text-indigo-600">
                          {item.upcoming || 0}
                        </span>
                      </TableCell>

                      {/* OVERDUE */}
                      <TableCell className="text-center">
                        <span className="font-semibold text-rose-600">
                          {item.overdue || 0}
                        </span>
                      </TableCell>

                      {/* COMPLETION RATE */}
                      <TableCell className="text-center">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${getRateBadgeClass(completionRate)}`}
                        >
                          {completionRate}%
                        </span>
                      </TableCell>

                      {/* ON TIME RATE */}
                      <TableCell className="text-center">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${getRateBadgeClass(onTimeRate)}`}
                        >
                          {onTimeRate}%
                        </span>
                      </TableCell>

                      {/* DELAYED RATE */}
                      <TableCell className="text-center">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-bold">
                          {delayedRate}%
                        </span>
                      </TableCell>

                      {/* ACTION */}
                      <TableCell className="text-center">
                        <button
                          type="button"
                          onClick={() =>
                            navigate(`/user/${item.userId}`, {
                              state: {
                                userName: item.userName,
                              },
                            })
                          }
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-indigo-50 hover:text-indigo-600 hover:border-indigo-200 transition-colors cursor-pointer"
                          title="View User Report"
                        >
                          <EyeFilled />
                        </button>
                      </TableCell>
                    </TableRow>
                  );
                })}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
};

export default MisReports;
