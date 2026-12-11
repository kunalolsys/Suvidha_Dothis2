import TaskBucket from "../models/TaskBucket.js";
import TaskAudienceMaster from "../models/TaskAudienceMaster.js";
import Task, { DelegationTask, RecurringTask } from "../models/Task.js";
import User from "../models/User.js";
import {
  addWorkingDaysHoliday,
  isHoliday,
  isWorkingDay,
  nextWorkingShiftDate,
  snapToShiftTime,
} from "../utils/dateCalculator.js";
import Conversations from "../models/queries/Conversation.js";
import { getIO } from "../socket.js";
import Notifications from "../models/queries/Notification.js";
import { taskAssignedTemplate } from "../services/templates/taskAssignedTemp.js";
import sendEmail from "../services/emailService.js";
import { bucketCompletedTemplate } from "../services/templates/bucketCompletedTemplate.js";
import { taskBucketAssignedTemplate } from "../services/templates/taskBucketAssignedTemp.js";
import { sendNotification } from "../services/telegram/services/taskTelegramService.js";
import {
  calculateCalendarDurationWithShiftSnap,
  parseFrequencyToHours,
} from "../utils/fmsDateCalculator.js";
import Role from "../models/Role.js";
import { sendNotificationAlert } from "../utils/notificationHelper.js";
import { handleAsync } from "../utils/handleAsync.js";
import * as XLSX from "xlsx";
import moment from "moment-timezone";
// =======================================================
// CREATE BUCKET TASK
// =======================================================

