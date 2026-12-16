import React, {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
} from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import Cookies from "js-cookie";
import {
  LayoutDashboard,
  ClipboardList,
  Users,
  ChevronLeft,
  ChevronRight,
  Settings,
  User,
  LogOut,
  ChevronDown,
  Shield,
  Zap,
  Users2,
  Settings2Icon,
  CalendarArrowDown,
  ClipboardCheck,
  Eye,
  NotepadText,
  ListRestart,
  CalendarDays,
  Building2Icon,
  Briefcase,
  Send,
  GitBranch,
  Clock,
  ChartColumnDecreasing,
  CalendarClock,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useDispatch, useSelector } from "react-redux";
import { setCurrentUser } from "../redux/slices/user/userSlice";
import { logoutUser } from "../lib/authAPI";
import api from "../lib/api";
import { fetchCompany } from "../redux/slices/company/companySlice";
import { fetchMyPermissions } from "../redux/slices/permissions/permissionSlice";
import { FormatPainterOutlined, UserSwitchOutlined } from "@ant-design/icons";

const MODULES_CACHE_KEY = "app_modules_cache";

const Sidebar = ({
  children,
  navbar,
  navLayout = "left",
  mobileMenuOpen = false,
  setMobileMenuOpen,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [openDropdowns, setOpenDropdowns] = useState({});
  const [topOpenMenu, setTopOpenMenu] = useState(null);
  const topNavRef = useRef(null);

  // Hydrate modules immediately from localStorage to prevent initial blank render
  const [modules, setModules] = useState(() => {
    try {
      const cached = localStorage.getItem(MODULES_CACHE_KEY);
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });

  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const { company } = useSelector((state) => state.company);
  const { currentUser } = useSelector((state) => state.users || {});

  // 1. REDUX STORE PERMISSIONS ARRAY
  const {
    permissions = [],
    isSuper: isSuperFromStore = false,
    status: permStatus = "idle",
  } = useSelector((state) => state.permissions || {});

  // Auth User Cookies (Session Info Only)
  const roleCookie = useMemo(() => Cookies.get("role") || "", []);
  const normalizedRole = useMemo(
    () => roleCookie.trim().toLowerCase(),
    [roleCookie],
  );
  const isSuper = useMemo(
    () => isSuperFromStore || normalizedRole.includes("super"),
    [isSuperFromStore, normalizedRole],
  );

  const user = useMemo(
    () => ({
      name: Cookies.get("name") || "",
      role: { name: roleCookie },
      email: Cookies.get("email") || "",
    }),
    [roleCookie],
  );

  // Close top dropdown / mobile drawer on route change
  useEffect(() => {
    setTopOpenMenu(null);
    if (setMobileMenuOpen) setMobileMenuOpen(false);
  }, [location.pathname, setMobileMenuOpen]);

  // Close top dropdown on outside click
  useEffect(() => {
    const handleOutside = (e) => {
      if (topNavRef.current && !topNavRef.current.contains(e.target)) {
        setTopOpenMenu(null);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  // 2. RE-HYDRATION ON REFRESH (Only when idle)
  useEffect(() => {
    if (permStatus === "idle") {
      dispatch(fetchMyPermissions());
    }
  }, [permStatus, dispatch]);

  // STRICT ARRAY PERMISSION CHECKER FUNCTION (UNCHANGED)
  const hasPermission = useCallback(
    (submoduleKey, action = "read") => {
      if (isSuper) return true;

      if (submoduleKey === "module_setting") {
        return isSuper;
      }

      if (!Array.isArray(permissions) || permissions.length === 0) {
        return false;
      }

      const item = permissions.find((p) => p.submoduleKey === submoduleKey);
      if (!item || !item.actions) return false;

      if (action === "read" || action === "view") {
        return Boolean(item.actions.read);
      }
      return Boolean(item.actions[action]);
    },
    [isSuper, permissions],
  );

  // Sync Current User & Company Data
  useEffect(() => {
    const userId = Cookies.get("userId");
    if (userId && !currentUser?._id) {
      dispatch(
        setCurrentUser({
          _id: userId,
          name: Cookies.get("name") || "",
          email: Cookies.get("email") || "",
          role: { name: Cookies.get("role") || "" },
          department: Cookies.get("departmentName"),
        }),
      );
    }
    if (!company?._id) {
      dispatch(fetchCompany());
    }
  }, [dispatch, currentUser?._id, company?._id]);

  // Fetch Enabled System Modules List & Refresh Cache silently
  useEffect(() => {
    let isMounted = true;
    const fetchModules = async () => {
      try {
        const res = await api.get("/setup/modules/list");
        const data = res.data?.data ?? res.data;
        const list = Array.isArray(data) ? data : (data?.modules ?? []);
        if (isMounted) {
          setModules(list);
          try {
            localStorage.setItem(MODULES_CACHE_KEY, JSON.stringify(list));
          } catch {
            // Ignore storage quota errors
          }
        }
      } catch (e) {
        console.error("Failed to load modules list:", e);
      }
    };
    fetchModules();
    return () => {
      isMounted = false;
    };
  }, []);

  // Update Dynamic Favicon
  useEffect(() => {
    if (!company?.favicon) return;
    const link =
      document.querySelector("link[rel~='icon']") ||
      document.createElement("link");
    link.type = "image/png";
    link.rel = "icon";
    link.href = company.favicon.startsWith("http")
      ? company.favicon
      : `${import.meta.env.VITE_API_BASE_URL}${company.favicon}`;
    document.head.appendChild(link);
  }, [company?.favicon]);

  // Module Enabler Check (UNCHANGED)
  const isModuleEnabled = useCallback(
    (moduleKey) => {
      if (isSuper) return true;
      return modules.some((m) => m.moduleKey === moduleKey && m.isEnabled);
    },
    [isSuper, modules],
  );

  const isBothDisable = useMemo(
    () => !isModuleEnabled("DO_THIS2") && !isModuleEnabled("FMS_ENGINE"),
    [isModuleEnabled],
  );

  // Dropdown Toggle (UNCHANGED)
  const toggleDropdown = useCallback(
    (menu) => {
      if (isCollapsed) {
        setIsCollapsed(false);
        setOpenDropdowns({
          myDay: false,
          fmsEngine: false,
          reports: false,
          setup: false,
          delegate: false,
          taskExtension: false,
          [menu]: true,
        });
        return;
      }

      setOpenDropdowns((prev) => ({
        myDay: false,
        fmsEngine: false,
        reports: false,
        setup: false,
        delegate: false,
        taskExtension: false,
        [menu]: !prev[menu],
      }));
    },
    [isCollapsed],
  );

  // Logout Handler
  const handleLogout = async () => {
    await logoutUser();
    Object.keys(Cookies.get()).forEach((cookieName) => {
      Cookies.remove(cookieName);
    });
    localStorage.removeItem(MODULES_CACHE_KEY);
    toast.success("Logged out successfully!");
    navigate("/");
  };

  // Active Link Helpers (UNCHANGED)
  const isActiveLink = useCallback(
    (path) => location.pathname === path,
    [location.pathname],
  );

  const isDashboardDropdownActive = location.pathname === "/dashboard";
  const isMyBucketActive = location.pathname === "/bucket/my-bucket";
  const isMyDayDropdownActive = location.pathname.startsWith("/my-day");
  const isFmsEngineDropdownActive = location.pathname.startsWith("/fms-engine");
  const isReportsDropdownActive = location.pathname.startsWith("/reports");
  const isDelegationDropdownActive = location.pathname.startsWith("/delegate");
  const isSetupDropdownActive = location.pathname.startsWith("/setup");
  const isTaskExtensionActive =
    location.pathname.startsWith("/task-extension-requests") ||
    location.pathname.startsWith("/task-extension-master");

  const sidebarWidth = isCollapsed ? "w-20" : "w-64";

  // Role View Label Resolution (UNCHANGED)
  const managerViewLabel = useMemo(() => {
    if (!user?.role?.name) return "";
    const name = user.role.name.trim().toLowerCase();

    if (name.includes("super")) return "Super Admin";
    if (name.includes("admin")) return "Admin View";
    if (name.includes("delegator")) return "Delegator View";
    if (name.includes("pc")) return "PC View";
    return "";
  }, [user]);

  // Dynamic "My Day" Submenu Links (UNCHANGED)
  const myDayLinks = useMemo(() => {
    const baseLinks = [];

    if (hasPermission("delegated_recurring", "read")) {
      baseLinks.push({
        path: "/my-day/mytasks",
        label: "Delegated & Recurring",
        icon: ClipboardCheck,
      });
    }

    if (hasPermission("fms_tasks", "read")) {
      baseLinks.push({
        path: "/my-day/my-fms-tasks",
        label: "FMS Tasks",
        icon: ClipboardCheck,
      });
    }

    if (hasPermission("role_view", "read") && managerViewLabel) {
      let viewPath = "/my-day/view";
      if (managerViewLabel === "Delegator View") {
        viewPath = "/my-day/delegator-view";
      } else if (managerViewLabel === "PC View") {
        viewPath = "/my-day/pc-view";
      }

      baseLinks.push({
        path: viewPath,
        label: managerViewLabel,
        icon: Eye,
      });
    }

    return baseLinks;
  }, [managerViewLabel, hasPermission]);

  // FMS Engine Submenu Links (UNCHANGED)
  const fmsEngineLinks = useMemo(() => {
    const items = [];
    if (hasPermission("fms_templates", "read")) {
      items.push({
        path: "/fms-engine/templates",
        label: "FMS Templates",
        icon: Shield,
      });
    }
    if (hasPermission("launch_fms", "read")) {
      items.push({
        path: "/fms-engine/launch",
        label: "Launch FMS",
        icon: User,
      });
    }
    if (hasPermission("upcoming_ongoing_fms", "read")) {
      items.push({
        path: "/fms-engine/upcoming",
        label: "Upcoming & Ongoing FMSs",
        icon: ListRestart,
      });
    }
    if (hasPermission("form_builder", "read")) {
      items.push({
        path: "/form-builder",
        label: "Form Builder",
        icon: FormatPainterOutlined,
      });
    }
    if (hasPermission("responses", "read")) {
      items.push({
        path: "/form-submissions",
        label: "Responses",
        icon: ClipboardCheck,
      });
    }
    return items;
  }, [hasPermission]);

  // Delegation Buckets Submenu Links (UNCHANGED)
  const delegationBucketLinks = useMemo(() => {
    const items = [];
    if (hasPermission("task_buckets", "read")) {
      items.push({
        path: "/delegate/task-buckets",
        label: "Task Buckets",
        icon: Briefcase,
      });
    }
    if (hasPermission("pending_buckets", "read")) {
      items.push({
        path: "/delegate/pending-buckets",
        label: "Pending Buckets Request",
        icon: Clock,
      });
    }
    if (hasPermission("bucket_view", "read")) {
      items.push({
        path: "/delegate/bucket-view",
        label: "Buckets",
        icon: Send,
      });
    }
    if (hasPermission("manage_assignee", "read")) {
      items.push({
        path: "/delegate/audience-master",
        label: "Manage Assignee",
        icon: Users,
      });
    }
    if (hasPermission("bucket_aging_master", "read")) {
      items.push({
        path: "/delegate/bucket-aging-master",
        label: "Bucket Aging Master",
        icon: Users,
      });
    }
    if (isSuper) {
      items.push({
        path: "/delegate/open-form-bucket-master",
        label: "Open Form Master",
        icon: Shield,
      });
    }
    return items;
  }, [hasPermission, isSuper]);

  // Task Extensions Submenu Links
  const taskExtensionLinks = useMemo(() => {
    const items = [];
    if (hasPermission("extension_approvals", "read")) {
      items.push({
        path: "/task-extension-requests",
        label: "Extension Approvals",
        icon: ShieldCheck,
      });
    }
    if (hasPermission("extension_master", "read")) {
      items.push({
        path: "/task-extension-master",
        label: "Extension Master",
        icon: SlidersHorizontal,
      });
    }
    return items;
  }, [hasPermission]);

  // Setup Submenu Links (UNCHANGED)
  const setupLinks = useMemo(() => {
    const items = [];
    if (hasPermission("roles_permissions", "read")) {
      items.push({
        path: "/setup/roles-permissions",
        label: "Roles & Permissions",
        icon: Shield,
      });
    }
    if (hasPermission("departments_calendar", "read")) {
      items.push({
        path: "/setup/departments-calendar",
        label: "Departments",
        icon: CalendarDays,
      });
    }
    if (hasPermission("users", "read")) {
      items.push({ path: "/setup/users", label: "Users", icon: Users2 });
    }
    if (hasPermission("user_department_sync", "read")) {
      items.push({
        path: "/setup/user-department-sync",
        label: "User Department & Task Sync",
        icon: UserSwitchOutlined,
      });
    }
    if (
      hasPermission("company_setup", "read") &&
      isModuleEnabled("COMPANY_SETUP")
    ) {
      items.push({
        path: "/company-setup",
        label: "Company Setup",
        icon: Building2Icon,
      });
    }
    return items;
  }, [hasPermission, isModuleEnabled]);

  // Reports Submenu Links (UNCHANGED)
  const reportsLinks = useMemo(() => {
    const items = [];
    if (hasPermission("mis_reports", "read") && isModuleEnabled("DO_THIS2")) {
      items.push({
        path: "/reports/mis",
        label: "MIS Reports",
        icon: NotepadText,
      });
    }
    if (hasPermission("fms_reports", "read") && isModuleEnabled("FMS_ENGINE")) {
      items.push({
        path: "/reports/fms",
        label: "FMS Reports",
        icon: NotepadText,
      });
    }
    return items;
  }, [hasPermission, isModuleEnabled]);

  // Unified Navigation Structure for Both Left Sidebar & Top Horizontal Bar
  const navItems = useMemo(() => {
    const list = [];

    if (hasPermission("dashboard", "read") && !isBothDisable) {
      list.push({
        key: "dashboard",
        label: "Dashboard",
        path: "/dashboard",
        icon: LayoutDashboard,
        active: isDashboardDropdownActive,
      });
    }

    if (myDayLinks.length > 0) {
      list.push({
        key: "myDay",
        label: "My Day",
        icon: CalendarArrowDown,
        active: isMyDayDropdownActive,
        children: myDayLinks,
      });
    }

    if (
      hasPermission("delegation_task", "read") &&
      isModuleEnabled("DO_THIS2")
    ) {
      list.push({
        key: "delegationTask",
        label: "Delegation Task",
        path: "/delegation-tasks",
        icon: ClipboardList,
        active: isActiveLink("/delegation-tasks"),
        dot: true,
      });
    }

    if (
      hasPermission("extendable_tasks", "read") &&
      isModuleEnabled("DO_THIS2")
    ) {
      list.push({
        key: "extendableTasks",
        label: "Extendable Tasks",
        path: "/extendable-tasks",
        icon: CalendarClock,
        active: isActiveLink("/extendable-tasks"),
        dot: true,
      });
    }

    if (taskExtensionLinks.length > 0 && isModuleEnabled("DO_THIS2")) {
      list.push({
        key: "taskExtension",
        label: "Task Extensions",
        icon: CalendarClock,
        active: isTaskExtensionActive,
        defaultOpenOnActive: true,
        children: taskExtensionLinks,
      });
    }

    if (
      hasPermission("task_reassigning", "read") &&
      isModuleEnabled("DO_THIS2")
    ) {
      list.push({
        key: "taskReassign",
        label: "Task Reassignment",
        path: "/reassign",
        icon: UserSwitchOutlined,
        active: isActiveLink("/reassign"),
        dot: true,
      });
    }

    if (fmsEngineLinks.length > 0 && isModuleEnabled("FMS_ENGINE")) {
      list.push({
        key: "fmsEngine",
        label: "FMS Engine",
        icon: Settings2Icon,
        active: isFmsEngineDropdownActive,
        children: fmsEngineLinks,
      });
    }

    if (reportsLinks.length > 0 && !isBothDisable) {
      list.push({
        key: "reports",
        label: "Reports",
        icon: ChartColumnDecreasing,
        active: isReportsDropdownActive,
        children: reportsLinks,
      });
    }

    if (hasPermission("my_bucket", "read") && isModuleEnabled("DO_THIS2")) {
      list.push({
        key: "myBucket",
        label: "My Bucket",
        path: "/bucket/my-bucket",
        icon: LayoutDashboard,
        active: isMyBucketActive,
      });
    }

    if (delegationBucketLinks.length > 0 && isModuleEnabled("DO_THIS2")) {
      list.push({
        key: "delegate",
        label: "Delegation Buckets",
        icon: GitBranch,
        active: isDelegationDropdownActive,
        children: delegationBucketLinks,
      });
    }

    if (setupLinks.length > 0 && !isBothDisable) {
      list.push({
        key: "setup",
        label: "Setup",
        icon: Settings,
        active: isSetupDropdownActive,
        children: setupLinks,
      });
    }

    if (isSuper && hasPermission("module_setting", "read")) {
      list.push({
        key: "moduleSetting",
        label: "Module Setting",
        path: "/super/modules",
        icon: Settings,
        active: isActiveLink("/super/modules"),
        dot: true,
      });
    }

    if (isSuper) {
      list.push({
        key: "recurringMonitor",
        label: "Recurring Monitor",
        path: "/recurring-monitor",
        icon: Settings,
        active: isActiveLink("/recurring-monitor"),
        dot: true,
      });
    }

    return list;
  }, [
    hasPermission,
    isBothDisable,
    isDashboardDropdownActive,
    myDayLinks,
    isMyDayDropdownActive,
    isModuleEnabled,
    isActiveLink,
    taskExtensionLinks,
    isTaskExtensionActive,
    fmsEngineLinks,
    isFmsEngineDropdownActive,
    reportsLinks,
    isReportsDropdownActive,
    isMyBucketActive,
    delegationBucketLinks,
    isDelegationDropdownActive,
    setupLinks,
    isSetupDropdownActive,
    isSuper,
  ]);

  // Smooth Accordion Helper for Left Sidebar Submenus
  const renderSubmenu = (isOpen, items, forceExpanded = false) => (
    <div
      className={`grid transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        isOpen && (!isCollapsed || forceExpanded)
          ? "grid-rows-[1fr] opacity-100 mt-1.5"
          : "grid-rows-[0fr] opacity-0 pointer-events-none"
      }`}
    >
      <div className="overflow-hidden">
        <div className="ml-3 space-y-1 px-4 border-l-2 border-gray-200/50">
          {items.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              className={`
                flex items-center rounded-lg px-2 py-2 text-sm transition-all duration-200 ease-out group ${
                  isActiveLink(item.path)
                    ? "text-blue-600 bg-blue-50/90 border border-blue-200/60 font-medium translate-x-0.5"
                    : "text-gray-500 hover:text-gray-900 hover:bg-gray-50 hover:translate-x-0.5"
                }
              `}
            >
              <item.icon
                className={`w-3.5 h-3.5 mr-2 shrink-0 transition-colors duration-200 ${
                  isActiveLink(item.path)
                    ? "text-blue-500"
                    : "text-gray-400 group-hover:text-gray-600"
                }`}
              />
              <span className="truncate">{item.label}</span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );

  // Reusable Vertical Nav List (Used in Left Sidebar & Mobile Drawer)
  const renderVerticalNavList = (forceExpanded = false) => (
    <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto overflow-x-hidden">
      {navItems.map((item) => {
        const Icon = item.icon;
        const collapsed = forceExpanded ? false : isCollapsed;

        if (!item.children) {
          return (
            <div key={item.key}>
              <Link
                to={item.path}
                className={`
                  relative flex items-center w-full ${
                    collapsed ? "justify-center" : ""
                  } 
                  rounded-xl px-3 py-2.5 transition-all duration-200 ease-out group border
                  ${
                    item.active
                      ? "bg-gradient-to-r from-blue-500 to-blue-600 text-white shadow-md shadow-blue-500/25 border-blue-400"
                      : "bg-white text-gray-600 hover:bg-gray-50/90 border-gray-200/60 hover:border-gray-300/80 hover:shadow-sm"
                  }
                `}
              >
                <div
                  className={`relative shrink-0 transition-colors duration-200 ${
                    item.active
                      ? "text-white"
                      : "text-gray-400 group-hover:text-blue-500"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.dot && item.active && (
                    <div className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 bg-green-400 rounded-full border border-white" />
                  )}
                </div>

                {!collapsed && (
                  <span className="ml-2.5 font-medium flex-1 text-left text-sm truncate">
                    {item.label}
                  </span>
                )}
              </Link>
            </div>
          );
        }

        const isOpen = item.defaultOpenOnActive
          ? Boolean(openDropdowns[item.key] || item.active)
          : Boolean(openDropdowns[item.key]);

        return (
          <div key={item.key}>
            <button
              type="button"
              onClick={() => toggleDropdown(item.key)}
              className={`
                relative flex items-center w-full ${
                  collapsed ? "justify-center" : ""
                } 
                rounded-xl px-3 py-2.5 transition-all duration-200 ease-out group border cursor-pointer
                ${
                  item.active
                    ? "bg-gradient-to-r from-blue-500 to-blue-600 text-white shadow-md shadow-blue-500/25 border-blue-400"
                    : "bg-white text-gray-600 hover:bg-gray-50/90 border-gray-200/60 hover:border-gray-300/80 hover:shadow-sm"
                }
              `}
            >
              <div
                className={`relative shrink-0 transition-colors duration-200 ${
                  item.active
                    ? "text-white"
                    : "text-gray-400 group-hover:text-blue-500"
                }`}
              >
                <Icon className="w-4 h-4" />
              </div>

              {!collapsed && (
                <>
                  <span className="ml-2.5 font-medium flex-1 text-left text-sm truncate">
                    {item.label}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isOpen ? "rotate-180" : ""
                    } ${item.active ? "text-white/90" : "text-gray-400"}`}
                  />
                </>
              )}
            </button>
            {renderSubmenu(isOpen, item.children, forceExpanded)}
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="flex h-screen bg-gradient-to-br from-gray-50 to-gray-100 font-sans overflow-hidden">
      {/* ── DESKTOP LEFT SIDEBAR (Shown only when navLayout === "left") ── */}
      {navLayout === "left" && (
        <aside
          className={`
            hidden lg:flex relative bg-gradient-to-b from-white to-gray-50/90 
            border-r border-gray-200/70
            transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[width]
            flex-col shadow-xl shadow-blue-500/5 h-screen max-h-screen shrink-0
            ${sidebarWidth}
          `}
        >
          {/* Header */}
          <div
            className={`flex items-center ${
              isCollapsed ? "justify-center" : "justify-between"
            } p-2 border-b border-gray-200/50 sticky top-0 bg-white z-10`}
          >
            <div
              className={`flex items-center space-x-2 overflow-hidden transition-all duration-300 ease-out ${
                isCollapsed ? "w-0 opacity-0" : "w-auto opacity-100"
              }`}
            >
              <div className="relative shrink-0">
                <div
                  className={`rounded-lg overflow-hidden flex items-center justify-center ${
                    company?.logo
                      ? "w-14 h-14 bg-white"
                      : "w-8 h-8 bg-gradient-to-br from-blue-500 to-purple-600"
                  }`}
                >
                  {company?.logo ? (
                    <img
                      src={
                        company.logo.startsWith("http")
                          ? company.logo
                          : `${import.meta.env.VITE_API_BASE_URL}${company.logo}`
                      }
                      alt={company.softwareName}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <Zap className="w-4 h-4 text-white" fill="white" />
                  )}
                </div>

                {!company?.logo && (
                  <div className="absolute -inset-1 bg-gradient-to-r from-blue-600 to-purple-600 rounded-lg blur-sm opacity-30 -z-10" />
                )}
              </div>
              <div className="min-w-0">
                <span className="block truncate font-bold text-gray-800 text-lg bg-gradient-to-r from-gray-800 to-gray-600 bg-clip-text text-transparent">
                  {company?.softwareName || "Dothis2_2.0"}
                </span>

                {company?.tagline && (
                  <p className="text-xs text-gray-500 font-medium truncate">
                    {company.tagline}
                  </p>
                )}

                <div className="h-1 w-8 bg-gradient-to-r from-blue-500 to-purple-500 rounded-full mt-1" />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsCollapsed(!isCollapsed)}
              className="p-1.5 rounded-lg bg-white hover:bg-gray-50 border border-gray-200/70 cursor-pointer
                         shadow-sm hover:shadow-md transition-all duration-200 ease-out
                         hover:scale-105 active:scale-95 shrink-0"
            >
              {isCollapsed ? (
                <ChevronRight className="w-4 h-4 text-gray-600" />
              ) : (
                <ChevronLeft className="w-4 h-4 text-gray-600" />
              )}
            </button>
          </div>

          {/* Navigation Menu */}
          {renderVerticalNavList(false)}

          {/* Bottom Menu */}
          <div className="p-3 border-t border-slate-200/70 bg-white">
            <button
              type="button"
              onClick={handleLogout}
              title={isCollapsed ? "Logout" : undefined}
              className={`group flex items-center w-full rounded-xl py-2.5 text-sm font-medium transition-all duration-200 cursor-pointer border border-slate-200/80 bg-white text-slate-600 hover:bg-red-50 hover:text-red-600 hover:border-red-200 hover:shadow-2xs ${
                isCollapsed ? "justify-center px-0" : "px-3.5 gap-2.5"
              }`}
            >
              <LogOut className="w-4 h-4 shrink-0 text-slate-400 transition-colors duration-200 group-hover:text-red-500" />
              {!isCollapsed && <span className="truncate">Logout</span>}
            </button>
          </div>

          {/* Floating Accent */}
          <div className="absolute top-0 left-0 w-0.5 h-full bg-gradient-to-b from-blue-500 to-purple-500" />
        </aside>
      )}

      {/* ── MOBILE SLIDE-OVER DRAWER ───────────────────────────────────── */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen && setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[82vw] bg-white h-full flex flex-col shadow-2xl border-r border-slate-200">
            <div className="flex items-center justify-between p-4 border-b border-slate-200/80">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-purple-600 flex items-center justify-center">
                  <Zap className="w-4 h-4 text-white" fill="white" />
                </div>
                <span className="font-bold text-slate-900 text-base">
                  {company?.softwareName || "Dothis2_2.0"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen && setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {renderVerticalNavList(true)}

            <div className="p-3 border-t border-slate-200/80">
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center w-full rounded-xl px-3.5 py-2.5 gap-2.5 text-sm font-medium border border-slate-200 text-slate-600 hover:bg-red-50 hover:text-red-600 hover:border-red-200 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Logout</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* ── MAIN SHELL (Navbar + Optional Top Nav Strip + Outlet) ─────── */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        {navbar}

        {/* TOP HORIZONTAL NAVIGATION BAR (High Z-Index & 60fps GPU Smooth) */}
        {navLayout === "top" && (
          <div
            ref={topNavRef}
            style={{
              fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
            }}
            className="hidden lg:flex justify-center relative z-40 bg-gradient-to-b from-slate-50 via-white to-slate-50/90 border-b border-slate-200/80 px-6 py-2.5 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.06)] antialiased"
          >
            <style>{`
              @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700&display=swap');
              .nav-font-display { font-family: 'Plus Jakarta Sans', 'Inter', sans-serif; }
            `}</style>

            <nav className="inline-flex items-center justify-center flex-wrap gap-1 rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-[0_10px_30px_-12px_rgba(15,23,42,0.1)] max-w-full">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isMenuOpen = topOpenMenu === item.key;

                if (!item.children) {
                  return (
                    <Link
                      key={item.key}
                      to={item.path}
                      onClick={() => setTopOpenMenu(null)}
                      className={`group relative inline-flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-[12.5px] font-semibold tracking-[-0.01em] transition-all duration-200 ease-out active:scale-[0.98] ${
                        item.active
                          ? "bg-gradient-to-r from-blue-600 via-indigo-600 to-indigo-700 text-white shadow-md shadow-indigo-600/20 ring-1 ring-white/15"
                          : "text-slate-600 hover:bg-slate-100/85 hover:text-slate-900"
                      }`}
                    >
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-lg transition-colors duration-200 ${
                          item.active
                            ? "bg-white/15 text-white"
                            : "bg-slate-100/90 text-slate-500 group-hover:bg-white group-hover:text-indigo-600"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </span>
                      <span>{item.label}</span>
                      {item.dot && item.active && (
                        <span className="h-1.5 w-1.5 rounded-full bg-cyan-300" />
                      )}
                    </Link>
                  );
                }

                return (
                  <div key={item.key} className="relative">
                    <button
                      type="button"
                      onClick={() =>
                        setTopOpenMenu((prev) =>
                          prev === item.key ? null : item.key,
                        )
                      }
                      className={`group relative inline-flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-[12.5px] font-semibold tracking-[-0.01em] transition-all duration-200 ease-out active:scale-[0.98] cursor-pointer ${
                        item.active
                          ? "bg-gradient-to-r from-blue-600 via-indigo-600 to-indigo-700 text-white shadow-md shadow-indigo-600/20 ring-1 ring-white/15"
                          : isMenuOpen
                            ? "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80"
                            : "text-slate-600 hover:bg-slate-100/85 hover:text-slate-900"
                      }`}
                    >
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-lg transition-colors duration-200 ${
                          item.active
                            ? "bg-white/15 text-white"
                            : isMenuOpen
                              ? "bg-indigo-600 text-white shadow-2xs"
                              : "bg-slate-100/90 text-slate-500 group-hover:bg-white group-hover:text-indigo-600"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </span>
                      <span>{item.label}</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-200 ease-out ${
                          isMenuOpen ? "rotate-180" : ""
                        } ${
                          item.active
                            ? "text-white/90"
                            : isMenuOpen
                              ? "text-indigo-600"
                              : "text-slate-400"
                        }`}
                      />
                    </button>

                    {/* High Z-Index GPU-Smooth Dropdown Popover */}
                    <AnimatePresence>
                      {isMenuOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: 6, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 4, scale: 0.98 }}
                          transition={{
                            duration: 0.16,
                            ease: [0.22, 1, 0.36, 1],
                          }}
                          className="absolute left-1/2 -translate-x-1/2 mt-2.5 w-72 rounded-2xl border border-slate-200/90 bg-white shadow-[0_24px_60px_-12px_rgba(15,23,42,0.28)] overflow-hidden z-[999]"
                        >
                          {/* Gradient Top Bar */}
                          <div className="h-1 w-full bg-gradient-to-r from-blue-600 via-indigo-600 to-indigo-700" />

                          {/* Popover Header */}
                          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/90 px-3.5 py-2.5">
                            <div className="flex items-center gap-2">
                              <Icon className="w-3.5 h-3.5 text-indigo-600" />
                              <span className="nav-font-display text-[11px] font-bold uppercase tracking-wider text-slate-700">
                                {item.label}
                              </span>
                            </div>
                            <span className="rounded-full bg-indigo-50 border border-indigo-200/70 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                              {item.children.length}
                            </span>
                          </div>

                          {/* Submenu Links */}
                          <div className="p-1.5 space-y-0.5">
                            {item.children.map((sub) => {
                              const SubIcon = sub.icon;
                              const subActive = isActiveLink(sub.path);
                              return (
                                <Link
                                  key={sub.path}
                                  to={sub.path}
                                  onClick={() => setTopOpenMenu(null)}
                                  className={`group/item flex items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-[12.5px] tracking-[-0.005em] transition-colors duration-150 ${
                                    subActive
                                      ? "bg-gradient-to-r from-blue-50 to-indigo-50/80 text-indigo-700 font-semibold border border-blue-200/60"
                                      : "text-slate-600 font-medium hover:bg-slate-50 hover:text-slate-900 border border-transparent"
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span
                                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors duration-150 ${
                                        subActive
                                          ? "bg-indigo-600 border-indigo-600 text-white shadow-2xs"
                                          : "bg-slate-50 border-slate-200/80 text-slate-500 group-hover/item:bg-white group-hover/item:border-indigo-200 group-hover/item:text-indigo-600"
                                      }`}
                                    >
                                      <SubIcon className="w-3.5 h-3.5" />
                                    </span>
                                    <span className="truncate">
                                      {sub.label}
                                    </span>
                                  </div>

                                  {subActive && (
                                    <span className="h-1.5 w-1.5 rounded-full bg-indigo-600 shrink-0" />
                                  )}
                                </Link>
                              );
                            })}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </nav>
          </div>
        )}

        {/* Main Content Area */}
        <main className="flex-1 overflow-auto bg-gradient-to-br from-gray-50 to-gray-100/80">
          {children}
        </main>
      </div>
    </div>
  );
};

export default React.memo(Sidebar);
