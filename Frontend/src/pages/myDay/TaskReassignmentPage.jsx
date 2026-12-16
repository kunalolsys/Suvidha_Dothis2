import React, { useState, useEffect, useMemo } from "react";
import {
  Card,
  Select,
  Table,
  Button,
  Tag,
  Space,
  Typography,
  message,
  Progress,
  Badge,
  Tooltip,
  theme,
  Row,
  Col,
  Statistic,
  List,
  Checkbox,
  Segmented,
  Alert,
} from "antd";
import {
  UserOutlined,
  SwapOutlined,
  CalendarOutlined,
  CheckCircleOutlined,
  InboxOutlined,
  DeploymentUnitOutlined,
  AlertOutlined,
  ThunderboltOutlined,
  ClockCircleOutlined,
  BankOutlined,
} from "@ant-design/icons";
import api from "../../lib/api";
import { formatLabel } from "../../lib/utilFunctions";
import { useSelector } from "react-redux";
import { getSubmodulePermissions } from "../../utils/permissionUtils";

const { Title, Text, Paragraph } = Typography;

export default function TaskReassignmentPage() {
  const { token } = theme.useToken();
  const [tasks, setTasks] = useState([]);
  const [users, setUsers] = useState([]);
  const [departments, setDepartments] = useState([]);

  const [fromUserId, setFromUserId] = useState(null);
  const [toDepartmentId, setToDepartmentId] = useState(null);
  const [toUserId, setToUserId] = useState(null);

  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  const [selectedRowData, setSelectedRowData] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [taskFrequency, setTaskFrequency] = useState("one-time");
  const { permissions, isSuper } = useSelector((state) => state.permissions);

  // Destructure clean capability flags
  const { canCreate, canRead, canUpdate, canDelete } = getSubmodulePermissions(
    permissions,
    "task_reassigning",
    isSuper,
  );

  // 1. Fetch Departments
  const fetchDepartments = async () => {
    try {
      const response = await api.get("/setup/departments/allDepartmentsForFMS");
      setDepartments(response.data?.data || []);
    } catch (error) {
      console.error("Failed to fetch departments:", error);
    }
  };

  // 2. Fetch Users
  const fetchUsers = async () => {
    try {
      const res = await api.get("/users/filter-allUsers");
      const data = res.data.data || [];
      setUsers(data);
    } catch (err) {
      console.error("Failed to fetch users:", err);
    }
  };

  useEffect(() => {
    fetchUsers();
    fetchDepartments();
  }, []);

  // 3. Fetch Assigned Tasks
  const fetchTask = async () => {
    try {
      const res = await api.post("/tasks/filter", {
        userId: fromUserId,
        filters: {
          taskType: taskFrequency === "recurring" ? "recurring" : "All",
        },
        limit: 100000,
        page: 1,
      });
      const task = res.data.data;
      setTasks(task);
    } catch (error) {
      console.error(error);
    }
  };

  useEffect(() => {
    if (!fromUserId) return;
    fetchTask();
  }, [fromUserId, taskFrequency]);

  // Derive execution contexts
  const filteredTasks = tasks.filter(
    (task) => task.assignedTo?._id === fromUserId,
  );
  const finalTasks = useMemo(
    () => filteredTasks.filter((item) => item.status !== "Completed"),
    [filteredTasks],
  );
  const totalTasksCount = finalTasks.length;
  const delayedTasksCount = finalTasks.filter(
    (t) => t.status === "Delayed",
  ).length;

  // Target Department change resets Target User
  const handleToDepartmentChange = (deptId) => {
    setToDepartmentId(deptId);
    setToUserId(null);
  };

  // Filter users belonging to selected target department
  const availableTargetUsers = useMemo(() => {
    if (!toDepartmentId) return [];

    const targetDeptStr = String(toDepartmentId);

    return users.filter((u) => {
      if (u?.role?.name?.toLowerCase() === "owner") return false;

      const currentUserId = String(u?._id || u?.id || "");
      if (currentUserId && currentUserId === String(fromUserId)) return false;

      if (!u?.department) return false;

      if (Array.isArray(u.department)) {
        return u.department.some(
          (d) => String(d?._id || d?.id || d) === targetDeptStr,
        );
      }

      const userDeptId = String(
        u.department?._id || u.department?.id || u.department,
      );
      return userDeptId === targetDeptStr;
    });
  }, [users, toDepartmentId, fromUserId]);

  const handleFromUserChange = (value) => {
    setFromUserId(value);
    setSelectedRowKeys([]);
    if (value === toUserId) setToUserId(null);
  };

  const handleReassignmentSave = async () => {
    if (!toDepartmentId) {
      message.error("Please select a target department first.");
      return;
    }
    if (!toUserId) {
      message.error("Please select a target destination user.");
      return;
    }
    if (selectedRowKeys.length === 0) {
      message.error("Please select at least one task to reassign.");
      return;
    }

    const targetUserObj = users.find((u) => (u._id || u.id) === toUserId);

    const payload = {
      assignedTo: toUserId,
      departmentOfAssignToUser: toDepartmentId,
    };

    setIsSubmitting(true);

    try {
      const updatePromises = selectedRowData.map((task) =>
        task.taskType === "FmsInstanceTask"
          ? api.patch(
              `/fms/instances/${task.fmsInstanceId}/tasks/${task.taskId}`,
              payload,
            )
          : api.put(`/tasks/${task._id}`, payload),
      );

      await Promise.all(updatePromises);

      message.success(
        `Tasks were successfully reassigned to ${targetUserObj?.name}.`,
      );
      fetchTask();
      setSelectedRowKeys([]);
    } catch (error) {
      console.error("Reassignment batch execution error:", error);
      message.error(
        error.response?.data?.message ||
          "Database rejected batch assignment stream.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns = [
    {
      title: "Task Tracking ID",
      dataIndex: "TaskId",
      key: "TaskId",
      width: "170px",
      render: (text) => (
        <span className="font-mono text-xs font-semibold text-blue-600">
          {text}
        </span>
      ),
    },
    {
      title: "Task Details / Context",
      dataIndex: "title",
      key: "title",
      render: (_, record) => (
        <Space direction="vertical" size={2}>
          <Space size={8}>
            <span className="font-semibold text-xs text-slate-900">
              {record.title}
            </span>
            {record.isReopen && (
              <Tooltip title={`Reason: ${record.reopenedReason}`}>
                <Tag
                  color="volcano"
                  style={{
                    border: "none",
                    borderRadius: "4px",
                    fontWeight: 500,
                    fontSize: "10px",
                  }}
                >
                  Reopened
                </Tag>
              </Tooltip>
            )}
          </Space>
          <Paragraph
            type="secondary"
            style={{ margin: 0, fontSize: "11px", maxWidth: "500px" }}
            ellipsis={{ rows: 1 }}
          >
            {record.description}
          </Paragraph>
        </Space>
      ),
    },
    {
      title: "Type",
      dataIndex: "taskType",
      key: "taskType",
      width: "140px",
      render: (_, record) => (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200/80">
          {record.taskType === "FmsInstanceTask"
            ? "FMS"
            : formatLabel(record.taskType)}
        </span>
      ),
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      width: "150px",
      render: (status) => {
        const statusConfig = {
          Pending: { color: "warning", textColor: "#d97706" },
          "In Progress": { color: "processing", textColor: "#1677ff" },
          Completed: { color: "success", textColor: "#16a34a" },
          Delayed: { color: "error", textColor: "#dc2626" },
          Overdue: { color: "error", textColor: "#b91c1c" },
          Upcoming: { color: "default", textColor: "#52b1ff" },
          Delegated: { color: "processing", textColor: "#7c3aed" },
          Cancelled: { color: "default", textColor: "#6b7280" },
          Rejected: { color: "error", textColor: "#ef4444" },
          Approved: { color: "success", textColor: "#22c55e" },
          Review: { color: "warning", textColor: "#f59e0b" },
          Hold: { color: "warning", textColor: "#ca8a04" },
        };

        const currentStatus = statusConfig[status] || {
          color: "default",
          textColor: "#6b7280",
        };

        return (
          <Badge
            status={currentStatus.color}
            text={
              <Text
                style={{
                  fontSize: "12px",
                  fontWeight: 600,
                  color: currentStatus.textColor,
                }}
              >
                {status || "-"}
              </Text>
            }
          />
        );
      },
    },
    {
      title: "Target Due Date",
      key: "dueDate",
      width: "155px",
      render: (_, record) => {
        if (!record.dueDate) return <Text type="secondary">—</Text>;
        const rawDate = new Date(record.dueDate);
        const formatted = rawDate.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        });
        return (
          <Space size={6} className="text-slate-600">
            <CalendarOutlined style={{ fontSize: "12px" }} />
            <span className="text-xs font-medium">{formatted}</span>
          </Space>
        );
      },
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-blue-50 p-4 py-4">
      {/* Scoped Enterprise Table Header Styling */}
      <style>{`
        .enterprise-reassign-table .ant-table-thead > tr > th {
          background-color: #0f172a !important;
          color: #f1f5f9 !important;
          font-size: 11px !important;
          font-weight: 600 !important;
          text-transform: uppercase !important;
          letter-spacing: 0.05em !important;
          border-bottom: 1px solid #1e293b !important;
          padding: 10px 12px !important;
        }
        .enterprise-reassign-table .ant-table-thead > tr > th .ant-checkbox-inner {
          border-color: #64748b;
        }
        .enterprise-reassign-table .ant-table-tbody > tr > td {
          padding: 9px 12px !important;
          font-size: 12px !important;
          border-bottom: 1px solid #f1f5f9 !important;
        }
        .enterprise-reassign-table .ant-table-tbody > tr:nth-child(even) > td {
          background-color: #f8fafc;
        }
        .enterprise-reassign-table .ant-table-tbody > tr:hover > td {
          background-color: #f1f5f9 !important;
        }
      `}</style>

      <div className="shadow-xl border-0 overflow-hidden rounded-xl bg-white">
        {/* 1. Header Banner */}
        <div className="px-4 pt-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-700 px-5 py-4 text-white shadow-sm">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-white/15 border border-white/20 rounded-xl backdrop-blur-xs shrink-0">
                <SwapOutlined className="text-lg text-white" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                  Task Allocation & Transfer Management
                </h1>
                <p className="mt-0.5 text-xs sm:text-sm text-blue-100/90">
                  Bulk task reassignment, workload balancing, and operational
                  continuity management
                </p>
              </div>
            </div>

            <div className="shrink-0">
              <Segmented
                size="middle"
                value={taskFrequency}
                onChange={(value) => {
                  setTaskFrequency(value);
                  setSelectedRowKeys([]);
                }}
                options={[
                  {
                    label: "One-Time Tasks",
                    value: "one-time",
                    icon: <ThunderboltOutlined />,
                  },
                  {
                    label: "Repeated Tasks",
                    value: "recurring",
                    icon: <ClockCircleOutlined />,
                  },
                ]}
              />
            </div>
          </div>
        </div>

        <div className="p-4 space-y-4">
          {/* Summary Metric Cards (Shown once source user is selected) */}
          {fromUserId && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-xl border border-blue-200 bg-gradient-to-br from-blue-50 to-blue-100/80 p-3 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-blue-600">
                    Workload Balance
                  </p>
                  <p className="text-2xl font-bold text-blue-700">
                    {totalTasksCount}{" "}
                    <span className="text-xs font-medium text-blue-600/80">
                      tasks loaded
                    </span>
                  </p>
                </div>
                <div className="p-2 bg-blue-200/60 rounded-lg text-blue-700">
                  <DeploymentUnitOutlined style={{ fontSize: "18px" }} />
                </div>
              </div>

              <div
                className={`rounded-xl border p-3 flex items-center justify-between transition-colors ${
                  delayedTasksCount > 0
                    ? "border-red-200 bg-gradient-to-br from-red-50 to-red-100/80"
                    : "border-slate-200/80 bg-gradient-to-br from-slate-50 to-slate-100/60"
                }`}
              >
                <div>
                  <p
                    className={`text-xs font-medium ${
                      delayedTasksCount > 0 ? "text-red-600" : "text-slate-600"
                    }`}
                  >
                    Risk Assessment
                  </p>
                  <p
                    className={`text-2xl font-bold ${
                      delayedTasksCount > 0 ? "text-red-700" : "text-slate-800"
                    }`}
                  >
                    {delayedTasksCount}{" "}
                    <span
                      className={`text-xs font-medium ${
                        delayedTasksCount > 0
                          ? "text-red-600/80"
                          : "text-slate-500"
                      }`}
                    >
                      delayed
                    </span>
                  </p>
                </div>
                <div
                  className={`p-2 rounded-lg ${
                    delayedTasksCount > 0
                      ? "bg-red-200/60 text-red-700"
                      : "bg-slate-200/60 text-slate-600"
                  }`}
                >
                  <AlertOutlined style={{ fontSize: "18px" }} />
                </div>
              </div>
            </div>
          )}

          {/* 2. TOP FILTER CONTROLS BAR (3 STEPS: Source User -> Target Dept -> Target User) */}
          <div className="rounded-xl border border-slate-200/90 bg-white shadow-2xs p-3.5 bg-gradient-to-b from-slate-50/70 to-white">
            <Row gutter={[14, 14]} align="middle">
              {/* STEP 1: Source User */}
              <Col xs={24} md={8}>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-blue-600 text-[10px] font-bold text-white">
                      1
                    </span>
                    <span className="text-xs font-semibold text-slate-700">
                      Select Source Account Assignee
                    </span>
                  </div>
                  <Select
                    showSearch
                    allowClear
                    size="middle"
                    placeholder="Search employee by name or role..."
                    style={{ width: "100%" }}
                    value={fromUserId}
                    onChange={handleFromUserChange}
                    suffixIcon={<UserOutlined />}
                    optionFilterProp="searchLabel"
                    popupMatchSelectWidth={false}
                    autoClearSearchValue
                    filterOption={(input, option) =>
                      option?.searchLabel
                        ?.toLowerCase()
                        ?.includes(input.toLowerCase())
                    }
                    options={users
                      .filter((item) => item?.role?.name !== "Owner")
                      .map((u) => ({
                        value: u?._id || u?.id,
                        label: `${u?.name}`,
                        searchLabel: `${u?.name || ""} ${u?.email || ""} ${
                          u?.role?.name || ""
                        }`,
                        customLabel: (
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              gap: "12px",
                            }}
                          >
                            <div>
                              <div
                                style={{ fontWeight: 600, fontSize: "13px" }}
                              >
                                {u?.name}
                              </div>
                              <div
                                style={{
                                  fontSize: "11px",
                                  color: "#6b7280",
                                  marginTop: "2px",
                                }}
                              >
                                {u?.email}
                              </div>
                            </div>
                            <Tag color="blue">{u?.role?.name}</Tag>
                          </div>
                        ),
                      }))}
                    optionRender={(option) => option.data.customLabel}
                  />
                </div>
              </Col>

              {/* STEP 2: Target Department Dropdown */}
              <Col xs={24} md={8}>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold ${
                        fromUserId
                          ? "bg-indigo-600 text-white"
                          : "bg-slate-200 text-slate-500"
                      }`}
                    >
                      2
                    </span>
                    <span className="text-xs font-semibold text-slate-700">
                      Target Department
                    </span>
                  </div>
                  <Select
                    showSearch
                    allowClear
                    size="middle"
                    placeholder={
                      fromUserId
                        ? "Select target department..."
                        : "Awaiting step 1..."
                    }
                    style={{ width: "100%" }}
                    value={toDepartmentId}
                    onChange={handleToDepartmentChange}
                    disabled={!fromUserId}
                    suffixIcon={<BankOutlined />}
                    optionFilterProp="label"
                    options={departments.map((d) => ({
                      value: d._id,
                      label: d.name,
                    }))}
                  />
                </div>
              </Col>

              {/* STEP 3: Target Destination User */}
              <Col xs={24} md={8}>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold ${
                        toDepartmentId
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-200 text-slate-500"
                      }`}
                    >
                      3
                    </span>
                    <span className="text-xs font-semibold text-slate-700">
                      Specify Destination Target Account
                    </span>
                  </div>
                  <Select
                    showSearch
                    allowClear
                    size="middle"
                    placeholder={
                      toDepartmentId
                        ? "Select recipient user in department..."
                        : "Awaiting step 2 (Department)..."
                    }
                    style={{ width: "100%" }}
                    value={toUserId}
                    onChange={(v) => setToUserId(v)}
                    disabled={!toDepartmentId}
                    suffixIcon={<UserOutlined />}
                    optionFilterProp="searchLabel"
                    popupMatchSelectWidth={false}
                    autoClearSearchValue
                    filterOption={(input, option) =>
                      option?.searchLabel
                        ?.toLowerCase()
                        ?.includes(input.toLowerCase())
                    }
                    options={availableTargetUsers.map((u) => ({
                      value: u?._id || u?.id,
                      label: `${u?.name}`,
                      searchLabel: `${u?.name || ""} ${u?.email || ""} ${
                        u?.role?.name || ""
                      }`,
                      customLabel: (
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: "12px",
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 600, fontSize: "13px" }}>
                              {u?.name}
                            </div>
                            <div
                              style={{
                                fontSize: "11px",
                                color: "#6b7280",
                                marginTop: "2px",
                              }}
                            >
                              {u?.email}
                            </div>
                          </div>
                          <Tag color="blue">{u?.role?.name}</Tag>
                        </div>
                      ),
                    }))}
                    optionRender={(option) => option.data.customLabel}
                  />
                </div>
              </Col>
            </Row>
          </div>

          {/* 3. CONTEXTUAL ACTION NOTIFICATION STRIP */}
          {canUpdate && selectedRowKeys.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/90 px-4 py-3 shadow-2xs">
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                  <AlertOutlined />
                </div>
                <div>
                  <span className="text-xs font-bold text-emerald-950 block">
                    Staged Transaction Verified
                  </span>
                  <span className="text-xs text-emerald-800">
                    You have staged <b>{selectedRowKeys.length}</b> work item
                    targets to transfer over to your selected destination
                    pipeline.
                  </span>
                </div>
              </div>

              <Button
                type="primary"
                size="middle"
                icon={<CheckCircleOutlined />}
                onClick={handleReassignmentSave}
                loading={isSubmitting}
                disabled={!toUserId}
                style={{
                  background: "#16a34a",
                  borderColor: "#16a34a",
                  borderRadius: "8px",
                  fontWeight: 600,
                }}
              >
                Authorize Reassignment Update
              </Button>
            </div>
          )}

          {/* 4. BOTTOM WORKLOAD LEDGER TABLE AREA */}
          <div className="enterprise-reassign-table rounded-xl border border-slate-200/90 bg-white overflow-hidden shadow-2xs">
            {fromUserId ? (
              <Table
                rowSelection={{
                  selectedRowKeys,
                  onChange: (k, record) => {
                    setSelectedRowData(record);
                    setSelectedRowKeys(k);
                  },
                }}
                columns={columns}
                dataSource={finalTasks}
                rowKey={(record) => record._id}
                pagination={{
                  pageSize: 8,
                  showSizeChanger: false,
                  hideOnSinglePage: true,
                }}
                expandable={{
                  expandedRowRender: (record) => {
                    const createdDate = record?.createdAt
                      ? new Date(record.createdAt).toLocaleString("en-IN")
                      : "-";

                    const startDate = record?.startDate
                      ? new Date(record.startDate).toLocaleString("en-IN")
                      : "-";

                    const dueDate = record?.dueDate
                      ? new Date(record.dueDate).toLocaleString("en-IN")
                      : "-";

                    const completedDate = record?.completedAt
                      ? new Date(record.completedAt).toLocaleString("en-IN")
                      : "-";

                    const completedChecklist =
                      record?.checklist?.filter((i) => i.isCompleted)?.length ||
                      0;

                    const totalChecklist = record?.checklist?.length || 0;

                    return (
                      <Card
                        bordered={false}
                        style={{
                          borderRadius: 16,
                          overflow: "hidden",
                          border: `1px solid ${token.colorBorderSecondary}`,
                          boxShadow: "0 4px 18px rgba(0,0,0,0.05)",
                        }}
                        bodyStyle={{
                          padding: 0,
                        }}
                      >
                        {/* HEADER */}
                        <div
                          style={{
                            padding: "20px",
                            background:
                              "linear-gradient(135deg, #f8fafc 0%, #ffffff 100%)",
                            borderBottom: `1px solid ${token.colorBorderSecondary}`,
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              gap: 20,
                              flexWrap: "wrap",
                            }}
                          >
                            <div style={{ flex: 1 }}>
                              <Space wrap align="center">
                                <Text
                                  strong
                                  style={{
                                    fontSize: 18,
                                    lineHeight: 1.3,
                                  }}
                                >
                                  {record?.title}
                                </Text>

                                <Tag color="blue">{record?.taskType}</Tag>

                                <Tag
                                  color={
                                    record?.status === "Completed"
                                      ? "success"
                                      : record?.status === "Pending"
                                        ? "warning"
                                        : record?.status === "Overdue"
                                          ? "error"
                                          : "processing"
                                  }
                                >
                                  {record?.status}
                                </Tag>

                                {record?.isReopen && (
                                  <Tag color="volcano">Reopened</Tag>
                                )}
                              </Space>

                              <Paragraph
                                style={{
                                  marginTop: 10,
                                  marginBottom: 0,
                                  color: token.colorTextSecondary,
                                  fontSize: 13,
                                  lineHeight: "22px",
                                  maxWidth: "95%",
                                }}
                              >
                                {record?.description ||
                                  "No description available"}
                              </Paragraph>
                            </div>

                            <div>
                              <div
                                style={{
                                  background: "#fff",
                                  padding: "12px 16px",
                                  borderRadius: 12,
                                  border: `1px solid ${token.colorBorderSecondary}`,
                                  minWidth: 200,
                                }}
                              >
                                <Text
                                  type="secondary"
                                  style={{
                                    fontSize: 10,
                                    display: "block",
                                    marginBottom: 4,
                                  }}
                                >
                                  TASK TRACKING ID
                                </Text>

                                <Text
                                  strong
                                  copyable
                                  style={{
                                    fontFamily: "monospace",
                                    fontSize: 14,
                                  }}
                                >
                                  {record?.TaskId}
                                </Text>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* BODY */}
                        <div style={{ padding: 20 }}>
                          <Row gutter={[16, 16]}>
                            <Col xs={24} lg={16}>
                              <Space
                                direction="vertical"
                                size={16}
                                style={{ width: "100%" }}
                              >
                                <Card
                                  size="small"
                                  title="Task Information"
                                  style={{ borderRadius: 12 }}
                                >
                                  <Row gutter={[16, 16]}>
                                    <Col xs={24} md={12}>
                                      <Statistic
                                        title="Assigned To"
                                        value={record?.assignedTo?.name || "-"}
                                        valueStyle={{ fontSize: 14 }}
                                      />
                                      <Text
                                        type="secondary"
                                        style={{ fontSize: 12 }}
                                      >
                                        {record?.assignedTo?.email}
                                      </Text>
                                    </Col>

                                    <Col xs={24} md={12}>
                                      <Statistic
                                        title="Assigned By"
                                        value={record?.assignedBy?.name || "-"}
                                        valueStyle={{ fontSize: 14 }}
                                      />
                                      <Text
                                        type="secondary"
                                        style={{ fontSize: 12 }}
                                      >
                                        {record?.assignedBy?.email}
                                      </Text>
                                    </Col>

                                    <Col xs={12} md={8}>
                                      <Statistic
                                        title="Department"
                                        value={
                                          record?.departmentOfAssignToUser
                                            ?.name || "-"
                                        }
                                        valueStyle={{ fontSize: 14 }}
                                      />
                                    </Col>

                                    <Col xs={12} md={8}>
                                      <Statistic
                                        title="Duration"
                                        value={record?.taskEndDays || 0}
                                        suffix="Days"
                                        valueStyle={{ fontSize: 14 }}
                                      />
                                    </Col>

                                    <Col xs={12} md={8}>
                                      <Statistic
                                        title="Checklist"
                                        value={`${completedChecklist}/${totalChecklist}`}
                                        valueStyle={{ fontSize: 14 }}
                                      />
                                    </Col>
                                  </Row>
                                </Card>

                                <Card
                                  size="small"
                                  title="Task Checklist"
                                  extra={
                                    <Tag color="processing">
                                      {completedChecklist}/{totalChecklist}{" "}
                                      Completed
                                    </Tag>
                                  }
                                  style={{ borderRadius: 12 }}
                                >
                                  <Progress
                                    percent={
                                      totalChecklist > 0
                                        ? Math.round(
                                            (completedChecklist /
                                              totalChecklist) *
                                              100,
                                          )
                                        : 0
                                    }
                                    strokeWidth={8}
                                  />

                                  <List
                                    style={{ marginTop: 14 }}
                                    dataSource={record?.checklist || []}
                                    locale={{
                                      emptyText: "No checklist items",
                                    }}
                                    renderItem={(item, index) => (
                                      <List.Item
                                        style={{
                                          padding: "8px 0",
                                          borderBottom:
                                            index !== totalChecklist - 1
                                              ? `1px solid ${token.colorBorderSecondary}`
                                              : "none",
                                        }}
                                      >
                                        <Checkbox
                                          checked={item?.isCompleted}
                                          disabled
                                        >
                                          <span
                                            style={{
                                              fontSize: 13,
                                              textDecoration: item?.isCompleted
                                                ? "line-through"
                                                : "none",
                                              color: item?.isCompleted
                                                ? token.colorTextDisabled
                                                : token.colorText,
                                            }}
                                          >
                                            {item?.text}
                                          </span>
                                        </Checkbox>
                                      </List.Item>
                                    )}
                                  />
                                </Card>

                                {record?.isReopen && record?.reopenedReason && (
                                  <Alert
                                    type="warning"
                                    showIcon
                                    message="Task Reopened"
                                    description={record?.reopenedReason}
                                    style={{ borderRadius: 12 }}
                                  />
                                )}
                              </Space>
                            </Col>

                            <Col xs={24} lg={8}>
                              <Card
                                size="small"
                                title="Timeline & Activity"
                                style={{ borderRadius: 12, height: "100%" }}
                              >
                                <Space
                                  direction="vertical"
                                  size={12}
                                  style={{ width: "100%" }}
                                >
                                  {[
                                    {
                                      label: "Start Date",
                                      value: startDate,
                                    },
                                    {
                                      label: "Due Date",
                                      value: dueDate,
                                      color: "#d46b08",
                                      bg: "#fff7e6",
                                    },
                                    {
                                      label: "Created At",
                                      value: createdDate,
                                    },
                                    ...(record?.completedAt
                                      ? [
                                          {
                                            label: "Completed At",
                                            value: completedDate,
                                            color: "#389e0d",
                                            bg: "#f6ffed",
                                          },
                                        ]
                                      : []),
                                  ].map((item, index) => (
                                    <div
                                      key={index}
                                      style={{
                                        padding: 12,
                                        borderRadius: 10,
                                        background: item.bg || "#fafafa",
                                        border: `1px solid ${token.colorBorderSecondary}`,
                                      }}
                                    >
                                      <Text
                                        type="secondary"
                                        style={{
                                          fontSize: 11,
                                          display: "block",
                                          marginBottom: 4,
                                        }}
                                      >
                                        {item.label}
                                      </Text>

                                      <Text
                                        strong
                                        style={{
                                          fontSize: 12,
                                          color: item.color || token.colorText,
                                          lineHeight: "20px",
                                        }}
                                      >
                                        {item.value}
                                      </Text>
                                    </div>
                                  ))}
                                </Space>
                              </Card>
                            </Col>
                          </Row>
                        </div>
                      </Card>
                    );
                  },
                  rowExpandable: () => true,
                }}
              />
            ) : (
              <div className="py-16 px-4 text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                  <InboxOutlined style={{ fontSize: "24px" }} />
                </div>
                <p className="text-sm font-semibold text-slate-800">
                  No Active Task Data Available
                </p>
                <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
                  Use the employee selector above to retrieve assigned workloads
                  and begin task transfer management.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