export const createTaskBucket = async (req, res) => {
  try {
    const {
      title,
      description,

      assignmentMode,

      targetRole,
      targetUsers,

      startDate,
      taskEndDays,

      checklist,

      // dependency
      isDependent,
      taskDependent,
      startTimeSetting,
      isDependentFrequency,
      xValue,

      // recurrence
      isRecurrent,
      frequency,
      weekDays,
      endDate,
    } = req.body;

    // =====================================================
    // BOOLEAN FIX
    // =====================================================
    const dependentEnabled = String(isDependent) === "true";
    const recurrentEnabled = String(isRecurrent) === "true";

    // =====================================================
    // BASIC VALIDATION
    // =====================================================
    if (!title?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Title required",
      });
    }

    if (!description?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Description required",
      });
    }

    if (!assignmentMode) {
      return res.status(400).json({
        success: false,
        message: "Assignment mode required",
      });
    }

    // =====================================================
    // PARSE TARGET USERS (WORKS FOR BOTH "Users" AND "Role")
    // =====================================================
    let parsedUsers = [];
    if (targetUsers) {
      parsedUsers =
        typeof targetUsers === "string" ? JSON.parse(targetUsers) : targetUsers;
      if (!Array.isArray(parsedUsers)) {
        parsedUsers = [];
      }
      parsedUsers = parsedUsers.filter(Boolean);
    }

    // =====================================================
    // ROLE MODE VALIDATION
    // =====================================================
    if (assignmentMode === "Role" && !targetRole) {
      return res.status(400).json({
        success: false,
        message: "Target role required",
      });
    }

    // =====================================================
    // MEMBER MODE VALIDATION
    // =====================================================
    if (assignmentMode === "Users" && parsedUsers.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please select users",
      });
    }

    // =====================================================
    // SIMPLE TASK VALIDATION (only when NOT dependent)
    // =====================================================
    if (!dependentEnabled) {
      if (!startDate) {
        return res.status(400).json({
          success: false,
          message: "Start date required",
        });
      }

      if (!recurrentEnabled && !taskEndDays) {
        return res.status(400).json({
          success: false,
          message: "Task End Days required",
        });
      }
    }

    // =====================================================
    // DEPENDENCY VALIDATION
    // =====================================================
    if (dependentEnabled) {
      if (!taskDependent) {
        return res.status(400).json({
          success: false,
          message: "Parent task required",
        });
      }

      if (!startTimeSetting) {
        return res.status(400).json({
          success: false,
          message: "Start time setting required",
        });
      }

      if (!isDependentFrequency) {
        return res.status(400).json({
          success: false,
          message: "Dependency frequency required",
        });
      }

      if (xValue === undefined || xValue === null || xValue === "") {
        return res.status(400).json({
          success: false,
          message: "X value required",
        });
      }
    }

    // =====================================================
    // RECURRING VALIDATION
    // =====================================================
    if (recurrentEnabled) {
      if (!frequency) {
        return res.status(400).json({
          success: false,
          message: "Recurring frequency required",
        });
      }

      if (
        frequency === "Weekly" &&
        (!weekDays || JSON.parse(weekDays).length === 0)
      ) {
        return res.status(400).json({
          success: false,
          message: "Please select weekly days",
        });
      }
    }

    // =====================================================
    // FILES
    // =====================================================
    let uploadedFiles = [];
    if (req.files?.length > 0) {
      uploadedFiles = req.files.map(
        (file) => `${req.uploadFolder}/${file.filename}`,
      );
    }

    // =====================================================
    // TARGET USER DISTRIBUTION INIT
    // =====================================================
    let distributionUsers = [];
    let assignedUsers = [];

    if (assignmentMode === "Users") {
      assignedUsers = parsedUsers;
      distributionUsers = parsedUsers.map((u) => ({
        user: u,
        status: "Pending",
        distributedAt: null,
      }));
    }

    if (assignmentMode === "Role") {
      if (parsedUsers.length > 0) {
        // ✅ Agar Role ke saath specific targetUsers bheje gaye hain, to SIRF unhi ko assign karein
        const selectedRoleUsers = await User.find({
          _id: { $in: parsedUsers },
          role: targetRole,
          isDeleted: { $ne: true },
        }).select("_id");

        assignedUsers = selectedRoleUsers.map((u) => u._id);
      } else {
        // Fallback: Agar koi specific user select nahi kiya, to role ke saare active users
        const allRoleUsers = await User.find({
          role: targetRole,
          isDeleted: { $ne: true },
        }).select("_id");

        assignedUsers = allRoleUsers.map((u) => u._id);
      }

      distributionUsers = assignedUsers.map((uId) => ({
        user: uId,
        status: "Pending",
        distributedAt: null,
      }));
    }

    // =====================================================
    // CREATE BUCKET
    // =====================================================
    const bucket = await TaskBucket.create({
      title: title.trim(),
      description: description.trim(),
      createdBy: req.cookies.userId || req.user._id,

      assignmentMode,
      targetRole: assignmentMode === "Role" ? targetRole : null,
      targetUsers: assignedUsers,
      assignedTargetUsers: assignedUsers,
      targetUserDistribution: distributionUsers,

      // TASK DETAILS
      startDate: !dependentEnabled && startDate ? startDate : null,
      taskEndDays:
        !recurrentEnabled && taskEndDays ? Number(taskEndDays) : null,
      checklist: checklist ? JSON.parse(checklist) : [],

      // DEPENDENCY
      isDependent: dependentEnabled,
      dependencyConfig: dependentEnabled
        ? {
            taskDependent,
            startTimeSetting,
            isDependentFrequency,
            xValue: Number(xValue),
          }
        : {
            taskDependent: null,
            startTimeSetting: null,
            isDependentFrequency: null,
            xValue: null,
          },

      // RECURRENCE
      isRecurrent: recurrentEnabled,
      frequency: recurrentEnabled ? frequency : null,
      weekDays: recurrentEnabled && weekDays ? JSON.parse(weekDays) : [],
      endDate: recurrentEnabled && endDate ? endDate : null,

      // FILES
      attachmentFile: uploadedFiles,
    });

    // =====================================================
    // POPULATE USERS
    // =====================================================
    await bucket.populate([
      {
        path: "createdBy",
        select: "name email",
      },
      {
        path: "targetUsers",
        select: "name email",
      },
      {
        path: "assignedTargetUsers",
        select: "name email",
      },
      {
        path: "targetRole",
        select: "name",
      },
    ]);

    // =====================================================
    // FINAL TARGET USERS FOR NOTIFICATIONS & EMAIL
    // =====================================================
    const finalUsers = bucket.assignedTargetUsers || [];

    // =====================================================
    // SOCKET IO & NOTIFICATIONS
    // =====================================================
    const io = getIO();

    for (const user of finalUsers) {
      io.to(String(user._id)).emit("notification", {
        type: "TASK_BUCKET_CREATED",
        title: "New Task Bucket Assigned",
        description: `A new task bucket "${bucket.title}" has been assigned to you.`,
        bucketId: bucket._id,
      });

      await Notifications.create({
        user: user._id,
        fromUser: req.cookies.userId || req.user._id,
        type: "BUCKET_TASK_ASSIGNED",
        title: "New Task Bucket Assigned",
        description: `A new task bucket "${bucket.title}" has been assigned to you.`,
        relatedId: bucket._id,
      });

      if (user?.email) {
        const frontendUrl = `${process.env.BASE_URL}/bucket/my-bucket`;

        const emailTemplate = taskBucketAssignedTemplate({
          userName: user.name,
          bucketId: bucket.bucketId,
          bucketTitle: bucket.title,
          description: bucket.description,
          createdAt: bucket.createdAt
            ? new Date(bucket.createdAt).toLocaleDateString("en-IN", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              })
            : "-",
          createdBy: req.user?.name || "Manager",
          frontendUrl,
        });

        sendEmail({
          to: user.email,
          subject: emailTemplate.subject,
          html: emailTemplate.html,
        });
      }

      sendNotification({
        type: "TASK_BUCKET_ASSIGNED",
        task: bucket,
        actor: req.user,
        userId: user._id,
      });
    }

    return res.status(201).json({
      success: true,
      message: "Task bucket created successfully",
      data: bucket,
    });
  } catch (err) {
    console.log(err);

    return res.status(500).json({
      success: false,
      message: err.message || "Failed to create task bucket",
    });
  }
};
// =========================================================================
// 1. GET TASK BUCKETS (4 TABS + GENERATED TASK COMPLETION CHECK + SAFE SEARCH)
// =========================================================================
export const getTaskBuckets = async (req, res) => {
  try {
    const userId = req.cookies.userId || req.user._id;

    // current logged in user
    const currentUser = await User.findById(userId).select("role");

    // =====================================================
    // QUERY PARAMS
    // =====================================================
    const search = req.query.search?.trim() || "";
    const status = req.query.status?.trim() || "";
    const sortBy = req.query.sortBy || "newest";

    // =====================================================
    // SORT CONFIG
    // =====================================================
    let sortConfig = { createdAt: -1 };

    switch (sortBy) {
      case "oldest":
        sortConfig = { createdAt: 1 };
        break;
      case "title_asc":
        sortConfig = { title: 1 };
        break;
      case "title_desc":
        sortConfig = { title: -1 };
        break;
      case "status":
        sortConfig = { status: 1 };
        break;
      case "newest":
      default:
        sortConfig = { createdAt: -1 };
        break;
    }

    // =====================================================
    // BASE VISIBILITY FILTER
    // =====================================================
    const normalizedStatus = status.toLowerCase();

    const visibilityOr = [
      // 1. User-based buckets: Sirf unhe jinhe assign hai
      {
        assignmentMode: "Users",
        $or: [
          { targetUsers: userId },
          { assignedTargetUsers: userId },
          {
            targetUserDistribution: {
              $elemMatch: {
                user: userId,
                ...(normalizedStatus === "pending"
                  ? { status: "Pending" }
                  : {}),
              },
            },
          },
        ],
      },
      // 2. Role-based buckets WITH specific targetUsers:
      // Sirf unhi selected users ko dikhe
      {
        assignmentMode: "Role",
        targetRole: currentUser?.role,
        "targetUsers.0": { $exists: true },
        $or: [
          { targetUsers: userId },
          { assignedTargetUsers: userId },
          {
            targetUserDistribution: {
              $elemMatch: {
                user: userId,
                ...(normalizedStatus === "pending"
                  ? { status: "Pending" }
                  : {}),
              },
            },
          },
        ],
      },
      // 3. Role-based buckets WITHOUT specific targetUsers (poora role assigned):
      {
        assignmentMode: "Role",
        targetRole: currentUser?.role,
        "targetUsers.0": { $exists: false },
      },
    ];

    const filter = {
      isDeleted: { $ne: true },
      $or: visibilityOr,
    };

    // =====================================================
    // SEARCH FILTER (Title, Description & Bucket ID - Long Text Safe)
    // =====================================================
    if (search) {
      const normalizedSearch = search.replace(/\s+/g, " ").trim();
      const safeSnippet = normalizedSearch.slice(0, 120);
      const escapedSearch = safeSnippet.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const flexiblePattern = escapedSearch.replace(/\s+/g, "\\s+");

      filter.$and = [
        {
          $or: [
            { title: { $regex: flexiblePattern, $options: "i" } },
            { description: { $regex: flexiblePattern, $options: "i" } },
            { bucketId: { $regex: flexiblePattern, $options: "i" } },
          ],
        },
      ];
    }

    // =====================================================
    // STATUS FILTER
    // =====================================================
    if (status && normalizedStatus !== "all") {
      if (!filter.$and) {
        filter.$and = [];
      }

      if (normalizedStatus === "distributed") {
        // Distributed ya Partially Distributed (jo abhi bucket level par close nahi hui hain)
        filter.$and.push({
          status: { $ne: "Completed" },
          distributionStatus: {
            $in: ["Distributed", "Partially Distributed"],
          },
        });
      } else if (normalizedStatus === "completed") {
        // Woh distributed buckets jinke generated tasks complete hue ya nahi (neeche task-level filter hoga)
        filter.$and.push({
          status: { $ne: "Completed" },
          distributionStatus: {
            $in: ["Distributed", "Partially Distributed"],
          },
        });
      } else if (
        normalizedStatus === "completedbyme" ||
        normalizedStatus === "completed_by_me"
      ) {
        // Sirf woh buckets jo user ne "Mark Complete" karke close kar di hain
        filter.$and.push({
          status: "Completed",
          completedBy: userId,
        });
      } else if (normalizedStatus === "pending") {
        filter.$and.push({
          status: "Pending",
          distributionStatus: "Pending",
        });
      } else {
        filter.$and.push({ status });
      }
    }

    // =====================================================
    // GET BUCKETS
    // =====================================================
    const buckets = await TaskBucket.find(filter)
      .populate("targetRole", "name")
      .populate("targetUsers", "name email")
      .populate("assignedTargetUsers", "name email")
      .populate("createdBy", "name email")
      .populate("completedBy", "name email")
      .populate("targetUserDistribution.user", "name email")
      .sort(sortConfig)
      .lean();

    // =====================================================
    // CHECK GENERATED TASKS COMPLETION STATUS FOR ALL BUCKETS
    // =====================================================
    const bucketIds = buckets.map((b) => b._id);

    const [delegationTasks, recurringTasks] = bucketIds.length
      ? await Promise.all([
          DelegationTask.find({
            bucketId: { $in: bucketIds },
            isDeleted: { $ne: true },
          })
            .select(
              "_id TaskId title status bucketId assignedTo dueDate completedAt",
            )
            .populate("assignedTo", "name email employeeCode")
            .lean(),

          RecurringTask.find({
            bucketId: { $in: bucketIds },
            isDeleted: { $ne: true },
          })
            .select(
              "_id TaskId title status bucketId assignedTo dueDate completedAt",
            )
            .populate("assignedTo", "name email employeeCode")
            .lean(),
        ])
      : [[], []];

    const tasksByBucketId = new Map();
    for (const task of [...delegationTasks, ...recurringTasks]) {
      const bId = String(task.bucketId);
      if (!tasksByBucketId.has(bId)) {
        tasksByBucketId.set(bId, []);
      }
      tasksByBucketId.get(bId).push(task);
    }

    let enrichedBuckets = buckets.map((bucket) => {
      const relatedTasks = tasksByBucketId.get(String(bucket._id)) || [];
      const totalTasks = relatedTasks.length;
      const completedTasks = relatedTasks.filter(
        (t) => t.status === "Completed",
      ).length;

      // True only when at least 1 task was generated AND all of them are Completed
      const isGeneratedTaskCompleted =
        totalTasks > 0 && completedTasks === totalTasks;

      return {
        ...bucket,
        isGeneratedTaskCompleted,
        generatedTaskStats: {
          total: totalTasks,
          completed: completedTasks,
          pending: totalTasks - completedTasks,
        },
        generatedTasksList: relatedTasks,
      };
    });

    // Distributed tab se un buckets ko hatayein jinke saare generated tasks complete ho chuke hain
    if (normalizedStatus === "distributed") {
      enrichedBuckets = enrichedBuckets.filter(
        (b) => !b.isGeneratedTaskCompleted,
      );
    }

    // Agar status === "Completed" bheja hai, to sirf wahi buckets return karein jinke generated tasks complete ho chuke hain
    if (normalizedStatus === "completed") {
      enrichedBuckets = enrichedBuckets.filter(
        (b) => b.isGeneratedTaskCompleted,
      );
    }

    return res.status(200).json({
      success: true,
      count: enrichedBuckets.length,
      data: enrichedBuckets,
    });
  } catch (err) {
    console.log(err);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch task buckets",
    });
  }
};

