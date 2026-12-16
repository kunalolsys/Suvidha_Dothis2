import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Input,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Statistic,
  Table as AntdTable,
  Tag,
  Typography,
} from "antd";
import {
  CheckCircleOutlined,
  HistoryOutlined,
  ReloadOutlined,
  SearchOutlined,
  SwapOutlined,
  SyncOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import { Users, RefreshCw, ArrowRightLeft } from "lucide-react";
import dayjs from "dayjs";
import api from "../lib/api";
import { useSelector } from "react-redux";
import { getSubmodulePermissions } from "../utils/permissionUtils";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui/table";

const { Text } = Typography;

export default function UserDepartmentManager() {
  const { message } = App.useApp();
  const { permissions, isSuper } = useSelector((state) => state.permissions);

  const { canUpdate } = getSubmodulePermissions(
    permissions,
    "user_department_sync",
    isSuper,
  );

  const [activeTab, setActiveTab] = useState("users");
  const [users, setUsers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [logsLoading, setLogsLoading] = useState(false);

  // Filters
  const [search, setSearch] = useState("");
  const [filterDept, setFilterDept] = useState(undefined);

  // Single User Confirm Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [targetDeptId, setTargetDeptId] = useState(undefined);
  const [remarks, setRemarks] = useState("");

  // FTEN Data Sync & Summary State
  const [syncingFten, setSyncingFten] = useState(false);
  const [syncResult, setSyncResult] = useState(null);
  const [syncModalOpen, setSyncModalOpen] = useState(false);

  const newDeptName = useMemo(() => {
    if (!targetDeptId) return "Unassigned";
    return (
      departments.find((d) => String(d._id) === String(targetDeptId))?.name ||
      "Unassigned"
    );
  }, [departments, targetDeptId]);

  const fetchUsersAndDepartments = useCallback(
    async (overrideSearch = search, overrideDept = filterDept) => {
      setLoading(true);
      try {
        const res = await api.get("/user-departments/users-list", {
          params: {
            search: overrideSearch?.trim() || undefined,
            departmentId: overrideDept || undefined,
            _t: Date.now(),
          },
        });
        setUsers(res.data?.data?.users || []);
        setDepartments(res.data?.data?.departments || []);
      } catch (err) {
        message.error(err.response?.data?.message || "Failed to load users.");
      } finally {
        setLoading(false);
      }
    },
    [search, filterDept, message],
  );

  const fetchLogs = useCallback(async () => {
    setLogsLoading(true);
    try {
      const res = await api.get("/user-departments/department-logs", {
        params: { _t: Date.now() },
      });
      setLogs(res.data?.data || []);
    } catch (err) {
      message.error(err.response?.data?.message || "Failed to load logs.");
    } finally {
      setLogsLoading(false);
    }
  }, [message]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchUsersAndDepartments(search, filterDept);
    }, 250);
    return () => clearTimeout(timer);
  }, [search, filterDept, fetchUsersAndDepartments]);

  useEffect(() => {
    fetchLogs();
  }, [activeTab, fetchLogs]);

  const resetChangeModal = () => {
    setModalOpen(false);
    setSelectedUser(null);
    setTargetDeptId(undefined);
    setRemarks("");
  };

  const openChangeModal = (userRecord, newDeptId) => {
    const currentDeptId = userRecord.department?._id || null;
    const normalizedNewId = newDeptId || null;
    if (normalizedNewId === currentDeptId) return;

    setSelectedUser(userRecord);
    setTargetDeptId(normalizedNewId);
    setRemarks("");
    setModalOpen(true);
  };

  const handleConfirmDepartmentUpdate = async () => {
    if (!selectedUser) return;

    const userSnapshot = selectedUser;
    const targetIdSnapshot = targetDeptId;
    const resolvedNewDeptObj = targetIdSnapshot
      ? departments.find((d) => String(d._id) === String(targetIdSnapshot)) || {
          _id: targetIdSnapshot,
          name: newDeptName,
        }
      : null;

    setSubmitting(true);

    try {
      const res = await api.put(
        `/user-departments/users/${userSnapshot._id}/department`,
        {
          newDepartmentId: targetIdSnapshot,
          remarks,
        },
      );

      if (res.data?.success) {
        const logData = res.data?.data?.log;

        // Instant UI update
        setUsers((prevUsers) => {
          if (
            filterDept &&
            String(targetIdSnapshot || "") !== String(filterDept)
          ) {
            return prevUsers.filter(
              (u) => String(u._id) !== String(userSnapshot._id),
            );
          }
          return prevUsers.map((u) =>
            String(u._id) === String(userSnapshot._id)
              ? { ...u, department: resolvedNewDeptObj }
              : u,
          );
        });

        if (logData) {
          setLogs((prevLogs) => [logData, ...prevLogs]);
        }

        message.success(res.data?.message || "Department & tasks updated!");

        await Promise.all([
          fetchUsersAndDepartments(search, filterDept),
          fetchLogs(),
        ]);
      } else {
        message.error(res.data?.message || "Failed to update department.");
      }
    } catch (err) {
      message.error(
        err.response?.data?.message || "Failed to update department.",
      );
    } finally {
      setSubmitting(false);
      resetChangeModal();
    }
  };

  const handleSyncFromFtenData = async () => {
    setSyncingFten(true);
    try {
      const res = await api.post("/user-departments/sync-ften-data");
      if (res.data?.success) {
        setSyncResult({
          message: res.data.message,
          ...(res.data.data || {}),
        });
        setSyncModalOpen(true);

        await Promise.all([
          fetchUsersAndDepartments(search, filterDept),
          fetchLogs(),
        ]);
      } else {
        message.error(res.data?.message || "FTEN Data sync failed.");
      }
    } catch (err) {
      message.error(
        err.response?.data?.message ||
          "Failed to sync departments from FTEN Data API.",
      );
    } finally {
      setSyncingFten(false);
    }
  };

  const handleManualRefresh = async () => {
    await Promise.all([
      fetchUsersAndDepartments(search, filterDept),
      fetchLogs(),
    ]);
    message.success("Data refreshed");
  };

  const syncDetailsColumns = [
    {
      title: "#",
      width: 55,
      align: "center",
      render: (_, __, idx) => idx + 1,
    },
    {
      title: "Employee Code",
      dataIndex: "employeeCode",
      key: "employeeCode",
      width: 130,
      render: (code) => <Tag color="blue">{code || "-"}</Tag>,
    },
    {
      title: "Employee Name",
      dataIndex: "name",
      key: "name",
      render: (name) => <Text strong>{name}</Text>,
    },
    {
      title: "Assigned Department",
      dataIndex: "newDepartment",
      key: "newDepartment",
      render: (dept) => <Tag color="green">{dept}</Tag>,
    },
    {
      title: "Tasks Synced",
      dataIndex: "tasksSynced",
      key: "tasksSynced",
      align: "center",
      width: 120,
      render: (cnt) => <Tag color="geekblue">{cnt}</Tag>,
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50/30 p-4">
      <div className="shadow-xl border-0 overflow-hidden rounded-xl bg-white">
        {/* ── COMPACT GRADIENT HEADER BANNER ───────────────────────────── */}
        <div className="px-4 pt-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-700 px-5 py-4 text-white shadow-sm">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-white/15 border border-white/20 rounded-xl backdrop-blur-xs shrink-0 flex items-center justify-center">
                <ArrowRightLeft className="w-5 h-5 text-white" />
              </div>

              <div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                  User Department Management &amp; Task Sync
                </h1>
                <p className="mt-0.5 text-xs sm:text-sm text-blue-100/90">
                  Updating a user&apos;s department automatically syncs all
                  assigned tasks and records an audit log.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleManualRefresh}
                disabled={loading || logsLoading}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white border border-white/25 backdrop-blur-xs px-3.5 text-xs font-semibold transition-all cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${
                    loading || logsLoading ? "animate-spin" : ""
                  }`}
                />
                <span>Refresh</span>
              </button>

              {canUpdate && (
                <Popconfirm
                  title="Sync Departments from FTEN Data?"
                  description="This will match existing users by employee code/phone, update their department from FTEN location, and sync all assigned tasks."
                  onConfirm={handleSyncFromFtenData}
                  okText="Yes, Sync Now"
                  cancelText="Cancel"
                  okButtonProps={{
                    loading: syncingFten,
                    style: { background: "#4f46e5", borderColor: "#4f46e5" },
                  }}
                >
                  <button
                    type="button"
                    disabled={syncingFten}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-white text-indigo-700 hover:bg-blue-50 px-4 text-xs font-semibold shadow-2xs transition-all cursor-pointer disabled:opacity-60"
                  >
                    <SyncOutlined spin={syncingFten} />
                    <span>
                      {syncingFten ? "Syncing FTEN Data..." : "Sync FTEN Data"}
                    </span>
                  </button>
                </Popconfirm>
              )}
            </div>
          </div>
        </div>

        {/* ── MAIN BODY ────────────────────────────────────────────────── */}
        <div className="p-4 space-y-4">
          {/* FTEN Data Sync Summary Banner */}
          {syncResult && (
            <Alert
              type="success"
              showIcon
              closable
              onClose={() => setSyncResult(null)}
              style={{ borderRadius: 10 }}
              message={
                <Space wrap>
                  <Text strong>{syncResult.message}</Text>
                  <Tag color="blue">
                    Matched: {syncResult.matchedUsers ?? 0} /{" "}
                    {syncResult.totalFtenRecords ?? 0}
                  </Tag>
                  <Tag color="default">
                    Unchanged: {syncResult.skippedSameDept ?? 0}
                  </Tag>
                  {syncResult.createdDepartments?.length > 0 && (
                    <Tag color="purple">
                      New Depts: {syncResult.createdDepartments.join(", ")}
                    </Tag>
                  )}
                </Space>
              }
              action={
                <Button
                  size="small"
                  type="link"
                  onClick={() => setSyncModalOpen(true)}
                >
                  View Details ({syncResult.updatedDetails?.length || 0})
                </Button>
              }
            />
          )}

          {/* Segmented Tabs + Contextual Filter Bar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50/70 p-3 shadow-2xs">
            {/* Segmented Tab Switcher */}
            <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 w-fit">
              <button
                type="button"
                onClick={() => setActiveTab("users")}
                className={`inline-flex items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                  activeTab === "users"
                    ? "bg-white text-indigo-700 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <TeamOutlined />
                <span>Users &amp; Departments</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    activeTab === "users"
                      ? "bg-indigo-50 text-indigo-700"
                      : "bg-slate-300/60 text-slate-700"
                  }`}
                >
                  {users.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("logs")}
                className={`inline-flex items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                  activeTab === "logs"
                    ? "bg-white text-indigo-700 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <HistoryOutlined />
                <span>Department Change Logs</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    activeTab === "logs"
                      ? "bg-indigo-50 text-indigo-700"
                      : "bg-slate-300/60 text-slate-700"
                  }`}
                >
                  {logs.length}
                </span>
              </button>
            </div>

            {/* Filters for Users Tab */}
            {activeTab === "users" && (
              <div className="flex flex-wrap items-center gap-2.5">
                <Input
                  prefix={<SearchOutlined className="text-slate-400" />}
                  placeholder="Search name, code, phone..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  style={{ width: 260, borderRadius: 8 }}
                  allowClear
                />
                <Select
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  placeholder="Filter by Department"
                  value={filterDept}
                  onChange={setFilterDept}
                  style={{ width: 210 }}
                  options={departments.map((d) => ({
                    label: d.name,
                    value: d._id,
                  }))}
                />
              </div>
            )}
          </div>

          {/* ── TAB 1: USERS & DEPARTMENTS TABLE ───────────────────────── */}
          {activeTab === "users" && (
            <Table
              storageKey="user-dept-sync-users-table"
              isLoading={loading}
              loadingText="Loading users & departments..."
              emptyMessage="No users found — Try adjusting your search or department filter"
              defaultRows={15}
              fixedHeight={true}
            >
              <TableHeader>
                <TableRow>
                  <TableHead
                    pin="left"
                    columnLabel="#"
                    className="w-[64px] text-center"
                  >
                    Sr. No.
                  </TableHead>
                  <TableHead
                    pin="left"
                    columnLabel="Employee"
                    className="min-w-[220px]"
                  >
                    Employee
                  </TableHead>
                  <TableHead columnLabel="Role" className="min-w-[140px]">
                    Role
                  </TableHead>
                  <TableHead
                    columnLabel="Current Department"
                    className="min-w-[180px]"
                  >
                    Current Department
                  </TableHead>
                  <TableHead
                    pin="right"
                    columnLabel="Change Department"
                    className="min-w-[270px]"
                  >
                    Change Department (Auto-Syncs Tasks)
                  </TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {Array.isArray(users) &&
                  users.length > 0 &&
                  users.map((record, idx) => (
                    <TableRow key={record._id}>
                      <TableCell className="text-center text-xs font-medium text-slate-500">
                        {idx + 1}
                      </TableCell>

                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-xs font-bold text-white">
                            {(record.name || "?").charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="text-xs font-semibold text-slate-900">
                              {record.name}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {record.employeeCode || record.companyCode || "-"}{" "}
                              • {record.phone || "—"}
                            </div>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell>
                        <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 border border-blue-200">
                          {record.role?.name || "N/A"}
                        </span>
                      </TableCell>

                      <TableCell>
                        {record.department?.name ? (
                          <span className="inline-flex items-center rounded-full bg-purple-50 px-2.5 py-0.5 text-[11px] font-semibold text-purple-700 border border-purple-200">
                            {record.department.name}
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 border border-slate-200">
                            Unassigned
                          </span>
                        )}
                      </TableCell>

                      <TableCell>
                        <Select
                          key={`${record._id}-${record.department?._id || "none"}`}
                          showSearch
                          allowClear
                          placeholder="Select Department"
                          optionFilterProp="label"
                          style={{ width: "100%" }}
                          disabled={!canUpdate || submitting}
                          value={record.department?._id || undefined}
                          onChange={(val) => openChangeModal(record, val)}
                          options={departments.map((d) => ({
                            label: d.name,
                            value: d._id,
                          }))}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          )}

          {/* ── TAB 2: DEPARTMENT CHANGE LOGS TABLE ────────────────────── */}
          {activeTab === "logs" && (
            <Table
              storageKey="user-dept-sync-logs-table"
              isLoading={logsLoading}
              loadingText="Loading department change logs..."
              emptyMessage="No department change logs recorded yet."
              defaultRows={15}
              fixedHeight={true}
            >
              <TableHeader>
                <TableRow>
                  <TableHead
                    pin="left"
                    columnLabel="Date & Time"
                    className="min-w-[175px]"
                  >
                    Date &amp; Time
                  </TableHead>
                  <TableHead
                    pin="left"
                    columnLabel="User"
                    className="min-w-[190px]"
                  >
                    User
                  </TableHead>
                  <TableHead
                    columnLabel="Old Department"
                    className="min-w-[160px]"
                  >
                    Old Department
                  </TableHead>
                  <TableHead
                    columnLabel="New Department"
                    className="min-w-[160px]"
                  >
                    New Department
                  </TableHead>
                  <TableHead
                    columnLabel="Tasks Updated"
                    className="min-w-[145px] text-center"
                  >
                    Tasks Updated
                  </TableHead>
                  <TableHead
                    columnLabel="Changed By"
                    className="min-w-[150px]"
                  >
                    Changed By
                  </TableHead>
                  <TableHead columnLabel="Remarks" className="min-w-[200px]">
                    Remarks
                  </TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {Array.isArray(logs) &&
                  logs.length > 0 &&
                  logs.map((r) => (
                    <TableRow key={r._id}>
                      <TableCell className="whitespace-nowrap text-xs text-slate-600 font-medium">
                        {dayjs(r.createdAt).format("DD MMM YYYY, hh:mm A")}
                      </TableCell>

                      <TableCell>
                        <div className="text-xs font-semibold text-slate-900">
                          {r.userId?.name || "Deleted User"}
                        </div>
                        {r.userId?.employeeCode && (
                          <div className="font-mono text-[11px] text-slate-500">
                            {r.userId.employeeCode}
                          </div>
                        )}
                      </TableCell>

                      <TableCell className="whitespace-nowrap">
                        <span className="inline-flex items-center rounded-full bg-orange-50 px-2.5 py-0.5 text-[11px] font-semibold text-orange-700 border border-orange-200">
                          {r.oldDepartment?.name || "Unassigned"}
                        </span>
                      </TableCell>

                      <TableCell className="whitespace-nowrap">
                        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
                          {r.newDepartment?.name || "Unassigned"}
                        </span>
                      </TableCell>

                      <TableCell className="text-center whitespace-nowrap">
                        <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 border border-indigo-200">
                          {r.updatedTasksCount} Tasks Synced
                        </span>
                      </TableCell>

                      <TableCell className="text-xs font-medium text-slate-700 whitespace-nowrap">
                        {r.changedBy?.name || "System / Admin"}
                      </TableCell>

                      <TableCell className="text-xs text-slate-600 max-w-[260px]">
                        {r.remarks || "—"}
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          )}
        </div>
      </div>

      {/* Single User Confirmation Modal */}
      <Modal
        open={modalOpen}
        destroyOnHidden
        maskClosable={!submitting}
        centered
        title={
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-600">
              <SwapOutlined />
            </span>
            <span className="text-base font-bold text-slate-900">
              Confirm Department Change
            </span>
          </div>
        }
        onCancel={() => {
          if (!submitting) resetChangeModal();
        }}
        onOk={handleConfirmDepartmentUpdate}
        confirmLoading={submitting}
        okText="Update Department & Sync Tasks"
        okButtonProps={{
          style: {
            background: "#4f46e5",
            borderColor: "#4f46e5",
            borderRadius: 8,
            fontWeight: 600,
          },
        }}
        cancelButtonProps={{
          style: { borderRadius: 8 },
        }}
      >
        {selectedUser && (
          <div className="flex flex-col gap-3 pt-2">
            <p className="text-xs text-slate-600 m-0">
              Are you sure you want to change the department for{" "}
              <strong className="text-slate-900">{selectedUser.name}</strong>?
            </p>

            <div className="bg-slate-50 border border-slate-200/80 p-3 rounded-xl flex justify-between items-center gap-2">
              <Tag color="volcano" style={{ margin: 0 }}>
                {selectedUser.department?.name || "Unassigned"}
              </Tag>
              <span className="text-slate-400 font-bold">→</span>
              <Tag color="green" style={{ margin: 0 }}>
                {newDeptName}
              </Tag>
            </div>

            <div className="rounded-lg bg-amber-50/80 border border-amber-200/80 px-3 py-2 text-xs text-amber-800">
              Note: All existing Delegation &amp; Recurring tasks assigned to{" "}
              <strong>{selectedUser.name}</strong> will automatically have their
              department updated to <strong>{newDeptName}</strong>.
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Remarks (Optional)
              </label>
              <Input.TextArea
                rows={2}
                placeholder="Reason for department transfer..."
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                style={{ borderRadius: 8 }}
              />
            </div>
          </div>
        )}
      </Modal>

      {/* FTEN Data Sync Report Modal */}
      <Modal
        open={syncModalOpen}
        width={760}
        centered
        onCancel={() => setSyncModalOpen(false)}
        footer={[
          <Button
            key="close"
            type="primary"
            onClick={() => setSyncModalOpen(false)}
            style={{
              background: "#4f46e5",
              borderColor: "#4f46e5",
              borderRadius: 8,
              fontWeight: 600,
            }}
          >
            Done
          </Button>,
        ]}
        title={
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-600">
              <CheckCircleOutlined />
            </span>
            <span className="text-base font-bold text-slate-900">
              FTEN Data Department Sync Summary
            </span>
          </div>
        }
      >
        {syncResult && (
          <div className="flex flex-col gap-4 pt-2">
            <Row gutter={[12, 12]}>
              <Col xs={12} sm={6}>
                <Card
                  size="small"
                  style={{ background: "#f8fafc", borderRadius: 10 }}
                >
                  <Statistic
                    title="FTEN Records"
                    value={syncResult.totalFtenRecords ?? 0}
                    valueStyle={{ fontSize: 20, fontWeight: 700 }}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={6}>
                <Card
                  size="small"
                  style={{ background: "#eff6ff", borderRadius: 10 }}
                >
                  <Statistic
                    title="Matched Users"
                    value={syncResult.matchedUsers ?? 0}
                    valueStyle={{
                      fontSize: 20,
                      fontWeight: 700,
                      color: "#1d4ed8",
                    }}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={6}>
                <Card
                  size="small"
                  style={{ background: "#f0fdf4", borderRadius: 10 }}
                >
                  <Statistic
                    title="Users Updated"
                    value={syncResult.updatedUsersCount ?? 0}
                    valueStyle={{
                      fontSize: 20,
                      fontWeight: 700,
                      color: "#15803d",
                    }}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={6}>
                <Card
                  size="small"
                  style={{ background: "#faf5ff", borderRadius: 10 }}
                >
                  <Statistic
                    title="Tasks Synced"
                    value={syncResult.totalTasksSynced ?? 0}
                    valueStyle={{
                      fontSize: 20,
                      fontWeight: 700,
                      color: "#6d28d9",
                    }}
                  />
                </Card>
              </Col>
            </Row>

            {syncResult.createdDepartments?.length > 0 && (
              <div className="bg-purple-50/70 border border-purple-200/80 rounded-xl px-3.5 py-2.5">
                <div className="text-xs font-semibold text-purple-900 mb-1.5">
                  New Departments Created (
                  {syncResult.createdDepartments.length}):
                </div>
                <Space wrap>
                  {syncResult.createdDepartments.map((dept) => (
                    <Tag key={dept} color="purple">
                      + {dept}
                    </Tag>
                  ))}
                </Space>
              </div>
            )}

            <div>
              <div className="text-xs font-semibold text-slate-700 mb-2">
                Updated Employees ({syncResult.updatedDetails?.length || 0})
              </div>
              <AntdTable
                rowKey={(r, idx) => `${r.userId}-${idx}`}
                size="small"
                dataSource={syncResult.updatedDetails || []}
                columns={syncDetailsColumns}
                pagination={{ pageSize: 8, showSizeChanger: false }}
                scroll={{ y: 280 }}
              />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}