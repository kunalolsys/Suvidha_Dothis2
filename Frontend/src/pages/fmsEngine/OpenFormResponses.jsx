import React, { useEffect, useState, useMemo, useCallback } from "react";
import {
  FileText,
  Search,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  Inbox,
  Edit3,
  RefreshCw,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Hash,
  UserCheck,
  Clock,
  Layers,
  X,
} from "lucide-react";
import Cookies from "js-cookie";
import api from "../../lib/api";
import {
  Select as AntdSelect,
  Modal,
  Form,
  Input,
  InputNumber,
  DatePicker,
  message,
} from "antd";
import { useSelector } from "react-redux";
import dayjs from "dayjs";
import { motion } from "framer-motion";
import { getSubmodulePermissions } from "../../utils/permissionUtils";

/* ─── Skeleton Loader for Table ─── */
const SkeletonRow = () => (
  <tr className="animate-pulse border-b border-slate-100">
    <td className="py-3.5 px-5">
      <div className="h-3 w-4 bg-slate-200 rounded" />
    </td>
    <td className="py-3.5 px-5">
      <div className="flex items-center gap-3">
        <div className="h-8 w-8 bg-slate-200 rounded-full shrink-0" />
        <div className="space-y-1.5 flex-1">
          <div className="h-3.5 w-28 bg-slate-200 rounded" />
          <div className="h-2.5 w-16 bg-slate-100 rounded" />
        </div>
      </div>
    </td>
    <td className="py-3.5 px-5">
      <div className="h-3.5 w-28 bg-slate-200 rounded" />
    </td>
    <td className="py-3.5 px-5">
      <div className="h-3.5 w-24 bg-slate-200 rounded" />
    </td>
    <td className="py-3.5 px-5 text-right">
      <div className="h-5 w-16 bg-slate-200 rounded-full ml-auto" />
    </td>
  </tr>
);

/* ─── Field Response Renderer for Right Inspector ─── */
const SubmissionFieldCard = ({ fieldKey, field }) => {
  const labelText = useMemo(() => {
    if (typeof field === "object" && field !== null && field?.label) {
      return field.label;
    }
    return String(fieldKey || "")
      .replace(/([A-Z])/g, " $1")
      .replace(/^./, (str) => str.toUpperCase());
  }, [field, fieldKey]);

  const renderedValue = useMemo(() => {
    if (field === null || field === undefined) return "—";
    let val = field;
    if (typeof field === "object" && field !== null && !Array.isArray(field)) {
      if ("value" in field) val = field.value;
      else return "—";
    }
    if (val === null || val === undefined || val === "") return "—";
    if (typeof val === "boolean") return val ? "Yes" : "No";
    if (Array.isArray(val)) {
      return val.length > 0
        ? val
            .map((item) =>
              typeof item === "object" && item !== null
                ? JSON.stringify(item)
                : String(item ?? ""),
            )
            .filter(Boolean)
            .join(", ")
        : "—";
    }
    if (typeof val === "object") return "—";
    return String(val);
  }, [field]);

  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 space-y-1.5 hover:bg-white hover:border-indigo-300 transition-all">
      <div className="flex items-center gap-1.5">
        <Hash className="w-3 h-3 text-indigo-500 shrink-0" />
        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
          {labelText}
        </span>
      </div>
      <span className="text-xs font-semibold text-slate-800 whitespace-pre-wrap leading-relaxed block pl-4.5">
        {renderedValue}
      </span>
    </div>
  );
};