// =========================================================================
// 2. EXPORT TASK BUCKETS (FILTER-WISE OR ALL) USING `xlsx`
// GET /api/v1/task-buckets/export?status=Pending|Distributed|Completed|CompletedByMe|all&search=...
// =========================================================================
export const exportTaskBucketsFiltered = async (req, res) => {
  try {
    const userId = req.cookies.userId || req.user._id;
    const currentUser = await User.findById(userId).select("role");

    const search = req.query.search?.trim() || "";
    const status = req.query.status?.trim() || "all";
    const normalizedStatus = status.toLowerCase();

    const visibilityOr = [
      // 1. User-based buckets: Sirf unhe jinhe assign hai
      {
        assignmentMode: "Users",
        $or: [
          { targetUsers: userId },
          { assignedTargetUsers: userId },
          {
            targetUserDistribution: {
              $elemMatch: {
                user: userId,
                ...(normalizedStatus === "pending"
                  ? { status: "Pending" }
                  : {}),
              },
            },
          },
        ],
      },
      // 2. Role-based buckets WITH specific targetUsers:
      // Sirf unhi selected users ko dikhe
      {
        assignmentMode: "Role",
        targetRole: currentUser?.role,
        "targetUsers.0": { $exists: true },
        $or: [
          { targetUsers: userId },
          { assignedTargetUsers: userId },
          {
            targetUserDistribution: {
              $elemMatch: {
                user: userId,
                ...(normalizedStatus === "pending"
                  ? { status: "Pending" }
                  : {}),
              },
            },
          },
        ],
      },
      // 3. Role-based buckets WITHOUT specific targetUsers (poora role assigned):
      {
        assignmentMode: "Role",
        targetRole: currentUser?.role,
        "targetUsers.0": { $exists: false },
      },
    ];

    const filter = {
      isDeleted: { $ne: true },
      $or: visibilityOr,
    };

    // =====================================================
    // SEARCH FILTER (Title, Description & Bucket ID - Long Text Safe)
    // =====================================================
    if (search) {
      const normalizedSearch = search.replace(/\s+/g, " ").trim();
      const safeSnippet = normalizedSearch.slice(0, 120);
      const escapedSearch = safeSnippet.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const flexiblePattern = escapedSearch.replace(/\s+/g, "\\s+");

      filter.$and = [
        {
          $or: [
            { title: { $regex: flexiblePattern, $options: "i" } },
            { description: { $regex: flexiblePattern, $options: "i" } },
            { bucketId: { $regex: flexiblePattern, $options: "i" } },
          ],
        },
      ];
    }

    // =====================================================
    // STATUS FILTER
    // =====================================================
    if (status && normalizedStatus !== "all") {
      if (!filter.$and) filter.$and = [];

      if (
        normalizedStatus === "distributed" ||
        normalizedStatus === "completed"
      ) {
        filter.$and.push({
          status: { $ne: "Completed" },
          distributionStatus: {
            $in: ["Distributed", "Partially Distributed"],
          },
        });
      } else if (
        normalizedStatus === "completedbyme" ||
        normalizedStatus === "completed_by_me"
      ) {
        filter.$and.push({
          status: "Completed",
          completedBy: userId,
        });
      } else if (normalizedStatus === "pending") {
        filter.$and.push({
          status: "Pending",
          distributionStatus: "Pending",
        });
      } else {
        filter.$and.push({ status });
      }
    }

    // =====================================================
    // FETCH BUCKETS
    // =====================================================
    const buckets = await TaskBucket.find(filter)
      .populate("targetRole", "name displayName")
      .populate("targetUsers", "name email employeeCode")
      .populate("assignedTargetUsers", "name email employeeCode")
      .populate("createdBy", "name email")
      .populate("completedBy", "name email")
      .sort({ createdAt: -1 })
      .lean();

    // =====================================================
    // ENRICH GENERATED TASKS COMPLETION STATUS
    // =====================================================
    const bucketIds = buckets.map((b) => b._id);
    const [delegationTasks, recurringTasks] = bucketIds.length
      ? await Promise.all([
          DelegationTask.find({
            bucketId: { $in: bucketIds },
            isDeleted: { $ne: true },
          })
            .select("bucketId status")
            .lean(),
          RecurringTask.find({
            bucketId: { $in: bucketIds },
            isDeleted: { $ne: true },
          })
            .select("bucketId status")
            .lean(),
        ])
      : [[], []];

    const tasksByBucket = new Map();
    for (const t of [...delegationTasks, ...recurringTasks]) {
      const id = String(t.bucketId);
      if (!tasksByBucket.has(id)) tasksByBucket.set(id, []);
      tasksByBucket.get(id).push(t);
    }

    let finalBuckets = buckets.map((b) => {
      const related = tasksByBucket.get(String(b._id)) || [];
      const total = related.length;
      const completed = related.filter((t) => t.status === "Completed").length;
      const isGeneratedTaskCompleted = total > 0 && completed === total;

      return {
        ...b,
        isGeneratedTaskCompleted,
        taskProgress: total > 0 ? `${completed}/${total}` : "0/0",
      };
    });

    if (normalizedStatus === "distributed") {
      finalBuckets = finalBuckets.filter((b) => !b.isGeneratedTaskCompleted);
    }

    if (normalizedStatus === "completed") {
      finalBuckets = finalBuckets.filter((b) => b.isGeneratedTaskCompleted);
    }

    // =====================================================
    // BUILD EXCEL WORKSHEET
    // =====================================================
    const rows = finalBuckets.map((b) => {
      const assignedList =
        Array.isArray(b.assignedTargetUsers) && b.assignedTargetUsers.length > 0
          ? b.assignedTargetUsers
              .map(
                (u) =>
                  `${u.name}${u.employeeCode ? ` (${u.employeeCode})` : ""}`,
              )
              .join(", ")
          : Array.isArray(b.targetUsers) && b.targetUsers.length > 0
            ? b.targetUsers.map((u) => u.name).join(", ")
            : b.targetRole?.displayName || b.targetRole?.name || "-";

      return {
        "Bucket ID": b.bucketId || "-",
        Title: b.title || "-",
        Description: b.description || "-",
        "Bucket Status": b.status || "-",
        "Distribution Status": b.distributionStatus || "Pending",
        "Assigned Employee(s)": assignedList,
        "End Days": b.taskEndDays ?? "-",
        Recurrent: b.isRecurrent ? "Yes" : "No",
        Frequency: b.frequency || "-",
        "Tasks Progress": b.taskProgress,
        "Start Date": b.startDate
          ? moment(b.startDate).tz("Asia/Kolkata").format("DD MMM YYYY")
          : "-",
        "Created By": b.createdBy?.name || "-",
        "Created At": b.createdAt
          ? moment(b.createdAt).tz("Asia/Kolkata").format("DD MMM YYYY hh:mm A")
          : "-",
        "Completed By": b.completedBy?.name || "-",
        Remark: b.remark || "-",
      };
    });

    const worksheet =
      rows.length > 0
        ? XLSX.utils.json_to_sheet(rows)
        : XLSX.utils.aoa_to_sheet([
            [
              "Bucket ID",
              "Title",
              "Description",
              "Bucket Status",
              "Distribution Status",
              "Assigned Employee(s)",
              "End Days",
              "Recurrent",
              "Frequency",
              "Tasks Progress",
              "Start Date",
              "Created By",
              "Created At",
              "Completed By",
              "Remark",
            ],
          ]);

    worksheet["!cols"] = [
      { wch: 16 },
      { wch: 28 },
      { wch: 42 },
      { wch: 16 },
      { wch: 22 },
      { wch: 28 },
      { wch: 12 },
      { wch: 12 },
      { wch: 15 },
      { wch: 16 },
      { wch: 18 },
      { wch: 22 },
      { wch: 22 },
      { wch: 22 },
      { wch: 28 },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Task Buckets");

    const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });

    const fileLabel = normalizedStatus === "all" ? "All" : status;
    const fileName = `Task_Buckets_${fileLabel}_${moment().format("YYYYMMDD_HHmm")}.xlsx`;

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);

    return res.status(200).send(buffer);
  } catch (err) {
    console.error("Export Task Buckets Error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to export task buckets",
    });
  }
};

