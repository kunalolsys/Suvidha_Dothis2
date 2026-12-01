import React, { useState, useEffect, useCallback } from "react";
import {
  App,
  Button,
  Card,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
} from "antd";
import {
  HistoryOutlined,
  ReloadOutlined,
  SearchOutlined,
  SwapOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import api from "../lib/api"; // Apna axios instance path check karein
import { useSelector } from "react-redux";
import { getSubmodulePermissions } from "../utils/permissionUtils";

const { Title, Text } = Typography;

export default function UserDepartmentManager() {
  const { message } = App.useApp();
  const { permissions, isSuper } = useSelector((state) => state.permissions);

  const { canCreate, canUpdate, canDelete } = getSubmodulePermissions(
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

  // Confirm Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [targetDeptId, setTargetDeptId] = useState(undefined);
  const [remarks, setRemarks] = useState("");

  const fetchUsersAndDepartments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/user-departments/users-list", {
        params: {
          search: search || undefined,
          departmentId: filterDept || undefined,
        },
      });
      setUsers(res.data?.data?.users || []);
      setDepartments(res.data?.data?.departments || []);
    } catch (err) {
      message.error(err.response?.data?.message || "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }, [search, filterDept, message]);

  const fetchLogs = useCallback(async () => {
    setLogsLoading(true);
    try {
      const res = await api.get("/user-departments/department-logs");
      setLogs(res.data?.data || []);
    } catch (err) {
      message.error(err.response?.data?.message || "Failed to load logs.");
    } finally {
      setLogsLoading(false);
    }
  }, [message]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchUsersAndDepartments();
    }, 300);
    return () => clearTimeout(timer);
  }, [fetchUsersAndDepartments]);

  useEffect(() => {
    if (activeTab === "logs") {
      fetchLogs();
    }
  }, [activeTab, fetchLogs]);

  const openChangeModal = (userRecord, newDeptId) => {
    const currentDeptId = userRecord.department?._id || null;
    if ((newDeptId || null) === currentDeptId) return;

    setSelectedUser(userRecord);
    setTargetDeptId(newDeptId || null);
    setRemarks("");
    setModalOpen(true);
  };

  const handleConfirmDepartmentUpdate = async () => {
    if (!selectedUser) return;
    setSubmitting(true);
    try {
      const res = await api.put(
        `/user-departments/users/${selectedUser._id}/department`,
        {
          newDepartmentId: targetDeptId,
          remarks,
        },
      );

      if (res.data?.success) {
        message.success(res.data?.message || "Department & tasks updated!");
        setModalOpen(false);
        setSelectedUser(null);
        setTargetDeptId(undefined);
        setRemarks("");

        // Refresh tables in background
        fetchUsersAndDepartments();
        fetchLogs();
      }
    } catch (err) {
      message.error(
        err.response?.data?.message || "Failed to update department.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const userColumns = [
    {
      title: "Sr. No.",
      key: "srNo",
      width: 80,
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
      render: (_, record) => (
        <Tag color="blue">{record.role?.name || "N/A"}</Tag>
      ),
    },
    {
      title: "Current Department",
      key: "currentDept",
      render: (_, record) =>
        record.department?.name ? (
          <Tag color="purple">{record.department.name}</Tag>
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
          showSearch
          allowClear
          placeholder="Select Department"
          optionFilterProp="label"
          style={{ width: "100%" }}
          disabled={!canUpdate}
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
      width: 180,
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

  const newDeptName =
    departments.find((d) => d._id === targetDeptId)?.name || "Unassigned";

  return (
    <div style={{ padding: 20, background: "#f8fafc", minHeight: "100vh" }}>
      <Card style={{ borderRadius: 12 }}>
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
          <Button
            icon={<ReloadOutlined />}
            onClick={() => {
              fetchUsersAndDepartments();
              if (activeTab === "logs") fetchLogs();
            }}
          >
            Refresh
          </Button>
        </div>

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
                  <HistoryOutlined /> Department Change Logs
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

      {/* Confirmation Modal */}
      <Modal
        open={modalOpen}
        title={
          <Space>
            <SwapOutlined style={{ color: "#4f46e5" }} />
            <span>Confirm Department Change</span>
          </Space>
        }
        onCancel={() => setModalOpen(false)}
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
    </div>
  );
}
