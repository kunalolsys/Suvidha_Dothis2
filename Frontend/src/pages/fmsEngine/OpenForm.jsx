import React, { useEffect, useMemo, useState, useCallback } from "react";
import {
  Plus,
  Trash2,
  GripVertical,
  Eye,
  Settings2,
  Zap,
  CheckCircle2,
  AlertCircle,
  Copy,
  ExternalLink,
  FileText,
  Type,
  Hash,
  Mail,
  Phone,
  Link,
  Calendar,
  List,
  CheckSquare,
  AlignLeft,
  RadioIcon,
  Loader2,
  RefreshCw,
  X,
  Check,
  Edit,
  Save,
  FileEdit,
  ArrowUp,
  ArrowDown,
  ChevronDown,
  ChevronUp,
  Table as TableIcon,
} from "lucide-react";
import { Modal, Select } from "antd";
import { fetchTemplates } from "../../redux/slices/fms/fmsSlice";
import { useDispatch, useSelector } from "react-redux";
import api from "../../lib/api";
import { getSubmodulePermissions } from "../../utils/permissionUtils";

const { Option } = Select;

/* ─── Field type registry ──────────────────────────────────────────────────── */
const FIELD_TYPES = [
  {
    type: "text",
    label: "Short Text",
    icon: Type,
    color: "#2563EB",
    badgeBg: "bg-blue-50 text-blue-600 border-blue-200/70",
  },
  {
    type: "textarea",
    label: "Long Text",
    icon: AlignLeft,
    color: "#7C3AED",
    badgeBg: "bg-purple-50 text-purple-600 border-purple-200/70",
  },
  {
    type: "number",
    label: "Number",
    icon: Hash,
    color: "#059669",
    badgeBg: "bg-emerald-50 text-emerald-600 border-emerald-200/70",
  },
  {
    type: "email",
    label: "Email",
    icon: Mail,
    color: "#D97706",
    badgeBg: "bg-amber-50 text-amber-600 border-amber-200/70",
  },
  {
    type: "phone",
    label: "Phone",
    icon: Phone,
    color: "#059669",
    badgeBg: "bg-teal-50 text-teal-600 border-teal-200/70",
  },
  {
    type: "date",
    label: "Date",
    icon: Calendar,
    color: "#DC2626",
    badgeBg: "bg-rose-50 text-rose-600 border-rose-200/70",
  },
  {
    type: "url",
    label: "URL",
    icon: Link,
    color: "#7C3AED",
    badgeBg: "bg-indigo-50 text-indigo-600 border-indigo-200/70",
  },
  {
    type: "select",
    label: "Dropdown",
    icon: List,
    color: "#2563EB",
    badgeBg: "bg-sky-50 text-sky-600 border-sky-200/70",
  },
  {
    type: "radio",
    label: "Radio",
    icon: RadioIcon,
    color: "#D97706",
    badgeBg: "bg-orange-50 text-orange-600 border-orange-200/70",
  },
  {
    type: "checkbox",
    label: "Checkbox",
    icon: CheckSquare,
    color: "#059669",
    badgeBg: "bg-emerald-50 text-emerald-600 border-emerald-200/70",
  },
];
const typeInfo = (t) => FIELD_TYPES.find((f) => f.type === t) || FIELD_TYPES[0];

const fmtDate = (iso) =>
  iso
    ? new Date(iso).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "—";

/* ─── Shared UI atoms ──────────────────────────────────────────────────────── */
const Label = ({ children, required }) => (
  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
    {children}
    {required && <span className="text-rose-500 ml-0.5">*</span>}
  </label>
);

const FocusField = ({
  value,
  onChange,
  placeholder,
  type = "text",
  rows,
  disabled,
}) => {
  const baseClass =
    "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 placeholder:text-slate-400 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 disabled:bg-slate-50 transition-all";
  if (rows) {
    return (
      <textarea
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        rows={rows}
        disabled={disabled}
        className={`${baseClass} resize-y`}
      />
    );
  }
  return (
    <input
      type={type}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      disabled={disabled}
      className={`${baseClass} h-9`}
    />
  );
};

const Toggle = ({ checked, onChange, label, sub }) => (
  <div
    onClick={() => onChange(!checked)}
    className={`flex items-center justify-between gap-3 rounded-xl border p-3 cursor-pointer transition-all ${
      checked
        ? "border-indigo-200 bg-indigo-50/60"
        : "border-slate-200 bg-slate-50/70 hover:bg-white"
    }`}
  >
    <div>
      <div className="text-xs font-semibold text-slate-800">{label}</div>
      {sub && <div className="text-[11px] text-slate-500 mt-0.5">{sub}</div>}
    </div>
    <div
      className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
        checked ? "bg-indigo-600" : "bg-slate-300"
      }`}
    >
      <div
        className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-xs transition-all ${
          checked ? "left-[18px]" : "left-0.5"
        }`}
      />
    </div>
  </div>
);