/* ─── Admin Response Edit Modal ─── */
const EditSubmissionModal = ({ open, submission, onClose, onSuccess }) => {
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);

  const fields = useMemo(() => {
    if (!submission?.submissionData) return [];
    return Object.entries(submission.submissionData).map(([key, item]) => ({
      key,
      label: typeof item === "object" && item?.label ? item.label : key,
      value:
        typeof item === "object" && item !== null && "value" in item
          ? item.value
          : item,
      fieldType:
        typeof item === "object" && item?.fieldType ? item.fieldType : "text",
    }));
  }, [submission]);

  useEffect(() => {
    if (open && fields.length > 0) {
      const initialValues = {};
      fields.forEach((f) => {
        if (f.fieldType === "date" && f.value) {
          initialValues[f.key] = dayjs(f.value);
        } else {
          initialValues[f.key] = f.value;
        }
      });
      form.setFieldsValue(initialValues);
    }
  }, [open, fields, form]);

  const handleSave = async (values) => {
    try {
      setSaving(true);
      const payloadData = {};
      Object.entries(values).forEach(([k, val]) => {
        if (dayjs.isDayjs(val)) {
          payloadData[k] = val.format("YYYY-MM-DD");
        } else {
          payloadData[k] = val;
        }
      });

      const res = await api.put(
        `/open-forms/submission/${submission._id}/edit`,
        { submissionData: payloadData },
      );

      message.success(
        res.data?.message || "Response updated and synced to all tasks!",
      );
      if (onSuccess) await onSuccess(submission._id, payloadData);
      onClose();
    } catch (err) {
      message.error(
        err.response?.data?.message || "Failed to update response.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={
        <div className="flex items-center gap-2 text-slate-900 font-bold text-sm pb-2.5 border-b border-slate-100">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <Edit3 size={14} />
          </div>
          <span>Edit Open Form Response</span>
        </div>
      }
      open={open}
      onCancel={onClose}
      onOk={() => form.submit()}
      confirmLoading={saving}
      okText="Save & Cascade Sync"
      okButtonProps={{
        className:
          "bg-slate-900 hover:!bg-indigo-600 !border-none font-semibold rounded-lg text-xs h-8.5",
      }}
      cancelButtonProps={{ className: "rounded-lg text-xs font-medium h-8.5" }}
      destroyOnClose
      width={520}
      closeIcon={
        <XCircle size={16} className="text-slate-400 hover:text-slate-600" />
      }
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={handleSave}
        className="mt-4 space-y-3"
      >
        {fields.map((f) => (
          <Form.Item
            key={f.key}
            name={f.key}
            label={
              <span className="font-semibold text-xs text-slate-700">
                {f.label}
              </span>
            }
            className="mb-0"
          >
            {f.fieldType === "number" ? (
              <InputNumber style={{ width: "100%" }} className="rounded-lg" />
            ) : f.fieldType === "textarea" ? (
              <Input.TextArea rows={2} className="rounded-lg text-xs" />
            ) : f.fieldType === "date" ? (
              <DatePicker
                style={{ width: "100%" }}
                format="YYYY-MM-DD"
                className="rounded-lg"
              />
            ) : (
              <Input className="rounded-lg text-xs h-9" />
            )}
          </Form.Item>
        ))}
      </Form>
    </Modal>
  );
};

