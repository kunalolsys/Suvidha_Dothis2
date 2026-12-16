import React, { useEffect, useState } from "react";
import {
  Settings,
  Search,
  PauseCircle,
  PlayCircle,
  StopCircle,
  Eye,
  Zap,
} from "lucide-react";

// shadcn/ui components
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../../components/ui/card";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../../components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../components/ui/table";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../components/ui/dropdown-menu";
import api from "../../lib/api";
import { toast } from "sonner";
import { formatDate } from "../../lib/utilFunctions";
import { useDebounce } from "../../lib/debounce";
import DataPagination from "../../components/ui/commonPagination";
import { useLocation, useNavigate } from "react-router-dom";
import { Modal, Input as AntdInput } from "antd";
import { useSelector } from "react-redux";
const { TextArea } = AntdInput;

const getStatusBadge = (status) => {
  if (status === "In Progress") {
    return (
      <Badge
        variant="default"
        className="bg-blue-100 text-blue-800 hover:bg-blue-100"
      >
        {status}
      </Badge>
    );
  }
  if (status === "Scheduled") {
    return (
      <Badge
        variant="default"
        className="bg-yellow-100 text-yellow-800 hover:bg-yellow-100"
      >
        {status}
      </Badge>
    );
  }
  return <Badge variant="outline">{status}</Badge>;
};

// Helper for Table Header
const FmsTableHeader = () => (
  <TableHeader>
    <TableRow>
      <TableHead className="whitespace-nowrap">Launch Id</TableHead>
      <TableHead className="whitespace-nowrap">Launch Date</TableHead>
      <TableHead className="whitespace-nowrap">Fms Name</TableHead>
      <TableHead className="whitespace-nowrap">Trigger Source</TableHead>
      <TableHead className="whitespace-nowrap">Start Date</TableHead>
      <TableHead className="whitespace-nowrap">End Date</TableHead>
      <TableHead pin="right" className="text-right whitespace-nowrap">
        Actions
      </TableHead>
    </TableRow>
  </TableHeader>
);