// =======================================================
// GET SINGLE BUCKET
// =======================================================

export const getSingleTaskBucket = async (req, res) => {
  try {
    const bucket = await TaskBucket.findById(req.params.id)
      .populate("targetRole", "name")
      .populate("targetUsers", "name email")
      .populate("createdBy", "name email")
      .populate("generatedTasks");

    if (!bucket) {
      return res.status(404).json({
        success: false,
        message: "Bucket not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: bucket,
    });
  } catch (err) {
    console.log(err);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch bucket",
    });
  }
};

// =======================================================
// DISTRIBUTE BUCKET TASK
// =======================================================

export const distributeTaskBucket = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      selectedUsers = [],
      assignments = [],
      taskEndDays,
      description,
    } = req.body;

    // Support both cookie-based and JWT Bearer token auth (req.user._id or req.user.id)
    const userId =
      req.cookies?.userId || req.user?._id || req.user?.id || null;

    // =====================================================
    // 1. GET BUCKET & PREVENT RE-DISTRIBUTION
    // =====================================================
    const bucket = await TaskBucket.findById(id);

    if (!bucket) {
      return res.status(404).json({
        success: false,
        message: "Bucket not found",
      });
    }

    if (
      bucket.distributionStatus === "Distributed" ||
      bucket.status === "Completed" ||
      (Array.isArray(bucket.generatedTasks) && bucket.generatedTasks.length > 0)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "This task bucket has already been distributed and cannot be reassigned.",
      });
    }

    // Build per-user assignment map from `assignments` array
    const assignmentMap = new Map();
    if (Array.isArray(assignments)) {
      assignments.forEach((item) => {
        if (item?.userId) {
          assignmentMap.set(String(item.userId), item);
        }
      });
    }

    const targetUserIds =
      Array.isArray(selectedUsers) && selectedUsers.length > 0
        ? selectedUsers
        : Array.from(assignmentMap.keys()).length > 0
          ? Array.from(assignmentMap.keys())
          : bucket.targetUsers || [];

    if (!targetUserIds.length) {
      return res.status(400).json({
        success: false,
        message: "No target users specified for distribution",
      });
    }

    // =====================================================
    // 2. GET VALID ACTIVE USERS
    // =====================================================
    const users = await User.find({
      _id: { $in: targetUserIds },
      isDeleted: { $ne: true },
    });

    if (!users.length) {
      return res.status(400).json({
        success: false,
        message: "No active users found for the selected user IDs",
      });
    }

    // Duplicate protection
    const [existingDelegation, existingRecurring] = await Promise.all([
      DelegationTask.find({
        bucketId: bucket._id,
        assignedTo: { $in: users.map((u) => u._id) },
      }).select("_id assignedTo"),

      RecurringTask.find({
        bucketId: bucket._id,
        assignedTo: { $in: users.map((u) => u._id) },
      }).select("_id assignedTo"),
    ]);

    const assignedSet = new Set([
      ...existingDelegation.map((t) => String(t.assignedTo)),
      ...existingRecurring.map((t) => String(t.assignedTo)),
    ]);

    const usersToAssign = users.filter((u) => !assignedSet.has(String(u._id)));

    if (!usersToAssign.length) {
      const existingIds = [
        ...existingDelegation.map((t) => t._id),
        ...existingRecurring.map((t) => t._id),
      ];
      bucket.generatedTasks.push(...existingIds);
      bucket.distributionStatus = "Distributed";
      await bucket.save();

      return res.status(200).json({
        success: true,
        message: "All selected users already assigned",
        data: existingIds,
      });
    }

    // =====================================================
    // 3. CREATE TASKS USING FMS TIMING ENGINE
    // =====================================================
    const createdTasks = [];
    const actorId = userId || bucket.createdBy;

    for (const user of usersToAssign) {
      const assignedUser = await User.findById(user._id).populate(
        "assignShift",
      );

      if (!assignedUser?.assignShift) {
        return res.status(400).json({
          success: false,
          message: `No workshift assigned to ${assignedUser?.name || user._id}`,
        });
      }

      const userOverride = assignmentMap.get(String(user._id)) || {};

      const effectiveBucketDays =
        userOverride.taskEndDays !== undefined &&
        userOverride.taskEndDays !== null
          ? Number(userOverride.taskEndDays)
          : taskEndDays !== undefined && taskEndDays !== null
            ? Number(taskEndDays)
            : bucket.taskEndDays;

      const effectiveBucketDescription =
        userOverride.description && String(userOverride.description).trim()
          ? String(userOverride.description).trim()
          : description && String(description).trim()
            ? String(description).trim()
            : bucket.description;

      const deptId = Array.isArray(assignedUser.department)
        ? assignedUser.department[0]?._id || assignedUser.department[0] || null
        : assignedUser.department?._id || assignedUser.department || null;

      const workShift = assignedUser.assignShift;

      let baseStartDate = bucket.startDate
        ? new Date(bucket.startDate)
        : new Date();

      baseStartDate = snapToShiftTime(baseStartDate, workShift, true);

      const isWorking = await isWorkingDay(baseStartDate, workShift, deptId);
      const isHoli = await isHoliday(baseStartDate, deptId);

      if (!isWorking || isHoli) {
        const nextWorkingShift = await nextWorkingShiftDate(
          baseStartDate,
          workShift._id,
          {},
          deptId,
        );
        baseStartDate = snapToShiftTime(nextWorkingShift, workShift, true);
      }

      const effectiveStartDate = baseStartDate;
      let effectiveDueDate = null;

      if (effectiveBucketDays && effectiveBucketDays > 0) {
        const endDaysParsed = {
          isDay: true,
          value: Number(effectiveBucketDays),
        };
        effectiveDueDate = await calculateCalendarDurationWithShiftSnap(
          effectiveStartDate,
          endDaysParsed,
          workShift._id,
          deptId,
        );

        if (bucket.taskEndTime) {
          const [hours, minutes] = String(bucket.taskEndTime)
            .split(":")
            .map(Number);
          if (Number.isFinite(hours) && Number.isFinite(minutes)) {
            effectiveDueDate.setHours(hours, minutes, 0, 0);
          }
        }
      }

      let calculatedTaskEndDays = effectiveBucketDays;
      if (effectiveStartDate && effectiveDueDate) {
        const startDay = new Date(effectiveStartDate);
        const dueDay = new Date(effectiveDueDate);
        startDay.setHours(0, 0, 0, 0);
        dueDay.setHours(0, 0, 0, 0);

        const diffMs = dueDay.getTime() - startDay.getTime();
        calculatedTaskEndDays = Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1;
      }

      const basePayload = {
        bucketId: bucket._id,
        title: bucket.title,
        description: effectiveBucketDescription,
        assignedTo: assignedUser._id,
        assignedBy: actorId,
        createdBy: actorId,
        updatedBy: actorId,
        departmentOfAssignToUser: deptId,
        startDate: effectiveStartDate,
        dueDate: effectiveDueDate,
        plannedStartDate: effectiveStartDate,
        plannedDueDate: effectiveDueDate,
        taskEndDays: calculatedTaskEndDays,
        taskEndTime: bucket.taskEndTime || null,
        checklist: bucket.checklist || [],
        isDependent: bucket.isDependent || false,
        dependencyConfig: bucket.dependencyConfig,
        status: "Pending",
        isVisible: true,
      };

      let task;
      if (bucket.isRecurrent) {
        task = new RecurringTask({
          ...basePayload,
          frequency: bucket.frequency,
          weekDays: bucket.weekDays,
          endDate: bucket.endDate,
          attachmentFile: bucket.attachmentFile,
        });
      } else {
        task = new DelegationTask({
          ...basePayload,
          attachmentFile: bucket.attachmentFile,
        });
      }

      const conversation = await Conversations.create({
        taskId: task._id,
        taskType: task.taskType,
        participants: [assignedUser?._id, actorId].filter(Boolean),
      });

      task.conversationId = conversation._id;
      await task.save();

      const io = getIO();
      if (io) {
        io.to(String(assignedUser._id)).emit("notification", {
          type: "TASK_ASSIGNED",
          title: "New Task Assigned",
          description: `You received a new task "${task.title}"`,
          taskId: task._id,
          TaskId: task.TaskId,
        });
      }

      await Notifications.create({
        user: assignedUser._id,
        fromUser: actorId,
        type: "TASK_ASSIGNED",
        title: "New Task Assigned",
        description: `You received a new task "${task.title}"`,
        relatedId: task._id,
        taskId: task._id,
        conversationId: conversation._id,
      });

      if (assignedUser?.email) {
        const frontendUrl = `${process.env.BASE_URL}/my-day/mytasks?taskId=${task._id}`;
        const emailTemplate = taskAssignedTemplate({
          userName: assignedUser.name,
          taskId: task.TaskId,
          title: task.title,
          description: task.description,
          assignedBy: req.user?.name || "Manager",
          dueDate: task.dueDate
            ? new Date(task.dueDate).toLocaleDateString("en-IN", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              })
            : "N/A",
          frontendUrl,
        });

        sendEmail({
          to: assignedUser.email,
          subject: emailTemplate.subject,
          html: emailTemplate.html,
        }).catch((e) => console.error("Email Error:", e.message));
      }

      sendNotification({
        type: "TASK_ASSIGNED",
        task: task,
        actor: req.user,
        userId: assignedUser._id,
      }).catch((e) => console.error("Telegram Error:", e.message));

      createdTasks.push(task._id);
    }

    // =====================================================
    // 4. UPDATE BUCKET AS DISTRIBUTED & LOCK RE-ASSIGNMENT
    // =====================================================
    bucket.generatedTasks.push(...createdTasks);

    const existingAssignedIds = new Set(
      (bucket.assignedTargetUsers || []).map((uid) => String(uid)),
    );
    usersToAssign.forEach((u) => existingAssignedIds.add(String(u._id)));
    bucket.assignedTargetUsers = Array.from(existingAssignedIds);

    const distMap = new Map(
      (bucket.targetUserDistribution || []).map((entry) => [
        String(entry.user),
        entry,
      ]),
    );
    usersToAssign.forEach((u) => {
      distMap.set(String(u._id), {
        user: u._id,
        status: "Distributed",
        distributedAt: new Date(),
      });
    });
    bucket.targetUserDistribution = Array.from(distMap.values());
    bucket.distributionStatus = "Distributed";

    await bucket.save();

    return res.status(200).json({
      success: true,
      message: "Tasks distributed successfully",
      data: createdTasks,
    });
  } catch (err) {
    console.error("distributeTaskBucket Error:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to distribute task bucket",
    });
  }
};

