import React, { useState, useEffect, useMemo } from "react";
import {
  CalendarClock,
  Search,
  Clock,
  FileText,
  CheckCircle2,
  RefreshCcw,
  CalendarPlus,
} from "lucide-react";
import moment from "moment";
import { toast } from "sonner";
import { Card, CardContent } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Badge } from "../components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "../components/ui/dialog";
import { Label } from "../components/ui/label";
import api from "../lib/api";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../components/ui/tooltip";
import { useSelector } from "react-redux";
import { getSubmodulePermissions } from "../utils/permissionUtils";

const UserExtendTasksList = () => {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [masterConfig, setMasterConfig] = useState({
    daysBeforeDueDate: 2,
    // maxExtensionDays: 3,
  });
  const { permissions, isSuper } = useSelector((state) => state.permissions);

  // Destructure clean capability flags
  const { canRead, canUpdate } = getSubmodulePermissions(
    permissions,
    "extendable_tasks",
    isSuper,
  );

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);
  const [extensionDays, setExtensionDays] = useState(1);
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Description Modal State
  const [descDialogOpen, setDescDialogOpen] = useState(false);
  const [fullDesc, setFullDesc] = useState("");

  const fetchTasks = async () => {
    setLoading(true);
    try {
      const res = await api.get("/task-extension/user-eligible-tasks");
      setTasks(res.data.data || []);
      if (res.data.master) setMasterConfig(res.data.master);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load tasks");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTasks();
  }, []);

  const handleOpenExtendModal = (task) => {
    setSelectedTask(task);
    setExtensionDays(1);
    setReason("");
    setIsModalOpen(true);
  };

  const handleRequestSubmit = async () => {
    if (!selectedTask) return;

    setIsSubmitting(true);
    try {
      await api.post("/task-extension/request", {
        taskId: selectedTask._id,
        extensionDays: Number(extensionDays),
        reason,
      });
      toast.success("Extension request sent successfully!");
      setIsModalOpen(false);
      fetchTasks();
    } catch (err) {
      toast.error(err.response?.data?.message || "Submission failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredTasks = useMemo(() => {
    return tasks.filter(
      (t) =>
        (t.title || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
        (t.TaskId || "").toLowerCase().includes(searchTerm.toLowerCase()),
    );
  }, [tasks, searchTerm]);

  const requestedCount = useMemo(
    () => tasks.filter((t) => t.hasPendingRequest).length,
    [tasks],
  );
  const eligibleCount = useMemo(
    () => tasks.filter((t) => !t.hasPendingRequest).length,
    [tasks],
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-blue-50 p-4 py-4">
      <div className="shadow-xl border-0 overflow-hidden rounded-xl bg-white">
        {/* Header Bar */}
        <div className="px-4 pt-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-700 px-5 py-4 text-white shadow-sm">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-white/15 border border-white/20 rounded-xl backdrop-blur-xs shrink-0">
                <CalendarClock className="h-5 w-5 text-white" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                  Extendable Tasks
                </h1>
                <p className="mt-0.5 text-xs sm:text-sm text-blue-100/90">
                  Due date window ke andar aane wale tasks jinki date extend
                  karwa sakte hain
                </p>
              </div>
            </div>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={fetchTasks}
              className="self-start sm:self-auto bg-white/15 hover:bg-white/25 text-white border border-white/25 backdrop-blur-xs shadow-none cursor-pointer"
            >
              <RefreshCcw className="w-3.5 h-3.5 mr-1.5" />
              Refresh
            </Button>
          </div>
        </div>

        <div className="p-4">
          {/* Top Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
            <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200">
              <CardContent className="p-3 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-blue-600">
                    Total In Window
                  </p>
                  <p className="text-2xl font-bold text-blue-700">
                    {tasks.length}
                  </p>
                </div>
                <div className="p-2 bg-blue-200/60 rounded-lg">
                  <FileText className="h-5 w-5 text-blue-700" />
                </div>
              </CardContent>
            </Card>

            <Card className="bg-gradient-to-br from-emerald-50 to-emerald-100 border-emerald-200">
              <CardContent className="p-3 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-emerald-700">
                    Eligible to Request
                  </p>
                  <p className="text-2xl font-bold text-emerald-800">
                    {eligibleCount}
                  </p>
                </div>
                <div className="p-2 bg-emerald-200/60 rounded-lg">
                  <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                </div>
              </CardContent>
            </Card>

            <Card className="bg-gradient-to-br from-amber-50 to-amber-100 border-amber-200">
              <CardContent className="p-3 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-amber-700">
                    Pending Approvals
                  </p>
                  <p className="text-2xl font-bold text-amber-800">
                    {requestedCount}
                  </p>
                </div>
                <div className="p-2 bg-amber-200/60 rounded-lg">
                  <Clock className="h-5 w-5 text-amber-700" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Search Filter Bar */}
          <div className="mb-3 rounded-xl border border-slate-200/90 bg-white shadow-2xs overflow-hidden">
            <div className="flex items-center gap-2.5 p-3 bg-gradient-to-b from-slate-50/70 to-white">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
                <Input
                  placeholder="Search by Task ID or Title..."
                  className="h-9 pl-9 pr-8 rounded-lg border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 shadow-2xs focus-visible:border-indigo-400 focus-visible:ring-2 focus-visible:ring-indigo-500/15 transition-all"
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
            </div>
          </div>

          {/* Common Table */}
          <TooltipProvider delayDuration={150}>
            <Table
              storageKey={`user-extend-tasks-${canUpdate ? 1 : 0}`}
              isLoading={loading}
              loadingText="Loading eligible tasks..."
              emptyMessage="No tasks found in current window."
            >
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16">Sr. No.</TableHead>
                  <TableHead>Task ID</TableHead>
                  <TableHead>Task Title</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Current Due Date</TableHead>
                  <TableHead>Status</TableHead>
                  {canUpdate && (
                    <TableHead pin="right" className="text-center">
                      Actions
                    </TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {!loading &&
                  filteredTasks.length > 0 &&
                  filteredTasks.map((task, idx) => (
                    <TableRow key={task._id}>
                      <TableCell>{idx + 1}</TableCell>
                      <TableCell className="font-mono text-xs font-semibold text-blue-600">
                        {task.TaskId || "-"}
                      </TableCell>
                      <TableCell className="font-medium text-slate-900 max-w-xs truncate">
                        {task.title}
                      </TableCell>
                      <TableCell>
                        {task.description ? (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <p className="max-w-[220px] truncate text-xs text-slate-600 cursor-default">
                                {task.description}
                              </p>
                            </TooltipTrigger>
                            <TooltipContent className="max-w-xs break-words whitespace-pre-wrap">
                              <p>{task.description}</p>
                            </TooltipContent>
                          </Tooltip>
                        ) : (
                          <span className="text-slate-400 text-xs">-</span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-slate-700 whitespace-nowrap">
                        {task.dueDate
                          ? moment(task.dueDate).format("DD MMM YYYY")
                          : "-"}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className="text-xs font-medium bg-white"
                        >
                          {task.status}
                        </Badge>
                      </TableCell>
                      {canUpdate && (
                        <TableCell className="text-center">
                          <div className="flex items-center justify-center">
                            {task.hasPendingRequest ? (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <div className="inline-flex items-center justify-center h-7 w-7 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 cursor-default">
                                    <Clock className="h-3.5 w-3.5 text-amber-600 animate-pulse" />
                                  </div>
                                </TooltipTrigger>
                                <TooltipContent side="top">
                                  <p className="text-xs">
                                    Pending Approval (+
                                    {
                                      task.pendingDetails
                                        ?.requestedExtensionDays
                                    }{" "}
                                    Days)
                                  </p>
                                </TooltipContent>
                              </Tooltip>
                            ) : (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 text-blue-600 bg-blue-50 hover:bg-blue-100 hover:text-blue-700 rounded-lg cursor-pointer transition-colors"
                                    onClick={() => handleOpenExtendModal(task)}
                                  >
                                    <CalendarPlus className="h-3.5 w-3.5" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent side="top">
                                  <p className="text-xs">
                                    Request Date Extension
                                  </p>
                                </TooltipContent>
                              </Tooltip>
                            )}
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </TooltipProvider>
        </div>
      </div>

      {/* Extend Modal */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Request Due Date Extension</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200/80">
              <p className="text-xs text-slate-500">Selected Task</p>
              <p className="text-sm font-semibold text-slate-800 mt-0.5">
                {selectedTask?.title}
              </p>
            </div>

            <div>
              <Label className="text-xs font-semibold text-slate-700 mb-1 block">
                Additional Days (Max Allowed: {masterConfig.maxExtensionDays}{" "}
                Days)
              </Label>
              <Input
                type="number"
                min={1}
                max={masterConfig.maxExtensionDays}
                value={extensionDays}
                onChange={(e) => setExtensionDays(e.target.value)}
                className="h-9 text-xs"
              />
            </div>

            <div>
              <Label className="text-xs font-semibold text-slate-700 mb-1 block">
                Reason for Delay
              </Label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="State the reason why extension is required..."
                className="w-full border border-slate-200 rounded-lg p-2.5 text-xs bg-white outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsModalOpen(false)}
              className="h-9 text-xs"
            >
              Cancel
            </Button>
            <Button
              className="h-9 text-xs bg-blue-600 hover:bg-blue-700"
              onClick={handleRequestSubmit}
              disabled={isSubmitting}
            >
              {isSubmitting ? "Submitting..." : "Send Request"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Description Dialog */}
      <Dialog open={descDialogOpen} onOpenChange={setDescDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Full Task Description</DialogTitle>
          </DialogHeader>
          <div className="py-4 text-xs text-slate-700 whitespace-pre-wrap leading-relaxed max-h-60 overflow-y-auto">
            {fullDesc}
          </div>
          <DialogFooter>
            <Button
              onClick={() => setDescDialogOpen(false)}
              className="h-9 text-xs"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default UserExtendTasksList;