/* ─── Field card in builder ────────────────────────────────────────────────── */
const FieldCard = ({
  field,
  index,
  total,
  onChange,
  onRemove,
  onMoveUp,
  onMoveDown,
}) => {
  const [expanded, setExpanded] = useState(true);
  const info = typeInfo(field.fieldType);
  const Icon = info.icon;

  return (
    <div className="rounded-xl border border-slate-200/90 bg-white shadow-2xs overflow-hidden transition-shadow hover:shadow-sm">
      {/* Card header */}
      <div
        onClick={() => setExpanded((e) => !e)}
        className={`flex items-center justify-between gap-2.5 px-4 py-3 bg-slate-50/80 cursor-pointer select-none ${
          expanded ? "border-b border-slate-200/80" : ""
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <GripVertical size={15} className="text-slate-400 shrink-0 cursor-grab" />

          <div
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${info.badgeBg}`}
          >
            <Icon size={13} />
          </div>

          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-slate-900 truncate">
              {field.label || (
                <span className="text-slate-400 font-medium italic">
                  Untitled field
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
              <span className="text-[10.5px] font-medium text-slate-500">
                {info.label}
              </span>
              {field.optionType === "MASTER" && (
                <span className="rounded-full bg-purple-50 border border-purple-200 px-2 py-0.2 text-[10px] font-semibold text-purple-700">
                  Master: {field.masterSource}
                </span>
              )}
              {field.isRequired && (
                <span className="rounded-full bg-rose-50 border border-rose-200 px-2 py-0.2 text-[10px] font-semibold text-rose-700">
                  Required
                </span>
              )}
            </div>
          </div>
        </div>

        <div
          onClick={(e) => e.stopPropagation()}
          className="flex items-center gap-1.5 shrink-0"
        >
          <label
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
              field.isTableColumn
                ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            <input
              type="checkbox"
              checked={!!field.isTableColumn}
              onChange={(e) =>
                onChange(index, "isTableColumn", e.target.checked)
              }
              className="accent-indigo-600 rounded"
            />
            <TableIcon size={11} />
            <span className="hidden sm:inline">Table Col</span>
          </label>

          <button
            type="button"
            onClick={() => onMoveUp(index)}
            disabled={index === 0}
            title="Move up"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
          >
            <ArrowUp size={12} />
          </button>

          <button
            type="button"
            onClick={() => onMoveDown(index)}
            disabled={index === total - 1}
            title="Move down"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
          >
            <ArrowDown size={12} />
          </button>

          <button
            type="button"
            onClick={() => onRemove(index)}
            title="Remove field"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-rose-200 bg-rose-50/70 text-rose-600 hover:bg-rose-100 cursor-pointer"
          >
            <Trash2 size={12} />
          </button>

          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>
        </div>
      </div>

      {/* Card body */}
      {expanded && (
        <div className="p-4 space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <Label required>Label</Label>
              <FocusField
                value={field.label}
                onChange={(e) => onChange(index, "label", e.target.value)}
                placeholder="e.g. Full Name"
              />
            </div>
            <div>
              <Label>Placeholder</Label>
              <FocusField
                value={field.placeholder || ""}
                onChange={(e) => onChange(index, "placeholder", e.target.value)}
                placeholder="Hint text for the user"
              />
            </div>
          </div>

          {/* Options logic for Select field */}
          {field.fieldType === "select" && (
            <div className="space-y-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <Label>Option Source Type</Label>
                  <Select
                    value={field.optionType || "STATIC"}
                    onChange={(val) => {
                      onChange(index, "optionType", val);
                      if (val === "MASTER" && !field.masterSource) {
                        onChange(index, "masterSource", "VENDOR");
                      }
                    }}
                    style={{ width: "100%", height: 36 }}
                  >
                    <Option value="STATIC">Static Manual Options</Option>
                    <Option value="MASTER">Fetch From Master API</Option>
                  </Select>
                </div>

                {field.optionType === "MASTER" && (
                  <div>
                    <Label>Select Master Source</Label>
                    <Select
                      value={field.masterSource || "VENDOR"}
                      onChange={(val) => onChange(index, "masterSource", val)}
                      style={{ width: "100%", height: 36 }}
                    >
                      <Option value="VENDOR">Vendor Master</Option>
                    </Select>
                  </div>
                )}
              </div>

              {/* Render manual options list if STATIC */}
              {(field.optionType === "STATIC" || !field.optionType) && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <Label>Manual Options</Label>
                    <button
                      type="button"
                      onClick={() => {
                        const opts = [...(field.options || []), ""];
                        onChange(index, "options", opts);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                    >
                      <Plus size={12} /> Add Option
                    </button>
                  </div>
                  <div className="space-y-2">
                    {(field.options || []).map((opt, oi) => (
                      <div key={oi} className="flex items-center gap-2">
                        <span className="h-4 w-4 rounded border-2 border-slate-300 shrink-0" />
                        <FocusField
                          value={opt}
                          onChange={(e) => {
                            const opts = [...(field.options || [])];
                            opts[oi] = e.target.value;
                            onChange(index, "options", opts);
                          }}
                          placeholder={`Option ${oi + 1}`}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const opts = (field.options || []).filter(
                              (_, i) => i !== oi,
                            );
                            onChange(index, "options", opts);
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Options logic for Radio field */}
          {field.fieldType === "radio" && (
            <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3.5">
              <div className="flex items-center justify-between mb-2">
                <Label>Radio Options</Label>
                <button
                  type="button"
                  onClick={() => {
                    const opts = [...(field.options || []), ""];
                    onChange(index, "options", opts);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                >
                  <Plus size={12} /> Add Option
                </button>
              </div>
              <div className="space-y-2">
                {(field.options || []).map((opt, oi) => (
                  <div key={oi} className="flex items-center gap-2">
                    <span className="h-4 w-4 rounded-full border-2 border-slate-300 shrink-0" />
                    <FocusField
                      value={opt}
                      onChange={(e) => {
                        const opts = [...(field.options || [])];
                        opts[oi] = e.target.value;
                        onChange(index, "options", opts);
                      }}
                      placeholder={`Option ${oi + 1}`}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const opts = (field.options || []).filter(
                          (_, i) => i !== oi,
                        );
                        onChange(index, "options", opts);
                      }}
                      className="p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Required toggle */}
          <Toggle
            checked={!!field.isRequired}
            onChange={(v) => onChange(index, "isRequired", v)}
            label="Required field"
            sub="Form cannot be submitted without filling this field"
          />
        </div>
      )}
    </div>
  );
};

/* ─── Public form preview renderer ────────────────────────────────────────── */
const PublicFormField = ({ field, value, onChange }) => {
  const [masterOptions, setMasterOptions] = useState([]);
  const [loadingMaster, setLoadingMaster] = useState(false);

  const info = typeInfo(field.fieldType);
  const Icon = info.icon;
  const inputClass =
    "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-800 placeholder:text-slate-400 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-all";

  useEffect(() => {
    if (
      field.fieldType === "select" &&
      field.optionType === "MASTER" &&
      field.masterSource
    ) {
      setLoadingMaster(true);
      api
        .get(`/open-forms/master-options/${field.masterSource}`)
        .then((res) => {
          setMasterOptions(res.data?.data || []);
        })
        .catch((err) => console.error("Failed to fetch master options", err))
        .finally(() => setLoadingMaster(false));
    }
  }, [field.fieldType, field.optionType, field.masterSource]);

  const inner = () => {
    switch (field.fieldType) {
      case "textarea":
        return (
          <textarea
            value={value || ""}
            onChange={(e) => onChange(e.target.value)}
            placeholder={field.placeholder}
            rows={4}
            className={`${inputClass} resize-y`}
          />
        );
      case "select":
        return (
          <select
            value={value || ""}
            onChange={(e) => onChange(e.target.value)}
            disabled={loadingMaster}
            className={`${inputClass} cursor-pointer`}
          >
            <option value="">
              {loadingMaster
                ? `Loading ${field.masterSource}s...`
                : "— Select an option —"}
            </option>

            {field.optionType === "MASTER"
              ? masterOptions.map((opt, i) => (
                  <option key={opt.value || i} value={opt.value}>
                    {opt.label}
                  </option>
                ))
              : (field.options || []).map((o, i) => (
                  <option key={i} value={o}>
                    {o}
                  </option>
                ))}
          </select>
        );
      case "radio":
        return (
          <div className="space-y-2">
            {(field.options || []).map((o, i) => (
              <label
                key={i}
                className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 cursor-pointer transition-all ${
                  value === o
                    ? "border-indigo-300 bg-indigo-50/70 text-indigo-900 font-semibold"
                    : "border-slate-200 bg-slate-50/50 text-slate-700 hover:bg-white"
                }`}
              >
                <input
                  type="radio"
                  name={field.fieldId}
                  value={o}
                  checked={value === o}
                  onChange={() => onChange(o)}
                  className="accent-indigo-600"
                />
                <span className="text-xs">{o}</span>
              </label>
            ))}
          </div>
        );
      case "checkbox":
        return (
          <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 cursor-pointer hover:bg-white transition-colors">
            <input
              type="checkbox"
              checked={!!value}
              onChange={(e) => onChange(e.target.checked)}
              className="accent-indigo-600 h-4 w-4 rounded"
            />
            <span className="text-xs font-medium text-slate-700">
              {field.placeholder || "Check this option"}
            </span>
          </label>
        );
      default:
        return (
          <input
            type={field.fieldType === "phone" ? "text" : field.fieldType}
            value={value || ""}
            onChange={(e) => onChange(e.target.value)}
            placeholder={field.placeholder}
            className={inputClass}
          />
        );
    }
  };

  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <div
          className={`flex h-6 w-6 items-center justify-center rounded-md border ${info.badgeBg}`}
        >
          <Icon size={12} />
        </div>
        <label className="text-xs font-bold text-slate-800">
          {field.label}
          {field.isRequired && <span className="text-rose-500 ml-0.5">*</span>}
        </label>
      </div>
      {inner()}
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════════════════════
   MAIN COMPONENT
═══════════════════════════════════════════════════════════════════════════ */
export default function OpenFormBuilder() {
  const dispatch = useDispatch();
  const [tab, setTab] = useState("builder");
  const [templates, setTemplates] = useState([]);
  const [forms, setForms] = useState([]);
  const [loadingTpl, setLoadingTpl] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [editingFormId, setEditingFormId] = useState(null);
  const currentUser = useSelector((state) => state.users.currentUser);
  const { permissions, isSuper } = useSelector((state) => state.permissions);

  const { canCreate, canRead, canUpdate, canDelete } = getSubmodulePermissions(
    permissions,
    "form_builder",
    isSuper,
  );

  const [config, setConfig] = useState({
    formName: "",
    description: "",
    linkedTemplate: "",
    allowMultipleSubmissions: true,
    isActive: true,
  });
  const setConf = (k, v) => setConfig((p) => ({ ...p, [k]: v }));

  const [fields, setFields] = useState([
    {
      id: "field_init_fullName",
      fieldId: "fullName",
      label: "Full Name",
      fieldType: "text",
      placeholder: "Enter your full name",
      isRequired: true,
      isTableColumn: true,
      optionType: "STATIC",
      masterSource: null,
      options: [],
      order: 1,
    },
  ]);

  const [selectedForm, setSelectedForm] = useState(null);
  const [submissionData, setSubmissionData] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(null);

  const showToast = useCallback((msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    Promise.all([fetchTempl(), fetchForms()]);
  }, [currentUser]);

  const fetchTempl = async () => {
    try {
      setLoadingTpl(true);
      const res = await dispatch(
        fetchTemplates({
          page: 1,
          limit: 100000,
          role: currentUser?.role?.name,
        }),
      ).unwrap();
      setTemplates(res.data || []);
    } catch {
      showToast("Failed to load templates", "error");
    } finally {
      setLoadingTpl(false);
    }
  };

  const fetchForms = async () => {
    try {
      const res = await api.post("/open-forms/get-forms", {
        role: currentUser?.role?.name,
      });
      setForms(res.data?.data || []);
    } catch {
      /* silent */
    }
  };

  const publishedForms = useMemo(
    () => forms.filter((f) => f.status === "published"),
    [forms],
  );
  const draftForms = useMemo(
    () => forms.filter((f) => f.status === "draft"),
    [forms],
  );

  const addField = (type) =>
    setFields((prev) => [
      ...prev,
      {
        id: `field_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
        fieldId: "",
        label: "",
        fieldType: type,
        placeholder: "",
        isRequired: false,
        isTableColumn: false,
        optionType: "STATIC",
        masterSource: type === "select" ? "VENDOR" : null,
        options: type === "select" || type === "radio" ? [""] : [],
        order: prev.length + 1,
      },
    ]);

  const generateFieldId = (label = "") => {
    return label
      .trim()
      .replace(/[^\w\s]/g, "")
      .split(/\s+/)
      .map((word, index) =>
        index === 0
          ? word.toLowerCase()
          : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(),
      )
      .join("");
  };

  const updateField = (idx, key, val) => {
    setFields((prev) => {
      const updated = [...prev];
      updated[idx] = {
        ...updated[idx],
        [key]: val,
      };
      if (key === "label") {
        updated[idx].fieldId = generateFieldId(val);
      }
      return updated;
    });
  };

  const removeField = (idx) =>
    setFields((prev) => prev.filter((_, i) => i !== idx));

  const moveField = (idx, dir) => {
    setFields((prev) => {
      const c = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= c.length) return c;
      [c[idx], c[target]] = [c[target], c[idx]];
      return c;
    });
  };

  const handleSave = async (status = "published") => {
    if (!config.formName.trim()) {
      showToast("Form name is required", "error");
      return;
    }

    if (status === "published" && !config.linkedTemplate) {
      showToast("Please link an FMS template to publish the form", "error");
      return;
    }

    if (fields.length === 0) {
      showToast("Add at least one field", "error");
      return;
    }

    try {
      setSaving(true);
      const payload = {
        ...config,
        status,
        fields: fields.map((f, i) => ({ ...f, order: i + 1 })),
      };

      if (editingFormId) {
        await api.put(`/open-forms/${editingFormId}`, payload);
        showToast(
          status === "draft"
            ? "Form saved as draft"
            : "Form updated & published successfully",
        );
      } else {
        await api.post("/open-forms", payload);
        showToast(
          status === "draft"
            ? "Form saved as draft"
            : "Open form published successfully",
        );
      }

      setEditingFormId(null);
      setConfig({
        formName: "",
        description: "",
        linkedTemplate: "",
        allowMultipleSubmissions: true,
        isActive: true,
      });
      setFields([
        {
          id: `field_fullName_${Date.now()}`,
          fieldId: "fullName",
          label: "Full Name",
          fieldType: "text",
          placeholder: "Enter your full name",
          isRequired: true,
          isTableColumn: true,
          optionType: "STATIC",
          masterSource: null,
          options: [],
          order: 1,
        },
      ]);
      await fetchForms();
      setTab(status === "draft" ? "drafts" : "forms");
    } catch (e) {
      showToast(e?.response?.data?.message || "Failed to save form", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async () => {
    if (!selectedForm) return;
    const missing = selectedForm.fields.filter(
      (f) => f.isRequired && !submissionData[f.fieldId],
    );
    if (missing.length) {
      showToast(
        `Please fill: ${missing.map((f) => f.label).join(", ")}`,
        "error",
      );
      return;
    }
    try {
      setSubmitting(true);
      const res = await api.post(
        `/open-forms/${selectedForm.slug}/submit`,
        submissionData,
      );
      setSubmitSuccess(res.data?.instance?.instanceId || "triggered");
      setSubmissionData({});
    } catch (e) {
      showToast(e?.response?.data?.message || "Submission failed", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const selectedTemplate = useMemo(
    () => templates.find((t) => t._id === config.linkedTemplate),
    [templates, config.linkedTemplate],
  );

  const TABS = [
    {
      id: "builder",
      label: "Form Builder",
      icon: Settings2,
      visible: canCreate || canUpdate,
    },
    {
      id: "preview",
      label: "Preview Form",
      icon: Eye,
      visible: canCreate || canUpdate,
    },
    {
      id: "forms",
      label: "Published Forms",
      icon: FileText,
      badge: publishedForms.length,
      visible: canRead,
    },
    {
      id: "drafts",
      label: "Draft Forms",
      icon: FileEdit,
      badge: draftForms.length,
      visible: canRead || canUpdate,
    },
  ];

  const [copiedId, setCopiedId] = useState(null);

  const handleCopy = async (url, id) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => {
        setCopiedId(null);
      }, 2000);
    } catch (err) {
      console.error("Copy failed", err);
    }
  };

  const handleEditForm = (form) => {
    setConfig({
      formName: form.formName,
      description: form.description || "",
      linkedTemplate:
        form.linkedTemplate?.id ||
        form.linkedTemplate?._id ||
        form.linkedTemplate ||
        "",
      isActive: form.isActive,
      allowMultipleSubmissions: form.allowMultipleSubmissions,
    });

    setFields(
      (form.fields || []).map((f, i) => ({
        ...f,
        id: f.id || f._id || `field_edit_${i}_${Date.now()}`,
      })),
    );
    setEditingFormId(form._id);
    setTab("builder");
  };

  const handleDeleteForm = (id) => {
    Modal.confirm({
      title: "Delete Form",
      content:
        "Are you sure you want to delete this form? This action cannot be undone.",
      okText: "Delete",
      okType: "danger",
      cancelText: "Cancel",

      async onOk() {
        try {
          await api.delete(`/open-forms/${id}`);
          setConfig({
            formName: "",
            description: "",
            linkedTemplate: "",
            allowMultipleSubmissions: true,
            isActive: true,
          });
          setFields([
            {
              id: `field_fullName_${Date.now()}`,
              fieldId: "fullName",
              label: "Full Name",
              fieldType: "text",
              placeholder: "Enter your full name",
              isRequired: true,
              isTableColumn: true,
              optionType: "STATIC",
              masterSource: null,
              options: [],
              order: 1,
            },
          ]);
          setSelectedForm(null);
          setEditingFormId(null);
          setForms((prev) => prev.filter((form) => form._id !== id));
          await fetchForms();

          showToast("Form deleted successfully");
        } catch (error) {
          showToast(
            error.response?.data?.message || "Failed to delete form",
            "error",
          );
        }
      },
    });
  };

  const linkedTemplateIds = useMemo(() => {
    return forms
      .map((f) => {
        if (editingFormId && f._id === editingFormId) return null;
        return (
          f.linkedTemplate?._id || f.linkedTemplate?.id || f.linkedTemplate
        );
      })
      .filter(Boolean);
  }, [forms, editingFormId]);

  const resetFormBuilder = useCallback(() => {
    setEditingFormId(null);
    setConfig({
      formName: "",
      description: "",
      linkedTemplate: "",
      allowMultipleSubmissions: true,
      isActive: true,
    });
    setFields([
      {
        id: `field_fullName_${Date.now()}`,
        fieldId: "fullName",
        label: "Full Name",
        fieldType: "text",
        placeholder: "Enter your full name",
        isRequired: true,
        isTableColumn: true,
        optionType: "STATIC",
        masterSource: null,
        options: [],
        order: 1,
      },
    ]);
  }, []);

  // Reusable Form Card renderer
  const renderFormCard = (form) => {
    const tpl = templates.find(
      (t) => t._id === (form.linkedTemplate?._id || form.linkedTemplate),
    );
    const isDraft = form.status === "draft";

    return (
      <div
        key={form._id}
        className="group rounded-2xl border border-slate-200/90 bg-white shadow-2xs hover:shadow-md hover:border-indigo-200 transition-all overflow-hidden flex flex-col"
      >
        <div
          className={`h-1.5 ${
            isDraft
              ? "bg-amber-400"
              : "bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600"
          }`}
        />

        <div className="p-5 flex-1 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            {/* Title & Status */}
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0 flex-1">
                <h3 className="ofb-display text-sm font-bold text-slate-900 truncate">
                  {form.formName}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                  {form.description || "No description provided"}
                </p>
              </div>

              {isDraft ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 shrink-0">
                  Draft
                </span>
              ) : (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold border shrink-0 ${
                    form.isActive
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-slate-100 text-slate-600 border-slate-200"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      form.isActive ? "bg-emerald-500" : "bg-slate-400"
                    }`}
                  />
                  {form.isActive ? "Active" : "Inactive"}
                </span>
              )}
            </div>

            {/* Metadata Badges */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-md bg-slate-100 border border-slate-200/70 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                {form.fields?.length || 0} fields
              </span>

              {tpl ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 border border-indigo-200/70 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                  <Zap size={10} />
                  {tpl.templateName}
                </span>
              ) : (
                <span className="rounded-md bg-slate-50 border border-slate-200/70 px-2 py-0.5 text-[11px] font-medium text-slate-400">
                  No Template Linked
                </span>
              )}

              <span className="rounded-md bg-slate-50 border border-slate-200/70 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                {fmtDate(form.createdAt)}
              </span>
            </div>

            {/* Public URL Bar */}
            {!isDraft && (
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-2 flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <span className="block text-[9.5px] font-bold uppercase tracking-wider text-slate-400">
                    Public Form URL
                  </span>
                  <span className="block font-mono text-[11px] text-indigo-600 truncate mt-0.5">
                    {form.formUrl || "-"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(form.formUrl, form._id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:text-indigo-600 hover:border-indigo-200 transition-colors cursor-pointer shrink-0"
                >
                  {copiedId === form._id ? (
                    <>
                      <Check size={12} className="text-emerald-600" />
                      <span className="text-emerald-600">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy size={12} />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
            {(canCreate || canUpdate) && (
              <button
                type="button"
                onClick={() => handleEditForm(form)}
                className="flex-1 inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-slate-900 hover:bg-indigo-600 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <Edit size={12} />
                <span>Edit</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setSelectedForm(form);
                setSubmissionData({});
                setSubmitSuccess(null);
                setTab("preview");
              }}
              className="flex-1 inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Eye size={12} />
              <span>Preview</span>
            </button>

            {!isDraft && (
              <button
                type="button"
                title="Open Public Form"
                onClick={() => {
                  navigator.clipboard.writeText(form.formUrl);
                  window.open(form.formUrl, "_blank");
                  showToast("Form URL copied");
                }}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-indigo-50 hover:text-indigo-600 hover:border-indigo-200 text-slate-600 transition-colors cursor-pointer"
              >
                <ExternalLink size={13} />
              </button>
            )}

            {canDelete && (
              <button
                type="button"
                title="Delete Form"
                onClick={() => handleDeleteForm(form._id)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-rose-600 transition-colors cursor-pointer"
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
      className="min-h-screen bg-slate-50/80 p-4 sm:p-6 antialiased"
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap');
        .ofb-display { font-family: 'Plus Jakarta Sans', 'Inter', sans-serif; }
        @keyframes fadeUp{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
        @keyframes slideDown{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:translateY(0)}}
        .field-card-enter{animation:fadeUp 0.22s ease}
      `}</style>

      <div className="mx-auto space-y-5">
        {/* Toast */}
        {toast && (
          <div
            style={{ animation: "slideDown 0.22s ease" }}
            className={`fixed top-5 right-5 z-[9999] flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-bold shadow-xl ${
              toast.type === "error"
                ? "bg-rose-50 border-rose-200 text-rose-700"
                : "bg-emerald-50 border-emerald-200 text-emerald-700"
            }`}
          >
            {toast.type === "error" ? (
              <AlertCircle size={15} />
            ) : (
              <CheckCircle2 size={15} />
            )}
            <span>{toast.msg}</span>
          </div>
        )}

        {/* ── 1. EXECUTIVE DARK HEADER & NAVIGATION TABS ──────────────── */}
        <div className="rounded-2xl border border-slate-200/80 bg-white shadow-2xs overflow-hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-6 py-5 text-white">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-sm ring-1 ring-white/20 shrink-0">
                <Zap size={20} />
              </div>
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="ofb-display text-lg sm:text-xl font-bold tracking-tight text-white">
                    Open Form Builder
                  </h1>
                  {editingFormId && (
                    <span className="rounded-full bg-amber-500/25 border border-amber-400/40 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
                      Editing Form
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-300 mt-0.5">
                  Build dynamic public forms that auto-launch FMS workflows on submission
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
              {canCreate && (
                <button
                  type="button"
                  onClick={() => {
                    resetFormBuilder();
                    setTab("builder");
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 px-3.5 text-xs font-semibold text-white shadow-sm transition-colors cursor-pointer"
                >
                  <Plus size={14} />
                  <span>Create New Form</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => Promise.all([fetchTempl(), fetchForms()])}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 px-3.5 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                <RefreshCw size={13} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {/* Tabs Bar */}
          <div className="px-5 py-3 bg-slate-50/80 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-200/70 p-1">
              {TABS.filter(({ visible }) => visible).map(
                ({ id, label, icon: Icon, badge }) => {
                  const active = tab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setTab(id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        active
                          ? "bg-white text-slate-900 shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <Icon
                        size={13}
                        className={active ? "text-indigo-600" : ""}
                      />
                      <span>{label}</span>
                      {badge > 0 && (
                        <span
                          className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                            active
                              ? "bg-indigo-100 text-indigo-700"
                              : "bg-slate-300/70 text-slate-700"
                          }`}
                        >
                          {badge}
                        </span>
                      )}
                    </button>
                  );
                },
              )}
            </div>

            {tab === "builder" && (
              <span className="text-[11.5px] font-medium text-slate-500">
                {fields.length} field{fields.length !== 1 ? "s" : ""} configured
              </span>
            )}
          </div>
        </div>

        {/* ── TAB 1: BUILDER ──────────────────────────────────────────── */}
        {tab === "builder" && (
          <div
            style={{ animation: "fadeUp 0.25s ease" }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
          >
            {/* Left Config & Palette Panel (4 Cols) */}
            <div className="lg:col-span-4 space-y-5 lg:sticky lg:top-5">
              {/* Form Settings Card */}
              <div className="rounded-2xl border border-slate-200/80 bg-white shadow-2xs overflow-hidden">
                <div className="flex items-center gap-2.5 px-5 py-3.5 border-b border-slate-100 bg-slate-50/60">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-600">
                    <Settings2 size={15} />
                  </div>
                  <div>
                    <h2 className="ofb-display text-xs font-bold uppercase tracking-wider text-slate-800">
                      Form Settings
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Configure form metadata & FMS trigger
                    </p>
                  </div>
                </div>

                <div className="p-5 space-y-4">
                  <div>
                    <Label required>Form Name</Label>
                    <FocusField
                      value={config.formName}
                      onChange={(e) => setConf("formName", e.target.value)}
                      placeholder="e.g. Vendor Onboarding Request"
                    />
                  </div>

                  <div>
                    <Label>Description</Label>
                    <FocusField
                      value={config.description}
                      onChange={(e) => setConf("description", e.target.value)}
                      placeholder="Brief description for form submitters…"
                      rows={3}
                    />
                  </div>

                  <div>
                    <Label>Link FMS Template</Label>
                    <Select
                      value={config.linkedTemplate || undefined}
                      onChange={(value) => setConf("linkedTemplate", value)}
                      placeholder={
                        loadingTpl
                          ? "Loading templates…"
                          : "— Select FMS Template —"
                      }
                      loading={loadingTpl}
                      showSearch
                      optionFilterProp="children"
                      style={{ width: "100%" }}
                      size="large"
                      allowClear
                    >
                      {templates.map((t) => {
                        const isLinked = linkedTemplateIds.includes(t._id);
                        return (
                          <Option key={t._id} value={t._id} disabled={isLinked}>
                            <div className="flex items-center justify-between">
                              <span>{t.templateName}</span>
                              {isLinked && (
                                <span className="text-[11px] text-amber-600 font-semibold ml-2">
                                  (Already Linked)
                                </span>
                              )}
                            </div>
                          </Option>
                        );
                      })}
                    </Select>

                    {selectedTemplate && (
                      <div className="mt-2.5 rounded-xl border border-indigo-200/80 bg-indigo-50/70 px-3 py-2">
                        <span className="block text-[9.5px] font-bold uppercase tracking-wider text-indigo-600">
                          Linked Template
                        </span>
                        <span className="block text-xs font-bold text-slate-900 mt-0.5">
                          {selectedTemplate.templateName}
                        </span>
                      </div>
                    )}
                  </div>

                  <Toggle
                    checked={config.isActive}
                    onChange={(v) => setConf("isActive", v)}
                    label="Form Active"
                    sub="Makes this form publicly accessible"
                  />

                  {/* Action Buttons */}
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => handleSave("draft")}
                      disabled={saving}
                      className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      {saving ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <>
                          <Save size={14} />
                          <span>Save Draft</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSave("published")}
                      disabled={saving}
                      className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-slate-900 hover:bg-indigo-600 text-xs font-bold text-white shadow-2xs disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      {saving ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <>
                          <Zap size={14} />
                          <span>Publish</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Field Palette Card */}
              <div className="rounded-2xl border border-slate-200/80 bg-white shadow-2xs overflow-hidden">
                <div className="flex items-center gap-2.5 px-5 py-3.5 border-b border-slate-100 bg-slate-50/60">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-600">
                    <Plus size={15} />
                  </div>
                  <div>
                    <h2 className="ofb-display text-xs font-bold uppercase tracking-wider text-slate-800">
                      Add Fields
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Click any field type to append to form
                    </p>
                  </div>
                </div>

                <div className="p-4 grid grid-cols-2 gap-2">
                  {FIELD_TYPES.map(({ type, label, icon: Icon, badgeBg }) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => addField(type)}
                      className="flex items-center gap-2 rounded-xl border border-slate-200/90 bg-slate-50/60 hover:bg-white hover:border-indigo-300 hover:shadow-2xs px-3 py-2 text-left text-xs font-semibold text-slate-700 transition-all cursor-pointer"
                    >
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${badgeBg}`}
                      >
                        <Icon size={12} />
                      </span>
                      <span className="truncate">{label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Fields Builder (8 Cols) */}
            <div className="lg:col-span-8">
              <div className="rounded-2xl border border-slate-200/80 bg-white shadow-2xs overflow-hidden">
                <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 bg-slate-50/60">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 border border-blue-100 text-blue-600">
                      <FileText size={15} />
                    </div>
                    <div>
                      <h2 className="ofb-display text-xs font-bold uppercase tracking-wider text-slate-800">
                        Form Fields
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        Customize labels, validation rules, options, and table visibility
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-indigo-50 border border-indigo-200/80 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
                    {fields.length} Field{fields.length !== 1 ? "s" : ""}
                  </span>
                </div>

                <div className="p-5">
                  {fields.length === 0 ? (
                    <div className="py-16 px-6 text-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/40">
                      <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                        <Plus size={22} />
                      </div>
                      <h3 className="text-sm font-bold text-slate-700">
                        No fields configured yet
                      </h3>
                      <p className="text-xs text-slate-400 mt-1">
                        Select any field type from the left palette to start building
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {fields.map((field, idx) => (
                        <div key={field.id || idx} className="field-card-enter">
                          <FieldCard
                            field={field}
                            index={idx}
                            total={fields.length}
                            onChange={updateField}
                            onRemove={removeField}
                            onMoveUp={(i) => moveField(i, -1)}
                            onMoveDown={(i) => moveField(i, 1)}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── TAB 2: PREVIEW ──────────────────────────────────────────── */}
        {tab === "preview" && (
          <div
            style={{ animation: "fadeUp 0.25s ease" }}
            className="max-w-2xl mx-auto"
          >
            {submitSuccess ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm space-y-4">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600">
                  <CheckCircle2 size={30} />
                </div>
                <div>
                  <h2 className="ofb-display text-xl font-bold text-slate-900">
                    Form Submitted!
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    FMS workflow instance triggered successfully ({submitSuccess})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSubmitSuccess(null)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-indigo-600 px-5 text-xs font-semibold text-white transition-colors cursor-pointer"
                >
                  Submit another response
                </button>
              </div>
            ) : !selectedForm ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-14 text-center shadow-2xs space-y-2">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                  <Eye size={24} />
                </div>
                <h3 className="text-sm font-bold text-slate-800">
                  No form selected for preview
                </h3>
                <p className="text-xs text-slate-500">
                  Open Published Forms or Draft Forms and click Preview on any card
                </p>
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white shadow-md overflow-hidden">
                <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-7 py-6 text-white">
                  <span className="inline-block rounded-full bg-white/10 border border-white/15 px-2.5 py-0.5 text-[10.5px] font-semibold text-indigo-200 mb-2">
                    Live Form Preview
                  </span>
                  <h2 className="ofb-display text-xl font-bold text-white">
                    {selectedForm.formName}
                  </h2>
                  {selectedForm.description && (
                    <p className="text-xs text-slate-300 mt-1">
                      {selectedForm.description}
                    </p>
                  )}
                </div>

                <div className="p-7 space-y-5">
                  {selectedForm.fields.map((field) => (
                    <PublicFormField
                      key={field.fieldId}
                      field={field}
                      value={submissionData[field.fieldId]}
                      onChange={(v) =>
                        setSubmissionData((p) => ({ ...p, [field.fieldId]: v }))
                      }
                    />
                  ))}

                  <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={submitting}
                    className="w-full inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-indigo-600 text-xs font-bold text-white shadow-sm disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 size={15} className="animate-spin" />
                        <span>Triggering FMS…</span>
                      </>
                    ) : (
                      <>
                        <Zap size={15} />
                        <span>Submit & Trigger FMS Workflow</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── TAB 3: PUBLISHED FORMS ──────────────────────────────────── */}
        {tab === "forms" && (
          <div style={{ animation: "fadeUp 0.25s ease" }}>
            {publishedForms.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-16 text-center shadow-2xs space-y-3">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                  <FileText size={24} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800">
                    No published forms yet
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Create and publish a form to start collecting responses
                  </p>
                </div>
                {canCreate && (
                  <button
                    type="button"
                    onClick={() => setTab("builder")}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-indigo-600 px-4 text-xs font-semibold text-white transition-colors cursor-pointer"
                  >
                    <Plus size={14} />
                    <span>Create Form</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {publishedForms.map(renderFormCard)}
              </div>
            )}
          </div>
        )}

        {/* ── TAB 4: DRAFT FORMS ──────────────────────────────────────── */}
        {tab === "drafts" && (
          <div style={{ animation: "fadeUp 0.25s ease" }}>
            {draftForms.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-16 text-center shadow-2xs space-y-3">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                  <FileEdit size={24} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800">
                    No draft forms saved
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Save any work-in-progress form as a draft to finish later
                  </p>
                </div>
                {canCreate && (
                  <button
                    type="button"
                    onClick={() => setTab("builder")}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-indigo-600 px-4 text-xs font-semibold text-white transition-colors cursor-pointer"
                  >
                    <Plus size={14} />
                    <span>Create Draft</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {draftForms.map(renderFormCard)}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}