// =======================================================
// DELETE BUCKET
// =======================================================
export const deleteTaskBucket = async (req, res) => {
  try {
    const { remark } = req.body;
    const bucketId = req.params.id;

    const userId = req.cookies.userId || req.user._id;

    // =====================================================
    // FIND BUCKET
    // =====================================================

    const bucket = await TaskBucket.findOne({
      _id: bucketId,
      isDeleted: {
        $ne: true,
      },
    });

    if (!bucket) {
      return res.status(404).json({
        success: false,
        message: "Bucket not found",
      });
    }

    // =====================================================
    // ONLY PENDING BUCKET CAN DELETE
    // =====================================================

    if (bucket.status !== "Pending") {
      return res.status(400).json({
        success: false,
        message: "Only pending buckets can be deleted",
      });
    }

    // =====================================================
    // CHECK GENERATED TASKS
    // =====================================================

    const completedTaskExists = await Task.exists({
      _id: {
        $in: bucket.generatedTasks || [],
      },

      status: "Completed",
    });

    if (completedTaskExists) {
      return res.status(400).json({
        success: false,
        message:
          "Some generated tasks are completed. Please delete those tasks first.",
      });
    }

    // =====================================================
    // SOFT DELETE
    // =====================================================

    bucket.isDeleted = true;

    bucket.deletedBy = userId;

    bucket.deleteRemark = remark;

    bucket.deletedAt = new Date();

    await bucket.save();

    // =====================================================
    // RESPONSE
    // =====================================================

    return res.status(200).json({
      success: true,
      message: "Bucket deleted successfully",
    });
  } catch (err) {
    console.log(err);

    return res.status(500).json({
      success: false,
      message: err.message || "Failed to delete bucket",
    });
  }
};

