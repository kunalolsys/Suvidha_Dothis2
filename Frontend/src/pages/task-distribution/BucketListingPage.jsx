import React, { useEffect, useMemo, useState, useCallback } from "react";
import {
  RefreshCcw,
  Layers3,
  CheckCircle2,
  Clock3,
  Edit,
  Trash2,
} from "lucide-react";

import api from "../../lib/api";
import { useDebounce } from "../../lib/debounce";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../../components/ui/index";
import { Input, Select, Modal } from "antd";
import { ExportOutlined, SearchOutlined } from "@ant-design/icons";

import { Button } from "../../components/ui/button";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { getSubmodulePermissions } from "../../utils/permissionUtils";

/* ───────────────────────────────────────────── */

const STATUS_META = {
  Distributed: {
    color: "#059669",
    bg: "#ECFDF5",
    border: "#A7F3D0",
  },

  "Partially Distributed": {
    color: "#D97706",
    bg: "#FFFBEB",
    border: "#FDE68A",
  },

  Pending: {
    color: "#64748B",
    bg: "#F8FAFC",
    border: "#E2E8F0",
  },

  Completed: {
    color: "#0F766E",
    bg: "#F0FDFA",
    border: "#99F6E4",
  },

  Failed: {
    color: "#DC2626",
    bg: "#FEF2F2",
    border: "#FECACA",
  },
};

const getStatusMeta = (status) => STATUS_META[status] || STATUS_META.Pending;

/* ───────────────────────────────────────────── */

const StatCard = ({ title, value, icon: Icon, color, bg, border }) => {
  return (
    <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs transition-all hover:shadow-xs">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">
            {title}
          </div>

          <div className="mt-1.5 text-2xl font-bold text-slate-900">
            {value}
          </div>
        </div>

        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
          style={{
            background: bg,
            border: `1px solid ${border}`,
          }}
        >
          <Icon size={18} color={color} />
        </div>
      </div>
    </div>
  );
};

/* ───────────────────────────────────────────── */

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
    <div className="flex flex-col lg:flex-row items-center justify-between gap-4 px-2 py-1.5">
      <div className="flex items-center gap-3">
        <span className="text-xs font-medium text-slate-500">
          Rows per page
        </span>

        <Select
          value={String(itemsPerPage)}
          onChange={(val) => {
            setItemsPerPage(Number(val));
            onPageChange(1);
          }}
          disabled={isLoading}
          size="middle"
          style={{
            width: 80,
          }}
          options={[
            { value: "5", label: "5" },
            { value: "10", label: "10" },
            { value: "20", label: "20" },
            { value: "50", label: "50" },
          ]}
        />
      </div>

      <div className="flex items-center gap-3">
        <div className="text-xs text-slate-500">
          Page{" "}
          <span className="font-semibold text-slate-800">{currentPage}</span> of{" "}
          <span className="font-semibold text-slate-800">
            {totalPages || 1}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-8 rounded-lg text-xs"
            disabled={currentPage === 1 || isLoading}
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          >
            Previous
          </Button>

          <Button
            size="sm"
            className="h-8 rounded-lg bg-slate-900 hover:bg-slate-800 text-xs"
            disabled={currentPage === totalPages || isLoading}
            onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
};

/* ───────────────────────────────────────────── */

