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
  Table,
  Tabs,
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
import dayjs from "dayjs";
import api from "../lib/api";
import { useSelector } from "react-redux";
import { getSubmodulePermissions } from "../utils/permissionUtils";

const { Title, Text } = Typography;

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

  const userColumns = [
    {
      title: "Sr. No.",
      key: "srNo",
      width: 75,
      align: "center",
      render: (_, __, idx) => idx + 1,
    },
    {
      title: "Employee",
      key: "name",
      render: (_, record) => (
        <Space direction="vertical" size={0}>
          <Text strong>{record.name}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {record.employeeCode || record.companyCode || "-"} • {record.phone}
          </Text>
        </Space>
      ),
    },
    {
      title: "Role",
      key: "role",
      width: 150,
      render: (_, record) => (
        <Tag color="blue">{record.role?.name || "N/A"}</Tag>
      ),
    },
    {
      title: "Current Department",
      key: "currentDept",
      width: 190,
      render: (_, record) =>
        record.department?.name ? (
          <Tag color="purple" style={{ fontWeight: 500 }}>
            {record.department.name}
          </Tag>
        ) : (
          <Tag color="default">Unassigned</Tag>
        ),
    },
    {
      title: "Change Department (Auto-Syncs Tasks)",
      key: "changeDept",
      width: 280,
      render: (_, record) => (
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
      ),
    },
  ];

  const logColumns = [
    {
      title: "Date & Time",
      dataIndex: "createdAt",
      key: "createdAt",
      width: 185,
      render: (val) => dayjs(val).format("DD MMM YYYY, hh:mm A"),
    },
    {
      title: "User",
      key: "userId",
      render: (_, r) => (
        <Space direction="vertical" size={0}>
          <Text strong>{r.userId?.name || "Deleted User"}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {r.userId?.employeeCode || ""}
          </Text>
        </Space>
      ),
    },
    {
      title: "Old Department",
      key: "oldDepartment",
      render: (_, r) => (
        <Tag color="volcano">{r.oldDepartment?.name || "Unassigned"}</Tag>
      ),
    },
    {
      title: "New Department",
      key: "newDepartment",
      render: (_, r) => (
        <Tag color="green">{r.newDepartment?.name || "Unassigned"}</Tag>
      ),
    },
    {
      title: "Tasks Updated",
      dataIndex: "updatedTasksCount",
      key: "updatedTasksCount",
      align: "center",
      width: 145,
      render: (count) => (
        <Tag color="geekblue" style={{ fontWeight: 600 }}>
          {count} Tasks Synced
        </Tag>
      ),
    },
    {
      title: "Changed By",
      key: "changedBy",
      render: (_, r) => r.changedBy?.name || "System / Admin",
    },
    {
      title: "Remarks",
      dataIndex: "remarks",
      key: "remarks",
      render: (text) => text || "—",
    },
  ];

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
    <div style={{ padding: 20, background: "#f8fafc", minHeight: "100vh" }}>
      <Card style={{ borderRadius: 12, boxShadow: "0 1px 4px rgba(0,0,0,0.05)" }}>
        {/* Header Bar */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 16,
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div>
            <Title level={4} style={{ margin: 0 }}>
              User Department Management & Task Sync
            </Title>
            <Text type="secondary">
              Updating a user&apos;s department automatically updates all their
              existing tasks and records an audit log.
            </Text>
          </div>
          <Space wrap>
            <Button
              icon={<ReloadOutlined spin={loading || logsLoading} />}
              onClick={handleManualRefresh}
              loading={loading || logsLoading}
            >
              Refresh
            </Button>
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
                <Button
                  type="primary"
                  icon={<SyncOutlined spin={syncingFten} />}
                  loading={syncingFten}
                  style={{
                    background: "#4f46e5",
                    borderColor: "#4f46e5",
                    borderRadius: 8,
                    fontWeight: 600,
                  }}
                >
                  {syncingFten ? "Syncing FTEN Data..." : "Sync FTEN Data"}
                </Button>
              </Popconfirm>
            )}
          </Space>
        </div>

        {/* FTEN Data Sync Summary Banner */}
        {syncResult && (
          <Alert
            type="success"
            showIcon
            closable
            onClose={() => setSyncResult(null)}
            style={{ marginBottom: 16, borderRadius: 8 }}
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

        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          items={[
            {
              key: "users",
              label: (
                <span>
                  <TeamOutlined /> Users & Departments ({users.length})
                </span>
              ),
              children: (
                <>
                  <Space style={{ marginBottom: 16 }} wrap>
                    <Input
                      prefix={<SearchOutlined />}
                      placeholder="Search name, code, phone..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      style={{ width: 280 }}
                      allowClear
                    />
                    <Select
                      allowClear
                      showSearch
                      optionFilterProp="label"
                      placeholder="Filter by Department"
                      value={filterDept}
                      onChange={setFilterDept}
                      style={{ width: 220 }}
                      options={departments.map((d) => ({
                        label: d.name,
                        value: d._id,
                      }))}
                    />
                  </Space>

                  <Table
                    rowKey="_id"
                    loading={loading}
                    dataSource={users}
                    columns={userColumns}
                    pagination={{ pageSize: 15, showSizeChanger: true }}
                    scroll={{ x: 850 }}
                  />
                </>
              ),
            },
            {
              key: "logs",
              label: (
                <span>
                  <HistoryOutlined /> Department Change Logs ({logs.length})
                </span>
              ),
              children: (
                <Table
                  rowKey="_id"
                  loading={logsLoading}
                  dataSource={logs}
                  columns={logColumns}
                  pagination={{ pageSize: 15, showSizeChanger: true }}
                  scroll={{ x: 900 }}
                />
              ),
            },
          ]}
        />
      </Card>

      {/* Single User Confirmation Modal */}
      <Modal
        open={modalOpen}
        destroyOnHidden
        maskClosable={!submitting}
        title={
          <Space>
            <SwapOutlined style={{ color: "#4f46e5" }} />
            <span>Confirm Department Change</span>
          </Space>
        }
        onCancel={() => {
          if (!submitting) resetChangeModal();
        }}
        onOk={handleConfirmDepartmentUpdate}
        confirmLoading={submitting}
        okText="Update Department & Sync Tasks"
        okButtonProps={{ style: { background: "#4f46e5" } }}
      >
        {selectedUser && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <Text>
              Are you sure you want to change the department for{" "}
              <Text strong>{selectedUser.name}</Text>?
            </Text>

            <div
              style={{
                background: "#f1f5f9",
                padding: 12,
                borderRadius: 8,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <Tag color="volcano">
                {selectedUser.department?.name || "Unassigned"}
              </Tag>
              <Text strong>→</Text>
              <Tag color="green">{newDeptName}</Tag>
            </div>

            <Text type="warning" style={{ fontSize: 12.5 }}>
              Note: All existing Delegation & Recurring tasks assigned to{" "}
              <strong>{selectedUser.name}</strong> will automatically have their
              department updated to <strong>{newDeptName}</strong>.
            </Text>

            <div>
              <Text style={{ fontSize: 12, fontWeight: 600 }}>
                Remarks (Optional)
              </Text>
              <Input.TextArea
                rows={2}
                placeholder="Reason for department transfer..."
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                style={{ marginTop: 4 }}
              />
            </div>
          </div>
        )}
      </Modal>

      {/* FTEN Data Sync Report Modal */}
      <Modal
        open={syncModalOpen}
        width={760}
        onCancel={() => setSyncModalOpen(false)}
        footer={[
          <Button
            key="close"
            type="primary"
            onClick={() => setSyncModalOpen(false)}
            style={{ background: "#4f46e5", borderColor: "#4f46e5" }}
          >
            Done
          </Button>,
        ]}
        title={
          <Space>
            <CheckCircleOutlined style={{ color: "#16a34a", fontSize: 18 }} />
            <span>FTEN Data Department Sync Summary</span>
          </Space>
        }
      >
        {syncResult && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <Row gutter={[12, 12]}>
              <Col xs={12} sm={6}>
                <Card size="small" style={{ background: "#f8fafc" }}>
                  <Statistic
                    title="FTEN Records"
                    value={syncResult.totalFtenRecords ?? 0}
                    valueStyle={{ fontSize: 20, fontWeight: 700 }}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={6}>
                <Card size="small" style={{ background: "#eff6ff" }}>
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
                <Card size="small" style={{ background: "#f0fdf4" }}>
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
                <Card size="small" style={{ background: "#faf5ff" }}>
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
              <div
                style={{
                  background: "#faf5ff",
                  border: "1px solid #e9d5ff",
                  borderRadius: 8,
                  padding: "10px 14px",
                }}
              >
                <Text strong style={{ display: "block", marginBottom: 6 }}>
                  New Departments Created (
                  {syncResult.createdDepartments.length}):
                </Text>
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
              <Text strong style={{ display: "block", marginBottom: 8 }}>
                Updated Employees ({syncResult.updatedDetails?.length || 0})
              </Text>
              <Table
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