// =====================================================
//  GET REPORTING USERS
// =====================================================
export const getBucketReportingUsers = async (req, res) => {
  try {
    const { id } = req.params;
    const bucket = await TaskBucket.findById(id);

    // =====================================================
    // 1. FETCH ALL NON-DELETED USERS (EXCLUDING SUPER ROLE)
    // =====================================================
    let filter = {
      isDeleted: { $ne: true },
    };

    const superRole = await Role.findOne({
      name: { $regex: /^super$/i },
    }).select("_id");

    if (superRole) {
      filter.role = { $ne: superRole._id };
    }

    const users = await User.find(filter)
      .populate("role", "name displayName")
      .populate("reportingManager", "name")
      .populate("department", "name")
      .select("name email role reportingManager");

    const userIds = users.map((u) => u._id);

    // =====================================================
    // 2. CHECK TASKS EXISTENCE (ONLY FLAG PURPOSE)
    // =====================================================
    const tasks = await Task.find({
      bucketId: id,
      assignedTo: { $in: userIds },
    }).select("assignedTo bucketId status completedAt");

    // build map: userId -> has bucket task
    const bucketTaskMap = new Map();

    for (const task of tasks) {
      const userId = String(task.assignedTo);
      if (!bucketTaskMap.has(userId)) {
        bucketTaskMap.set(userId, {
          hasBucketTask: true,
          completedStatus: task.status || "Pending",
          completedAt: task.completedAt || null,
        });
      }
    }

    // =====================================================
    // 3. ATTACH TASK FLAGS TO USERS
    // =====================================================
    const result = users.map((user) => {
      const obj = user.toObject();
      const taskInfo = bucketTaskMap.get(String(user._id));
      obj.hasBucketTask = bucketTaskMap.has(String(user._id));
      obj.completedStatus = taskInfo ? taskInfo.completedStatus : "No Task";
      obj.completedAt = taskInfo ? taskInfo.completedAt : null;

      return obj;
    });

    // =====================================================
    // RESPONSE
    // =====================================================
    return res.status(200).json({
      success: true,
      count: result.length,
      data: result,
      isBucketComplete: bucket?.status === "Completed" || false,
    });
  } catch (err) {
    console.error(err);

    return res.status(500).json({
      success: false,
      message: err.message || "Failed to fetch bucket users",
    });
  }
};
export const completeTaskBucket = async (req, res) => {
  try {
    const { id } = req.params;
    const { remark } = req.body;
    const userId = req.cookies.userId || req.user._id;

    // =====================================================
    // GET BUCKET (Populate createdBy with Telegram fields)
    // =====================================================
    const bucket = await TaskBucket.findById(id).populate(
      "createdBy",
      "name email telegramChatId telegramNotificationsEnabled isDeleted isActive",
    );

    if (!bucket) {
      return res.status(404).json({
        success: false,
        message: "Bucket not found",
      });
    }

    // =====================================================
    // ALREADY COMPLETED
    // =====================================================
    if (bucket.status === "Completed") {
      return res.status(400).json({
        success: false,
        message: "Bucket already completed",
      });
    }

    // =====================================================
    // GET ALL RELATED TASKS
    // =====================================================
    const relatedTasks = await Task.find({
      bucketId: bucket._id,
    }).select("assignedTo status completedAt title");

    // =====================================================
    // CHECK ALL TASKS COMPLETED
    // =====================================================
    const incompleteTasks = relatedTasks.filter(
      (task) => task.status !== "Completed",
    );

    if (incompleteTasks.length > 0) {
      return res.status(400).json({
        success: false,
        message: "All reporting user tasks must be completed first",
      });
    }

    // =====================================================
    // COMPLETE BUCKET
    // =====================================================
    const completedTime = new Date();
    bucket.status = "Completed";
    bucket.completedBy = userId;
    bucket.completedAt = completedTime;
    bucket.remark = remark || "";

    await bucket.save();

    // =====================================================
    // COMPLETED USER
    // =====================================================
    const completedUser = await User.findById(userId).select("name email");

    // =====================================================
    // NOTIFICATIONS (SOCKET IO + DB + EMAIL + TELEGRAM)
    // =====================================================
    const creator = bucket.createdBy;
    const isDifferentUser =
      creator?._id && creator._id.toString() !== userId.toString();

    if (isDifferentUser && !creator.isDeleted && creator.isActive !== false) {
      const io = getIO();
      const formattedCompletedAt = completedTime.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      });

      // 1. Socket IO Realtime Notification
      if (io) {
        io.to(creator._id.toString()).emit("notification", {
          type: "BUCKET_COMPLETED",
          title: "Task Bucket Completed",
          description: `Bucket "${bucket.title}" (${bucket.bucketId}) has been completed.`,
          bucketId: bucket._id,
        });
      }

      // 2. Database In-App Notification
      await Notifications.create({
        user: creator._id,
        fromUser: userId,
        type: "BUCKET_COMPLETED",
        title: "Task Bucket Completed",
        description: `Bucket "${bucket.title}" (${bucket.bucketId}) completed by ${completedUser?.name || "User"}.`,
        relatedId: bucket._id,
      });

      // 3. Email Notification
      if (creator.email) {
        const frontendUrl = `${process.env.BASE_URL}/delegate/bucket-view`;
        const emailTemplate = bucketCompletedTemplate({
          bucketId: bucket.bucketId,
          bucketTitle: bucket.title,
          completedBy: completedUser?.name,
          completedAt: formattedCompletedAt,
          remark,
          frontendUrl,
        });

        sendEmail({
          to: creator.email,
          subject: emailTemplate.subject,
          html: emailTemplate.html,
        }).catch((e) => console.error("Bucket Email Error:", e.message));
      }

      // 4. Existing Notification Helper
      sendNotification({
        type: "BUCKET_COMPLETED",
        task: bucket,
        actor: completedUser,
        userId: creator._id,
      });
    }

    // =====================================================
    // RESPONSE
    // =====================================================
    return res.status(200).json({
      success: true,
      message: "Bucket completed successfully",
      data: bucket,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to complete bucket",
    });
  }
};