// Helper for Action Icons
const FmsTableActions = ({ id, handleChangeAction, fms }) => (
  <TableCell className="text-right whitespace-nowrap">
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-muted-foreground"
        >
          <Settings className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Actions</DropdownMenuLabel>
        <DropdownMenuSeparator />

        {/* VIEW */}
        <DropdownMenuItem onClick={() => handleChangeAction("Edit", id)}>
          <Eye className="w-4 h-4 mr-2" />
          View Details
        </DropdownMenuItem>

        {/* HOLD */}
        {fms.status !== "Onhold" && fms.status !== "Stopped" && (
          <DropdownMenuItem onClick={() => handleChangeAction("Hold", id)}>
            <PauseCircle className="w-4 h-4 mr-2 text-amber-500" />
            Put on Hold
          </DropdownMenuItem>
        )}

        {/* RESUME */}
        {fms.status === "Onhold" && (
          <DropdownMenuItem onClick={() => handleChangeAction("Resume", id)}>
            <PlayCircle className="w-4 h-4 mr-2 text-green-500" />
            Resume Instance
          </DropdownMenuItem>
        )}

        {/* STOP */}
        {fms.status !== "Stopped" && (
          <DropdownMenuItem
            className="text-red-600"
            onClick={() => handleChangeAction("Stop", id)}
          >
            <StopCircle className="w-4 h-4 mr-2" />
            Stop Instance
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  </TableCell>
);

// --- Main Component ---
const UpcomingOngoingFms = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const source = location.state?.source;

  const [searchTerm, setSearchTerm] = useState("");
  const debounceSearch = useDebounce(searchTerm);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [activeTab, setActiveTab] = useState("upcoming");
  const [FMS, setFMS] = useState([]);
  const [loading, setLoading] = useState(false);
  const currentUser = useSelector((state) => state.users.currentUser);

  useEffect(() => {
    if (!source) return;
    setActiveTab(source);
  }, [source]);

  const fetchFMS = async (search, currentTab, currentPage, currentLimit) => {
    setLoading(true);
    try {
      const isTerminatedTab = currentTab?.toLowerCase() === "terminated";

      const payload = {
        search,
        page: currentPage,
        role: currentUser?.role?.name,
        limit: currentLimit,
        ...(isTerminatedTab
          ? { isTerminated: true }
          : { status: currentTab, isTerminated: false }),
      };

      const res = await api.post(`/fms/instances/`, payload);
      const FMSData = res.data.data || [];
      setPagination(res.data.pagination);
      setFMS(FMSData);
    } catch (err) {
      console.error(err);
      toast.error("Failed to load instances");
    } finally {
      setLoading(false);
    }
  };

  const upcomingFMS =
    Array.isArray(FMS) && FMS.length > 0
      ? FMS.filter((items) => items.status == "Upcoming")
      : [];
  const onGoingFMS =
    Array.isArray(FMS) && FMS.length > 0
      ? FMS.filter(
          (items) => items.status == "Ongoing" || items.status == "InProcess",
        )
      : [];
  const completedFMS =
    Array.isArray(FMS) && FMS.length > 0
      ? FMS.filter((items) => items.status == "Completed")
      : [];
  const onHoldFMS =
    Array.isArray(FMS) && FMS.length > 0
      ? FMS.filter((items) => items.status == "Onhold")
      : [];
  const stoppedFMS =
    Array.isArray(FMS) && FMS.length > 0
      ? FMS.filter((items) => items.status == "Stopped")
      : [];
  const terminatedFMS =
    Array.isArray(FMS) && FMS.length > 0
      ? FMS.filter(
          (item) => item.isTerminated === true || item.status === "Terminated",
        )
      : [];

  useEffect(() => {
    fetchFMS(debounceSearch, activeTab, page, limit);
  }, [debounceSearch, page, limit, activeTab, currentUser]);

  const handleTabChange = (value) => {
    setActiveTab(value);
    setPage(1);
    setLimit(10);
  };

  const handleChangeAction = async (val, id) => {
    try {
      if (val === "Edit") {
        return navigate(`/fms-engine/instance/${id}`);
      }

      if (val === "Hold" || val === "Stop") {
        let remark = "";

        Modal.confirm({
          title: val === "Hold" ? "Put Instance on Hold?" : "Stop Instance?",
          content: (
            <div className="space-y-3">
              <p>
                {val === "Hold"
                  ? "⚠️ All running and upcoming tasks will be paused."
                  : "🚨 This will permanently stop the instance and all incomplete tasks."}
              </p>

              <TextArea
                rows={3}
                placeholder="Enter reason (optional)"
                onChange={(e) => (remark = e.target.value)}
              />
            </div>
          ),
          okText: val === "Hold" ? "Yes, Hold" : "Yes, Stop",
          okType: val === "Stop" ? "danger" : "default",
          cancelText: "Cancel",

          onOk: async () => {
            if (val === "Hold") {
              await api.put(`/fms/instances/${id}/hold`, {
                reason: remark || "Manual hold",
              });
              setActiveTab("onhold");
              toast.success("Instance put on hold");
            }

            if (val === "Stop") {
              await api.put(`/fms/instances/${id}/stop`, {
                reason: remark || "Manual stop",
              });
              setActiveTab("stopped");
              toast.success("Instance stopped");
            }

            fetchFMS(debounceSearch, activeTab, page, limit);
          },
        });

        return;
      }

      if (val === "Resume") {
        await api.put(`/fms/instances/${id}/resume`);
        toast.success("Instance resumed");
        fetchFMS(debounceSearch, activeTab, page, limit);
      }
    } catch (err) {
      console.error(err);
      toast.error(err?.response?.data?.message || "Action failed");
    }
  };

  const triggerSourceMap = {
    FORM_SUBMISSION: "Open Form",
    SYSTEM_SUBMISSION: "Manual",
  };

  const renderFmsRows = (list) =>
    !loading &&
    Array.isArray(list) &&
    list.map((fms) => (
      <TableRow key={fms.instanceId || fms._id}>
        <TableCell className="font-medium whitespace-nowrap">
          {fms.instanceId || "-"}
        </TableCell>
        <TableCell className="whitespace-nowrap">
          {formatDate(fms.createdAt) || "-"}
        </TableCell>
        <TableCell className="whitespace-nowrap">
          {fms.instanceName || "-"}
        </TableCell>
        <TableCell className="whitespace-nowrap">
          {triggerSourceMap[fms.triggerType] || "-"}
        </TableCell>
        <TableCell className="whitespace-nowrap">
          {formatDate(fms.startDate) || "-"}
        </TableCell>
        <TableCell className="whitespace-nowrap">
          {formatDate(fms.endDate) || "-"}
        </TableCell>
        <FmsTableActions
          id={fms._id || fms.id}
          handleChangeAction={handleChangeAction}
          fms={fms}
        />
      </TableRow>
    ));

  const tabConfigs = [
    { value: "upcoming", label: "Upcoming", data: upcomingFMS },
    { value: "ongoing", label: "Ongoing", data: onGoingFMS },
    { value: "completed", label: "Completed", data: completedFMS },
    { value: "onhold", label: "On Hold", data: onHoldFMS },
    { value: "stopped", label: "Stopped", data: stoppedFMS },
    { value: "terminated", label: "Terminated", data: terminatedFMS },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50/30 p-4">
      <Card className="border-0 shadow-lg bg-white/80 backdrop-blur-sm">
        <CardHeader className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white px-6 py-5 border-b border-white/10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            {/* Left: Icon Badge + Title & Subtitle */}
            <div className="flex items-center gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 border border-white/15">
                <Zap className="h-5 w-5 text-indigo-300" />
              </div>
              <div>
                <div className="flex items-center gap-2.5">
                  <CardTitle className="text-lg sm:text-xl font-bold tracking-tight text-white">
                    FMS Status
                  </CardTitle>
                  <span className="rounded-full bg-indigo-500/20 border border-indigo-400/30 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-200">
                    Live Tracker
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-0.5">
                  Monitor active workflow instances, step progress, and
                  completion status
                </p>
              </div>
            </div>

            {/* Right: Dark-Themed Search Input */}
            <div className="relative w-full sm:w-[290px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-300 pointer-events-none" />
              <Input
                type="search"
                placeholder="Search FMS..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setPage(1);
                }}
                className="h-9 w-full pl-9 rounded-xl border-white/15 bg-white/10 text-xs text-white placeholder:text-slate-300 focus-visible:border-indigo-400 focus-visible:bg-white/15 focus-visible:ring-2 focus-visible:ring-indigo-400/25 transition-all"
              />
            </div>
          </div>
        </CardHeader>

        <CardContent className="">
          <Tabs value={activeTab} onValueChange={handleTabChange}>
            {/* Elevated Segmented Tabs Bar */}
            <div className="mb-3 rounded-xl border border-slate-200/90 bg-slate-50/70 p-2 shadow-2xs">
              <TabsList className="inline-flex flex-wrap h-auto items-center rounded-lg bg-slate-200/70 p-1 text-slate-600">
                {tabConfigs.map((tab) => (
                  <TabsTrigger
                    key={tab.value}
                    value={tab.value}
                    className="rounded-md px-3.5 py-1.5 text-xs font-semibold transition-all data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-2xs cursor-pointer"
                  >
                    {tab.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>

            {tabConfigs.map((tab) => (
              <TabsContent key={tab.value} value={tab.value} className="mt-0">
                <Table
                  storageKey="fms-upcoming-ongoing-table"
                  stickyActions={true}
                  isLoading={loading}
                  loadingText={`Loading ${tab.label.toLowerCase()} FMS...`}
                  emptyMessage="No FMS found."
                >
                  <FmsTableHeader />
                  <TableBody>{renderFmsRows(tab.data)}</TableBody>
                </Table>

                <div className="mt-4">
                  <DataPagination
                    page={page}
                    limit={limit}
                    total={pagination?.total || 0}
                    totalPages={pagination?.pages || 1}
                    onPageChange={(p) => setPage(p)}
                    onLimitChange={(l) => {
                      setLimit(l);
                      setPage(1);
                    }}
                  />
                </div>
              </TabsContent>
            ))}
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
};

export default UpcomingOngoingFms;
