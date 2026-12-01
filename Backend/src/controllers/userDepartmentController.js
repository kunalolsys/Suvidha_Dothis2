import mongoose from "mongoose";
import User from "../models/User.js";
import Task from "../models/Task.js";
import Department from "../models/Department.js";
import DepartmentTransferLog from "../models/DepartmentTransferLog.js";
import Role from "../models/Role.js";
import axios from "axios";
// Agar aapke project mein FmsInstanceTask model hai toh import karein (warna hata dein)
// import FmsInstanceTask from "../models/FmsInstanceTask.js";

// 1. Get All Users with Department & Departments Dropdown List
export const getUsersWithDepartments = async (req, res) => {
  try {
    const { search = "", departmentId = "" } = req.query;

    // Match "super", "Super User", or "Super Admin" role names
    const superAdminRoles = await Role.find({
      name: { $regex: /^super(\s*(user|admin))?$/i },
    })
      .select("_id")
      .lean();
    const excludedRoleIds = superAdminRoles.map((r) => r._id);

    const query = {
      isDeleted: { $ne: true },
      email: {
        $nin: ["super@openlogicsys.com", "openform.anonymous@system.local"],
      },
      employeeCode: { $ne: "SYS_OPENFORM" },
      name: {
        $nin: ["Super User", "Open Form (Anonymous)"],
      },
      ...(excludedRoleIds.length > 0 && {
        role: { $nin: excludedRoleIds },
      }),
    };

    if (search.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      query.$or = [
        { name: { $regex: escaped, $options: "i" } },
        { email: { $regex: escaped, $options: "i" } },
        { employeeCode: { $regex: escaped, $options: "i" } },
        { phone: { $regex: escaped, $options: "i" } },
      ];
    }

    if (departmentId && mongoose.Types.ObjectId.isValid(departmentId)) {
      query.department = departmentId;
    }

    const [users, departments] = await Promise.all([
      User.find(query)
        .select(
          "srNo name email phone employeeCode companyCode department role isActive",
        )
        .populate("department", "name")
        .populate("role", "name")
        .sort({ srNo: 1 })
        .lean(),
      Department.find({ isDeleted: { $ne: true } })
        .select("name")
        .sort({ name: 1 })
        .lean(),
    ]);

    return res.status(200).json({
      success: true,
      data: { users, departments },
    });
  } catch (error) {
    console.error("getUsersWithDepartments error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch users.",
    });
  }
};

// 2. Update User Department + Sync All Previous Tasks + Save Log (Standalone MongoDB Compatible)
export const updateUserDepartmentAndTasks = async (req, res) => {
  try {
    const { userId } = req.params;
    const { newDepartmentId, remarks = "" } = req.body;
    const changedBy = req.user?._id || req.body?.changedBy || null;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid User ID." });
    }

    if (newDepartmentId && !mongoose.Types.ObjectId.isValid(newDepartmentId)) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid Department ID." });
    }

    const user = await User.findById(userId);
    if (!user || user.isDeleted) {
      return res
        .status(404)
        .json({ success: false, message: "User not found." });
    }

    const oldDepartmentId = user.department ? user.department.toString() : null;
    const targetDepartmentId = newDepartmentId || null;

    if (oldDepartmentId === targetDepartmentId) {
      return res.status(400).json({
        success: false,
        message: "Selected department is already assigned to this user.",
      });
    }

    // Step A: Update User's Department
    user.department = targetDepartmentId;
    await user.save();

    // Step B: Update ALL existing tasks assigned to this user (DelegationTask & RecurringTask)
    const taskUpdateResult = await Task.updateMany(
      {
        assignedTo: user._id,
        isDeleted: { $ne: true },
      },
      {
        $set: {
          departmentOfAssignToUser: targetDepartmentId,
          updatedBy: changedBy,
        },
      },
    );

    const totalUpdatedTasks = taskUpdateResult.modifiedCount || 0;

    // Step C: Save Audit Log
    const logEntry = await DepartmentTransferLog.create({
      userId: user._id,
      oldDepartment: oldDepartmentId,
      newDepartment: targetDepartmentId,
      updatedTasksCount: totalUpdatedTasks,
      changedBy,
      remarks,
    });

    const populatedLog = await DepartmentTransferLog.findById(logEntry._id)
      .populate("userId", "name employeeCode")
      .populate("oldDepartment", "name")
      .populate("newDepartment", "name")
      .populate("changedBy", "name")
      .lean();

    return res.status(200).json({
      success: true,
      message: `Department updated! ${totalUpdatedTasks} task(s) synced automatically.`,
      data: {
        updatedTasksCount: totalUpdatedTasks,
        log: populatedLog,
      },
    });
  } catch (error) {
    console.error("updateUserDepartmentAndTasks error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to update user department.",
    });
  }
};