export const getAllTaskBuckets = async (req, res) => {
  try {
    // =====================================================
    // QUERY PARAMS
    // =====================================================

    const page = Math.max(Number(req.query.page) || 1, 1);

    const limit = Math.max(Number(req.query.limit) || 10, 1);

    const skip = (page - 1) * limit;

    const search = req.query.search?.trim() || "";

    const status = req.query.status?.trim() || "";

    // =====================================================
    // FILTER
    // =====================================================

    const filter = { isDeleted: false };

    // SEARCH
    if (search) {
      filter.$or = [
        {
          title: {
            $regex: search,
            $options: "i",
          },
        },

        {
          description: {
            $regex: search,
            $options: "i",
          },
        },

        {
          bucketId: {
            $regex: search,
            $options: "i",
          },
        },
      ];
    }

    // STATUS FILTER
    if (status && status !== "all") {
      filter.status = status;
    }

    // =====================================================
    // TOTAL COUNT
    // =====================================================

    const total = await TaskBucket.countDocuments(filter);

    // =====================================================
    // FETCH DATA
    // =====================================================

    const buckets = await TaskBucket.find(filter)
      // CREATED BY
      .populate({
        path: "createdBy",
        select: "name email",
      })

      // ROLE
      .populate({
        path: "targetRole",
        select: "name",
      })

      // TARGET USERS
      .populate({
        path: "targetUsers",
        select: "name email employeeId",
      })

      // ASSIGNED TARGET USERS
      .populate({
        path: "assignedTargetUsers",
        select: "name email employeeId",
      })

      // TARGET USER DISTRIBUTION USERS
      .populate({
        path: "targetUserDistribution.user",
        select: "name email employeeId",
      })

      // GENERATED TASKS
      .populate({
        path: "generatedTasks",
        select: "taskId title status assignedTo createdAt completedAt dueDate",
        populate: {
          path: "assignedTo",
          select: "name email employeeId",
        },
      })

      // COMPLETED BY
      .populate({
        path: "completedBy",
        select: "name email employeeId",
      })

      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    // =====================================================
    // EXTRA FORMATTED DATA
    // =====================================================

    const formattedBuckets = buckets.map((bucket) => {
      const totalUsers =
        bucket.assignmentMode === "Users"
          ? bucket.targetUsers?.length || 0
          : bucket.assignedTargetUsers?.length || 0;

      const distributedUsers =
        bucket.targetUserDistribution?.filter((u) => u.status === "Distributed")
          .length || 0;

      return {
        ...bucket,

        totalUsers,

        distributedUsers,

        pendingUsers: totalUsers - distributedUsers,
      };
    });

    // =====================================================
    // RESPONSE
    // =====================================================

    return res.status(200).json({
      success: true,

      message: "Task buckets fetched successfully",

      pagination: {
        total,

        page,

        limit,

        totalPages: Math.ceil(total / limit),

        hasNextPage: page * limit < total,

        hasPrevPage: page > 1,
      },

      data: formattedBuckets,
    });
  } catch (err) {
    console.error(err);

    return res.status(500).json({
      success: false,

      message: err.message || "Failed to fetch task buckets",
    });
  }
};
export const updateTaskBucket = async (req, res) => {
  try {
    const { id } = req.params;

    // =====================================================
    // FIND BUCKET
    // =====================================================

    const existingBucket = await TaskBucket.findById(id);

    if (!existingBucket) {
      return res.status(404).json({
        success: false,
        message: "Task bucket not found",
      });
    }

    // =====================================================
    // BLOCK UPDATE IF COMPLETED
    // =====================================================

    if (existingBucket.status === "Completed") {
      return res.status(400).json({
        success: false,
        message: "Completed bucket cannot be updated",
      });
    }

    // =====================================================
    // BODY
    // =====================================================

    const {
      title,
      description,

      assignmentMode,

      targetRole,
      targetUsers,

      startDate,
      taskEndDays,

      checklist,

      // dependency
      isDependent,
      taskDependent,
      startTimeSetting,
      isDependentFrequency,
      xValue,

      // recurrence
      isRecurrent,
      frequency,
      weekDays,
      endDate,

      remark,
    } = req.body;

    // =====================================================
    // BOOLEAN FIX
    // =====================================================

    const dependentEnabled = String(isDependent) === "true";

    const recurrentEnabled = String(isRecurrent) === "true";

    // =====================================================
    // VALIDATION
    // =====================================================

    if (!title?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Title required",
      });
    }

    if (!description?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Description required",
      });
    }

    // =====================================================
    // USERS
    // =====================================================

    let parsedUsers = [];

    if (assignmentMode === "Users") {
      parsedUsers =
        typeof targetUsers === "string" ? JSON.parse(targetUsers) : targetUsers;

      if (!Array.isArray(parsedUsers) || parsedUsers.length === 0) {
        return res.status(400).json({
          success: false,
          message: "Please select users",
        });
      }
    }

    // =====================================================
    // FILES
    // =====================================================

    let uploadedFiles = existingBucket.attachmentFile || [];

    if (req.files?.length > 0) {
      const newFiles = req.files.map(
        (file) => `${req.uploadFolder}/${file.filename}`,
      );

      uploadedFiles = [...uploadedFiles, ...newFiles];
    }

    // =====================================================
    // DISTRIBUTION USERS
    // =====================================================

    let distributionUsers = [];

    let assignedUsers = [];

    if (assignmentMode === "Users") {
      distributionUsers = parsedUsers.map((u) => ({
        user: u,
        status: "Pending",
        distributedAt: null,
      }));

      assignedUsers = parsedUsers;
    }

    if (assignmentMode === "Role") {
      const roleUsers = await User.find({
        role: targetRole,
      }).select("_id");

      assignedUsers = roleUsers.map((u) => u._id);

      distributionUsers = roleUsers.map((u) => ({
        user: u._id,
        status: "Pending",
        distributedAt: null,
      }));
    }

    // =====================================================
    // UPDATE DATA
    // =====================================================

    existingBucket.title = title.trim();

    existingBucket.description = description.trim();

    existingBucket.assignmentMode = assignmentMode;

    existingBucket.targetRole = assignmentMode === "Role" ? targetRole : null;

    existingBucket.targetUsers = assignmentMode === "Users" ? parsedUsers : [];

    existingBucket.assignedTargetUsers = assignedUsers;

    existingBucket.targetUserDistribution = distributionUsers;

    existingBucket.startDate =
      !dependentEnabled && startDate ? startDate : null;

    existingBucket.taskEndDays =
      !recurrentEnabled && taskEndDays ? Number(taskEndDays) : null;

    existingBucket.checklist = checklist ? JSON.parse(checklist) : [];

    // =====================================================
    // DEPENDENCY
    // =====================================================

    existingBucket.isDependent = dependentEnabled;

    existingBucket.dependencyConfig = dependentEnabled
      ? {
          taskDependent,

          startTimeSetting,

          isDependentFrequency,

          xValue: Number(xValue),
        }
      : {
          taskDependent: null,
          startTimeSetting: null,
          isDependentFrequency: null,
          xValue: null,
        };

    // =====================================================
    // RECURRENCE
    // =====================================================

    existingBucket.isRecurrent = recurrentEnabled;

    existingBucket.frequency = recurrentEnabled ? frequency : null;

    existingBucket.weekDays =
      recurrentEnabled && weekDays ? JSON.parse(weekDays) : [];

    existingBucket.endDate = recurrentEnabled && endDate ? endDate : null;

    // =====================================================
    // FILES
    // =====================================================

    existingBucket.attachmentFile = uploadedFiles;

    // =====================================================
    // REMARK
    // =====================================================

    existingBucket.remark = remark || "";

    // =====================================================
    // RESET STATUS
    // =====================================================

    existingBucket.distributionStatus = "Pending";

    // =====================================================
    // SAVE
    // =====================================================

    await existingBucket.save();

    // =====================================================
    // POPULATE
    // =====================================================

    await existingBucket.populate([
      {
        path: "createdBy",
        select: "name email",
      },
      {
        path: "targetUsers",
        select: "name email",
      },
      {
        path: "targetRole",
        select: "name",
      },
    ]);

    // =====================================================
    // RESPONSE
    // =====================================================

    return res.status(200).json({
      success: true,
      message: "Task bucket updated successfully",
      data: existingBucket,
    });
  } catch (err) {
    console.log(err);

    return res.status(500).json({
      success: false,
      message: err.message || "Failed to update task bucket",
    });
  }
};
export const getUndistributedTaskBuckets = handleAsync(async (req, res) => {
  const { search = "", includePartial = "true" } = req.query;

  const allowedDistributionStatuses =
    String(includePartial).toLowerCase() === "false"
      ? ["Pending"]
      : ["Pending", "Partially Distributed"];

  const filter = {
    isDeleted: { $ne: true },
    status: { $ne: "Completed" },
    distributionStatus: { $in: allowedDistributionStatuses },
  };

  if (search && String(search).trim() !== "") {
    const keyword = String(search).trim();
    filter.$or = [
      { bucketId: { $regex: keyword, $options: "i" } },
      { title: { $regex: keyword, $options: "i" } },
    ];
  }

  const buckets = await TaskBucket.find(filter)
    .select(
      "bucketId title description status distributionStatus assignmentMode targetRole targetUsers startDate taskEndDays isRecurrent frequency createdBy createdAt",
    )
    .populate("createdBy", "name employeeCode")
    .populate("targetRole", "name displayName")
    .populate("targetUsers", "name employeeCode")
    .sort({ createdAt: -1 })
    .lean();

  return res.status(200).json({
    success: true,
    count: buckets.length,
    data: buckets,
  });
});
