import React, { useState, useRef, useEffect } from "react";
import {
  Building2,
  Upload,
  Save,
  Globe,
  Phone,
  Mail,
  MapPin,
  FileText,
  Loader2,
  Image as ImageIcon,
  Hash,
} from "lucide-react";
import { toast } from "sonner";
import api from "../lib/api";
import { updateCompany } from "../redux/slices/company/companySlice";
import { useDispatch } from "react-redux";
import { Select } from "antd";

const { Option } = Select;

/* ─── Helpers ─────────────────────────────────────────────────────────────── */
const FieldLabel = ({ children, required }) => (
  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
    {children}
    {required && <span className="text-red-600 ml-1">*</span>}
  </label>
);

const TextInput = ({
  icon: Icon,
  value,
  onChange,
  placeholder,
  type = "text",
  disabled,
  maxLength,
}) => {
  return (
    <div
      className={`flex items-center rounded-lg border border-slate-200 px-3 gap-2.5 transition-all focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-500/20 ${
        disabled ? "bg-slate-50 cursor-not-allowed" : "bg-white"
      }`}
    >
      {Icon && (
        <Icon
          size={15}
          className="text-slate-400 shrink-0 transition-colors"
        />
      )}
      <input
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        disabled={disabled}
        maxLength={maxLength}
        className={`flex-1 border-none outline-none bg-transparent text-[13px] text-slate-900 placeholder:text-slate-400 py-2.5 font-inherit ${
          disabled ? "cursor-not-allowed" : "cursor-text"
        }`}
      />
      {maxLength && (
        <span className="text-[11px] text-slate-400 shrink-0">
          {value?.length || 0}/{maxLength}
        </span>
      )}
    </div>
  );
};

const TextareaInput = ({ value, onChange, placeholder, rows = 3 }) => {
  return (
    <textarea
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      rows={rows}
      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-[13px] text-slate-900 placeholder:text-slate-400 outline-none resize-y transition-all focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 box-border"
    />
  );
};

const ICON_VARIANTS = {
  blue: "bg-blue-50 border-blue-100 text-blue-600",
  emerald: "bg-emerald-50 border-emerald-100 text-emerald-600",
  amber: "bg-amber-50 border-amber-100 text-amber-600",
  indigo: "bg-indigo-50 border-indigo-100 text-indigo-600",
};