/* ─── Main Open Form Responses Dashboard ─── */
export default function OpenFormResponses() {
  const [forms, setForms] = useState([]);
  const [selectedFormId, setSelectedFormId] = useState("all");
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [selectedSubmission, setSelectedSubmission] = useState(null);
  const [editModalOpen, setEditModalOpen] = useState(false);

  const [page, setPage] = useState(1);
  const limit = 10;
  const { permissions, isSuper } = useSelector((state) => state.permissions);

  const { canCreate, canRead, canUpdate, canDelete } = getSubmodulePermissions(
    permissions,
    "responses",
    isSuper,
  );
  const currentUser = useSelector((state) => state.users?.currentUser);

  const isAdmin = useMemo(() => {
    const cookieRole = String(Cookies.get("role") || "").toLowerCase();
    const reduxRole = String(
      currentUser?.role?.name || currentUser?.role || "",
    ).toLowerCase();
    const adminRoles = ["admin", "owner", "superadmin", "super"];
    return (
      Boolean(isSuper) ||
      adminRoles.includes(cookieRole) ||
      adminRoles.includes(reduxRole)
    );
  }, [currentUser, isSuper]);

  const formatDate = (dateString) => {
    if (!dateString) return "-";
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return "-";
    return d.toLocaleDateString(undefined, {
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  };

  const fetchInitialData = useCallback(async () => {
    try {
      setLoading(true);
      const formsRes = await api.post(`/open-forms/get-forms`, {
        role: currentUser?.role?.name || Cookies.get("role"),
      });
      const formsList = formsRes.data?.data || [];
      setForms(formsList);

      if (formsList.length > 0) {
        const results = await Promise.allSettled(
          formsList.map((form) =>
            api.get(`/open-forms/${form._id}/submissions`),
          ),
        );

        const combined = results.flatMap((result, index) => {
          if (result.status === "fulfilled") {
            const data = result.value.data?.data || [];
            return data.map((item) => ({
              ...item,
              parentFormName: formsList[index]?.formName || "Unnamed Form",
              parentFormId: formsList[index]?._id,
            }));
          }
          return [];
        });

        combined.sort((a, b) => {
          const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return dateB - dateA;
        });

        setSubmissions(combined);
      } else {
        setSubmissions([]);
      }
    } catch (err) {
      console.error("Failed to load submission logs:", err);
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  // Filter Pipeline
  const filteredSubmissions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return submissions.filter((item) => {
      const matchesForm =
        selectedFormId === "all" || item.parentFormId === selectedFormId;
      const name = item?.submittedBy?.name?.toLowerCase() || "";
      const code = item?.submittedBy?.employeeCode?.toLowerCase() || "";
      const matchesSearch =
        !query || name.includes(query) || code.includes(query);

      const isTriggered = item.status === "Triggered";
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "success" && isTriggered) ||
        (statusFilter === "failed" && !isTriggered);

      return matchesForm && matchesSearch && matchesStatus;
    });
  }, [submissions, selectedFormId, searchQuery, statusFilter]);

  // Keep Right-Side Inspector Card Refreshed Live
  useEffect(() => {
    if (selectedSubmission?._id) {
      const updatedMatch = submissions.find(
        (s) => s._id === selectedSubmission._id,
      );
      if (updatedMatch) {
        setSelectedSubmission(updatedMatch);
        return;
      }
    }
    if (filteredSubmissions.length > 0) {
      setSelectedSubmission(filteredSubmissions[0]);
    } else {
      setSelectedSubmission(null);
    }
  }, [submissions, filteredSubmissions]);

  const stats = useMemo(() => {
    const total = filteredSubmissions.length;
    const triggered = filteredSubmissions.filter(
      (s) => s.status === "Triggered",
    ).length;
    const failed = total - triggered;
    return { total, triggered, failed };
  }, [filteredSubmissions]);

  const paginatedSubmissions = useMemo(() => {
    const start = (page - 1) * limit;
    return filteredSubmissions.slice(start, start + limit);
  }, [filteredSubmissions, page, limit]);

  const totalPages = Math.ceil(filteredSubmissions.length / limit) || 1;

  const formOptions = useMemo(
    () => [
      { value: "all", label: "All Form Registries" },
      ...forms.map((f) => ({
        value: f._id,
        label: f.formName || "Untitled Form",
      })),
    ],
    [forms],
  );

  const handleEditSuccess = async () => {
    await fetchInitialData();
  };

  return (
    <div
      style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
      className="min-h-screen bg-slate-50/80 p-4 sm:p-6 space-y-5 antialiased"
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap');
        .ofr-display { font-family: 'Plus Jakarta Sans', 'Inter', sans-serif; }
      `}</style>

      {/* ── 1. EXECUTIVE DARK HEADER & FILTER CARD ──────────────────────── */}
      <div className="rounded-2xl border border-slate-200/80 bg-white shadow-2xs overflow-hidden">
        {/* Top Gradient Banner */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-6 py-5 text-white">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 border border-white/15 shrink-0">
              <ShieldCheck size={22} className="text-indigo-300" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="ofr-display text-lg sm:text-xl font-bold tracking-tight text-white">
                  Open Form Submissions
                </h1>
                <span className="rounded-full bg-indigo-500/20 border border-indigo-400/30 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-200">
                  Audit Log
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                Real-time response audit trail, payload inspector &
                cascade-synced tasks
              </p>
            </div>
          </div>

          {/* Interactive Stat Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setStatusFilter("all");
                setPage(1);
              }}
              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                statusFilter === "all"
                  ? "bg-white/20 border-white/30 text-white"
                  : "bg-white/10 border-white/15 text-slate-200 hover:bg-white/15"
              }`}
            >
              <Layers size={14} className="text-indigo-300" />
              <span>
                Total: <b className="text-white">{stats.total}</b>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setStatusFilter(statusFilter === "success" ? "all" : "success");
                setPage(1);
              }}
              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                statusFilter === "success"
                  ? "bg-emerald-500/25 border-emerald-400/50 text-white"
                  : "bg-white/10 border-white/15 text-slate-200 hover:bg-white/15"
              }`}
            >
              <CheckCircle2 size={14} className="text-emerald-400" />
              <span>
                Triggered: <b className="text-white">{stats.triggered}</b>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setStatusFilter(statusFilter === "failed" ? "all" : "failed");
                setPage(1);
              }}
              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                statusFilter === "failed"
                  ? "bg-rose-500/25 border-rose-400/50 text-white"
                  : "bg-white/10 border-white/15 text-slate-200 hover:bg-white/15"
              }`}
            >
              <AlertTriangle size={14} className="text-rose-400" />
              <span>
                Failed: <b className="text-white">{stats.failed}</b>
              </span>
            </button>
          </div>
        </div>

        {/* Filter & Control Strip */}
        <div className="p-4 sm:px-6 bg-slate-50/70 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            {/* Form Selector (Searchable) */}
            <div className="w-full sm:w-60">
              <AntdSelect
                showSearch
                optionFilterProp="label"
                size="middle"
                value={selectedFormId}
                onChange={(v) => {
                  setSelectedFormId(v);
                  setPage(1);
                }}
                style={{ height: 36 }}
                className="w-full text-xs"
                options={formOptions}
              />
            </div>

            {/* Segmented Filter Pills */}
            <div className="inline-flex bg-slate-200/70 p-1 rounded-xl">
              {[
                { id: "all", label: "All Items" },
                { id: "success", label: "Triggered" },
                { id: "failed", label: "Failed" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab.id);
                    setPage(1);
                  }}
                  className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                    statusFilter === tab.id
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Search Box */}
            <div className="flex items-center gap-2 border border-slate-200 bg-white px-3 h-9 rounded-lg w-full sm:w-64 focus-within:ring-2 focus-within:ring-indigo-500/15 focus-within:border-indigo-400 transition-all shadow-2xs">
              <Search size={14} className="text-slate-400 shrink-0" />
              <input
                type="text"
                placeholder="Search submitter name or ID..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                className="bg-transparent border-none outline-none flex-1 text-xs text-slate-800 font-medium placeholder:text-slate-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setPage(1);
                  }}
                  className="text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={fetchInitialData}
            disabled={loading}
            className="h-9 px-3.5 bg-slate-900 hover:bg-indigo-600 disabled:opacity-60 rounded-lg text-xs font-semibold text-white cursor-pointer transition-colors flex items-center gap-1.5 shadow-2xs"
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
            <span>{loading ? "Syncing..." : "Refresh"}</span>
          </button>
        </div>
      </div>

      {/* ── 2. MAIN WORKSPACE ───────────────────────────────────────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* ── LEFT LEDGER TABLE (SPAN 8) ── */}
        <div className="xl:col-span-8 bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden flex flex-col min-h-[540px]">
          <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
            <h3 className="ofr-display text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
              <FileText size={14} className="text-indigo-600" />
              Submissions Ledger
            </h3>
            <span className="rounded-full bg-slate-100 border border-slate-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
              {filteredSubmissions.length} records
            </span>
          </div>

          <div className="flex-1 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200/70 text-[10.5px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-5 w-12">#</th>
                  <th className="py-3 px-5">Submitter Details</th>
                  <th className="py-3 px-5">Form Registry</th>
                  <th className="py-3 px-5">Submitted At</th>
                  <th className="py-3 px-5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {loading ? (
                  [...Array(6)].map((_, i) => <SkeletonRow key={i} />)
                ) : filteredSubmissions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-24 text-center">
                      <div className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                        <Inbox size={22} />
                      </div>
                      <p className="text-xs font-bold text-slate-700">
                        No submission logs found
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Try changing the selected form, status filter, or search
                        term
                      </p>
                    </td>
                  </tr>
                ) : (
                  paginatedSubmissions.map((item, idx) => {
                    const isSelected = selectedSubmission?._id === item._id;
                    const isTriggered = item.status === "Triggered";

                    return (
                      <tr
                        key={item._id}
                        onClick={() => setSelectedSubmission(item)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? "bg-indigo-50/75 border-l-4 border-l-indigo-600"
                            : "hover:bg-slate-50/80 border-l-4 border-l-transparent"
                        }`}
                      >
                        <td className="py-3.5 px-5 text-slate-400 font-mono text-[11px]">
                          {(page - 1) * limit + idx + 1}
                        </td>
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-2.5">
                            <div
                              className={`w-8 h-8 rounded-full font-bold text-xs flex items-center justify-center shrink-0 transition-colors ${
                                isSelected
                                  ? "bg-indigo-600 text-white shadow-2xs"
                                  : "bg-slate-100 text-slate-700"
                              }`}
                            >
                              {item?.submittedBy?.name
                                ?.charAt(0)
                                ?.toUpperCase() || "U"}
                            </div>
                            <div className="flex flex-col min-w-0">
                              <span className="font-semibold text-slate-900 text-xs leading-tight truncate">
                                {item?.submittedBy?.name || "Anonymous User"}
                              </span>
                              <span className="text-[10.5px] text-slate-400 font-mono mt-0.5">
                                ID: {item?.submittedBy?.employeeCode || "—"}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-5">
                          <span className="inline-flex items-center rounded-md bg-slate-100/90 border border-slate-200/70 px-2 py-0.5 text-[11.5px] font-medium text-slate-700">
                            {item.parentFormName}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-slate-500 font-mono text-[11px]">
                          {formatDate(item.createdAt)}
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                              isTriggered
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200/80"
                                : "bg-rose-50 text-rose-700 border-rose-200/80"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                isTriggered ? "bg-emerald-500" : "bg-rose-500"
                              }`}
                            />
                            {isTriggered ? "Triggered" : "Failed"}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between text-xs">
            <span className="text-slate-500 text-[11.5px]">
              Showing{" "}
              <b className="text-slate-700">
                {filteredSubmissions.length > 0 ? (page - 1) * limit + 1 : 0}
              </b>
              –
              <b className="text-slate-700">
                {Math.min(page * limit, filteredSubmissions.length)}
              </b>{" "}
              of <b className="text-slate-700">{filteredSubmissions.length}</b>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex h-7 w-7 items-center justify-center bg-white border border-slate-200 rounded-lg text-slate-600 disabled:opacity-40 cursor-pointer hover:bg-slate-50 transition-colors"
              >
                <ChevronLeft size={14} />
              </button>
              <span className="text-xs font-semibold text-slate-700 px-2.5 font-mono">
                {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex h-7 w-7 items-center justify-center bg-white border border-slate-200 rounded-lg text-slate-600 disabled:opacity-40 cursor-pointer hover:bg-slate-50 transition-colors"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </div>

        {/* ── RIGHT INSPECTOR CARD (SPAN 4) ── */}
        <div className="xl:col-span-4">
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs sticky top-5 overflow-hidden flex flex-col max-h-[82vh]">
            <div className="px-4 py-3.5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
              <h3 className="ofr-display font-bold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
                <UserCheck size={14} className="text-indigo-600" />
                Response Inspector
              </h3>
              {canUpdate && isAdmin && selectedSubmission && (
                <button
                  type="button"
                  onClick={() => setEditModalOpen(true)}
                  className="px-3 py-1 bg-slate-900 hover:bg-indigo-600 text-white font-semibold text-[11px] rounded-lg cursor-pointer transition-colors flex items-center gap-1.5 shadow-2xs"
                >
                  <Edit3 size={12} />
                  <span>Edit</span>
                </button>
              )}
            </div>

            <div className="p-4 flex-1 overflow-y-auto space-y-4">
              {selectedSubmission ? (
                <motion.div
                  key={selectedSubmission._id}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18 }}
                  className="space-y-4"
                >
                  {/* Submitter & Form Summary Card */}
                  <div className="rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50/60 to-slate-50/60 p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-widest block mb-0.5">
                          Submitter
                        </span>
                        <h3 className="font-bold text-slate-900 text-sm leading-snug">
                          {selectedSubmission.submittedBy?.name ||
                            "Anonymous User"}
                        </h3>
                        <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                          Code:{" "}
                          {selectedSubmission.submittedBy?.employeeCode || "—"}
                        </p>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold border shrink-0 ${
                          selectedSubmission.status === "Triggered"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-rose-50 text-rose-700 border-rose-200"
                        }`}
                      >
                        {selectedSubmission.status === "Triggered"
                          ? "Triggered"
                          : "Failed"}
                      </span>
                    </div>

                    <div className="pt-2 border-t border-indigo-100/80 flex items-center justify-between text-[11px] text-slate-600">
                      <span className="font-semibold truncate max-w-[180px]">
                        {selectedSubmission.parentFormName}
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-400 font-mono shrink-0">
                        <Clock size={11} />
                        {formatDate(selectedSubmission.createdAt)}
                      </span>
                    </div>
                  </div>

                  {/* Field Values List */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                        Payload Data
                      </span>
                      <span className="text-[10.5px] font-semibold text-slate-400">
                        {
                          Object.keys(selectedSubmission?.submissionData || {})
                            .length
                        }{" "}
                        fields
                      </span>
                    </div>

                    {Object.entries(
                      selectedSubmission?.submissionData || {},
                    ).map(([key, field]) => (
                      <SubmissionFieldCard
                        key={key}
                        fieldKey={key}
                        field={field}
                      />
                    ))}
                  </div>
                </motion.div>
              ) : (
                <div className="py-20 text-center text-slate-400 text-xs">
                  Select a row from the left ledger to inspect form fields.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Admin Edit Modal */}
      <EditSubmissionModal
        open={editModalOpen}
        submission={selectedSubmission}
        onClose={() => setEditModalOpen(false)}
        onSuccess={handleEditSuccess}
      />
    </div>
  );
}