// 3. Get Department Transfer Logs
export const getDepartmentTransferLogs = async (req, res) => {
  try {
    const { userId } = req.query;
    const filter = {};
    if (userId && mongoose.Types.ObjectId.isValid(userId)) {
      filter.userId = userId;
    }

    const logs = await DepartmentTransferLog.find(filter)
      .populate("userId", "name employeeCode email")
      .populate("oldDepartment", "name")
      .populate("newDepartment", "name")
      .populate("changedBy", "name email")
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();

    return res.status(200).json({
      success: true,
      data: logs,
    });
  } catch (error) {
    console.error("getDepartmentTransferLogs error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch transfer logs.",
    });
  }
};

// Helper: Normalize department/location string (ignores spaces, hyphens, dots, and case)
const normalizeDeptKey = (rawName = "") => {
  const cleaned = String(rawName)
    .trim()
    .toLowerCase()
    .replace(/[\s._-]+/g, ""); // Strips all spaces, dots, underscores, hyphens

  if (!cleaned) return "";

  // HO / Head Office alias unification
  if (cleaned === "ho" || cleaned === "headoffice") {
    return "ho";
  }

  return cleaned;
};

// Helper: Format display name when creating a brand-new department
const formatDepartmentDisplayName = (rawName = "") => {
  const key = normalizeDeptKey(rawName);
  if (key === "ho") return "HO";
  return String(rawName).trim().replace(/\s+/g, " ");
};