const SectionCard = ({
  title,
  subtitle,
  icon: Icon,
  variant = "blue",
  children,
}) => (
  <div className="rounded-xl border border-slate-200/90 bg-white shadow-2xs overflow-hidden">
    <div className="flex items-center gap-3 border-b border-slate-200/80 bg-slate-50/75 px-5 py-3.5">
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
          ICON_VARIANTS[variant] || ICON_VARIANTS.blue
        }`}
      >
        <Icon size={16} />
      </div>
      <div>
        <h3 className="text-sm font-semibold text-slate-900 leading-tight">
          {title}
        </h3>
        {subtitle && (
          <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
        )}
      </div>
    </div>
    <div className="p-5">{children}</div>
  </div>
);

/* ═══════════════════════════════════════════════════════════════════════════
   MAIN
═══════════════════════════════════════════════════════════════════════════ */
const CompanyProfile = () => {
  const dispatch = useDispatch();
  const fileRef = useRef();
  const faviconRef = useRef();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [logoPreview, setLogoPreview] = useState(null);
  const [logoFile, setLogoFile] = useState(null);
  const [faviconPreview, setFaviconPreview] = useState(null);
  const [faviconFile, setFaviconFile] = useState(null);

  const [form, setForm] = useState({
    companyName: "",
    tagline: "",
    website: "",
    email: "",
    phone: "",
    address: "",
    city: "",
    state: "",
    country: "",
    postalCode: "",
    gstNumber: "",
    panNumber: "",
    cinNumber: "",
    tanNumber: "",

    // company details
    industry: "",
    companySize: "",
    foundedYear: "",

    // social
    linkedinUrl: "",
  });

  const set = (field) => (e) =>
    setForm((p) => ({ ...p, [field]: e.target.value }));

  useEffect(() => {
    const fetch = async () => {
      try {
        const res = await api.get("/company");
        const d = res.data?.data || res.data;

        if (d) {
          setForm({
            companyName: d.softwareName || "",
            tagline: d.tagline || "",
            website: d.website || "",
            email: d.email || "",
            phone: d.phone || "",
            address: d.address || "",
            city: d.city || "",
            state: d.state || "",
            country: d.country || "",
            postalCode: d.postalCode || "",
            gstNumber: d.gstNumber || "",
            panNumber: d.panNumber || "",
            cinNumber: d.cinNumber || "",
            tanNumber: d.tanNumber || "",

            // company details
            industry: d.industry || "",
            companySize: d.companySize || "",
            foundedYear: d.foundedYear || "",

            // social
            linkedinUrl: d.linkedinUrl || "",
          });

          // full logo url
          if (d.logo) {
            setLogoPreview(
              d.logo.startsWith("http")
                ? d.logo
                : `${import.meta.env.VITE_API_BASE_URL}${d.logo}`,
            );
          }
          if (d.favicon) {
            setFaviconPreview(
              d.favicon.startsWith("http")
                ? d.favicon
                : `${import.meta.env.VITE_API_BASE_URL}${d.favicon}`,
            );
          }
        }
      } catch (e) {
        console.log(e);
      } finally {
        setLoading(false);
      }
    };

    fetch();
  }, []);

  const handleLogoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Logo must be under 2 MB");
      return;
    }
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  };

  const handleFaviconChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024) {
      toast.error("Favicon must be under 1 MB");
      return;
    }
    setFaviconFile(file);
    setFaviconPreview(URL.createObjectURL(file));
  };

  const handleSave = async () => {
    if (!form.companyName.trim()) {
      toast.error("Company name is required");
      return;
    }

    try {
      setSaving(true);
      const res = await dispatch(
        updateCompany({
          logoFile,
          faviconFile,
          companyName: form.companyName,
          tagline: form.tagline,
          website: form.website,
          email: form.email,
          phone: form.phone,
          address: form.address,
          city: form.city,
          state: form.state,
          country: form.country,
          postalCode: form.postalCode,
          gstNumber: form.gstNumber,
          panNumber: form.panNumber,

          cinNumber: form.cinNumber,
          tanNumber: form.tanNumber,

          // company details
          industry: form.industry,
          companySize: form.companySize,
          foundedYear: form.foundedYear,

          // social
          linkedinUrl: form.linkedinUrl,
        }),
      );
      if (updateCompany.fulfilled.match(res)) {
        toast.success("Company profile saved successfully");
      } else {
        toast.error(res.payload || "Failed to save");
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50/30 flex items-center justify-center">
        <div className="flex flex-col items-center gap-2.5">
          <Loader2 size={28} className="text-blue-600 animate-spin" />
          <span className="text-xs font-medium text-slate-500">
            Loading company profile...
          </span>
        </div>
      </div>
    );
  }

  const initials = form.companyName
    ? form.companyName
        .split(" ")
        .map((w) => w[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "CO";

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50/30 p-4">
      <div className=" mx-auto space-y-4">
        {/* ── COMPACT GRADIENT HEADER BANNER ─────────────────────────── */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-700 px-5 py-4 text-white shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-white/15 border border-white/20 rounded-xl backdrop-blur-xs shrink-0 flex items-center justify-center">
              <Building2 className="w-5 h-5 text-white" />
            </div>

            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                Company Profile
              </h1>
              <p className="mt-0.5 text-xs sm:text-sm text-blue-100/90">
                Configure your organisation&apos;s identity, tax details, and
                system-wide settings
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-white text-indigo-700 hover:bg-blue-50 px-4 text-xs font-semibold shadow-2xs transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed shrink-0 self-start sm:self-auto"
          >
            {saving ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>Saving…</span>
              </>
            ) : (
              <>
                <Save size={14} />
                <span>Save All Changes</span>
              </>
            )}
          </button>
        </div>

        {/* ── IDENTITY: LOGO, FAVICON & NAME ─────────────────────────── */}
        <SectionCard
          title="Brand Identity"
          subtitle="Upload your company logo, browser favicon, and core display name"
          icon={Building2}
          variant="indigo"
        >
          <div className="flex flex-col md:flex-row items-start gap-6">
            {/* Logo & Favicon Uploaders */}
            <div className="flex items-start gap-5 shrink-0">
              {/* Logo uploader */}
              <div className="flex flex-col items-center gap-2">
                <div
                  onClick={() => fileRef.current?.click()}
                  title="Click to upload logo"
                  className={`group relative w-24 h-24 rounded-2xl cursor-pointer flex items-center justify-center overflow-hidden border-2 border-dashed transition-all ${
                    logoPreview
                      ? "bg-white border-slate-300"
                      : "bg-gradient-to-br from-blue-600 to-indigo-600 border-blue-300"
                  }`}
                >
                  {logoPreview ? (
                    <img
                      src={logoPreview}
                      alt="Logo"
                      className="w-full h-full object-contain p-1.5"
                    />
                  ) : (
                    <div className="text-center">
                      <ImageIcon
                        size={22}
                        className="text-white mx-auto mb-1"
                      />
                      <div className="text-[10px] text-white/85 font-semibold tracking-wider">
                        UPLOAD
                      </div>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-slate-900/45 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <Upload size={18} className="text-white" />
                  </div>
                </div>

                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleLogoChange}
                />

                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="text-[11px] font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md px-2.5 py-1 cursor-pointer transition-colors"
                >
                  Change Logo
                </button>

                <div className="text-[10px] text-slate-400 text-center leading-tight">
                  PNG, JPG, SVG
                  <br />
                  Max 2 MB
                </div>
              </div>

              {/* Favicon uploader */}
              <div className="flex flex-col items-center gap-2 pt-2">
                <div
                  onClick={() => faviconRef.current?.click()}
                  title="Click to upload favicon"
                  className="w-11 h-11 rounded-xl border-2 border-dashed border-slate-300 hover:border-blue-500 flex items-center justify-center overflow-hidden cursor-pointer bg-slate-50/60 transition-colors"
                >
                  {faviconPreview ? (
                    <img
                      src={faviconPreview}
                      alt="favicon"
                      className="w-full h-full object-contain p-1"
                    />
                  ) : (
                    <ImageIcon size={15} className="text-slate-400" />
                  )}
                </div>

                <input
                  ref={faviconRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleFaviconChange}
                />

                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Favicon
                </span>

                <span className="text-[10px] text-slate-400 text-center leading-tight">
                  32×32 px
                  <br />
                  Max 1 MB
                </span>
              </div>
            </div>

            {/* Company name + tagline + live preview */}
            <div className="flex-1 w-full space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <FieldLabel required>Company Name</FieldLabel>
                  <TextInput
                    icon={Building2}
                    value={form.companyName}
                    onChange={set("companyName")}
                    placeholder="Acme Corp"
                    maxLength={80}
                  />
                </div>
                <div>
                  <FieldLabel>Tagline / Motto</FieldLabel>
                  <TextInput
                    icon={FileText}
                    value={form.tagline}
                    onChange={set("tagline")}
                    placeholder="Your inspiring company tagline"
                    maxLength={120}
                  />
                </div>
              </div>

              {/* Live Brand Preview */}
              <div className="bg-slate-50/80 border border-slate-200/90 rounded-xl px-4 py-3 flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-sm font-extrabold text-white overflow-hidden shrink-0 shadow-2xs">
                  {logoPreview ? (
                    <img
                      src={logoPreview}
                      alt=""
                      className="w-full h-full object-contain bg-white p-0.5"
                    />
                  ) : (
                    initials
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-slate-900 truncate">
                    {form.companyName || "Your Company Name"}
                  </div>
                  <div className="text-xs text-slate-500 truncate">
                    {form.tagline || "Tagline appears here"}
                  </div>
                </div>
                <span className="inline-flex items-center rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-500 border border-slate-200 shrink-0">
                  Live Preview
                </span>
              </div>
            </div>
          </div>
        </SectionCard>

        {/* ── CONTACT INFORMATION ────────────────────────────────────── */}
        <SectionCard
          title="Contact Information"
          subtitle="How clients, employees, and partners reach your company"
          icon={Phone}
          variant="blue"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <FieldLabel>Website</FieldLabel>
              <TextInput
                icon={Globe}
                value={form.website}
                onChange={set("website")}
                placeholder="https://yourcompany.com"
              />
            </div>
            <div>
              <FieldLabel>Company Email</FieldLabel>
              <TextInput
                icon={Mail}
                value={form.email}
                onChange={set("email")}
                placeholder="info@yourcompany.com"
                type="email"
              />
            </div>
            <div>
              <FieldLabel>Phone Number</FieldLabel>
              <TextInput
                icon={Phone}
                value={form.phone}
                onChange={set("phone")}
                placeholder="+91 98765 43210"
              />
            </div>
            <div>
              <FieldLabel>City</FieldLabel>
              <TextInput
                icon={MapPin}
                value={form.city}
                onChange={set("city")}
                placeholder="Mumbai"
              />
            </div>
            <div className="md:col-span-2">
              <FieldLabel>Address</FieldLabel>
              <TextareaInput
                value={form.address}
                onChange={set("address")}
                placeholder="Street address, landmark…"
                rows={2}
              />
            </div>
            <div>
              <FieldLabel>State / Region</FieldLabel>
              <TextInput
                icon={MapPin}
                value={form.state}
                onChange={set("state")}
                placeholder="Maharashtra"
              />
            </div>
            <div>
              <FieldLabel>Country</FieldLabel>
              <TextInput
                icon={Globe}
                value={form.country}
                onChange={set("country")}
                placeholder="India"
              />
            </div>
            <div>
              <FieldLabel>Postal Code</FieldLabel>
              <TextInput
                icon={Hash}
                value={form.postalCode}
                onChange={set("postalCode")}
                placeholder="400001"
              />
            </div>
          </div>
        </SectionCard>

        {/* ── TAX & REGISTRATION ─────────────────────────────────────── */}
        <SectionCard
          title="Tax & Registration"
          subtitle="Official business registration and statutory identifiers"
          icon={FileText}
          variant="emerald"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <FieldLabel>GST Number</FieldLabel>
              <TextInput
                icon={Hash}
                value={form.gstNumber}
                onChange={set("gstNumber")}
                placeholder="22AAAAA0000A1Z5"
              />
            </div>

            <div>
              <FieldLabel>PAN Number</FieldLabel>
              <TextInput
                icon={Hash}
                value={form.panNumber}
                onChange={set("panNumber")}
                placeholder="ABCDE1234F"
              />
            </div>

            <div>
              <FieldLabel>CIN Number</FieldLabel>
              <TextInput
                icon={Hash}
                value={form.cinNumber}
                onChange={set("cinNumber")}
                placeholder="L12345DL2025PLC000001"
              />
            </div>

            <div>
              <FieldLabel>TAN Number</FieldLabel>
              <TextInput
                icon={Hash}
                value={form.tanNumber}
                onChange={set("tanNumber")}
                placeholder="DELA12345B"
              />
            </div>
          </div>
        </SectionCard>

        {/* ── COMPANY DETAILS ────────────────────────────────────────── */}
        <SectionCard
          title="Company Details"
          subtitle="Business classification and organisation scale"
          icon={Building2}
          variant="amber"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <FieldLabel>Industry</FieldLabel>
              <TextInput
                value={form.industry}
                onChange={set("industry")}
                placeholder="Software / IT"
              />
            </div>

            <div>
              <FieldLabel>Company Size</FieldLabel>
              <Select
                value={form.companySize || undefined}
                onChange={(val) =>
                  setForm((p) => ({ ...p, companySize: val }))
                }
                style={{ width: "100%", height: 39 }}
                placeholder="Select company size"
              >
                <Option value="1-10 Employees">1-10 Employees</Option>
                <Option value="11-50 Employees">11-50 Employees</Option>
                <Option value="51-200 Employees">51-200 Employees</Option>
                <Option value="201-500 Employees">201-500 Employees</Option>
                <Option value="500+ Employees">500+ Employees</Option>
              </Select>
            </div>

            <div>
              <FieldLabel>Founded Year</FieldLabel>
              <TextInput
                type="number"
                value={form.foundedYear}
                onChange={set("foundedYear")}
                placeholder="2025"
              />
            </div>
          </div>
        </SectionCard>

        {/* ── BRANDING & SOCIAL ──────────────────────────────────────── */}
        <SectionCard
          title="Branding & Social"
          subtitle="Public brand links and social presence"
          icon={Globe}
          variant="blue"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <FieldLabel>LinkedIn URL</FieldLabel>
              <TextInput
                icon={Globe}
                value={form.linkedinUrl}
                onChange={set("linkedinUrl")}
                placeholder="https://linkedin.com/company/..."
              />
            </div>
          </div>
        </SectionCard>

        {/* ── STICKY SAVE BAR AT BOTTOM ──────────────────────────────── */}
        <div className="sticky bottom-4 z-10 rounded-xl border border-slate-200/90 bg-white/95 backdrop-blur-xs px-5 py-3.5 flex items-center justify-between gap-4 shadow-md">
          <p className="text-xs text-slate-500 m-0">
            Changes apply immediately across the workspace after saving.
          </p>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 text-white px-5 text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:cursor-not-allowed shrink-0"
          >
            {saving ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>Saving…</span>
              </>
            ) : (
              <>
                <Save size={14} />
                <span>Save Changes</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default CompanyProfile;