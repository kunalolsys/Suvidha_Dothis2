import mongoose from "mongoose";
import User from "../models/User.js";
import Task from "../models/Task.js";
import Department from "../models/Department.js";
import DepartmentTransferLog from "../models/DepartmentTransferLog.js";
import Role from "../models/Role.js";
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