// 4. Sync Existing Users' Departments from STU API + Update Tasks + Save Logs
export const syncUserDepartmentsFromFtenData = async (req, res) => {
  try {
    const changedBy = req.user?._id || req.body?.changedBy || null;

    // Step 1: Call FTEN Data API
    const { data: ftenEmployees } = await axios.post(
      "https://mis.suvidhastores.com/api/load-ften-data",
      {},
      { timeout: 60000 },
    );

    if (!Array.isArray(ftenEmployees) || ftenEmployees.length === 0) {
      return res.status(200).json({
        success: true,
        message: "No employee data received from FTEN Data.",
        data: {
          totalFtenRecords: 0,
          matchedUsers: 0,
          updatedUsersCount: 0,
          skippedSameDept: 0,
          createdDepartments: [],
          totalTasksSynced: 0,
          updatedDetails: [],
        },
      });
    }

    // Step 2: Load all active Departments and build normalized lookup map
    const existingDepartments = await Department.find({
      isDeleted: { $ne: true },
    }).lean();

    const deptMap = new Map();
    for (const dept of existingDepartments) {
      const key = normalizeDeptKey(dept.name);
      if (key && !deptMap.has(key)) {
        deptMap.set(key, dept);
      }
    }

    // Ensure "HO" prefers an existing "HO" department if both "HO" and "Head Office" exist
    const exactHoDept = existingDepartments.find(
      (d) => String(d.name).trim().toUpperCase() === "HO",
    );
    if (exactHoDept) {
      deptMap.set("ho", exactHoDept);
    }

    // Step 3: Load existing active Users and index strictly by employeeCode
    const existingUsers = await User.find({
      isDeleted: { $ne: true },
    }).select("_id name employeeCode companyCode phone department");

    const userByEmpCode = new Map();
    for (const u of existingUsers) {
      const empCode = String(u.employeeCode || "")
        .trim()
        .toLowerCase();
      if (empCode) {
        userByEmpCode.set(empCode, u);
      }
    }

    let matchedUsers = 0;
    let updatedUsersCount = 0;
    let skippedSameDept = 0;
    let totalTasksSynced = 0;
    const createdDepartments = [];
    const updatedDetails = [];
    const processedUserIds = new Set();

    // Step 4: Match FTEN employees with existing DB users & sync department
    for (const ftenEmp of ftenEmployees) {
      const ftenCode = String(ftenEmp?.employee_code || "")
        .trim()
        .toLowerCase();
      const rawLocation = String(ftenEmp?.location || "").trim();

      if (!ftenCode || !rawLocation) continue;

      // Match strictly by employee_code (prevents shared mobile_no collisions)
      const matchedUser = userByEmpCode.get(ftenCode);
      if (!matchedUser) continue;

      const userIdStr = matchedUser._id.toString();
      if (processedUserIds.has(userIdStr)) continue;
      processedUserIds.add(userIdStr);

      matchedUsers++;

      const normKey = normalizeDeptKey(rawLocation);
      if (!normKey) continue;

      // Find or create Department
      let targetDept = deptMap.get(normKey);
      if (!targetDept) {
        const displayName = formatDepartmentDisplayName(rawLocation);
        try {
          const newDept = await Department.create({ name: displayName });
          targetDept = newDept.toObject();
          deptMap.set(normKey, targetDept);
          createdDepartments.push(targetDept.name);
        } catch (createErr) {
          const escapedName = displayName.replace(
            /[.*+?^${}()|[\]\\]/g,
            "\\$&",
          );
          const fallbackDept = await Department.findOne({
            name: { $regex: new RegExp(`^${escapedName}$`, "i") },
            isDeleted: { $ne: true },
          }).lean();
          if (fallbackDept) {
            targetDept = fallbackDept;
            deptMap.set(normKey, targetDept);
          } else {
            throw createErr;
          }
        }
      }

      const oldDeptId = matchedUser.department
        ? matchedUser.department.toString()
        : null;
      const newDeptId = targetDept._id.toString();

      // Skip if user already has the same department
      if (oldDeptId === newDeptId) {
        skippedSameDept++;
        continue;
      }

      // Update User department
      await User.updateOne(
        { _id: matchedUser._id },
        { $set: { department: targetDept._id } },
      );
      matchedUser.department = targetDept._id;

      // Sync all existing tasks assigned to this user
      const taskRes = await Task.updateMany(
        {
          assignedTo: matchedUser._id,
          isDeleted: { $ne: true },
        },
        {
          $set: {
            departmentOfAssignToUser: targetDept._id,
            updatedBy: changedBy,
          },
        },
      );

      const tasksModified = taskRes.modifiedCount || 0;
      totalTasksSynced += tasksModified;
      updatedUsersCount++;

      // Save Audit Log
      await DepartmentTransferLog.create({
        userId: matchedUser._id,
        oldDepartment: oldDeptId,
        newDepartment: targetDept._id,
        updatedTasksCount: tasksModified,
        changedBy,
        remarks: `Auto-synced via FTEN Data (Location: "${rawLocation}")`,
      });

      updatedDetails.push({
        userId: matchedUser._id,
        name: matchedUser.name,
        employeeCode: matchedUser.employeeCode,
        newDepartment: targetDept.name,
        tasksSynced: tasksModified,
      });
    }

    return res.status(200).json({
      success: true,
      message: `Sync complete! ${updatedUsersCount} user(s) updated, ${totalTasksSynced} task(s) synced, ${createdDepartments.length} new department(s) created.`,
      data: {
        totalFtenRecords: ftenEmployees.length,
        matchedUsers,
        updatedUsersCount,
        skippedSameDept,
        totalTasksSynced,
        createdDepartments,
        updatedDetails,
      },
    });
  } catch (error) {
    console.error("syncUserDepartmentsFromFtenData error:", error);
    return res.status(500).json({
      success: false,
      message:
        error.message || "Failed to sync user departments from FTEN Data.",
    });
  }
};
