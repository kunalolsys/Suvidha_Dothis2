import React, { useState, useEffect, useMemo } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  exportRoleBasedTasksThunk,
  fetchMyTasks,
  fetchTaskCounts,
  getFilterTasks,
  getRoleBasedTasks,
} from "../../redux/slices/myTask/myTaskSlice.js";
import api from "../../lib/api";
import { toast } from "sonner";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Upload,
  FileText,
  History,
  Search,
  Download,
  RefreshCcw,
  AlertCircle,
  Clock,
  CheckCircle2,
  ClipboardList,
  Clock1,
  Clock2Icon,
  MessageCircle,
  MessageSquarePlus,
  RotateCcw,
  Layers,
  Zap,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import * as XLSX from "xlsx";

// shadcn/ui components
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";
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
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../../components/ui/tooltip";
import { Progress } from "../../components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { Checkbox } from "../../components/ui/checkbox";
import { useDebounce } from "../../lib/debounce.js";
import ViewLink from "./attachmentViewer.jsx";
import {
  formatDate,
  formatLabel,
  getDueStatus,
} from "../../lib/utilFunctions.js";
import { fetchTasksWithStats } from "../../redux/slices/task/taskSlice.js";
import { Label } from "../../components/ui/index.jsx";
import dayjs from "dayjs";
import TaskChat from "../../components/TaskChat.jsx";
import { useSocket } from "../../context/SocketContext.jsx";
import { message, Popover, Skeleton } from "antd";
import { Select as AntdSelect } from "antd";

// Priority Badge
const PriorityBadge = ({ priority }) => {
  const config = {
    high: { label: "High", class: "bg-red-100 text-red-800 border-red-200" },
    medium: {
      label: "Medium",
      class: "bg-yellow-100 text-yellow-800 border-yellow-200",
    },
    low: {
      label: "Low",
      class: "bg-green-100 text-green-800 border-green-200",
    },
  };

  const { label, class: className } =
    config[priority?.toLowerCase()] || config.medium;

  return (
    <Badge variant="outline" className={`text-xs font-medium ${className}`}>
      {label}
    </Badge>
  );
};

// Status Badges with icons
const getStatusBadge = (status) => {
  switch (status) {
    case "Overdue":
      return (
        <Badge variant="destructive" className="flex items-center gap-1">
          <AlertCircle className="h-3 w-3" />
          {status}
        </Badge>
      );
    case "Due Today":
      return (
        <Badge
          variant="outline"
          className="flex items-center gap-1 text-yellow-600 border-yellow-300 bg-yellow-50"
        >
          <Clock className="h-3 w-3" />
          {status}
        </Badge>
      );
    case "Completed":
      return (
        <Badge
          variant="outline"
          className="flex items-center gap-1 text-green-600 border-green-300 bg-green-50"
        >
          <CheckCircle2 className="h-3 w-3" />
          Completed
        </Badge>
      );
    default:
      return <Badge variant="outline">{status}</Badge>;
  }
};

// Today's Task Actions
const TodayTaskActions = ({
  activeTab,
  task,
  onChecklist,
  onFillForm,
  setSelectedQueryTask,
  setQueryDrawerOpen,
  unreadCount,
  setUnreadMap,
  setReopenTask,
  setReopenModalOpen,
}) => {
  const checkList =
    task.checklist && Array.isArray(task.checklist) ? task.checklist : [];
  const form =
    task.createdForm && Array.isArray(task.createdForm) ? task.createdForm : [];
  const isCompleteActiveTab = activeTab === "completed";
  const alreadyReopened = task?.isReopen;
  const fmsType = task.taskType === "FmsInstanceTask";
  const bucketStatus = task?.bucketId?.status;

  return (
    <TooltipProvider>
      <div className="flex gap-1">
        {!isCompleteActiveTab && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-gray-600 hover:bg-gray-50 cursor-pointer"
                onClick={() => onChecklist(task)}
                disabled={checkList && checkList.length === 0}
              >
                <ClipboardList className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              <p>View Checklist</p>
            </TooltipContent>
          </Tooltip>
        )}
        {!isCompleteActiveTab && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                disabled={form && form.length === 0}
                className="h-8 w-8 text-blue-600 hover:bg-blue-50 cursor-pointer"
                onClick={() => onFillForm(task)}
              >
                <FileText className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              <p>Fill Form</p>
            </TooltipContent>
          </Tooltip>
        )}
        {!isCompleteActiveTab && (
          <Tooltip>
            <TooltipTrigger asChild>
              <div className="relative">
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 rounded-full cursor-pointer text-blue-600 bg-blue-50 hover:bg-blue-100 hover:text-blue-700 transition-all duration-200"
                  onClick={() => {
                    setSelectedQueryTask(task);
                    setQueryDrawerOpen(true);

                    setUnreadMap((prev) => ({
                      ...prev,
                      [task.conversationId]: 0,
                    }));
                  }}
                >
                  <MessageCircle className="h-4 w-4" />
                </Button>

                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 flex items-center justify-center text-[10px] font-bold text-white bg-red-500 rounded-full shadow">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </div>
            </TooltipTrigger>
            <TooltipContent>
              <p>Open Conversation</p>
            </TooltipContent>
          </Tooltip>
        )}{" "}
        {isCompleteActiveTab && !fmsType && (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex">
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={alreadyReopened || bucketStatus === "Completed"}
                  onClick={() => {
                    setReopenTask(task);
                    setReopenModalOpen(true);
                  }}
                  className={`h-8 w-8 ${
                    alreadyReopened || bucketStatus === "Completed"
                      ? "text-gray-400 cursor-not-allowed"
                      : "text-yellow-600 hover:bg-yellow-50 cursor-pointer"
                  }`}
                >
                  <RotateCcw className="h-4 w-4" />
                </Button>
              </span>
            </TooltipTrigger>

            <TooltipContent>
              <p>
                {bucketStatus === "Completed"
                  ? "Cannot reopen: Task Bucket is already completed"
                  : alreadyReopened
                    ? "Task already reopened"
                    : "Reopen Task"}
              </p>
            </TooltipContent>
          </Tooltip>
        )}
      </div>
    </TooltipProvider>
  );
};

// Task Progress Component
const TaskProgress = ({ completed, total }) => {
  const percentage = total > 0 ? (completed / total) * 100 : 0;

  return (
    <div className="flex items-center gap-3">
      <Progress value={percentage} className="w-24" />
      <span className="text-sm text-gray-600">
        {completed}/{total}
      </span>
    </div>
  );
};