export default function BucketListingPage() {
  const navigate = useNavigate();
  const [buckets, setBuckets] = useState([]);

  const [loading, setLoading] = useState(false);

  const [search, setSearch] = useState("");
  const debounceSearch = useDebounce(search);

  const [statusFilter, setStatusFilter] = useState("all");

  const [localCurrentPage, setLocalCurrentPage] = useState(1);

  const [localItemsPerPage, setLocalItemsPerPage] = useState(10);

  const [totalTasks, setTotalTasks] = useState(0);
  const [deleteModal, setDeleteModal] = useState({
    open: false,
    bucket: null,
  });
  const [deleteRemark, setDeleteRemark] = useState("");

  const [deleteLoading, setDeleteLoading] = useState(false);

  const { permissions, isSuper } = useSelector((state) => state.permissions);

  // Destructure clean capability flags
  const { canCreate, canRead, canUpdate, canDelete } = getSubmodulePermissions(
    permissions,
    "bucket_view",
    isSuper,
  );

  // =====================================================
  // OPEN DELETE MODAL
  // =====================================================
  const openDeleteModal = (bucket) => {
    setDeleteModal({
      open: true,
      bucket,
    });

    setDeleteRemark("");
  };

  // =====================================================
  // CLOSE DELETE MODAL
  // =====================================================
  const closeDeleteModal = () => {
    setDeleteModal({
      open: false,
      bucket: null,
    });

    setDeleteRemark("");
  };

  // =====================================================
  // DELETE BUCKET
  // =====================================================
  const handleDeleteBucket = async () => {
    try {
      if (!deleteRemark?.trim()) {
        return toast.warning("Please enter delete remark");
      }

      setDeleteLoading(true);

      await api.delete(`/task-buckets/${deleteModal.bucket._id}`, {
        data: {
          remark: deleteRemark,
        },
      });

      toast.success("Bucket deleted successfully");

      closeDeleteModal();

      fetchBuckets();
    } catch (err) {
      console.log(err);

      toast.error(err?.response?.data?.message || "Failed to delete bucket");
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleExportBuckets = async () => {
    try {
      const response = await api.get("/task-buckets/bucket/export", {
        responseType: "blob",
      });

      const blob = new Blob([response.data], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });

      const url = window.URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", "task-buckets.xlsx");

      document.body.appendChild(link);
      link.click();

      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

      toast.success("Bucket exported successfully");
    } catch (err) {
      console.error(err);

      toast.error(err?.response?.data?.message || "Failed to export buckets.");
    }
  };

  /* ───────────────────────────────────── */

  const fetchBuckets = useCallback(async () => {
    try {
      setLoading(true);

      const res = await api.get("/task-buckets/list", {
        params: {
          page: localCurrentPage,
          limit: localItemsPerPage,
          search: debounceSearch || undefined,
          status: statusFilter !== "all" ? statusFilter : undefined,
        },
      });

      setBuckets(res?.data?.data || []);

      setTotalTasks(res?.data?.pagination?.total || 0);
    } catch (err) {
      console.log(err);
    } finally {
      setLoading(false);
    }
  }, [localCurrentPage, localItemsPerPage, debounceSearch, statusFilter]);

  /* ───────────────────────────────────── */

  useEffect(() => {
    fetchBuckets();
  }, [fetchBuckets]);

  /* ───────────────────────────────────── */

  const stats = useMemo(() => {
    return {
      total: totalTasks,

      completed: buckets.filter((b) => b.status === "Completed").length,

      pending: buckets.filter((b) => b.status === "Pending").length,
    };
  }, [buckets, totalTasks]);

  /* ───────────────────────────────────── */

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50/30 p-4">
      <div className="shadow-xl border-0 overflow-hidden rounded-xl bg-white">
        {/* ====================================================== */}
        {/* HEADER BANNER */}
        {/* ====================================================== */}
        <div className="px-4 pt-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-700 px-5 py-4 text-white shadow-sm">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-white/15 border border-white/20 rounded-xl backdrop-blur-xs shrink-0 flex items-center justify-center">
                <Layers3 className="w-5 h-5 text-white" />
              </div>

              <div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                  Task Buckets
                </h1>

                <p className="mt-0.5 text-xs sm:text-sm text-blue-100/90">
                  Manage, track, and monitor task bucket records and
                  distribution
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleExportBuckets}
                className="bg-white/15 hover:bg-white/25 text-white border border-white/25 backdrop-blur-xs shadow-none cursor-pointer"
              >
                <ExportOutlined className="mr-1.5 text-xs" />
                Export
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={fetchBuckets}
                disabled={loading}
                className="bg-white text-indigo-700 hover:bg-blue-50 border-none font-semibold shadow-2xs cursor-pointer"
              >
                <RefreshCcw
                  size={14}
                  className={`mr-1.5 ${loading ? "animate-spin" : ""}`}
                />
                Refresh
              </Button>
            </div>
          </div>
        </div>

        <div className="p-4 space-y-4">
          {/* ====================================================== */}
          {/* STATS */}
          {/* ====================================================== */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <StatCard
              title="Total Buckets"
              value={stats.total}
              icon={Layers3}
              color="#2563EB"
              bg="#EFF6FF"
              border="#BFDBFE"
            />
            <StatCard
              title="Pending"
              value={stats.pending}
              icon={Clock3}
              color="#D97706"
              bg="#FFFBEB"
              border="#FDE68A"
            />
            <StatCard
              title="Completed"
              value={stats.completed}
              icon={CheckCircle2}
              color="#0F766E"
              bg="#F0FDFA"
              border="#99F6E4"
            />
          </div>

          {/* ====================================================== */}
          {/* FILTERS */}
          {/* ====================================================== */}
          <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5 shadow-2xs">
            <div className="flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
              {/* SEARCH */}
              <div className="flex-1">
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setLocalCurrentPage(1);
                  }}
                  placeholder="Search bucket by ID, name, or description..."
                  prefix={<SearchOutlined style={{ color: "#94a3b8" }} />}
                  allowClear
                  size="middle"
                  style={{
                    borderRadius: 8,
                  }}
                />
              </div>

              {/* FILTER */}
              <Select
                value={statusFilter}
                onChange={(value) => {
                  setStatusFilter(value);
                  setLocalCurrentPage(1);
                }}
                size="middle"
                style={{
                  width: 200,
                }}
                options={[
                  { value: "all", label: "All Status" },
                  { value: "Pending", label: "Pending" },
                  { value: "Completed", label: "Completed" },
                ]}
              />
            </div>
          </div>

          {/* ====================================================== */}
          {/* TABLE */}
          {/* ====================================================== */}
          <TooltipProvider delayDuration={150}>
            <Table
              storageKey={`task-buckets-table-${canUpdate || canDelete ? 1 : 0}`}
              isLoading={loading}
              loadingText="Loading task buckets..."
              emptyMessage="No Buckets Found — Try changing filters or search"
            >
              <TableHeader>
                <TableRow>
                  <TableHead pin="left" className="whitespace-nowrap">
                    Bucket ID
                  </TableHead>
                  <TableHead className="whitespace-nowrap">
                    Bucket Name
                  </TableHead>
                  <TableHead className="whitespace-nowrap">
                    Description
                  </TableHead>
                  <TableHead className="whitespace-nowrap">
                    Created By
                  </TableHead>
                  <TableHead className="whitespace-nowrap">
                    Assigned To
                  </TableHead>
                  <TableHead className="whitespace-nowrap">
                    Created At
                  </TableHead>
                  <TableHead className="whitespace-nowrap">
                    Distribution Status
                  </TableHead>
                  <TableHead className="whitespace-nowrap">
                    Task Status
                  </TableHead>
                  <TableHead className="whitespace-nowrap">
                    Final Status
                  </TableHead>
                  {(canUpdate || canDelete) && (
                    <TableHead
                      pin="right"
                      className="text-center whitespace-nowrap"
                    >
                      Action
                    </TableHead>
                  )}
                </TableRow>
              </TableHeader>

              <TableBody>
                {Array.isArray(buckets) &&
                  buckets.length > 0 &&
                  buckets.map((bucket) => {
                    const users =
                      bucket.targetUsers?.length > 0
                        ? bucket.targetUsers
                        : bucket.assignedTargetUsers || [];

                    const titleText = bucket.title || "-";
                    const isLongTitle = titleText.length > 100;

                    const descText = bucket.description || "No description";
                    const isLongDesc = descText.length > 100;

                    return (
                      <TableRow key={bucket._id}>
                        {/* 1. BUCKET ID */}
                        <TableCell className="whitespace-nowrap">
                          <span className="font-mono text-xs font-semibold text-blue-600">
                            {bucket.bucketId || "-"}
                          </span>
                        </TableCell>

                        {/* 2. BUCKET NAME */}
                        <TableCell className="max-w-[200px]">
                          {!isLongTitle ? (
                            <div className="text-xs font-semibold text-slate-900 whitespace-normal [overflow-wrap:anywhere]">
                              {titleText}
                            </div>
                          ) : (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <div className="text-xs font-semibold text-slate-900 whitespace-normal [overflow-wrap:anywhere] cursor-pointer">
                                  {titleText.slice(0, 100)}...
                                </div>
                              </TooltipTrigger>
                              <TooltipContent
                                side="top"
                                className="max-w-sm p-3 text-xs leading-relaxed [overflow-wrap:anywhere] whitespace-pre-wrap z-50"
                              >
                                {titleText}
                              </TooltipContent>
                            </Tooltip>
                          )}
                        </TableCell>

                        {/* 3. DESCRIPTION */}
                        <TableCell className="max-w-[260px]">
                          {!isLongDesc ? (
                            <p className="text-xs text-slate-600 whitespace-normal [overflow-wrap:anywhere] m-0">
                              {descText}
                            </p>
                          ) : (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <p className="text-xs text-slate-600 whitespace-normal [overflow-wrap:anywhere] cursor-pointer m-0">
                                  {descText.slice(0, 100)}...
                                </p>
                              </TooltipTrigger>
                              <TooltipContent
                                side="top"
                                className="max-w-md p-3 text-xs leading-relaxed [overflow-wrap:anywhere] whitespace-pre-wrap z-50"
                              >
                                {descText}
                              </TooltipContent>
                            </Tooltip>
                          )}
                        </TableCell>

                        {/* 4. CREATED BY */}
                        <TableCell>
                          <div>
                            <div className="text-xs font-semibold text-slate-800">
                              {bucket.createdBy?.name || "-"}
                            </div>

                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {bucket.createdBy?.email || "-"}
                            </div>
                          </div>
                        </TableCell>

                        {/* 5. ASSIGNED TO */}
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1 max-w-[220px]">
                            {users.length === 0 ? (
                              <span className="text-xs text-slate-400">-</span>
                            ) : (
                              <>
                                {users.slice(0, 3).map((user) => (
                                  <span
                                    key={user._id}
                                    className="px-2 py-0.5 text-[11px] font-medium bg-blue-50 text-blue-700 border border-blue-200/80 rounded-full"
                                  >
                                    {user.name}
                                  </span>
                                ))}

                                {users.length > 3 && (
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <span className="px-2 py-0.5 text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200 rounded-full cursor-pointer hover:bg-slate-200">
                                        +{users.length - 3} more
                                      </span>
                                    </TooltipTrigger>

                                    <TooltipContent
                                      side="top"
                                      className="max-w-xs p-3"
                                    >
                                      <div className="space-y-2">
                                        {users.slice(3).map((user) => (
                                          <div key={user._id}>
                                            <div className="font-medium text-xs">
                                              {user.name}
                                            </div>
                                            <div className="text-[11px] text-muted-foreground">
                                              {user.email}
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    </TooltipContent>
                                  </Tooltip>
                                )}
                              </>
                            )}
                          </div>
                        </TableCell>

                        {/* 6. CREATED AT */}
                        <TableCell className="whitespace-nowrap">
                          <div className="text-xs font-medium text-slate-800">
                            {new Date(bucket.createdAt).toLocaleDateString(
                              "en-IN",
                              {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              },
                            )}
                          </div>

                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {new Date(bucket.createdAt).toLocaleTimeString(
                              "en-IN",
                              {
                                hour: "2-digit",
                                minute: "2-digit",
                              },
                            )}
                          </div>
                        </TableCell>

                        {/* 7. DISTRIBUTION STATUS */}
                        <TableCell className="whitespace-nowrap">
                          {(() => {
                            const distStatus =
                              bucket.distributionStatus || "Pending";
                            const isDist = distStatus === "Distributed";
                            const isPartial =
                              distStatus === "Partially Distributed";

                            return (
                              <div
                                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold"
                                style={{
                                  color: isDist
                                    ? "#0D9488"
                                    : isPartial
                                      ? "#2563EB"
                                      : "#D97706",
                                  background: isDist
                                    ? "#F0FDFA"
                                    : isPartial
                                      ? "#EFF6FF"
                                      : "#FFFBEB",
                                  borderColor: isDist
                                    ? "#99F6E4"
                                    : isPartial
                                      ? "#BFDBFE"
                                      : "#FDE68A",
                                }}
                              >
                                <span
                                  className="w-1.5 h-1.5 rounded-full"
                                  style={{
                                    background: isDist
                                      ? "#0D9488"
                                      : isPartial
                                        ? "#2563EB"
                                        : "#D97706",
                                  }}
                                />
                                {distStatus}
                              </div>
                            );
                          })()}
                        </TableCell>

                        {/* 8. TASK STATUS */}
                        <TableCell className="whitespace-nowrap">
                          {(() => {
                            const tasks = Array.isArray(bucket.generatedTasks)
                              ? bucket.generatedTasks
                              : [];
                            const total = tasks.length;
                            const completedCount = tasks.filter(
                              (t) => t.status === "Completed",
                            ).length;

                            let label = "Not Generated";
                            let badgeClass =
                              "bg-slate-100 text-slate-600 border-slate-200";
                            let dotClass = "bg-slate-400";

                            if (total > 0) {
                              if (completedCount === total) {
                                label = `Completed (${completedCount}/${total})`;
                                badgeClass =
                                  "bg-emerald-50 text-emerald-700 border-emerald-200";
                                dotClass = "bg-emerald-500";
                              } else if (completedCount > 0) {
                                label = `In Progress (${completedCount}/${total})`;
                                badgeClass =
                                  "bg-blue-50 text-blue-700 border-blue-200";
                                dotClass = "bg-blue-500";
                              } else {
                                label = `Pending (${completedCount}/${total})`;
                                badgeClass =
                                  "bg-amber-50 text-amber-700 border-amber-200";
                                dotClass = "bg-amber-500";
                              }
                            }

                            return (
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${badgeClass}`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${dotClass}`}
                                />
                                {label}
                              </span>
                            );
                          })()}
                        </TableCell>

                        {/* 9. FINAL STATUS */}
                        <TableCell className="whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                              bucket.status === "Completed"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-amber-50 text-amber-700 border-amber-200"
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                bucket.status === "Completed"
                                  ? "bg-emerald-500"
                                  : "bg-amber-500"
                              }`}
                            />
                            {bucket.status || "Pending"}
                          </span>
                        </TableCell>

                        {/* 10. ACTION */}
                        {(canUpdate || canDelete) && (
                          <TableCell className="whitespace-nowrap text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              {canUpdate && (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        navigate(
                                          `/delegate/task-buckets/edit/${bucket._id}`,
                                        )
                                      }
                                      className="h-8 w-8 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 hover:text-blue-700 flex items-center justify-center transition-colors cursor-pointer"
                                    >
                                      <Edit size={15} />
                                    </button>
                                  </TooltipTrigger>
                                  <TooltipContent side="top">
                                    <p className="text-xs">Edit Bucket</p>
                                  </TooltipContent>
                                </Tooltip>
                              )}

                              {canDelete && (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <button
                                      type="button"
                                      onClick={() => openDeleteModal(bucket)}
                                      className="h-8 w-8 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 hover:text-rose-700 flex items-center justify-center transition-colors cursor-pointer"
                                    >
                                      <Trash2 size={15} />
                                    </button>
                                  </TooltipTrigger>
                                  <TooltipContent side="top">
                                    <p className="text-xs">Delete Bucket</p>
                                  </TooltipContent>
                                </Tooltip>
                              )}
                            </div>
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
              </TableBody>
            </Table>
          </TooltipProvider>

          {/* ====================================================== */}
          {/* PAGINATION */}
          {/* ====================================================== */}
          {totalTasks > 0 && (
            <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-2.5">
              <Pagination
                totalItems={totalTasks || 0}
                itemsPerPage={localItemsPerPage}
                setItemsPerPage={setLocalItemsPerPage}
                currentPage={localCurrentPage}
                onPageChange={setLocalCurrentPage}
                isLoading={loading}
              />
            </div>
          )}
        </div>
      </div>

      {/* ====================================================== */}
      {/* DELETE MODAL */}
      {/* ====================================================== */}
      <Modal
        open={deleteModal.open}
        onCancel={closeDeleteModal}
        footer={null}
        centered
        width={480}
      >
        <div className="pt-1">
          <h2 className="text-lg font-bold text-slate-900">
            Delete Task Bucket
          </h2>

          <p className="text-xs text-slate-500 mt-1">
            Please enter a reason before deleting this bucket.
          </p>

          <div className="mt-4">
            <label className="text-xs font-semibold text-slate-700 mb-1.5 block">
              Delete Remark
            </label>

            <Input.TextArea
              rows={4}
              placeholder="Enter delete remark..."
              value={deleteRemark}
              onChange={(e) => setDeleteRemark(e.target.value)}
              className="rounded-lg text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 mt-5">
            <button
              type="button"
              onClick={closeDeleteModal}
              disabled={deleteLoading}
              className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={deleteLoading}
              className="h-9 px-4 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
              onClick={handleDeleteBucket}
            >
              {deleteLoading ? "Deleting..." : "Delete Bucket"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
