import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useSocket } from "../../context/SocketContext";
import {
  completeFMSTask,
  exportMyTasks,
  fetchMyTasks,
  fetchTaskCounts,
  getFilterTasks,
  getMyTaskStats,
  updateFMSTaskChecklistItems,
  updateMyTaskChecklistItems,
  updateMyTaskFormData,
} from "../../redux/slices/myTask/myTaskSlice";
import api from "../../lib/api";
import { toast } from "sonner";
import Cookies from "js-cookie";

import {
  Plus,
  CheckCircle,
  Upload,
  FileText,
  Search,
  Clock,
  CheckCircle2,
  ClipboardList,
  RefreshCcw,
  AlertCircle,
  Download,
  FormInputIcon,
  ListChecks,
  RotateCcw,
  Calendar,
  Activity,
  PauseCircle,
  StopCircle,
  XCircle,
  MessageCircle,
  MessageSquarePlus,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { Card, CardContent } from "../../components/ui/card";
import { Label } from "../../components/ui/label";
import { Checkbox } from "../../components/ui/checkbox";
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
import * as XLSX from "xlsx";
import { formatDate, formatLabel, getDueStatus } from "../../lib/utilFunctions";
import ViewLink from "./attachmentViewer";
import { useDebounce } from "../../lib/debounce";
import {
  DatePicker,
  Popover,
  Modal as AntdModal,
  Descriptions,
  Modal,
  Skeleton,
} from "antd";
const { RangePicker } = DatePicker;
import * as Yup from "yup";
import { useFormik } from "formik";
import RaiseQueryModal from "../../components/RaiseQueryModal";
import QueryDrawer from "../../components/QueryDrawer";
import TaskChat from "../../components/TaskChat";
import { useLocation, useParams, useSearchParams } from "react-router-dom";
import { FileTextOutlined } from "@ant-design/icons";
import { getSubmodulePermissions } from "../../utils/permissionUtils";

// --- Helper: Status Badge ---
const getStatusBadge = (status) => {
  switch (status) {
    case "Overdue":
      return (
        <Badge variant="destructive" className="flex items-center gap-1">
          <AlertCircle className="h-3 w-3" />
          Overdue
        </Badge>
      );

    case "Due Today":
    case "Delayed":
      return (
        <Badge className="flex items-center gap-1 text-yellow-600 border-yellow-300 bg-yellow-50">
          <Clock className="h-3 w-3" />
          {status}
        </Badge>
      );

    case "Completed":
      return (
        <Badge className="flex items-center gap-1 text-green-600 border-green-300 bg-green-50">
          <CheckCircle2 className="h-3 w-3" />
          Completed
        </Badge>
      );

    case "Pending":
      return (
        <Badge className="flex items-center gap-1 text-blue-600 border-blue-300 bg-blue-50">
          <Clock className="h-3 w-3" />
          Pending
        </Badge>
      );

    case "Upcoming":
      return (
        <Badge className="flex items-center gap-1 text-indigo-600 border-indigo-300 bg-indigo-50">
          <Calendar className="h-3 w-3" />
          Upcoming
        </Badge>
      );

    case "Ongoing":
    case "InProcess":
      return (
        <Badge className="flex items-center gap-1 text-cyan-600 border-cyan-300 bg-cyan-50">
          <Activity className="h-3 w-3" />
          In Process
        </Badge>
      );

    case "Onhold":
      return (
        <Badge className="flex items-center gap-1 text-orange-600 border-orange-300 bg-orange-50">
          <PauseCircle className="h-3 w-3" />
          On Hold
        </Badge>
      );

    case "Stopped":
      return (
        <Badge className="flex items-center gap-1 text-red-600 border-red-300 bg-red-50">
          <StopCircle className="h-3 w-3" />
          Stopped
        </Badge>
      );

    case "Cancelled":
      return (
        <Badge className="flex items-center gap-1 text-gray-600 border-gray-300 bg-gray-100">
          <XCircle className="h-3 w-3" />
          Cancelled
        </Badge>
      );

    default:
      return <Badge variant="outline">{status}</Badge>;
  }
};

// --- Helper: Action Buttons ---
const TaskActions = ({
  task,
  onChecklist,
  onToggleComplete,
  handleCompleteClick,
  setSelectedQueryTask,
  setQueryDrawerOpen,
  setRaiseQueryModalOpen,
  unreadCount,
  setUnreadMap,
  assignedByUser,
  assignedToUser,
  setSubmissionModalOpen,
  setSelectedSubmissionTask,
}) => {
  const isCompleted = task.status === "Completed";
  const upComing = task.status == "Upcoming";
  const onHold = task.status == "Onhold";
  const stopped = task.status == "Stopped";
  const isFms = task.taskType == "FmsInstanceTask";

  return (
    <div className="grid grid-cols-3 gap-1">
      {/* Checklist Button */}
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-gray-600 hover:bg-gray-50"
            onClick={() => onChecklist(task)}
            disabled={
              !task.checklist ||
              task.checklist.length === 0 ||
              onHold ||
              stopped
            }
          >
            <ClipboardList className="h-4 w-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          <p>View Checklist</p>
        </TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-gray-600 hover:bg-gray-50"
            onClick={() => handleCompleteClick(task)}
            disabled={
              !task.createdForm ||
              task.createdForm.length === 0 ||
              onHold ||
              stopped
            }
          >
            <ListChecks className="h-4 w-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          <p>View Form</p>
        </TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            disabled={!isFms || !task?.submissionData}
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-indigo-600 hover:bg-indigo-50"
            onClick={() => {
              setSelectedSubmissionTask(task);
              setSubmissionModalOpen(true);
            }}
          >
            <FileTextOutlined />
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          <p>View Submission's</p>
        </TooltipContent>
      </Tooltip>
      {/* Complete/Reopen Button */}
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            disabled={upComing || onHold || stopped || isCompleted}
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-green-600 hover:bg-green-50"
            onClick={() => onToggleComplete(task)}
          >
            <CheckCircle className="h-4 w-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          <p>Mark as Done</p>
        </TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <div className="relative">
            <Button
              disabled={assignedByUser?._id === assignedToUser?._id}
              size="icon"
              variant="ghost"
              className="h-8 w-8 rounded-full 
        text-blue-600 bg-blue-50 
        hover:bg-blue-100 hover:text-blue-700 
        transition-all duration-200"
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
              <span
                className="absolute -top-1 -right-1 
          min-w-[16px] h-[16px] px-1 
          flex items-center justify-center 
          text-[10px] font-bold text-white 
          bg-red-500 rounded-full shadow"
              >
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
          </div>
        </TooltipTrigger>
        <TooltipContent>
          <p>Open Conversation</p>
        </TooltipContent>
      </Tooltip>{" "}
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            disabled={assignedByUser?._id === assignedToUser?._id}
            size="icon"
            variant="ghost"
            className="h-8 w-8 rounded-full 
        text-orange-600 bg-orange-50 
        hover:bg-orange-100 hover:text-orange-700 
        transition-all duration-200"
            onClick={() => {
              setSelectedQueryTask(task);
              setRaiseQueryModalOpen(true);
            }}
          >
            <MessageSquarePlus className="h-4 w-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          <p>Raise Query</p>
        </TooltipContent>
      </Tooltip>
    </div>
  );
};

const getFieldKey = (fieldName) =>
  fieldName.replace(/[.[\]]/g, "_").replace(/\s+/g, "_");

const buildValidationSchema = (fields) => {
  const shape = {};

  fields.forEach((field) => {
    let validator;

    switch (field.fieldType) {
      case "email":
        validator = Yup.string().email("Invalid email");
        break;

      case "number":
        validator = Yup.number().typeError("Must be a number");
        break;

      case "checkbox":
        validator = Yup.boolean();
        break;

      case "date":
        validator = Yup.date().typeError("Invalid date");
        break;

      default:
        validator = Yup.string().trim();
    }

    if (field.isMandatory) {
      validator = validator.required(
        `${formatLabel(field.fieldName)} is required`,
      );
    }

    shape[getFieldKey(field.fieldName)] = validator;
  });

  return Yup.object().shape(shape);
};

/* ------------------ Component ------------------ */
const FmsFormModal = ({
  open,
  onClose,
  task,
  onSubmit,
  initialValues,
  setRefreshUI,
}) => {
  const formatLabel = (text) => {
    if (!text) return "";
    return text.charAt(0).toUpperCase() + text.slice(1);
  };
  useEffect(() => {
    if (open) {
      formik.resetForm({
        values: initialValues,
      });
    }
  }, [task, open]);
  const formik = useFormik({
    enableReinitialize: true,
    initialValues,
    validationSchema: buildValidationSchema(task?.createdForm || []),

    onSubmit: (values) => {
      const finalValues = {};

      task.createdForm.forEach((field) => {
        const key = getFieldKey(field.fieldName);
        finalValues[field.fieldName] = values[key];
      });

      onSubmit(finalValues);
      formik.resetForm({
        values: formik.values,
      });
      setRefreshUI((prev) => !prev);
    },
  });

  if (!open || !task) return null;

  return (
    <div className="fixed inset-0 bg-black/30 flex justify-center items-center z-50">
      <div className="bg-white rounded-lg w-[480px] max-h-[80vh] overflow-y-auto border">
        {/* Header */}
        <div className="px-5 py-3 border-b">
          <h2 className="text-base font-semibold text-gray-800">
            Fill Task Form
          </h2>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {task.createdForm.map((field, index) => {
            const key = getFieldKey(field.fieldName);

            return (
              <div key={index}>
                <label className="block text-sm text-gray-700 mb-1">
                  {formatLabel(field.fieldName)}
                  {field.isMandatory && (
                    <span className="text-red-500 ml-1">*</span>
                  )}
                </label>

                {/* TEXT / EMAIL */}
                {["text", "email"].includes(field.fieldType) && (
                  <input
                    type={field.fieldType}
                    className="w-full border rounded-md px-3 py-2 text-sm"
                    {...formik.getFieldProps(key)}
                  />
                )}

                {/* NUMBER */}
                {field.fieldType === "number" && (
                  <input
                    type="number"
                    className="w-full border rounded-md px-3 py-2 text-sm"
                    {...formik.getFieldProps(key)}
                  />
                )}

                {/* TEXTAREA */}
                {field.fieldType === "textarea" && (
                  <textarea
                    rows={3}
                    className="w-full border rounded-md px-3 py-2 text-sm"
                    {...formik.getFieldProps(key)}
                  />
                )}

                {/* DROPDOWN */}
                {field.fieldType === "dropdown" && (
                  <Select
                    value={formik.values[key] || ""}
                    onValueChange={(value) => formik.setFieldValue(key, value)}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue
                        placeholder={`Select ${formatLabel(field.fieldName)}`}
                      />
                    </SelectTrigger>

                    <SelectContent>
                      {field.options?.map((opt, i) => (
                        <SelectItem key={i} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}

                {/* CHECKBOX */}
                {field.fieldType === "checkbox" && (
                  <div className="flex items-center mt-2">
                    <input
                      type="checkbox"
                      checked={formik.values[key] || false}
                      onChange={(e) =>
                        formik.setFieldValue(key, e.target.checked)
                      }
                    />
                  </div>
                )}

                {/* DATE */}
                {field.fieldType === "date" && (
                  <input
                    type="date"
                    className="w-full border rounded-md px-3 py-2 text-sm"
                    {...formik.getFieldProps(field.fieldName)}
                  />
                )}

                {/* ERROR MESSAGE */}
                {formik.touched[key] && formik.errors[key] && (
                  <p className="text-red-500 text-xs mt-1">
                    {formik.errors[key]}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-2 px-5 py-3 border-t">
          <button
            onClick={onClose}
            className="px-4 py-1.5 text-sm border rounded-md text-gray-700"
          >
            Cancel
          </button>

          {task.status != "Completed" && (
            <button
              onClick={formik.handleSubmit}
              className="px-4 py-1.5 text-sm bg-blue-600 text-white rounded-md disabled:opacity-50"
            >
              Submit
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

// --- Helper: Pagination ---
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

// --- Helper: Stats Cards ---
const StatsCards = ({ counts, selectedStat, onStatClick }) => {
  const getCardClass = (type, color) => `
    cursor-pointer transition-all duration-200 transform hover:scale-105
    ${selectedStat === type ? `ring-2 ring-${color}-500 shadow-lg scale-105` : ""}
  `;

  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
      {/* Total Tasks */}
      <Card
        className={`${getCardClass("total", "blue")} bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200`}
        onClick={() => onStatClick("total")}
      >
        <CardContent className="p-2">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-blue-600">Total Tasks</p>
              <p className="text-2xl font-bold text-blue-700">{counts.total}</p>
            </div>
            <div className="p-2 bg-blue-100 rounded-lg">
              <FileText className="h-6 w-6 text-blue-600" />
            </div>
          </div>
        </CardContent>
      </Card>
      {/* Pending */}
      <Card
        className={`${getCardClass("pending", "yellow")} bg-gradient-to-br from-yellow-50 to-yellow-100 border-yellow-200`}
        onClick={() => onStatClick("pending")}
      >
        <CardContent className="p-2">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-yellow-700">Pending</p>
              <p className="text-2xl font-bold text-yellow-800">
                {counts.pending}
              </p>
            </div>
            <div className="p-2 bg-yellow-100 rounded-lg">
              <Clock className="h-6 w-6 text-yellow-700" />
            </div>
          </div>
        </CardContent>
      </Card>
      {/* Overdue */}
      <Card
        className={`${getCardClass("overdue", "red")} bg-gradient-to-br from-red-50 to-red-100 border-red-200`}
        onClick={() => onStatClick("overdue")}
      >
        <CardContent className="p-2">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-red-600">Overdue</p>
              <p className="text-2xl font-bold text-red-700">
                {counts.overdue}
              </p>
            </div>
            <div className="p-2 bg-red-100 rounded-lg">
              <AlertCircle className="h-6 w-6 text-red-600" />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Completed */}
      <Card
        className={`${getCardClass("completed", "green")} bg-gradient-to-br from-green-50 to-green-100 border-green-200`}
        onClick={() => onStatClick("completed")}
      >
        <CardContent className="p-2">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-green-600">Completed</p>
              <p className="text-2xl font-bold text-green-700">
                {counts.completed}
              </p>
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

// --- Helper: Filter Bar ---
const FilterBar = ({
  searchTerm,
  setSearchTerm,
  selectedFilterTaskType,
  setSelectedFilterTaskType,
  selectedFilterStatus,
  onFilterStatusChange,
  showExport = false,
  onExport,
  isExporting,
  selectedStatFilter,
  dateRange,
  setDateRange,
  isDoThisEnable,
  isFMSEnable,
}) => (
  <div className="flex flex-col md:flex-row gap-3 mb-1 p-4 bg-gray-50 rounded-lg border">
    <div className="relative flex-1">
      <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
      <Input
        placeholder="Search by Task ID or Title..."
        className="pl-10 bg-white"
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
      />
    </div>
    <div>
      <RangePicker
        value={dateRange}
        onChange={(dates) => setDateRange(dates)}
        format="DD MMM YYYY"
        style={{ height: "36px" }}
      />
    </div>

    <div className="flex flex-col sm:flex-row gap-2 flex-1">
      {(isDoThisEnable || isFMSEnable) && !(!isDoThisEnable && isFMSEnable) && (
        <Select
          value={selectedFilterTaskType}
          onValueChange={setSelectedFilterTaskType}
        >
          <SelectTrigger className="w-full bg-white">
            <SelectValue placeholder="All Types" />
          </SelectTrigger>

          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>

            {isDoThisEnable && (
              <>
                <SelectItem value="DelegationTask">Delegation</SelectItem>
                <SelectItem value="RecurringTask">Recurring</SelectItem>
              </>
            )}
          </SelectContent>
        </Select>
      )}
      <Select value={selectedFilterStatus} onValueChange={onFilterStatusChange}>
        <SelectTrigger className="w-full bg-white">
          <SelectValue placeholder="All Statuses" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All Statuses</SelectItem>
          <SelectItem value="Pending">Pending</SelectItem>
          <SelectItem value="Completed">Completed</SelectItem>
          <SelectItem value="Overdue">Overdue</SelectItem>
          <SelectItem value="Delayed">Delayed</SelectItem>
          {isFMSEnable && <SelectItem value="Stopped">Stopped</SelectItem>}
        </SelectContent>
      </Select>
    </div>

    {showExport && (
      <Button
        className="bg-gray-800 hover:bg-gray-900 text-white whitespace-nowrap"
        onClick={onExport}
        disabled={isExporting}
      >
        {isExporting ? (
          <>
            <RefreshCcw className="mr-2 h-4 w-4 animate-spin" /> Exporting...
          </>
        ) : (
          <>
            <Upload className="mr-2 h-4 w-4" /> Export CSV
          </>
        )}
      </Button>
    )}
  </div>
);

const TodayTasksTable = ({
  tasks,
  upcomingRecurringTasks,
  onChecklist,
  onToggleComplete,
  onViewDescription,
  currentPage,
  itemsPerPage,
  allUsers,
  handleCompleteClick,
  setSelectedQueryTask,
  setQueryDrawerOpen,
  setRaiseQueryModalOpen,
  unreadMap,
  setUnreadMap,
  setSubmissionModalOpen,
  setSelectedSubmissionTask,
  canUpdate,
  sortConfig,
  onSort,
  isLoading,
}) => {
  const combinedTasks = [...(tasks || []), ...(upcomingRecurringTasks || [])];
  const totalColumns = 15;

  // Helper for Sort Icons
  const getSortIcon = (columnKey) => {
    if (sortConfig?.key !== columnKey) {
      return (
        <ArrowUpDown className="h-3.5 w-3.5 text-gray-400 opacity-60 ml-1" />
      );
    }
    return sortConfig.direction === "asc" ? (
      <ArrowUp className="h-3.5 w-3.5 text-blue-600 ml-1" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-blue-600 ml-1" />
    );
  };

  return (
    <div className="w-full overflow-x-auto border rounded-lg bg-white">
      <Table className="min-w-[1850px] w-full">
        <TableHeader className="bg-gray-50">
          <TableRow>
            <TableHead className="w-[65px] min-w-[65px] whitespace-nowrap">
              Sr. No.
            </TableHead>
            <TableHead className="w-[105px] min-w-[105px] whitespace-nowrap">
              Task Id
            </TableHead>

            {/* Clickable Status Header with Server-Side Sort */}
            <TableHead
              className="w-[125px] min-w-[125px] whitespace-nowrap cursor-pointer select-none hover:bg-gray-100 transition-colors"
              onClick={() => onSort("status")}
            >
              <div className="flex items-center gap-1">
                <span>Status</span>
                {getSortIcon("status")}
              </div>
            </TableHead>

            {canUpdate && (
              <TableHead className="w-[130px] min-w-[130px] whitespace-nowrap">
                Actions
              </TableHead>
            )}

            <TableHead className="min-w-[220px] max-w-[270px]">
              Task Title
            </TableHead>

            <TableHead className="min-w-[155px] whitespace-nowrap">
              Assigned By
            </TableHead>

            <TableHead className="min-w-[155px] whitespace-nowrap">
              Assigned To
            </TableHead>

            <TableHead className="min-w-[230px] max-w-[280px]">
              Description
            </TableHead>

            <TableHead className="w-[135px] min-w-[135px] whitespace-nowrap">
              Type
            </TableHead>

            <TableHead className="w-[110px] min-w-[110px] whitespace-nowrap">
              Attachment
            </TableHead>

            {/* Clickable Start Date with Server-Side Sort */}
            <TableHead
              className="min-w-[170px] whitespace-nowrap cursor-pointer select-none hover:bg-gray-100 transition-colors"
              onClick={() => onSort("startDate")}
            >
              <div className="flex items-center gap-1">
                <span>Start Date & Time</span>
                {getSortIcon("startDate")}
              </div>
            </TableHead>

            {/* Clickable Due Date with Server-Side Sort */}
            <TableHead
              className="min-w-[170px] whitespace-nowrap cursor-pointer select-none hover:bg-gray-100 transition-colors"
              onClick={() => onSort("dueDate")}
            >
              <div className="flex items-center gap-1">
                <span>Due Date & Time</span>
                {getSortIcon("dueDate")}
              </div>
            </TableHead>

            {/* Clickable Completed At with Server-Side Sort */}
            <TableHead
              className="min-w-[170px] whitespace-nowrap cursor-pointer select-none hover:bg-gray-100 transition-colors"
              onClick={() => onSort("completedAt")}
            >
              <div className="flex items-center gap-1">
                <span>Completed At</span>
                {getSortIcon("completedAt")}
              </div>
            </TableHead>

            <TableHead className="w-[115px] min-w-[115px] whitespace-nowrap">
              Frequency
            </TableHead>

            <TableHead className="min-w-[165px] whitespace-nowrap">
              Time Left
            </TableHead>
          </TableRow>
        </TableHeader>

        <TableBody>
          {isLoading ? (
            Array.from({ length: Math.min(itemsPerPage, 2) }).map(
              (_, rowIndex) => (
                <TableRow key={`skeleton-row-${rowIndex}`}>
                  {Array.from({ length: totalColumns }).map((__, colIndex) => (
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
                  ))}
                </TableRow>
              ),
            )
          ) : combinedTasks.length > 0 ? (
            combinedTasks.map((task, index) => {
              const assignedByUser = allUsers.find(
                (u) => String(u._id) === String(task.assignedBy?._id),
              );

              const assignedToUser = allUsers.find(
                (u) => String(u._id) === String(task.assignedTo?._id),
              );

              return (
                <React.Fragment key={task._id}>
                  <TableRow
                    className={`
                ${task.isOverdue ? "bg-red-50" : ""}
                ${task.isReopen ? "bg-yellow-50 border-l-4 border-yellow-500" : ""}
              `}
                  >
                    <TableCell className="whitespace-nowrap">
                      {(currentPage - 1) * itemsPerPage + index + 1}
                    </TableCell>

                    <TableCell className="whitespace-nowrap font-medium">
                      {task.TaskId || "-"}
                    </TableCell>

                    <TableCell className="whitespace-nowrap">
                      {getStatusBadge(task.status)}
                    </TableCell>

                    {canUpdate && (
                      <TableCell className="whitespace-nowrap">
                        <div className="flex items-center">
                          <TaskActions
                            task={task}
                            onChecklist={onChecklist}
                            onToggleComplete={onToggleComplete}
                            handleCompleteClick={handleCompleteClick}
                            setSelectedQueryTask={setSelectedQueryTask}
                            setQueryDrawerOpen={setQueryDrawerOpen}
                            setRaiseQueryModalOpen={setRaiseQueryModalOpen}
                            unreadCount={unreadMap[task.conversationId] || 0}
                            setUnreadMap={setUnreadMap}
                            assignedByUser={assignedByUser}
                            assignedToUser={assignedToUser}
                            setSubmissionModalOpen={setSubmissionModalOpen}
                            setSelectedSubmissionTask={
                              setSelectedSubmissionTask
                            }
                          />
                        </div>
                      </TableCell>
                    )}

                    <TableCell className="font-medium min-w-[220px] max-w-[270px]">
                      <div className="flex flex-col gap-1">
                        {/* TITLE + BADGE */}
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
                            <span
                              className="
                            inline-flex items-center gap-1
                            px-2 py-0.5
                            rounded-full
                            text-[10px]
                            font-semibold
                            bg-yellow-100
                            text-yellow-800
                            border border-yellow-300
                            whitespace-nowrap
                          "
                            >
                              <RotateCcw className="h-3 w-3" />
                              Reopened
                            </span>
                          )}
                        </div>

                        {/* VIEW REASON ALWAYS NEXT LINE */}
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

                                    <div
                                      className="
                                    text-sm
                                    bg-gray-50
                                    border
                                    rounded-lg
                                    p-3
                                    whitespace-pre-wrap
                                    break-words
                                    text-gray-700
                                  "
                                    >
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
                              <button
                                className="
                              text-[11px]
                              text-blue-600
                              cursor-pointer
                              hover:text-blue-800
                              hover:underline
                            "
                              >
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

                    <TableCell className="whitespace-nowrap">
                      <span
                        className={`px-2 py-1 text-xs font-medium rounded-full inline-block whitespace-nowrap ${
                          task.taskType === "FmsInstanceTask"
                            ? "bg-blue-100 text-blue-700"
                            : task.taskType === "RecurringTask"
                              ? "bg-purple-100 text-purple-700"
                              : task.taskType === "FutureRecurringTask"
                                ? "bg-purple-100 text-purple-700"
                                : task.frequency
                                  ? "bg-purple-100 text-purple-700"
                                  : "bg-gray-100 text-gray-700"
                        }`}
                      >
                        {task.taskType === "FmsInstanceTask"
                          ? "FMS"
                          : task.taskType === "RecurringTask"
                            ? "Recurring"
                            : task.taskType === "FutureRecurringTask"
                              ? "Future Recurring"
                              : task.frequency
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
                        <span>
                          {formatDate(task.completedAt || task.updatedAt)}
                        </span>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </TableCell>

                    <TableCell className="whitespace-nowrap">
                      {task.frequency ?? "-"}
                    </TableCell>

                    <TableCell className="min-w-[165px] whitespace-nowrap">
                      {(() => {
                        if (
                          ["Completed", "Stopped", "Not Done"].includes(
                            task.status,
                          )
                        ) {
                          return (
                            <span className="text-gray-400 text-xs font-medium">
                              —
                            </span>
                          );
                        }

                        const dueStatus = getDueStatus(
                          task.dueDate || task.plannedDueDate,
                        );

                        if (!dueStatus)
                          return (
                            <span className="text-gray-400 text-xs font-medium">
                              —
                            </span>
                          );

                        const isOverdue = dueStatus.type === "overdue";
                        const isToday = dueStatus.type === "today";

                        return (
                          <div
                            className={`relative inline-flex items-center overflow-hidden rounded-lg border bg-white px-3 py-2 shadow-sm
                          transition-all duration-300 hover:-translate-y-1 hover:shadow-lg
                          ${
                            isOverdue
                              ? "border-l-4 border-l-red-500 bg-red-50/20"
                              : isToday
                                ? "border-l-4 border-l-amber-500 bg-amber-50/20"
                                : "border-l-4 border-l-emerald-500"
                          }`}
                          >
                            {/* Animated Status Dot */}
                            <div className="mr-3 relative flex h-3 w-3 items-center justify-center shrink-0">
                              <span
                                className={`absolute inline-flex h-full w-full rounded-full opacity-75
                              ${
                                isOverdue
                                  ? "bg-red-500 animate-ping"
                                  : isToday
                                    ? "bg-amber-500 animate-ping"
                                    : "bg-emerald-500 animate-ping"
                              }`}
                              />
                              <span
                                className={`relative inline-flex h-3 w-3 rounded-full
                              ${
                                isOverdue
                                  ? "bg-red-500"
                                  : isToday
                                    ? "bg-amber-500"
                                    : "bg-emerald-500"
                              }`}
                              />
                            </div>

                            {/* Content */}
                            <div>
                              <p
                                className={`text-xs font-semibold whitespace-nowrap
                              ${
                                isOverdue
                                  ? "text-red-700"
                                  : isToday
                                    ? "text-amber-700"
                                    : "text-emerald-700"
                              }`}
                              >
                                {dueStatus.label}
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
                </React.Fragment>
              );
            })
          ) : (
            <TableRow>
              <TableCell
                colSpan={totalColumns}
                className="text-center py-8 text-gray-500"
              >
                No tasks found for this filter
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
};

// --- MAIN COMPONENT ---
const MyTask = () => {
  const dispatch = useDispatch();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const currentUser = useSelector((state) => state.users.currentUser);
  const source = location.state?.source;
  const { permissions, isSuper } = useSelector((state) => state.permissions);

  // Destructure clean capability flags
  const { canRead, canUpdate } = getSubmodulePermissions(
    permissions,
    "delegated_recurring",
    isSuper,
  );

  if (location.pathname !== "/") {
    const redirectPath = location.pathname + location.search + location.hash;
    localStorage.setItem("redirectAfterLogin", redirectPath);
  }

  const taskId = searchParams.get("taskId");
  const {
    tasks: fetchedTasks,
    upcomingRecurringTasks,
    taskCounts,
    status,
    error,
    totalTasks,
  } = useSelector((state) => state.myTasks);

  const fetchTaskById = async () => {
    try {
      const res = await api.get(`/tasks/${taskId}`);
      const task = res.data.data || [];
      if (!task) return;

      const currentUserId = currentUser?._id?.toString();
      const assignedToId =
        task?.assignedTo?._id?.toString() || task?.assignedTo?.id?.toString();

      const hasAccess = currentUserId === assignedToId;
      if (!hasAccess) return;

      setSelectedQueryTask(task);
      setQueryDrawerOpen(true);

      if (task?.conversationId) {
        setUnreadMap((prev) => ({
          ...prev,
          [task.conversationId]: 0,
        }));
      }
    } catch (error) {
      console.log(error);
    }
  };

  useEffect(() => {
    if (!taskId) return;
    fetchTaskById();
  }, [taskId, currentUser]);

  // UI State
  const [activeTab, setActiveTab] = useState("today");
  const [configOpen, setConfigOpen] = useState(false);
  const { isConnected, socket, events } = useSocket();
  const [unreadMap, setUnreadMap] = useState({});

  useEffect(() => {
    if (!socket) return;

    socket.on("unread-count", ({ conversationId, count }) => {
      setUnreadMap((prev) => ({
        ...prev,
        [conversationId]: count,
      }));
    });

    return () => {
      socket.off("unread-count");
    };
  }, [socket]);

  const [selectedStatFilter, setSelectedStatFilter] = useState(null);
  useEffect(() => {
    if (!source) return;
    setSelectedStatFilter(source);
  }, [source]);

  // Filter States
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedFilterTaskType, setSelectedFilterTaskType] = useState("all");
  const [selectedFilterStatus, setSelectedFilterStatus] = useState("all");

  // Server-side Sorting State
  const [sortConfig, setSortConfig] = useState({ key: null, direction: "asc" });

  const handleSort = (columnKey) => {
    let direction = "asc";
    if (sortConfig.key === columnKey && sortConfig.direction === "asc") {
      direction = "desc";
    }
    setSortConfig({ key: columnKey, direction });
    setLocalCurrentPage(1);
  };

  // BIDIRECTIONAL SYNCHRONIZATION: DROPDOWN SELECT -> STATS CARD HIGHLIGHT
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
      case "all":
      default:
        setSelectedStatFilter("total");
        break;
    }
  };

  // Pagination States
  const [localCurrentPage, setLocalCurrentPage] = useState(1);
  const [localItemsPerPage, setLocalItemsPerPage] = useState(10);

  // Dialog States
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [taskToDelete, setTaskToDelete] = useState(null);
  const [editingTask, setEditingTask] = useState(null);
  const [isChecklistDialogOpen, setIsChecklistDialogOpen] = useState(false);
  const [isDescriptionDialogOpen, setIsDescriptionDialogOpen] = useState(false);
  const [fullDescription, setFullDescription] = useState("");
  const [selectedTaskForChecklist, setSelectedTaskForChecklist] =
    useState(null);
  const [checklistItems, setChecklistItems] = useState([]);

  // Export State
  const [isExporting, setIsExporting] = useState(false);

  // Edit Form States
  const [editTitle, setEditTitle] = useState("");
  const debouncedSearch = useDebounce(searchTerm, 500);
  const [isFetching, setIsFetching] = useState(false);
  const [dateRange, setDateRange] = useState([]);
  const [refetch, setRefetch] = useState(false);
  const [showFormModal, setShowFormModal] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);
  const [queryDrawerOpen, setQueryDrawerOpen] = useState(false);
  const [selectedQueryTask, setSelectedQueryTask] = useState(null);
  const [raiseQueryModalOpen, setRaiseQueryModalOpen] = useState(false);
  const [refreshTaskAfterReopen, setRefreshTaskAfterReopen] = useState(false);
  const [refreshUI, setRefreshUI] = useState(false);
  const [submissionModalOpen, setSubmissionModalOpen] = useState(false);
  const [selectedSubmissionTask, setSelectedSubmissionTask] = useState(null);

  useEffect(() => {
    if (currentUser?._id) {
      dispatch(fetchTaskCounts(currentUser._id));
    }
  }, [currentUser, dispatch, refetch]);

  const [allUsers, setAllUsers] = useState([]);
  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const response = await api.get("/setup/users/allUsers");
        const users = response.data?.data || [];
        setAllUsers(users);
      } catch (error) {
        console.error("Failed to fetch users:", error);
        toast.error("Could not load users.");
      }
    };

    if (currentUser?._id) {
      fetchUsers();
    }
  }, [currentUser]);

  useEffect(() => {
    setLocalCurrentPage(1);
  }, [
    activeTab,
    selectedStatFilter,
    selectedFilterStatus,
    selectedFilterTaskType,
    debouncedSearch,
    dateRange,
  ]);

  useEffect(() => {
    let mounted = true;
    if (currentUser?._id) {
      setIsFetching(true);
      dispatch(getMyTaskStats({ userId: currentUser._id }));
      dispatch(
        getFilterTasks({
          userId: currentUser._id,
          page: localCurrentPage,
          limit: localItemsPerPage,
          dateRange,
          search: debouncedSearch || undefined,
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
            taskType:
              selectedFilterTaskType === "all" ? null : selectedFilterTaskType,
            status:
              selectedFilterStatus === "all" ? null : selectedFilterStatus,
          },
        }),
      )
        .catch(() => {})
        .finally(() => {
          if (mounted) setIsFetching(false);
        });
    }
    return () => {
      mounted = false;
    };
  }, [
    currentUser,
    dispatch,
    activeTab,
    selectedStatFilter,
    selectedFilterStatus,
    selectedFilterTaskType,
    localCurrentPage,
    localItemsPerPage,
    debouncedSearch,
    dateRange,
    refetch,
    refreshUI,
    sortConfig,
  ]);
  const formatDateDDMMYYYY = (dateValue) => {
    if (!dateValue) return "-";
    const d = new Date(dateValue);
    if (isNaN(d.getTime())) return "-";

    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();

    return `${day}-${month}-${year}`; // Agar slash chahiye to `${day}/${month}/${year}` karein
  };
  const getTaskTypeLabel = (task) => {
    if (!task) return "-";
    if (task.taskType === "FmsInstanceTask") return "FMS";
    if (task.taskType === "RecurringTask") return "Recurring";
    if (task.taskType === "FutureRecurringTask") return "Future Recurring";
    if (task.frequency) return "Recurring";
    return "Delegation";
  };
  const handleExport = async () => {
    try {
      setIsExporting(true);

      const response = await dispatch(
        exportMyTasks({
          userId: currentUser._id,
          dateRange,
          search: debouncedSearch || undefined,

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
            taskType:
              selectedFilterTaskType === "all" ? null : selectedFilterTaskType,
            status:
              selectedFilterStatus === "all" ? null : selectedFilterStatus,
          },
        }),
      ).unwrap();

      const filteredData = response?.data || [];

      if (!filteredData.length) {
        toast.warning("No data to export");
        return;
      }

      const dataToExport = filteredData.map((task, index) => ({
        "Sr. No.": index + 1,
        "Task ID": task?.TaskId || "-",
        "Task Title": task?.title || "-",
        Description: task?.description || "-",
        Type: getTaskTypeLabel(task),
        Frequency: task?.frequency || "-",
        Status: task?.status || "-",
        Source: task?.assignedBy?.name || "Self",
        Assignee: task?.assignedTo?.name || "-",
        Department: task?.departmentOfAssignToUser?.name || "-",
        Attachment: task?.attachmentFile?.length > 0 ? "Yes" : "No",
        "Checklist Count": task?.checklist?.length || 0,
        "Start Date": formatDateDDMMYYYY(task?.startDate),
        "Due Date": formatDateDDMMYYYY(task?.dueDate),
        "Completed At": formatDateDDMMYYYY(task?.completedAt),
        Delay: task?.delay || "-",
        // "Created At": task?.createdAt
        //   ? new Date(task.createdAt).toLocaleString()
        //   : "-",
        // "Updated At": task?.updatedAt
        //   ? new Date(task.updatedAt).toLocaleString()
        //   : "-",
      }));

      const worksheet = XLSX.utils.json_to_sheet(dataToExport);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "My Tasks");
      const timestamp = new Date().toISOString().split("T")[0];
      XLSX.writeFile(workbook, `MyTasks_${timestamp}.xlsx`);

      toast.success("Export completed successfully");
    } catch (error) {
      console.error("Export error:", error);
      toast.error(error?.message || "Failed to export tasks");
    } finally {
      setIsExporting(false);
    }
  };

  // BIDIRECTIONAL SYNCHRONIZATION: STATS CARD CLICK -> DROPDOWN SELECTION
  const handleStatClick = (statType) => {
    setSelectedStatFilter(statType);
    setLocalCurrentPage(1);
    setSearchTerm("");

    if (statType === "overdue") {
      setSelectedFilterStatus("Overdue");
      setActiveTab("today");
    } else if (statType === "completed") {
      setSelectedFilterStatus("Completed");
      setActiveTab("completed");
    } else if (statType === "pending") {
      setSelectedFilterStatus("Pending");
      setActiveTab("today");
    } else {
      setSelectedFilterStatus("all");
      setSelectedFilterTaskType("all");
      setActiveTab("today");
    }
  };

  const handleTabChange = (value) => {
    setActiveTab(value);
    setSelectedStatFilter(null);
    setSelectedFilterStatus("all");
    setLocalCurrentPage(1);
    setSearchTerm("");
  };

  const handleEditClick = (task) => {
    setEditingTask(task);
    setEditTitle(task.title);
    setIsEditOpen(true);
  };

  const handleSaveEdit = async () => {
    setIsEditOpen(false);
    toast.success("Task updated");
    dispatch(
      getFilterTasks({
        userId: currentUser._id,
        page: localCurrentPage,
        limit: localItemsPerPage,
        search: debouncedSearch || undefined,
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
          taskType:
            selectedFilterTaskType === "all" ? null : selectedFilterTaskType,
          status: selectedFilterStatus === "all" ? null : selectedFilterStatus,
        },
      }),
    );
  };

  const handleToggleComplete = (task) => {
    Modal.confirm({
      title: `Confirm Action`,
      content: `Are you sure you want to complete this task?`,
      okText: "Yes",
      cancelText: "No",
      centered: true,

      onOk: async () => {
        setRefreshUI(true);
        const newStatus = task.status !== "Completed";
        const isFMSTask = task.taskType === "FmsInstanceTask";

        try {
          if (!isFMSTask) {
            await api.patch(`/tasks/${task._id || task.id}/completion`, {
              completeStatus: newStatus,
            });
          } else {
            await dispatch(
              completeFMSTask({
                id: task.fmsInstanceId,
                taskId: task.TaskId,
                status: newStatus,
              }),
            ).unwrap();
          }

          toast.success(newStatus ? "Task Completed" : "Task Reopened");
        } catch (error) {
          console.error("COMPLETE TASK ERROR:", error);
          const errorMessage =
            error?.response?.data?.message ||
            error?.message ||
            (typeof error === "string" ? error : null) ||
            "Failed to update status";

          toast.error(errorMessage);
        } finally {
          setRefreshUI(false);
        }
      },
    });
  };

  const handleDeleteClick = (task) => {
    setTaskToDelete(task);
    setIsDeleteOpen(true);
  };

  const confirmDelete = async () => {
    try {
      await api.delete(`/tasks/${taskToDelete._id}`);
      setIsDeleteOpen(false);
      toast.success("Deleted");
      dispatch(
        getFilterTasks({
          userId: currentUser._id,
          page: localCurrentPage,
          limit: localItemsPerPage,
          search: debouncedSearch || undefined,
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
            taskType:
              selectedFilterTaskType === "all" ? null : selectedFilterTaskType,
            status:
              selectedFilterStatus === "all" ? null : selectedFilterStatus,
          },
        }),
      );
      dispatch(fetchTaskCounts(currentUser._id));
    } catch (e) {
      toast.error("Failed");
    }
  };

  const handleChecklistClick = (task) => {
    setSelectedTaskForChecklist(task);
    setChecklistItems(task.checklist || []);
    setIsChecklistDialogOpen(true);
  };

  const handleViewDescription = (desc) => {
    setFullDescription(desc);
    setIsDescriptionDialogOpen(true);
  };

  const handleChecklistToggle = async (task, taskID, index, currentValue) => {
    setRefetch(true);
    const isFMStask = task.taskType == "FmsInstanceTask";
    try {
      const updated = checklistItems.map((item, i) =>
        i === index ? { ...item, isCompleted: !currentValue } : item,
      );

      setChecklistItems(updated);

      if (!isFMStask) {
        await dispatch(
          updateMyTaskChecklistItems({
            id: taskID,
            index,
            completed: !currentValue,
          }),
        ).unwrap();
      } else {
        await dispatch(
          updateFMSTaskChecklistItems({
            id: task.fmsInstanceId,
            taskId: task.taskId,
            index,
            completed: !currentValue,
          }),
        ).unwrap();
      }
    } catch (err) {
      console.error(err);
      const reverted = checklistItems.map((item, i) =>
        i === index ? { ...item, isCompleted: currentValue } : item,
      );
      setChecklistItems(reverted);
    } finally {
      setRefetch(false);
    }
  };

  const handleCompleteClick = (task) => {
    if (task.taskType === "FmsInstanceTask" && task.createdForm?.length > 0) {
      setSelectedTask(task);
      setShowFormModal(true);
    }
  };

  const handleFormSubmit = async (formData) => {
    try {
      setRefetch(true);
      await dispatch(
        updateMyTaskFormData({
          id: selectedTask.fmsInstanceId,
          taskId: selectedTask.taskId,
          data: formData,
        }),
      );
      toast.success("Task updated successfully!");
      setShowFormModal(false);
    } catch (err) {
      setRefetch(false);
      const errorMessage =
        err?.message || "Failed to update task. Please try again.";
      toast.error(errorMessage);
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
  const isSuperUser = role === "Super";
  const isModuleEnabled = (moduleKey) => {
    if (isSuperUser) return true;
    return modules.some((m) => m.moduleKey === moduleKey && m.isEnabled);
  };

  const isDoThisEnable = isModuleEnabled("DO_THIS2");
  const isFMSEnable = isModuleEnabled("FMS_ENGINE");

  const initialValues = useMemo(() => {
    return (
      selectedTask?.createdForm?.reduce((acc, field) => {
        const key = getFieldKey(field.fieldName);

        acc[key] =
          selectedTask?.formData?.[field.fieldName] ??
          (field.fieldType === "checkbox" ? false : "");

        return acc;
      }, {}) || {}
    );
  }, [selectedTask]);

  if (status === "failed")
    return <div className="p-6 text-red-500">Error: {error}</div>;

  const isTableLoading = status === "loading" || isFetching;

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-blue-50 p-6">
      <div className="mx-auto">
        <Card className="shadow-xl border-0 overflow-hidden">
          <div className="flex justify-between items-center px-6">
            <h1 className="text-2xl font-bold">Delegated & Recurring Task</h1>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                dispatch(fetchTaskCounts(currentUser._id));
                dispatch(
                  getFilterTasks({
                    userId: currentUser._id,
                    page: localCurrentPage,
                    limit: localItemsPerPage,
                    search: debouncedSearch || undefined,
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
                      taskType:
                        selectedFilterTaskType === "all"
                          ? null
                          : selectedFilterTaskType,
                      status:
                        selectedFilterStatus === "all"
                          ? null
                          : selectedFilterStatus,
                    },
                  }),
                );
              }}
            >
              <RefreshCcw className="w-4 h-4 mr-2" /> Refresh Stats
            </Button>
          </div>

          <CardContent className="px-6 pb-6">
            {/* STATS SUMMARY */}
            <StatsCards
              counts={taskCounts}
              selectedStat={selectedStatFilter}
              onStatClick={handleStatClick}
            />

            {/* TABS NAVIGATION */}
            <Tabs
              value={activeTab}
              onValueChange={handleTabChange}
              className="space-y-6"
            >
              <TabsList className="grid w-full grid-cols-2 p-1 bg-gray-100 rounded-lg">
                <TabsTrigger value="today">Today's Task (Pending)</TabsTrigger>
                <TabsTrigger value="upcoming">Upcoming Tasks</TabsTrigger>
              </TabsList>

              {/* FILTERS */}
              <FilterBar
                searchTerm={searchTerm}
                setSearchTerm={setSearchTerm}
                selectedFilterTaskType={selectedFilterTaskType}
                setSelectedFilterTaskType={setSelectedFilterTaskType}
                selectedFilterStatus={selectedFilterStatus}
                onFilterStatusChange={handleDropdownStatusChange}
                showExport={true}
                onExport={handleExport}
                isExporting={isExporting}
                selectedStatFilter={selectedStatFilter}
                dateRange={dateRange}
                setDateRange={setDateRange}
                isDoThisEnable={isDoThisEnable}
                isFMSEnable={isFMSEnable}
              />

              {/* DATA TABLE */}
              <div className="space-y-4">
                {/* Visual Indicator of Current Filter Mode */}
                {selectedStatFilter === "total" && (
                  <div className="text-sm font-bold text-blue-600 mb-2">
                    Showing All Assigned Tasks
                  </div>
                )}
                {selectedStatFilter === "overdue" && (
                  <div className="text-sm font-bold text-red-600 mb-2">
                    Showing Overdue Pending Tasks
                  </div>
                )}
                {selectedStatFilter === "pending" && (
                  <div className="text-sm font-bold text-yellow-600 mb-2">
                    Showing Pending Tasks
                  </div>
                )}

                {searchTerm && (
                  <div className="text-sm text-gray-600 mb-2">
                    Searching for: "
                    <span className="font-semibold">{searchTerm}</span>"
                  </div>
                )}

                <TooltipProvider>
                  <TodayTasksTable
                    tasks={fetchedTasks}
                    upcomingRecurringTasks={upcomingRecurringTasks}
                    onEdit={handleEditClick}
                    onChecklist={handleChecklistClick}
                    onToggleComplete={handleToggleComplete}
                    onDelete={handleDeleteClick}
                    onViewDescription={(task) =>
                      handleViewDescription(task.description)
                    }
                    currentPage={localCurrentPage}
                    itemsPerPage={localItemsPerPage}
                    allUsers={allUsers}
                    handleCompleteClick={handleCompleteClick}
                    setSelectedQueryTask={setSelectedQueryTask}
                    setQueryDrawerOpen={setQueryDrawerOpen}
                    setRaiseQueryModalOpen={setRaiseQueryModalOpen}
                    unreadMap={unreadMap}
                    setUnreadMap={setUnreadMap}
                    setSubmissionModalOpen={setSubmissionModalOpen}
                    setSelectedSubmissionTask={setSelectedSubmissionTask}
                    canUpdate={canUpdate}
                    sortConfig={sortConfig}
                    onSort={handleSort}
                    isLoading={isTableLoading}
                  />
                </TooltipProvider>

                <Pagination
                  totalItems={totalTasks}
                  itemsPerPage={localItemsPerPage}
                  setItemsPerPage={setLocalItemsPerPage}
                  currentPage={localCurrentPage}
                  onPageChange={setLocalCurrentPage}
                  isLoading={isTableLoading}
                />
              </div>
            </Tabs>
          </CardContent>
        </Card>
      </div>

      {/* DIALOGS */}
      <Dialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Confirm Deletion</DialogTitle>
            <DialogDescription>Action cannot be undone.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDeleteOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDelete}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={isEditOpen}
        onOpenChange={setIsEditOpen}
        className="sm:max-w-4xl px-8"
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Task</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <Label>Title</Label>
            <Input
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button onClick={handleSaveEdit}>Save</Button>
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
            {checklistItems.length > 0 ? (
              <ul className="space-y-2">
                {checklistItems.map((item, index) => (
                  <li
                    key={index}
                    className="flex items-center p-2 bg-gray-50 rounded-md border"
                  >
                    <Checkbox
                      id={`chk-${index}`}
                      checked={item.isCompleted || item.completed}
                      onCheckedChange={() =>
                        handleChecklistToggle(
                          selectedTaskForChecklist,
                          selectedTaskForChecklist._id,
                          index,
                          item.isCompleted || item.completed,
                        )
                      }
                      disabled={
                        selectedTaskForChecklist?.status === "Completed"
                      }
                      className="mr-3"
                    />

                    <label
                      className={`text-sm ${
                        item.isCompleted || item.completed
                          ? "line-through text-gray-500"
                          : ""
                      }`}
                    >
                      {item.text || item.title}
                    </label>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-gray-500 text-center">No items.</p>
            )}
          </div>
          <DialogFooter>
            <Button onClick={() => setIsChecklistDialogOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <FmsFormModal
        key={`${selectedTask?._id}-${JSON.stringify(selectedTask?.formData || {})}`}
        open={showFormModal}
        task={selectedTask}
        onClose={() => setShowFormModal(false)}
        onSubmit={handleFormSubmit}
        initialValues={initialValues}
        setRefreshUI={setRefreshUI}
      />
      <RaiseQueryModal
        task={selectedQueryTask}
        open={raiseQueryModalOpen}
        onClose={() => setRaiseQueryModalOpen(false)}
      />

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

      <AntdModal
        title="Form Submission Details"
        open={submissionModalOpen}
        onCancel={() => {
          setSubmissionModalOpen(false);
          setSelectedSubmissionTask(null);
        }}
        footer={null}
        width={800}
      >
        {selectedSubmissionTask?.submissionData && (
          <Descriptions bordered column={1} size="small">
            {Object.entries(selectedSubmissionTask.submissionData).map(
              ([key, value]) => (
                <Descriptions.Item key={key} label={formatLabel(key)}>
                  {typeof value === "boolean"
                    ? value
                      ? "Yes"
                      : "No"
                    : String(value)}
                </Descriptions.Item>
              ),
            )}
          </Descriptions>
        )}
      </AntdModal>
    </div>
  );
};

export default MyTask;