// Stats Cards Component
const StatsCards = ({
  allTaskCounts,
  selectedStat,
  onStatClick,
  isLoading,
}) => {
  const getCardClass = (type, color) => `
    cursor-pointer transition-all duration-200 transform hover:scale-105
    ${selectedStat === type ? `ring-2 ring-${color}-500 shadow-lg scale-105` : ""}
  `;

  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
      <Card
        className={`${getCardClass("total", "blue")} bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200`}
        onClick={() => onStatClick("total")}
      >
        <CardContent className="p-2">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-blue-600">
                Total Assigned
              </p>
              {isLoading ? (
                <div className="mt-1.5 h-7 w-14 rounded-md bg-blue-200/80 animate-pulse" />
              ) : (
                <p className="text-2xl font-bold text-blue-700">
                  {allTaskCounts?.total || 0}
                </p>
              )}
            </div>
            <div className="p-2 bg-blue-100 rounded-lg">
              <FileText className="h-6 w-6 text-blue-600" />
            </div>
          </div>
        </CardContent>
      </Card>
      <Card
        className={`${getCardClass("pending", "yellow")} bg-gradient-to-br from-yellow-50 to-yellow-100 border-yellow-200`}
        onClick={() => onStatClick("pending")}
      >
        <CardContent className="p-2">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-yellow-700">Pending</p>
              {isLoading ? (
                <div className="mt-1.5 h-7 w-14 rounded-md bg-yellow-200/90 animate-pulse" />
              ) : (
                <p className="text-2xl font-bold text-yellow-800">
                  {allTaskCounts?.counts?.Pending || 0}
                </p>
              )}
            </div>

            <div className="p-2 bg-yellow-200 rounded-lg">
              <Clock2Icon className="h-6 w-6 text-yellow-700" />
            </div>
          </div>
        </CardContent>
      </Card>
      <Card
        className={`${getCardClass("overdue", "red")} bg-gradient-to-br from-red-50 to-red-100 border-red-200`}
        onClick={() => onStatClick("overdue")}
      >
        <CardContent className="p-2">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-red-600">Overdue</p>
              {isLoading ? (
                <div className="mt-1.5 h-7 w-14 rounded-md bg-red-200/80 animate-pulse" />
              ) : (
                <p className="text-2xl font-bold text-red-700">
                  {allTaskCounts?.counts?.Overdue || 0}
                </p>
              )}
            </div>
            <div className="p-2 bg-red-100 rounded-lg">
              <AlertCircle className="h-6 w-6 text-red-600" />
            </div>
          </div>
        </CardContent>
      </Card>
      <Card
        className={`${getCardClass("completed", "green")} bg-gradient-to-br from-green-50 to-green-100 border-green-200`}
        onClick={() => onStatClick("completed")}
      >
        <CardContent className="p-2">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-green-600">Completed</p>
              {isLoading ? (
                <div className="mt-1.5 h-7 w-14 rounded-md bg-green-200/80 animate-pulse" />
              ) : (
                <p className="text-2xl font-bold text-green-700">
                  {allTaskCounts?.counts?.Completed || 0}
                </p>
              )}
            </div>
            <div className="p-2 bg-green-100 rounded-lg">
              <CheckCircle2 className="h-6 w-6 text-green-600" />
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

const FilterBar = ({
  searchTerm,
  setSearchTerm,
  selectedFilterStatus,
  onFilterStatusChange,
  showExport = false,
  onExport,
  isExporting,
  doers,
  managers,
  srManagers,
  selectedDoer,
  setSelectedDoer,
  selectedManager,
  setSelectedManager,
  selectedSrManager,
  setSelectedSrManager,
  currentUser,
  selectedTemplate,
  setSelectedTemplate,
  templates,
  loading,
  engineViewTab,
}) => {
  const handleFilterChange = (setter, value) => {
    setter(value);
  };

  return (
    <div className="mb-2 rounded-xl border border-slate-200/90 bg-white shadow-2xs overflow-visible">
      <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 p-3 bg-gradient-to-b from-slate-50/70 to-white">
        {/* Search Input */}
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
          <Input
            placeholder="Search by Task ID or Title..."
            className="h-9 w-full pl-9 pr-8 rounded-lg border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 shadow-2xs focus-visible:border-indigo-400 focus-visible:ring-2 focus-visible:ring-indigo-500/15 transition-all"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm("")}
              title="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-semibold cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>

        {/* Doer, Status & Template Dropdowns */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
          <AntdSelect
            showSearch
            allowClear
            placeholder="All Doers"
            className="w-[235px]"
            style={{ height: 36 }}
            popupMatchSelectWidth={260}
            value={selectedDoer === "all" ? undefined : selectedDoer}
            onChange={(val) =>
              handleFilterChange(setSelectedDoer, val || "all")
            }
            optionFilterProp="label"
            options={[
              { value: "all", label: "All Doers" },
              ...doers.map((doer) => ({
                value: doer._id,
                label: doer.name,
              })),
            ]}
          />

          <Select
            value={selectedFilterStatus}
            onValueChange={onFilterStatusChange}
          >
            <SelectTrigger className="h-9 w-[150px] rounded-lg border-slate-200 bg-white text-xs font-medium text-slate-700 shadow-2xs hover:border-slate-300 focus:ring-2 focus:ring-indigo-500/15">
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">
                All Statuses
              </SelectItem>
              <SelectItem value="Pending" className="text-xs">
                Pending
              </SelectItem>
              <SelectItem value="Completed" className="text-xs">
                Completed
              </SelectItem>
              <SelectItem value="Overdue" className="text-xs">
                Overdue
              </SelectItem>
              <SelectItem value="Due Today" className="text-xs">
                Due Today
              </SelectItem>
              <SelectItem value="Reopened" className="text-xs">
                Re-opened
              </SelectItem>
            </SelectContent>
          </Select>

          {engineViewTab === "fms" && (
            <Select
              value={selectedTemplate}
              onValueChange={(val) => setSelectedTemplate(val)}
              disabled={loading}
            >
              <SelectTrigger className="h-9 w-[180px] rounded-lg border-slate-200 bg-white text-xs font-medium text-slate-700 shadow-2xs hover:border-slate-300 focus:ring-2 focus:ring-indigo-500/15">
                <SelectValue
                  placeholder={loading ? "Loading..." : "All Templates"}
                />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  value="all"
                  className="text-xs font-semibold text-blue-700"
                >
                  All Templates
                </SelectItem>
                {templates.map((template) => (
                  <SelectItem
                    key={template._id}
                    value={template._id}
                    className="text-xs"
                  >
                    {template.templateName} ({template.fmsId})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        {/* Export Action */}
        {showExport && (
          <Button
            type="button"
            className="h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-indigo-600 text-white text-xs font-semibold whitespace-nowrap shadow-2xs transition-colors cursor-pointer shrink-0"
            onClick={onExport}
            disabled={isExporting}
          >
            {isExporting ? (
              <>
                <RefreshCcw className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                Exporting...
              </>
            ) : (
              <>
                <Upload className="mr-1.5 h-3.5 w-3.5" />
                Export CSV
              </>
            )}
          </Button>
        )}
      </div>
    </div>
  );
};

const Pagination = ({
  totalItems,
  itemsPerPage,
  setItemsPerPage,
  currentPage,
  onPageChange,
  isLoading,
}) => {
  const totalPages = Math.ceil(totalItems / itemsPerPage);
  if (totalItems === 0) return null;

  return (
    <div className="flex flex-col md:flex-row justify-between items-center mt-4 gap-4 px-2">
      <div className="flex items-center gap-2">
        <span className="text-sm text-gray-600 w-50">Rows per page:</span>
        <Select
          value={String(itemsPerPage)}
          onValueChange={(val) => {
            setItemsPerPage(Number(val));
            onPageChange(1);
          }}
          disabled={isLoading}
        >
          <SelectTrigger className="w-[70px] h-8 bg-white">
            <SelectValue placeholder={itemsPerPage} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="5">5</SelectItem>
            <SelectItem value="10">10</SelectItem>
            <SelectItem value="20">20</SelectItem>
            <SelectItem value="50">50</SelectItem>
            <SelectItem value="100">100</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="flex items-center gap-2">
        <span className="text-sm text-gray-700 font-medium mr-2">
          Page <span className="font-bold">{currentPage}</span> of{" "}
          <span className="font-bold">{totalPages || 1}</span>
        </span>
        <Button
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          disabled={currentPage === 1 || isLoading}
          variant="outline"
          size="sm"
          className="h-8"
        >
          Previous
        </Button>
        <Button
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage === totalPages || isLoading}
          variant="outline"
          size="sm"
          className="h-8"
        >
          Next
        </Button>
      </div>
    </div>
  );
};

// --- Main Component ---
const ManagerView = () => {
  const dispatch = useDispatch();
  const {
    tasks: fetchedTasks,
    taskCounts,
    status,
    totalTasks,
  } = useSelector((state) => state.myTasks);
  const { currentUser } = useSelector((state) => state.users);
  const { isConnected, socket } = useSocket();

  const navigate = useNavigate();
  const location = useLocation();
  const source = location.state?.source;

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedFilterStatus, setSelectedFilterStatus] = useState("all");
  const [selectedDoer, setSelectedDoer] = useState("all");
  const [selectedManager, setSelectedManager] = useState("all");
  const [selectedSrManager, setSelectedSrManager] = useState("all");
  const [selectedAssignor, setSelectedAssignor] = useState("all");
  const [activeTab, setActiveTab] = useState("today");

  // SUB-TAB FILTER ("all" | "dothis" | "fms")
  const [engineViewTab, setEngineViewTab] = useState("all");

  const [selectedStatFilter, setSelectedStatFilter] = useState(null);
  useEffect(() => {
    if (!source) return;
    setSelectedStatFilter(source);
  }, [source]);

  const [localCurrentPage, setLocalCurrentPage] = useState(1);
  const [localItemsPerPage, setLocalItemsPerPage] = useState(10);
  const [isDescriptionDialogOpen, setIsDescriptionDialogOpen] = useState(false);
  const [fullDescription, setFullDescription] = useState("");
  const [isExporting, setIsExporting] = useState(false);
  const [doers, setDoers] = useState([]);
  const [managers, setManagers] = useState([]);
  const [srManagers, setSrManagers] = useState([]);

  // Dialog states
  const [isChecklistDialogOpen, setIsChecklistDialogOpen] = useState(false);
  const [selectedTaskForChecklist, setSelectedTaskForChecklist] =
    useState(null);
  const [checklistItems, setChecklistItems] = useState([]);

  const [isFillFormDialogOpen, setIsFillFormDialogOpen] = useState(false);
  const [selectedTaskForForm, setSelectedTaskForForm] = useState(null);
  const [queryDrawerOpen, setQueryDrawerOpen] = useState(false);
  const [selectedQueryTask, setSelectedQueryTask] = useState(null);
  const [unreadMap, setUnreadMap] = useState({});

  // Reopen state
  const [reopenModalOpen, setReopenModalOpen] = useState(false);
  const [reopenTask, setReopenTask] = useState(null);
  const [reopenReason, setReopenReason] = useState("");
  const [reopenLoading, setReopenLoading] = useState(false);
  const [refreshTaskAfterReopen, setRefreshTaskAfterReopen] = useState(false);
  const [templates, setTemplates] = useState([]);
  const [selectedTemplate, setSelectedTemplate] = useState("all");
  const [loading, setLoading] = useState(false);
  const [statsLoading, setStatsLoading] = useState(true);

  // Server-side Sorting State
  const [sortConfig, setSortConfig] = useState({ key: null, direction: "asc" });

  // Toggle Handler (Triggers backend refetch and resets page to 1)
  const handleSort = (columnKey) => {
    let direction = "asc";
    if (sortConfig.key === columnKey && sortConfig.direction === "asc") {
      direction = "desc";
    }
    setSortConfig({ key: columnKey, direction });
    setLocalCurrentPage(1);
  };

  // Dynamic Sort Icon
  const getSortIcon = (columnKey) => {
    if (sortConfig.key !== columnKey) {
      return (
        <ArrowUpDown className="h-3.5 w-3.5 text-slate-400 opacity-60 ml-1 inline" />
      );
    }
    return sortConfig.direction === "asc" ? (
      <ArrowUp className="h-3.5 w-3.5 text-indigo-300 ml-1 inline" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-indigo-300 ml-1 inline" />
    );
  };

  // BIDIRECTIONAL SYNCHRONIZATION: DROPDOWN SELECT -> STATS CARD SELECTION
  const handleDropdownStatusChange = (val) => {
    setSelectedFilterStatus(val);
    setLocalCurrentPage(1);

    switch (val) {
      case "Pending":
        setSelectedStatFilter("pending");
        break;
      case "Completed":
        setSelectedStatFilter("completed");
        setActiveTab("completed");
        break;
      case "Overdue":
        setSelectedStatFilter("overdue");
        setActiveTab("today");
        break;
      case "Due Today":
        setSelectedStatFilter("dueToday");
        setActiveTab("today");
        break;
      case "all":
      default:
        setSelectedStatFilter("total");
        break;
    }
  };

  useEffect(() => {
    const fetchTemplates = async () => {
      if (!currentUser?._id) return;

      setLoading(true);
      try {
        const response = await api.post("/fms/assigned-templates", {
          userId: currentUser._id,
          role: currentUser.role?.name,
          selectedDoer,
          selectedManager,
          selectedSrManager,
        });

        if (response.data?.success) {
          setTemplates(response.data.data);
        }
      } catch (error) {
        console.error("Error fetching role-based templates:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchTemplates();
  }, [currentUser, selectedDoer, selectedManager, selectedSrManager]);

  const handleReopenTask = async () => {
    if (!reopenReason.trim()) {
      toast.error("Please enter reopen reason");
      return;
    }
    try {
      setReopenLoading(true);

      await api.patch(`/tasks/${reopenTask._id}/reopen`, {
        reason: reopenReason,
      });

      toast.success("Task reopened successfully");

      setReopenModalOpen(false);
      setReopenTask(null);
      setReopenReason("");

      setActiveTab("today");
      setSelectedStatFilter("total");
      setSelectedFilterStatus("all");
      setLocalCurrentPage(1);
      setSearchTerm("");

      setRefreshTaskAfterReopen((prev) => !prev);
      fetchTasksForDashboard();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to reopen task");
    } finally {
      setReopenLoading(false);
    }
  };

  useEffect(() => {
    if (!socket) return;

    if (selectedQueryTask?.conversationId) {
      socket.emit("join-conversation", selectedQueryTask.conversationId);
    }

    return () => {
      if (selectedQueryTask?.conversationId) {
        socket.emit("leave-conversation", selectedQueryTask.conversationId);
      }
    };
  }, [socket, selectedQueryTask?.conversationId]);

  useEffect(() => {
    if (!socket) return;

    const handleUnread = ({ conversationId, count }) => {
      setUnreadMap((prev) => ({
        ...prev,
        [conversationId]: count,
      }));
    };

    socket.on("unread-count", handleUnread);

    return () => {
      socket.off("unread-count", handleUnread);
    };
  }, [socket]);

  const getViewDetails = () => {
    const rawRole =
      typeof currentUser?.role === "string"
        ? currentUser.role
        : currentUser?.role?.displayName || currentUser?.role?.name || "";

    const normalizedRole = String(rawRole).trim().toLowerCase();

    switch (normalizedRole) {
      case "manager":
        return {
          title: "Manager View",
          description:
            "Monitor team task progress, pending approvals, and daily workflow deadlines",
        };
      case "sr. manager":
      case "sr._manager":
      case "senior manager":
        return {
          title: "Sr. Manager View",
          description:
            "Oversee department-wide tasks, escalations, and team performance across managers",
        };
      case "owner":
        return {
          title: "Owner View",
          description:
            "Track organization-wide operations, task completion trends, and critical bottlenecks",
        };
      case "admin":
      case "super":
      case "superadmin":
        return {
          title: "Admin View",
          description:
            "Manage and review all assigned tasks, workflows, and operational statuses across teams",
        };
      default:
        return {
          title: "Task View",
          description:
            "Track and manage assigned tasks, upcoming deadlines, and workflow statuses",
        };
    }
  };
  const { title: viewHeading, description: viewDescription } = getViewDetails();

  useEffect(() => {
    if (currentUser?._id) {
      setSelectedAssignor(currentUser._id);
    }
  }, [currentUser, dispatch]);

  const [allTaskCounts, setAllTaskCounts] = useState(null);

  const fetchTasksForDashboard = async () => {
    if (!currentUser?._id) return;
    setStatsLoading(true);
    try {
      const res = await dispatch(
        fetchTasksWithStats({
          userId: currentUser?._id,
          role: currentUser?.role?.name,
        }),
      ).unwrap();
      setAllTaskCounts(res);
    } catch (error) {
      console.log(error);
    } finally {
      setStatsLoading(false);
    }
  };

  useEffect(() => {
    fetchTasksForDashboard();
  }, [currentUser, reopenLoading, refreshTaskAfterReopen]);

  const [allUsers, setAllUsers] = useState([]);
  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const response = await api.get("/setup/users/allUsers");
        const users = response.data?.data || [];
        setAllUsers(users);

        const managers = users.filter((u) => u.role?.name === "manager");
        const srManagers = users.filter((u) => u.role?.name === "sr._manager");

        setDoers(users);
        setManagers(managers);
        setSrManagers(srManagers);
      } catch (error) {
        console.error("Failed to fetch users:", error);
        toast.error("Could not load users.");
      }
    };

    if (currentUser?._id) {
      fetchUsers();
    }
  }, [currentUser]);

  // BIDIRECTIONAL SYNCHRONIZATION: STATS CARD CLICK -> DROPDOWN SELECTION
  const handleStatClick = (statType) => {
    if (statType === "dueToday" || statType === "overdue") {
      setSelectedStatFilter(statType);
      const statusMap = { dueToday: "Due Today", overdue: "Overdue" };
      setSelectedFilterStatus(statusMap[statType]);
    } else if (statType === "completed") {
      setSelectedStatFilter(statType);
      setSelectedFilterStatus("Completed");
    } else if (statType === "pending") {
      setSelectedStatFilter(statType);
      setSelectedFilterStatus("Pending");
    } else {
      setSelectedStatFilter("total");
      setSelectedFilterStatus("all");
    }
    setLocalCurrentPage(1);
    setSearchTerm("");

    if (statType === "completed") setActiveTab("completed");
    else if (
      statType === "overdue" ||
      statType === "dueToday" ||
      statType === "total"
    )
      setActiveTab("today");
  };

  const debouncedSearch = useDebounce(searchTerm);

  const getDepartmentIds = (department) => {
    try {
      const parsed =
        typeof department === "string" ? JSON.parse(department) : department;

      if (!Array.isArray(parsed)) return [];

      return parsed.map((dep) => (typeof dep === "object" ? dep._id : dep));
    } catch (e) {
      return [];
    }
  };
  const departmentId = getDepartmentIds(currentUser?.department);

  // SERVER-SIDE FETCH TRIGGER PASSING taskTypeFilter AND sortConfig
  useEffect(() => {
    if (currentUser?._id) {
      dispatch(
        getRoleBasedTasks({
          userId: currentUser._id,
          role: currentUser.role?.name,
          departmentId: departmentId,
          page: localCurrentPage,
          limit: localItemsPerPage,
          selectedDoer,
          selectedManager,
          selectedSrManager,
          search: debouncedSearch,
          selectedTemplate,
          taskTypeFilter: engineViewTab,
          ...(sortConfig.key && {
            sortBy: sortConfig.key,
            sortOrder: sortConfig.direction,
          }),
          filters: {
            stat: selectedStatFilter || null,
            taskCategory: selectedStatFilter
              ? null
              : activeTab === "today"
                ? "today_backlog"
                : activeTab === "upcoming"
                  ? "upcoming"
                  : activeTab === "completed"
                    ? "completed"
                    : null,
            status:
              selectedFilterStatus === "all" ? null : selectedFilterStatus,
          },
        }),
      );
    }
  }, [
    currentUser,
    dispatch,
    activeTab,
    engineViewTab,
    selectedStatFilter,
    selectedFilterStatus,
    selectedDoer,
    selectedManager,
    selectedSrManager,
    localCurrentPage,
    localItemsPerPage,
    debouncedSearch,
    reopenLoading,
    selectedTemplate,
    refreshTaskAfterReopen,
    sortConfig,
  ]);

  // DYNAMIC HEADERS FOR FMS SUBMISSION DATA
  const dynamicFmsHeaders = useMemo(() => {
    const headersMap = new Map();

    if (!Array.isArray(fetchedTasks)) return [];

    fetchedTasks.forEach((task) => {
      if (task.taskType === "FmsInstanceTask" && task.submissionData) {
        Object.values(task.submissionData).forEach((field) => {
          if (field && field.isTableColumn === true && field.label) {
            headersMap.set(field.label, field.label);
          }
        });
      }
    });

    return Array.from(headersMap.values());
  }, [fetchedTasks]);

  if (!currentUser) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-100">
        <RefreshCcw className="w-8 h-8 animate-spin text-blue-500" />
      </div>
    );
  }

  const handleTabChange = (value) => {
    setActiveTab(value);
    setSelectedStatFilter(null);
    setSelectedFilterStatus("all");
    setLocalCurrentPage(1);
    setSearchTerm("");
    setSelectedDoer("all");
    setSelectedManager("all");
    setSelectedSrManager("all");
  };

  const handleChecklistClick = (task) => {
    setSelectedTaskForChecklist(task);
    setChecklistItems(task.checklist || []);
    setIsChecklistDialogOpen(true);
  };

  const handleFillFormClick = (task) => {
    setSelectedTaskForForm(task);
    setIsFillFormDialogOpen(true);
  };

  const handleViewDescription = (desc) => {
    setFullDescription(desc);
    setIsDescriptionDialogOpen(true);
  };

  const handleExport = async () => {
    try {
      setIsExporting(true);

      await dispatch(
        exportRoleBasedTasksThunk({
          userId: currentUser._id,
          role: currentUser.role?.name,
          departmentId: departmentId,
          selectedDoer: selectedDoer || null,
          selectedManager: selectedManager || null,
          selectedSrManager: selectedSrManager || null,
          search: debouncedSearch || searchTerm || "",
          selectedTemplate: selectedTemplate || null,
          taskTypeFilter: engineViewTab,
          filters: {
            stat: selectedStatFilter || null,
            taskCategory: selectedStatFilter
              ? null
              : activeTab === "today"
                ? "today_backlog"
                : activeTab === "upcoming"
                  ? "upcoming"
                  : activeTab === "completed"
                    ? "completed"
                    : null,
            status:
              selectedFilterStatus === "all" ? null : selectedFilterStatus,
          },
        }),
      ).unwrap();

      message.success("Tasks exported successfully!");
    } catch (err) {
      message.error("Failed to export tasks");
    } finally {
      setIsExporting(false);
    }
  };

  // --- Dynamic Table Headers ---
  const CommonTableHeaders = () => (
    <TableHeader>
      <TableRow>
        <TableHead className="w-[65px] min-w-[65px] whitespace-nowrap">
          Sr. No.
        </TableHead>
        <TableHead className="w-[105px] min-w-[105px] whitespace-nowrap">
          Task Id
        </TableHead>

        {/* Clickable Status Header */}
        <TableHead
          className="w-[125px] min-w-[125px] whitespace-nowrap cursor-pointer select-none"
          onClick={() => handleSort("status")}
        >
          <div className="flex items-center gap-1">
            <span>Status</span>
            {getSortIcon("status")}
          </div>
        </TableHead>

        <TableHead className="w-[130px] min-w-[130px] whitespace-nowrap">
          Actions
        </TableHead>
        <TableHead className="min-w-[220px] max-w-[270px]">
          Task Title
        </TableHead>
        <TableHead className="min-w-[230px] max-w-[280px]">
          Description
        </TableHead>

        {engineViewTab === "fms" &&
          dynamicFmsHeaders.map((headerLabel) => (
            <TableHead
              key={headerLabel}
              className="min-w-[150px] font-semibold whitespace-nowrap"
            >
              {headerLabel}
            </TableHead>
          ))}

        <TableHead className="min-w-[155px] whitespace-nowrap">
          Assigned By
        </TableHead>
        <TableHead className="min-w-[155px] whitespace-nowrap">
          Assigned To
        </TableHead>
        <TableHead className="w-[135px] min-w-[135px] whitespace-nowrap">
          Type
        </TableHead>
        <TableHead className="w-[110px] min-w-[110px] whitespace-nowrap">
          Attachment
        </TableHead>

        {/* Clickable Start Date Header */}
        <TableHead
          className="min-w-[170px] whitespace-nowrap cursor-pointer select-none"
          onClick={() => handleSort("startDate")}
        >
          <div className="flex items-center gap-1">
            <span>Start Date & Time</span>
            {getSortIcon("startDate")}
          </div>
        </TableHead>

        {/* Clickable Due Date Header */}
        <TableHead
          className="min-w-[170px] whitespace-nowrap cursor-pointer select-none"
          onClick={() => handleSort("dueDate")}
        >
          <div className="flex items-center gap-1">
            <span>Due Date & Time</span>
            {getSortIcon("dueDate")}
          </div>
        </TableHead>

        {/* Clickable Completed At Header */}
        <TableHead
          className="min-w-[170px] whitespace-nowrap cursor-pointer select-none"
          onClick={() => handleSort("completedAt")}
        >
          <div className="flex items-center gap-1">
            <span>Completed At</span>
            {getSortIcon("completedAt")}
          </div>
        </TableHead>

        <TableHead className="min-w-[165px] whitespace-nowrap">
          Time left
        </TableHead>
      </TableRow>
    </TableHeader>
  );

  // --- Common Row Render Logic ---
  const renderCommonRow = (task, index) => {
    const assignedByUser =
      Array.isArray(allUsers) && allUsers.length > 0
        ? allUsers.find((u) => u._id === task.assignedBy?._id)
        : null;
    const assignedToUser =
      Array.isArray(allUsers) && allUsers.length > 0
        ? allUsers.find((u) => u._id === task.assignedTo?._id)
        : null;

    return (
      <TableRow
        key={task._id}
        className={`
          ${task.isOverdue ? "bg-red-50" : ""}
          ${task.isReopen ? "bg-yellow-50 border-l-4 border-yellow-500" : ""}
        `}
      >
        <TableCell className="whitespace-nowrap">
          {(localCurrentPage - 1) * localItemsPerPage + index + 1}
        </TableCell>
        <TableCell className="whitespace-nowrap font-medium">
          {task.TaskId || "-"}
        </TableCell>
        <TableCell className="whitespace-nowrap">
          {getStatusBadge(task.status)}
        </TableCell>
        <TableCell className="whitespace-nowrap">
          <TodayTaskActions
            activeTab={activeTab}
            task={task}
            onChecklist={handleChecklistClick}
            onFillForm={handleFillFormClick}
            setSelectedQueryTask={setSelectedQueryTask}
            setQueryDrawerOpen={setQueryDrawerOpen}
            unreadCount={unreadMap[task.conversationId] || 0}
            setUnreadMap={setUnreadMap}
            setReopenTask={setReopenTask}
            setReopenModalOpen={setReopenModalOpen}
          />
        </TableCell>
        <TableCell className="font-medium min-w-[220px] max-w-[270px]">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2 flex-wrap">
              {task.title ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="truncate max-w-[230px] inline-block cursor-default">
                      {task.title}
                    </span>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs break-words whitespace-pre-wrap">
                    <p>{task.title}</p>
                  </TooltipContent>
                </Tooltip>
              ) : (
                <span className="text-gray-400 text-sm">-</span>
              )}

              {task.isReopen && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-yellow-100 text-yellow-800 border border-yellow-300 whitespace-nowrap">
                  <RotateCcw className="h-3 w-3" />
                  Reopened
                </span>
              )}
            </div>

            {task.reopenedReason && (
              <div>
                <Popover
                  trigger="click"
                  placement="topLeft"
                  content={
                    <div className="w-[280px] space-y-3">
                      <div className="flex items-center gap-2 border-b pb-2">
                        <div className="p-1.5 rounded-full bg-yellow-100">
                          <RotateCcw className="h-4 w-4 text-yellow-700" />
                        </div>

                        <div>
                          <h4 className="font-semibold text-sm">
                            Reopened Task
                          </h4>
                          <p className="text-xs text-gray-500">
                            {task.reopenedAt
                              ? formatDate(task.reopenedAt)
                              : "-"}
                          </p>
                        </div>
                      </div>

                      <div>
                        <p className="text-xs font-medium text-gray-500 mb-1">
                          Reason
                        </p>
                        <div className="text-sm bg-gray-50 border rounded-lg p-3 whitespace-pre-wrap break-words text-gray-700">
                          {task.reopenedReason}
                        </div>
                      </div>

                      {task.reopenedBy?.name && (
                        <div className="text-xs text-gray-500">
                          Reopened By:
                          <span className="ml-1 font-medium text-gray-700">
                            {task.reopenedBy.name}
                          </span>
                        </div>
                      )}
                    </div>
                  }
                >
                  <button className="text-[11px] text-blue-600 cursor-pointer hover:text-blue-800 hover:underline">
                    View Reason
                  </button>
                </Popover>
              </div>
            )}

            {task.isReopen && task.reopenedAt && (
              <span className="text-[11px] text-gray-500 whitespace-nowrap">
                Reopened on {formatDate(task.reopenedAt)}
              </span>
            )}
          </div>
        </TableCell>
        <TableCell className="min-w-[230px] max-w-[280px]">
          {task.description ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <p className="max-w-[250px] truncate text-sm text-gray-700 cursor-default">
                  {task.description}
                </p>
              </TooltipTrigger>
              <TooltipContent className="max-w-xs break-words whitespace-pre-wrap">
                <p>{task.description}</p>
              </TooltipContent>
            </Tooltip>
          ) : (
            <span className="text-gray-400 text-sm">-</span>
          )}
        </TableCell>

        {engineViewTab === "fms" &&
          dynamicFmsHeaders.map((headerLabel) => {
            const matchedField = task.submissionData
              ? Object.values(task.submissionData).find(
                  (f) =>
                    f && f.isTableColumn === true && f.label === headerLabel,
                )
              : null;

            const rawVal = matchedField?.value;
            let displayVal = rawVal ?? "-";

            if (matchedField?.fieldType === "date" && rawVal) {
              displayVal = dayjs(rawVal).format("DD MMM YYYY");
            }

            return (
              <TableCell
                key={headerLabel}
                className="min-w-[150px] font-medium text-gray-700 whitespace-nowrap"
              >
                {String(displayVal)}
              </TableCell>
            );
          })}

        <TableCell className="min-w-[155px] whitespace-nowrap">
          <div className="flex flex-row items-center gap-1">
            <span className="text-sm font-medium text-gray-900">
              {task.assignedBy?.name || "-"}
            </span>
          </div>
        </TableCell>
        <TableCell className="min-w-[155px] whitespace-nowrap">
          <div className="flex flex-row items-center gap-1">
            <span className="text-sm font-medium text-gray-900">
              {task.assignedTo?.name || "-"}
            </span>
          </div>
        </TableCell>
        <TableCell className="whitespace-nowrap">
          <span
            className={`px-2 py-1 text-xs font-medium rounded-full inline-block whitespace-nowrap ${
              task.taskType === "FmsInstanceTask"
                ? "bg-blue-100 text-blue-700"
                : task.taskType === "RecurringTask"
                  ? "bg-purple-100 text-purple-700"
                  : "bg-gray-100 text-gray-700"
            }`}
          >
            {task.taskType === "FmsInstanceTask"
              ? "FMS"
              : task.taskType === "RecurringTask"
                ? "Recurring"
                : "Delegation"}
          </span>
        </TableCell>
        <TableCell className="whitespace-nowrap">
          {Array.isArray(task?.attachmentFile) &&
          task.attachmentFile.length > 0 ? (
            <ViewLink file={task.attachmentFile} />
          ) : (
            "NA"
          )}
        </TableCell>
        <TableCell className="min-w-[170px] whitespace-nowrap">
          {task.startDate ? formatDate(task.startDate) : "-"}
        </TableCell>
        <TableCell className="min-w-[170px] whitespace-nowrap">
          {task.dueDate ? formatDate(task.dueDate) : "-"}
        </TableCell>
        <TableCell className="min-w-[170px] whitespace-nowrap">
          {task.status === "Completed" &&
          (task.completedAt || task.updatedAt) ? (
            <span>{formatDate(task.completedAt || task.updatedAt)}</span>
          ) : (
            <span className="text-gray-400">-</span>
          )}
        </TableCell>
        <TableCell className="min-w-[165px] whitespace-nowrap">
          {(() => {
            const dueStatus = getDueStatus(task.dueDate);

            if (!dueStatus) return "-";
            if (task.status === "Completed")
              return <span className="text-gray-400">-</span>;

            return (
              <div
                className={`relative inline-flex items-center overflow-hidden rounded-lg border bg-white px-3 py-2 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg ${
                  dueStatus.type === "overdue"
                    ? "border-l-4 border-l-red-500"
                    : dueStatus.type === "today"
                      ? "border-l-4 border-l-amber-500"
                      : "border-l-4 border-l-emerald-500"
                }`}
              >
                <div className="mr-3 relative flex h-3 w-3 items-center justify-center shrink-0">
                  {(dueStatus.type === "overdue" ||
                    dueStatus.type === "today" ||
                    dueStatus.type === "upcoming") && (
                    <span
                      className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${
                        dueStatus.type === "overdue"
                          ? "bg-red-500 animate-ping"
                          : dueStatus.type === "today"
                            ? "bg-amber-500 animate-ping"
                            : "bg-emerald-500 animate-ping"
                      }`}
                    />
                  )}

                  <span
                    className={`relative inline-flex h-3 w-3 rounded-full ${
                      dueStatus.type === "overdue"
                        ? "bg-red-500"
                        : dueStatus.type === "today"
                          ? "bg-amber-500"
                          : "bg-emerald-500"
                    }`}
                  />
                </div>

                <div>
                  <p
                    className={`text-xs font-semibold whitespace-nowrap ${
                      dueStatus.type === "overdue"
                        ? "text-red-700"
                        : dueStatus.type === "today"
                          ? "text-amber-700"
                          : "text-emerald-700"
                    }`}
                  >
                    {dueStatus.type === "overdue"
                      ? "Overdue"
                      : dueStatus.type === "today"
                        ? "Due Today"
                        : "Remaining"}
                  </p>

                  <p className="text-[11px] text-muted-foreground whitespace-nowrap">
                    {dueStatus.text}
                  </p>
                </div>
              </div>
            );
          })()}
        </TableCell>
      </TableRow>
    );
  };

  const isTableLoading = status === "loading";
  const totalColumns =
    14 + (engineViewTab === "fms" ? dynamicFmsHeaders.length : 0);

  const renderTableContent = () => (
    <div className="space-y-2">
      {/* SUB-TAB ENGINE FILTER BUTTONS */}
      <div className="flex items-center gap-2 pb-3">
        <Button
          variant={engineViewTab === "all" ? "default" : "outline"}
          size="sm"
          onClick={() => {
            setEngineViewTab("all");
            setLocalCurrentPage(1);
          }}
          className="rounded-full text-xs font-medium cursor-pointer"
        >
          All Tasks
        </Button>
        <Button
          variant={engineViewTab === "dothis" ? "default" : "outline"}
          size="sm"
          onClick={() => {
            setEngineViewTab("dothis");
            setLocalCurrentPage(1);
          }}
          className="rounded-full text-xs font-medium cursor-pointer flex items-center gap-1.5"
        >
          <Layers className="h-3.5 w-3.5" />
          Delegation & Recurring
        </Button>
        <Button
          variant={engineViewTab === "fms" ? "default" : "outline"}
          size="sm"
          onClick={() => {
            setEngineViewTab("fms");
            setLocalCurrentPage(1);
          }}
          className="rounded-full text-xs font-medium cursor-pointer flex items-center gap-1.5"
        >
          <Zap className="h-3.5 w-3.5" />
          FMS Engine Tasks
        </Button>
      </div>

      <div className="border rounded-lg bg-white overflow-hidden">
        <Table
          storageKey={`manager-tasks-${engineViewTab}-${selectedTemplate || "all"}-${dynamicFmsHeaders.length}`}
          className="min-w-[1800px] w-full"
        >
          <CommonTableHeaders />
          <TableBody>
            {isTableLoading ? (
              Array.from({ length: Math.min(localItemsPerPage, 6) }).map(
                (_, rowIndex) => (
                  <TableRow key={`skeleton-row-${rowIndex}`}>
                    {Array.from({ length: totalColumns }).map(
                      (__, colIndex) => (
                        <TableCell
                          key={`skeleton-cell-${rowIndex}-${colIndex}`}
                          className="py-3"
                        >
                          <Skeleton.Input
                            active
                            size="small"
                            style={{
                              width:
                                colIndex === 0 ? 32 : colIndex === 4 ? 160 : 90,
                              height: 18,
                            }}
                          />
                        </TableCell>
                      ),
                    )}
                  </TableRow>
                ),
              )
            ) : Array.isArray(fetchedTasks) && fetchedTasks.length > 0 ? (
              fetchedTasks.map((task, index) => renderCommonRow(task, index))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={totalColumns}
                  className="text-center py-8 text-gray-500"
                >
                  No tasks found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-blue-50 p-4 py-4">
      <div className="shadow-xl border-0 overflow-hidden rounded-xl bg-white">
        {/* Header */}
        <div className="px-4 pt-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-700 px-5 py-4 text-white shadow-sm">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                {viewHeading}
              </h1>
              <p className="mt-0.5 text-xs sm:text-sm text-blue-100/90">
                {viewDescription}
              </p>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-4">
          <StatsCards
            allTaskCounts={allTaskCounts}
            selectedStat={selectedStatFilter}
            onStatClick={handleStatClick}
            isLoading={statsLoading}
          />

          <Tabs value={activeTab} onValueChange={handleTabChange}>
            <TabsList className="grid w-full grid-cols-3 p-1 bg-slate-100 rounded-lg mb-3">
              <TabsTrigger value="today">Today's Task</TabsTrigger>
              <TabsTrigger value="upcoming">Upcoming Tasks</TabsTrigger>
              <TabsTrigger value="completed">Completed Tasks</TabsTrigger>
            </TabsList>

            <FilterBar
              searchTerm={searchTerm}
              setSearchTerm={setSearchTerm}
              selectedFilterStatus={selectedFilterStatus}
              onFilterStatusChange={handleDropdownStatusChange}
              showExport={true}
              onExport={handleExport}
              isExporting={isExporting}
              doers={doers}
              selectedDoer={selectedDoer}
              setSelectedDoer={setSelectedDoer}
              managers={managers}
              selectedManager={selectedManager}
              setSelectedManager={setSelectedManager}
              srManagers={srManagers}
              selectedSrManager={selectedSrManager}
              setSelectedSrManager={setSelectedSrManager}
              selectedAssignor={selectedAssignor}
              setSelectedAssignor={setSelectedAssignor}
              currentUser={currentUser}
              selectedTemplate={selectedTemplate}
              setSelectedTemplate={setSelectedTemplate}
              templates={templates}
              loading={loading}
              engineViewTab={engineViewTab}
            />

            <TabsContent value="today" className="mt-2">
              {renderTableContent()}
            </TabsContent>

            <TabsContent value="upcoming" className="mt-2">
              {renderTableContent()}
            </TabsContent>

            <TabsContent value="completed" className="mt-2">
              {renderTableContent()}
            </TabsContent>

            <Pagination
              totalItems={totalTasks || 0}
              itemsPerPage={localItemsPerPage}
              setItemsPerPage={setLocalItemsPerPage}
              currentPage={localCurrentPage}
              onPageChange={setLocalCurrentPage}
              isLoading={isTableLoading}
            />
          </Tabs>
        </div>
      </div>

      {/* --- DIALOGS --- */}
      <Dialog
        open={isChecklistDialogOpen}
        onOpenChange={setIsChecklistDialogOpen}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Checklist: {selectedTaskForChecklist?.title}
            </DialogTitle>
          </DialogHeader>

          <div className="py-4 max-h-60 overflow-y-auto">
            {checklistItems?.length > 0 ? (
              <ul className="space-y-2">
                {checklistItems.map((item, index) => {
                  const isObject = typeof item === "object";

                  const text = isObject
                    ? item.text || item.title || "Untitled"
                    : item;

                  const isCompleted = isObject
                    ? (item.isCompleted ?? item.completed ?? false)
                    : false;

                  return (
                    <li
                      key={item?._id || index}
                      className="flex items-center p-2 bg-gray-50 rounded-md border"
                    >
                      <Checkbox
                        id={`chk-${index}`}
                        checked={isCompleted}
                        disabled
                        className="mr-3"
                      />

                      <label
                        className={`text-sm ${
                          isCompleted
                            ? "line-through text-gray-500"
                            : "text-gray-800"
                        }`}
                      >
                        {text}
                      </label>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-gray-500 text-center">
                No checklist items for this task.
              </p>
            )}
          </div>

          <DialogFooter>
            <Button onClick={() => setIsChecklistDialogOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={isFillFormDialogOpen}
        onOpenChange={setIsFillFormDialogOpen}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Form for: {selectedTaskForForm?.title}</DialogTitle>
            <DialogDescription>
              Details for the assigned user.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Name"
                value={selectedTaskForForm?.assignedTo?.name || "N/A"}
                readOnly
              />
              <Input
                label="Email"
                value={selectedTaskForForm?.assignedTo?.email || "N/A"}
                readOnly
              />
            </div>

            {selectedTaskForForm?.createdForm?.length > 0 && (
              <div className="border rounded-lg p-4 space-y-4">
                <h3 className="font-semibold text-sm text-gray-600">
                  Submitted Details
                </h3>

                {selectedTaskForForm.createdForm.map((field) => {
                  const value =
                    selectedTaskForForm?.formData?.[field.fieldName];

                  return (
                    <div key={field._id} className="space-y-1">
                      <Label className="text-xs text-gray-500">
                        {formatLabel(field.fieldName)}
                      </Label>

                      {(field.fieldType === "text" ||
                        field.fieldType === "number") && (
                        <Input value={value || "-"} readOnly />
                      )}

                      {field.fieldType === "textarea" && (
                        <textarea
                          className="w-full border rounded-md p-2 text-sm bg-gray-50"
                          value={value || "-"}
                          readOnly
                        />
                      )}

                      {field.fieldType === "date" && (
                        <Input
                          value={
                            value ? dayjs(value).format("DD MMM YYYY") : "-"
                          }
                          readOnly
                        />
                      )}

                      {field.fieldType === "dropdown" && (
                        <Input
                          value={
                            field.options?.find((o) => o.value === value)
                              ?.label ||
                            value ||
                            "-"
                          }
                          readOnly
                        />
                      )}

                      {field.fieldType === "checkbox" && (
                        <div className="flex items-center gap-2 text-sm">
                          <input type="checkbox" checked={!!value} readOnly />
                          <span>{value ? "Yes" : "No"}</span>
                        </div>
                      )}

                      {field.fieldType === "file" &&
                        (value ? (
                          <a
                            href={value}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 underline text-sm"
                          >
                            View File
                          </a>
                        ) : (
                          <span className="text-gray-400 text-sm">
                            No file uploaded
                          </span>
                        ))}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button onClick={() => setIsFillFormDialogOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
              OK
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={reopenModalOpen} onOpenChange={setReopenModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reopen Task</DialogTitle>
          </DialogHeader>

          <div className="space-y-2">
            <label className="text-sm font-medium">Reopen Reason</label>

            <textarea
              rows={4}
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="Enter reopen reason..."
              className="w-full border rounded-lg p-3 outline-none focus:ring-2 focus:ring-yellow-500"
            />
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setReopenModalOpen(false)}
              disabled={reopenLoading}
            >
              Cancel
            </Button>

            <Button
              onClick={handleReopenTask}
              disabled={reopenLoading}
              className="bg-yellow-600 hover:bg-yellow-700"
            >
              {reopenLoading ? "Reopening..." : "Reopen Task"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {queryDrawerOpen && selectedQueryTask && (
        <TaskChat
          task={selectedQueryTask}
          open={queryDrawerOpen}
          onClose={() => {
            if (selectedQueryTask?.conversationId) {
              setUnreadMap((prev) => ({
                ...prev,
                [selectedQueryTask.conversationId]: 0,
              }));
            }

            setQueryDrawerOpen(false);
          }}
          setRefreshTaskAfterReopen={setRefreshTaskAfterReopen}
        />
      )}
    </div>
  );
};

export default ManagerView;
