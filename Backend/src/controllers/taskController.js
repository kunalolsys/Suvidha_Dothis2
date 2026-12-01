import { Task, DelegationTask, RecurringTask } from "../models/Task.js";
import {
  isSameDay,
  isAfter,
  startOfDay,
  endOfDay,
  parseISO,
  format,
  addDays,
  addWeeks,
  differenceInCalendarDays,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
} from "date-fns";
import mongoose from "mongoose";
import AppError from "../utils/AppError.js";
import { handleAsync } from "../utils/handleAsync.js";
import path from "path";
import fs from "fs";
import { Holiday } from "../models/Holiday.js";
// The user needs to install this dependency: npm install json2csv
import { Parser } from "json2csv";
// The user needs to install this dependency: npm install csv-parser
import csv from "csv-parser";
import { Readable } from "stream";
import User from "../models/User.js";
import Department from "../models/Department.js";
import * as XLSX from "xlsx";
import Counter from "../models/Counter.js";
import DeleteTaskHistory from "../models/DeleteTaskHistory.js";
import {
  calculateActivationDate,
  nextWorkingShiftDate,
  isWorkingDay,
  addWorkingDays,
  addWorkingDaysHoliday,
  isHoliday,
  snapToShiftTime,
} from "../utils/dateCalculator.js";
import { createLog } from "./logController.js";
import ScheduleHolidayTask from "../models/ScheduleHolidayTask.js";
import FmsInstanceTask from "../models/FmsInstanceTask.js";
import Conversation from "../models/queries/Conversation.js";
import Notifications from "../models/queries/Notification.js";
import { getIO } from "../socket.js";
import * as threadController from "./queries/thread.js";
import Messages from "../models/queries/Message.js";
import ModuleSetting from "../models/ModuleSetting.js";
import WorkShift from "../models/WorkShift.js";
import TaskDelegationFlow from "../models/TaskDelegationFlow.js";
import Conversations from "../models/queries/Conversation.js";
import { taskReopenedEmail } from "../services/templates/reopenTaskTemplate.js";
import sendEmail from "../services/emailService.js";
import { taskCompletedTemplate } from "../services/templates/taskCompleteTemp.js";
import TaskBucket from "../models/TaskBucket.js";
import { generateRecurringTasks } from "../cron/assignRecurringTask.js";
import { taskAssignedTemplate } from "../services/templates/taskAssignedTemp.js";
import { sendNotification } from "../services/telegram/services/taskTelegramService.js";
import FmsInstance from "../models/FmsInstance.js";
import {
  calculateCalendarDurationWithShiftSnap,
  parseFrequencyToHours,
} from "../utils/fmsDateCalculator.js";
import moment from "moment";

// Helper: Parse Date to IST safely handling strings
function parseDateIST(dateStr) {
  if (
    !dateStr ||
    dateStr === "null" ||
    dateStr === "undefined" ||
    dateStr === ""
  ) {
    return null;
  }

  if (typeof dateStr === "string") {
    const ddMMyyyyMatch = dateStr.match(/^(\d{2})-(\d{2})-(\d{4})$/);

    if (ddMMyyyyMatch) {
      const [, day, month, year] = ddMMyyyyMatch;

      return new Date(Number(year), Number(month) - 1, Number(day));
    }

    const yyyyMMddMatch = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);

    if (yyyyMMddMatch) {
      const [, year, month, day] = yyyyMMddMatch;

      return new Date(Number(year), Number(month) - 1, Number(day));
    }
  }

  const parsed = new Date(dateStr);

  return isNaN(parsed.getTime()) ? null : parsed;
}

// Helper: Clean "null"/"undefined" strings from FormData
const cleanField = (val) => {
  if (
    val === "null" ||
    val === "undefined" ||
    val === "" ||
    val === null ||
    val === undefined
  ) {
    return null;
  }
  return val;
};
const normalizeDate = (dateVal) => {
  if (!dateVal) return null;

  const d = new Date(dateVal);
  d.setHours(0, 0, 0, 0);
  return d;
};

const calculateStatus = (task) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const start = normalizeDate(task.startDate);
  const due = normalizeDate(task.dueDate);

  // ✅ 1. Completed (always top priority)
  if (task.completeStatus === true) {
    return "Completed";
  }

  // 🔵 2. Upcoming (task not started yet)
  if (start && start.getTime() > today.getTime()) {
    return "Upcoming";
  }

  // 🔴 3. Overdue (deadline already passed)
  if (due && due.getTime() < today.getTime()) {
    return "Overdue";
  }

  // ⚠️ 4. Delayed (deadline is today)
  if (due && due.getTime() === today.getTime()) {
    return "Delayed";
  }

  // 🟢 5. Pending (active & within time)
  return "Pending";
};
const isTaskValidForToday = (task, today) => {
  if (task.taskType !== "RecurringTask") return true;

  const dayName = today
    .toLocaleDateString("en-US", { weekday: "long" })
    .toLowerCase();

  const date = today.getDate();
  const month = today.getMonth() + 1;

  const start = new Date(task.startDate);

  switch (task.frequency) {
    case "Daily":
      return true;

    case "Weekly":
      return task.weekDays?.includes(dayName);

    case "Monthly":
      return start.getDate() === date;

    // case "Quarterly":
    //    return start.getDate() === date && [1, 4, 7, 10].includes(month);
    case "Quarterly": {
      const startMonth = start.getMonth() + 1;

      const monthDiff =
        (today.getFullYear() - start.getFullYear()) * 12 + (month - startMonth);

      return monthDiff >= 0 && monthDiff % 3 === 0 && start.getDate() === date;
    }
    // case "Half Yearly":
    //    return start.getDate() === date && [1, 7].includes(month);

    case "Half Yearly": {
      const startMonth = start.getMonth() + 1;

      const monthDiff =
        (today.getFullYear() - start.getFullYear()) * 12 + (month - startMonth);

      return monthDiff >= 0 && monthDiff % 6 === 0 && start.getDate() === date;
    }
    case "Yearly":
      return start.getDate() === date && start.getMonth() + 1 === month;

    default:
      return false;
  }
};

export const createTask = handleAsync(async (req, res, next) => {
  const {
    assignedTo,
    title,
    description,
    departmentOfAssignToUser,
    startDate,
    dueDate,
    taskEndDays,
    checklist,
    frequency,
    weekDays,
    isDependent,
    parentTask,
    startTimeSetting,
    isDependentFrequency,
    xValue,
    isRecurrent,
    recurrenceFrequency,
    recurrenceEndDate,
    weekStartDay,
    repeatAfter,
    monthlyScheduleType,
    monthlyOccurrence,
    monthlyWeekDay,
    taskEndTime,
    // delegationFlowEnabled,
  } = req.body;

  // 1. Basic Validation
  if (!assignedTo || !title || !description?.trim()) {
    return next(
      new AppError("Required fields: assignedTo, title, description", 400),
    );
  }

  // --- PARSE ASSIGNEES ---
  let assigneeIds = [];
  try {
    if (
      typeof assignedTo === "string" &&
      (assignedTo.startsWith("[") || assignedTo.includes(","))
    ) {
      const parsed = JSON.parse(assignedTo);
      assigneeIds = Array.isArray(parsed) ? parsed : [assignedTo];
    } else {
      assigneeIds = [assignedTo];
    }
  } catch (e) {
    assigneeIds = [assignedTo];
  }

  const validAssigneeIds = assigneeIds.filter((id) =>
    mongoose.Types.ObjectId.isValid(id),
  );
  if (validAssigneeIds.length === 0) {
    return next(new AppError("Invalid User ID(s) provided", 400));
  }

  // 2. Parse Inputs & Flags
  const isRec = isRecurrent === "true" || isRecurrent === true;
  const isDep = isDependent === "true" || isDependent === true;
  const isActualToPlanned = isDep && startTimeSetting === "actual-to-planned";

  let parsedChecklist = [];
  if (checklist) {
    try {
      parsedChecklist =
        typeof checklist === "string"
          ? JSON.parse(checklist)
          : Array.isArray(checklist)
            ? checklist
            : [];
    } catch (error) {
      parsedChecklist = [];
    }
  }

  let parsedTaskEndDays = null;
  if (
    taskEndDays !== undefined &&
    taskEndDays !== null &&
    String(taskEndDays).trim() !== ""
  ) {
    const tmp = Number(taskEndDays);
    parsedTaskEndDays = Number.isFinite(tmp) ? tmp : null;
  }

  const dependencyData = {
    taskDependent: cleanField(parentTask),
    startTimeSetting: cleanField(startTimeSetting),
    isDependentFrequency: cleanField(isDependentFrequency),
    xValue:
      xValue && xValue !== "null" && xValue !== "" ? Number(xValue) : null,
  };

  const userId = req.cookies?.userId || req.user?._id || null;
  const createdTasks = [];

  // 3. LOOP PER ASSIGNEE - FMS ENGINE PIPELINE
  for (const assigneeId of validAssigneeIds) {
    const assignedUser =
      await User.findById(assigneeId).populate("assignShift");
    if (!assignedUser) {
      return next(new AppError(`User with ID ${assigneeId} not found`, 404));
    }

    const workShift = assignedUser.assignShift;
    if (!workShift) {
      return next(
        new AppError(`No workshift assigned to user ${assignedUser.name}`, 400),
      );
    }

    // Resolve Department Context
    let deptId = null;
    if (departmentOfAssignToUser) {
      deptId = departmentOfAssignToUser;
    } else if (assignedUser.department) {
      if (
        Array.isArray(assignedUser.department) &&
        assignedUser.department.length > 0
      ) {
        deptId = assignedUser.department[0]._id || assignedUser.department[0];
      } else if (typeof assignedUser.department === "object") {
        deptId = assignedUser.department._id || assignedUser.department;
      } else {
        deptId = assignedUser.department;
      }
    }

    let dates = { startDate: null, dueDate: null };

    // =========================================================================
    // 🟢 CASE A: PLANNED-TO-PLANNED DEPENDENT TASKS (EXACT FMS MATCHING)
    // =========================================================================
    if (isDep && dependencyData.taskDependent && !isActualToPlanned) {
      let parent = null;

      if (mongoose.Types.ObjectId.isValid(dependencyData.taskDependent)) {
        parent = await Task.findById(dependencyData.taskDependent)
          .populate("assignedTo")
          .lean();
      }

      if (!parent) {
        parent = await Task.findOne({
          TaskId: String(dependencyData.taskDependent),
        }).lean();
      }

      if (parent) {
        const assignedParentUser = await User.findById(
          parent.assignedTo,
        ).populate("assignShift");
        const parentWorkShift = assignedParentUser?.assignShift;
        const isSameShift =
          String(workShift?._id) === String(parentWorkShift?._id);

        const parentStart = parent.startDate || parent.plannedStartDate;
        const parentDue = parent.dueDate || parent.plannedDueDate;

        // Parent Due Date hi Child ka reference banega
        let taskStartDate = parentDue
          ? new Date(parentDue)
          : parentStart
            ? new Date(parentStart)
            : new Date();

        // Working Day / Shift Validation
        const isWorking = await isWorkingDay(taskStartDate, workShift, deptId);
        const isHoli = await isHoliday(taskStartDate, deptId);
        const shiftEnd = snapToShiftTime(taskStartDate, workShift, false);

        if (!isWorking || isHoli || taskStartDate >= shiftEnd || !isSameShift) {
          let nextDay = new Date(taskStartDate);
          if (taskStartDate >= shiftEnd) {
            nextDay.setDate(nextDay.getDate() + 1);
          }

          const nextWorkingShift = await nextWorkingShiftDate(
            nextDay,
            workShift._id,
            {},
            deptId,
          );

          taskStartDate = snapToShiftTime(nextWorkingShift, workShift, true);
        }

        // 🟢 FIX 1: Parse Frequency with Positive Value Guarantee
        const rawFreq = (
          dependencyData.isDependentFrequency || ""
        ).toLowerCase();
        const rawX = Math.abs(Number(dependencyData.xValue) || 0);
        const isDayFreq = rawFreq.includes("day") || rawFreq.includes("d");

        const freqParsed = {
          isDay: isDayFreq,
          value: rawX, // Always positive lag time for forward scheduling
        };

        // 🟢 FIX 2: Calculate Duration via FMS Engine
        const dueDateCalculated = await calculateCalendarDurationWithShiftSnap(
          taskStartDate,
          freqParsed,
          workShift._id,
          deptId,
        );

        dates = {
          startDate: taskStartDate,
          dueDate: dueDateCalculated,
        };

        console.log("✅ FMS DEPENDENCY RESOLVED:", {
          parentDue,
          childStart: dates.startDate,
          childDue: dates.dueDate,
          xValue: rawX,
          isDay: isDayFreq,
        });
      }
    }
    // =========================================================================
    // 🟢 CASE B: ACTUAL-TO-PLANNED (WAITING FOR PARENT)
    // =========================================================================
    else if (isActualToPlanned) {
      dates = { startDate: null, dueDate: null };
    }
    // =========================================================================
    // 🟢 CASE C: NON-DEPENDENT STANDARD TASK
    // =========================================================================
    else {
      const isMonthlyWeekWiseTask =
        isRec &&
        (frequency || recurrenceFrequency)?.toLowerCase() === "monthly" &&
        monthlyScheduleType === "week";

      if (isMonthlyWeekWiseTask && !cleanField(startDate)) {
        dates = {
          startDate: null,
          dueDate: null,
        };
      } else {
        let taskStartDate;

        // User Start Date Handling
        if (cleanField(startDate)) {
          taskStartDate = parseDateIST(startDate);
          if (
            taskStartDate.getHours() === 0 &&
            taskStartDate.getMinutes() === 0
          ) {
            taskStartDate = snapToShiftTime(taskStartDate, workShift, true);
          }
        } else {
          taskStartDate = new Date();
        }

        // Check Working Day / Holiday / Shift Bounds
        const isWorking = await isWorkingDay(taskStartDate, workShift, deptId);
        const isHoli = await isHoliday(taskStartDate, deptId);
        const shiftEnd = snapToShiftTime(taskStartDate, workShift, false);

        if (!isWorking || isHoli || taskStartDate >= shiftEnd) {
          let nextDay = new Date(taskStartDate);
          if (taskStartDate >= shiftEnd) {
            nextDay.setDate(nextDay.getDate() + 1);
          }

          const nextWorkingShift = await nextWorkingShiftDate(
            nextDay,
            workShift._id,
            {},
            deptId,
          );

          taskStartDate = snapToShiftTime(nextWorkingShift, workShift, true);
        }

        let calculatedDue = null;

        // 1. TaskEndDays diya gaya ho
        if (parsedTaskEndDays !== null && parsedTaskEndDays > 0) {
          const endDaysParsed = { isDay: true, value: parsedTaskEndDays };
          calculatedDue = await calculateCalendarDurationWithShiftSnap(
            taskStartDate,
            endDaysParsed,
            workShift._id,
            deptId,
          );
        }
        // 2. Direct Due Date di gayi ho
        else if (cleanField(dueDate)) {
          calculatedDue = parseDateIST(dueDate);
          if (
            calculatedDue.getHours() === 0 &&
            calculatedDue.getMinutes() === 0
          ) {
            calculatedDue = snapToShiftTime(calculatedDue, workShift, false);
          }
        }

        // Explicit taskEndTime (Agar front end se aaya ho)
        if (calculatedDue && taskEndTime) {
          const [hours, minutes] = taskEndTime.split(":").map(Number);
          calculatedDue.setHours(hours, minutes, 0, 0);
        }

        dates = {
          startDate: taskStartDate,
          dueDate: calculatedDue,
        };
      }
    }

    // TaskEndDays sync
    let calculatedTaskEndDays = parsedTaskEndDays;
    if (dates.startDate && dates.dueDate) {
      const startDay = new Date(dates.startDate);
      const dueDay = new Date(dates.dueDate);
      startDay.setHours(0, 0, 0, 0);
      dueDay.setHours(0, 0, 0, 0);

      const diffMs = dueDay.getTime() - startDay.getTime();
      calculatedTaskEndDays = Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1;
    }

    const commonFields = {
      title: title.trim(),
      description: description.trim(),
      assignedTo: assigneeId,
      assignedBy: userId,
      createdBy: userId,
      updatedBy: userId,
      isDependent: isDep,
      dependencyConfig: dependencyData,
      taskEndDays: calculatedTaskEndDays,
      startDate: dates.startDate,
      dueDate: dates.dueDate,
      plannedStartDate: dates.startDate,
      plannedDueDate: dates.dueDate,
      waitingForParent: isActualToPlanned,
      departmentOfAssignToUser: deptId,
      checklist: parsedChecklist,
    };

    // --- INSTANTIATE TASK MODEL DISCRIMINATOR ---
    let newTask;

    if (isRec) {
      let modelFrequency = frequency || recurrenceFrequency;
      const freqMap = {
        daily: "Daily",
        weekly: "Weekly",
        "bi-weekly": "Bi-weekly",
        fortnightly: "Fortnightly",
        monthly: "Monthly",
        quarterly: "Quarterly",
        "half-yearly": "Half Yearly",
        yearly: "Yearly",
      };
      modelFrequency = freqMap[modelFrequency?.toLowerCase()] || modelFrequency;

      if (!modelFrequency) {
        return next(
          new AppError("Frequency is required for recurring tasks", 400),
        );
      }

      let parsedWeekDays = [];
      if (weekDays) {
        let days = [];
        try {
          if (typeof weekDays === "string") {
            days = JSON.parse(weekDays);
          } else if (Array.isArray(weekDays)) {
            days = weekDays;
          }
        } catch (error) {
          if (typeof weekDays === "string") {
            days = weekDays
              .split(",")
              .map((d) => d.trim())
              .filter(Boolean);
          }
        }
        if (Array.isArray(days)) {
          parsedWeekDays = days.map((day) => day.toLowerCase());
        }
      }

      const isMonthlyWeekWise =
        modelFrequency === "Monthly" && monthlyScheduleType === "week";

      newTask = new RecurringTask({
        ...commonFields,
        frequency: modelFrequency,
        weekDays: parsedWeekDays,
        weekStartDay,
        repeatAfter,
        monthlyScheduleType:
          modelFrequency === "Monthly" ? monthlyScheduleType || "date" : "date",
        monthlyOccurrence: isMonthlyWeekWise
          ? String(monthlyOccurrence || "").toLowerCase() || null
          : null,
        monthlyWeekDay: isMonthlyWeekWise
          ? String(monthlyWeekDay || "").toLowerCase() || null
          : null,
        endDate: recurrenceEndDate,
        attachmentFile: req.files
          ? req.files.map((file) => `${req.uploadFolder}/${file.filename}`)
          : [],
      });
    } else {
      const delegationTaskEndTime =
        taskEndTime ||
        (commonFields.dueDate
          ? `${String(commonFields.dueDate.getHours()).padStart(2, "0")}:${String(
              commonFields.dueDate.getMinutes(),
            ).padStart(2, "0")}`
          : null);

      newTask = new DelegationTask({
        ...commonFields,
        taskEndTime: delegationTaskEndTime,
        status: calculateStatus({ ...commonFields, completeStatus: false }),
        attachmentFile: req.files
          ? req.files.map((file) => `${req.uploadFolder}/${file.filename}`)
          : [],
        taskDoneBy: null,
      });
    }

    newTask.isVisible = false;
    await newTask.save();
    await generateRecurringTasks(newTask._id);

    // Notifications & Email Trigger
    const emailTemplate = taskAssignedTemplate({
      userName: assignedUser.name,
      taskId: newTask.TaskId,
      title: newTask.title,
      description: newTask.description,
      dueDate: newTask.dueDate
        ? new Date(newTask.dueDate).toLocaleString("en-IN")
        : "N/A",
      assignedBy: req.user?.name,
    });

    sendEmail({
      to: assignedUser.email,
      subject: emailTemplate.subject,
      html: emailTemplate.html,
    });

    if (newTask.taskType === "DelegationTask" && !newTask.isDependent) {
      sendNotification({
        type: "TASK_ASSIGNED",
        task: newTask,
        actor: req.user,
      });
    }

    await createLog({
      action: "CREATE",
      module: "TASK",
      documentId: newTask._id,
      performedBy: req.cookies?.userId || req.user?._id || null,
      newData: newTask,
      message: `Task Created | Title: ${newTask.title} | ID: ${newTask.TaskId} | WorkShift: ${workShift.name} | Visible: ${newTask.isVisible}`,
    });

    createdTasks.push(newTask);
  }

  res.status(201).json({
    success: true,
    message: `${createdTasks.length} Task(s) created successfully`,
    data:
      createdTasks.length === 1
        ? normalizeTask(createdTasks[0])
        : createdTasks.map(normalizeTask),
  });
});

// ---------------------------------------------------------
// EXPORT TASKS
// ---------------------------------------------------------
const normalizeStatus = (status) => {
  if (!status) return status;

  const map = {
    pending: "Pending",
    completed: "Completed",
    delayed: "Delayed",
    upcoming: "Upcoming",
    overdue: "Overdue",
  };

  return map[status.toLowerCase()] || status;
};

export const exportTasks = handleAsync(async (req, res, next) => {
  const { format = "csv", tabType, assignedTo, status, search } = req.body;
  let filter = { isDeleted: { $ne: true } };

  // ✅ Apply same logic as frontend
  if (tabType === "one-time") {
    filter = {
      $or: [
        { taskType: "DelegationTask" },
        {
          $and: [
            { recurrenceFrequency: { $exists: false } },
            { taskType: { $ne: "RecurringTask" } },
          ],
        },
      ],
    };
  }

  if (tabType === "recurrence") {
    filter = {
      $or: [
        { taskType: "RecurringTask" },
        { recurrenceFrequency: { $exists: true, $ne: null } },
      ],
    };
  }
  if (search) {
    const searchQuery = {
      $or: [{ title: { $regex: search, $options: "i" } }, { TaskId: search }],
    };

    if (filter.$or) {
      filter = { $and: [filter, searchQuery] };
    } else {
      filter = searchQuery;
    }
  }
  // ✅ 2. Assigned To Filter
  if (assignedTo && assignedTo !== "all") {
    if (Array.isArray(assignedTo)) {
      // multiple users
      filter.assignedTo = { $in: assignedTo };
    } else {
      // single user
      filter.assignedTo = { $in: [assignedTo] };
    }
  }

  // ✅ 3. Status Filter
  if (status && status !== "all") {
    const formattedStatus = normalizeStatus(status);

    // support single OR multiple
    if (Array.isArray(formattedStatus)) {
      filter.status = { $in: formattedStatus };
    } else {
      filter.status = formattedStatus;
    }
  }

  const tasks = await Task.find(filter)
    .populate("assignedTo", "name email")
    .populate("departmentOfAssignToUser", "name")
    .populate("assignedBy", "name email")
    .lean();

  if (tasks.length === 0) {
    return next(new AppError("No tasks to export", 404));
  }

  const fields = [
    { label: "Task ID", value: "TaskId" },
    { label: "Title", value: "title" },
    { label: "Description", value: "description" },
    { label: "Status", value: "status" },
    { label: "Assigned To Name", value: "assignedTo.name" },
    { label: "Assigned To Email", value: "assignedTo.email" },
    { label: "Assigned By Name", value: "assignedBy.name" },
    { label: "Assigned By Email", value: "assignedBy.email" },
    { label: "Department", value: "departmentOfAssignToUser.name" },
    { label: "Start Date", value: "startDate" },
    { label: "Due Date", value: "dueDate" },
    { label: "Task Type", value: "taskType" },
    { label: "Frequency", value: "frequency" },
  ];

  const processedTasks = tasks.map((task) => {
    let flatTask = {};
    fields.forEach((field) => {
      // Manual nesting resolver
      if (field.value.includes(".")) {
        const keys = field.value.split(".");
        flatTask[field.label] = keys.reduce(
          (obj, key) => (obj && obj[key] !== "undefined" ? obj[key] : ""),
          task,
        );
      } else {
        flatTask[field.label] = task[field.value];
      }
    });
    return flatTask;
  });

  if (format === "xlsx") {
    const ws = XLSX.utils.json_to_sheet(processedTasks);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Tasks");
    const buffer = XLSX.write(wb, { bookType: "xlsx", type: "buffer" });

    res.header(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.attachment("tasks.xlsx");
    res.send(buffer);
  } else {
    const json2csvParser = new Parser({ fields: fields.map((f) => f.label) });
    const csv = json2csvParser.parse(processedTasks);

    res.header("Content-Type", "text/csv");
    res.attachment("tasks.csv");
    res.send(csv);
  }
});

// ---------------------------------------------------------
// GET ALL TASKS FOR DASHBOARD
// ---------------------------------------------------------
export const getAllTasksWithStats = async (req, res) => {
  try {
    const { filterType, userId, role: rawRole } = req.body;
    const role = rawRole ? rawRole.toLowerCase().replace(/\s+/g, "") : "";

    const now = new Date();
    const todayStart = startOfDay(now);
    const todayEnd = endOfDay(now);
    const todayRange = { $gte: todayStart, $lte: todayEnd };

    let dateRange = null;

    // 👉 TODAY (jinki dueDate aaj hai)
    if (filterType === "today") {
      dateRange = todayRange;
    }

    // 👉 THIS WEEK (Monday Start — jinki dueDate is week mein padti hai)
    if (filterType === "week") {
      const weekStart = startOfWeek(now, { weekStartsOn: 1 });
      const weekEnd = endOfWeek(now, { weekStartsOn: 1 });
      dateRange = { $gte: weekStart, $lte: weekEnd };
    }

    // 👉 THIS MONTH (jinki dueDate is month mein padti hai)
    if (filterType === "month") {
      const monthStart = startOfMonth(now);
      const monthEnd = endOfMonth(now);
      dateRange = { $gte: monthStart, $lte: monthEnd };
    }

    // =========================
    // ⚙️ PARALLEL MODULE ENABLE CHECK
    // =========================
    const moduleSettingsPromise = ModuleSetting.find({
      moduleKey: { $in: ["FMS_ENGINE", "DO_THIS2"] },
    })
      .select("moduleKey isEnabled")
      .lean();

    // =========================
    // 👥 ROLE BASED FILTER
    // =========================
    const andConditions = [];

    if (
      role === "admin" ||
      role === "owner" ||
      role === "pc" ||
      role === "delegator"
    ) {
      // Full access → no restriction
    } else if (role === "sr.manager" || role === "srmanager") {
      const srManagerId = new mongoose.Types.ObjectId(userId);

      const managers = await User.find({ reportingManager: srManagerId })
        .select("_id")
        .lean();
      const managerIds = managers.map((m) => m._id);

      const members =
        managerIds.length > 0
          ? await User.find({ reportingManager: { $in: managerIds } })
              .select("_id")
              .lean()
          : [];
      const memberIds = members.map((m) => m._id);

      const allIds = [srManagerId, ...managerIds, ...memberIds];

      andConditions.push({
        $or: [{ assignedBy: { $in: allIds } }, { assignedTo: { $in: allIds } }],
      });
    } else if (role === "manager") {
      const managerId = new mongoose.Types.ObjectId(userId);

      const memberUsers = await User.find({ reportingManager: managerId })
        .populate("role", "name")
        .select("_id role")
        .lean();

      const memberIds = memberUsers
        .filter((u) => u.role?.name === "Member" || u.role?.name === "Employee")
        .map((u) => u._id);

      const allIds = [managerId, ...memberIds];

      andConditions.push({
        $or: [{ assignedBy: { $in: allIds } }, { assignedTo: { $in: allIds } }],
      });
    } else {
      // 👤 Member
      if (userId) {
        andConditions.push({
          assignedTo: new mongoose.Types.ObjectId(userId),
        });
      }
    }

    const moduleSettings = await moduleSettingsPromise;

    const isModuleEnabled = (key) => {
      const mod = moduleSettings.find((m) => m.moduleKey === key);
      return mod ? mod.isEnabled : true;
    };

    const isFmsEnabled = isModuleEnabled("FMS_ENGINE");
    const isDoThisEnabled = isModuleEnabled("DO_THIS2");

    // =========================
    // 🧠 DO_THIS TASK BASE & FILTERED MATCH
    // =========================
    const baseTaskFilter = {
      taskType: { $ne: "RecurringTask" },
      isDeleted: { $ne: true },
      ...(andConditions.length > 0 && { $and: andConditions }),
    };

    const filter = {
      ...baseTaskFilter,
      ...(dateRange && { dueDate: dateRange }),
    };

    const todayTaskFilter = {
      ...baseTaskFilter,
      dueDate: todayRange,
    };

    // =========================
    // 🧩 FMS TASK BASE & FILTERED MATCH
    // =========================
    const baseFmsFilter = {
      isTerminated: { $ne: true },
      status: { $nin: ["Terminated"] },
    };

    if (andConditions.length > 0) {
      baseFmsFilter.$and = andConditions.map((cond) => {
        if (cond.$or) {
          return {
            $or: cond.$or.map((c) => ({
              ...(c.assignedBy && { updatedBy: c.assignedBy }),
              ...(c.assignedTo && { assignedTo: c.assignedTo }),
            })),
          };
        }
        return cond;
      });
    }

    const fmsFilter = {
      ...baseFmsFilter,
      ...(dateRange && { plannedEndDate: dateRange }),
    };

    const todayFmsFilter = {
      ...baseFmsFilter,
      plannedEndDate: todayRange,
    };

    // =========================
    // 🚀 ULTRA-FAST PARALLEL AGGREGATION & TODAY COUNTS
    // =========================
    const [taskStats, fmsStats, todayDoThisCount, todayFmsCount] =
      await Promise.all([
        isDoThisEnabled
          ? Task.aggregate([
              { $match: filter },
              { $group: { _id: "$status", count: { $sum: 1 } } },
            ])
          : Promise.resolve([]),

        isFmsEnabled
          ? FmsInstanceTask.aggregate([
              { $match: fmsFilter },
              { $group: { _id: "$status", count: { $sum: 1 } } },
            ])
          : Promise.resolve([]),

        isDoThisEnabled
          ? Task.countDocuments(todayTaskFilter)
          : Promise.resolve(0),

        isFmsEnabled
          ? FmsInstanceTask.countDocuments(todayFmsFilter)
          : Promise.resolve(0),
      ]);

    const statusCounts = {
      Pending: 0,
      Completed: 0,
      Delayed: 0,
      Upcoming: 0,
      Overdue: 0,
    };

    let total = 0;

    for (const item of [...taskStats, ...fmsStats]) {
      total += item.count;
      if (Object.prototype.hasOwnProperty.call(statusCounts, item._id)) {
        statusCounts[item._id] += item.count;
      }
    }

    const todayCount = todayDoThisCount + todayFmsCount;

    return res.status(200).json({
      success: true,
      total,
      todayCount,
      counts: statusCounts,
    });
  } catch (error) {
    console.error("Error in getAllTasksWithStats:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch task stats",
    });
  }
};

//**for my task listing - FIXED taskType filtering */
const getNextWorkingDate = async (date, workShift, userId = null) => {
  let adjustedDate = startOfDay(date);

  while (true) {
    const holiday = await isHoliday(adjustedDate, userId);

    const working = await isWorkingDay(adjustedDate, workShift, userId);

    if (!holiday && working) {
      return adjustedDate;
    }

    adjustedDate = addDays(adjustedDate, 1);
  }
};
export const filterTasks = handleAsync(async (req, res) => {
  const {
    userId,
    page = 1,
    limit = 10,
    search,
    filters = {},
    creatorOrAssignorId,
    departmentId,
    createdBy,
    assignedBy,
    startDate,
    endDate,
    sortBy = "createdAt", // 🟢 Default sort field
    sortOrder = "desc", // 🟢 Default sort direction ('asc' or 'desc')
  } = req.body;

  // 🟢 Allowed Sort Fields Mapping
  const allowedSortFields = {
    startDate: "startDate",
    dueDate: "dueDate",
    completedAt: "completedAt",
    status: "status",
    createdAt: "createdAt",
  };
  const targetSortField = allowedSortFields[sortBy] || "createdAt";
  const sortDirection = sortOrder === "asc" ? 1 : -1;
  const mongoSort = { [targetSortField]: sortDirection };
  const isDateField = [
    "startDate",
    "dueDate",
    "completedAt",
    "createdAt",
  ].includes(targetSortField);

  const skip = (page - 1) * limit;

  const { stat, taskCategory, status, taskType } = filters;

  const query = { isDeleted: { $ne: true } };
  const andConditions = [];

  const now = new Date(); // 🟢 Exact current timestamp
  const todayStart = startOfDay(now);
  const todayEnd = endOfDay(now);

  if (creatorOrAssignorId) {
    andConditions.push({
      $or: [
        { createdBy: creatorOrAssignorId },
        { assignedBy: creatorOrAssignorId },
      ],
    });
  } else {
    if (departmentId && mongoose.Types.ObjectId.isValid(departmentId)) {
      const usersInDept = await User.find({ department: departmentId }).select(
        "_id",
      );
      const userIds = usersInDept.map((u) => u._id);

      if (userId && mongoose.Types.ObjectId.isValid(userId)) {
        if (userIds.some((id) => id.equals(userId))) {
          andConditions.push({ assignedTo: userId });
        } else {
          return res.status(200).json({
            success: true,
            data: [],
            totalTasks: 0,
          });
        }
      } else {
        andConditions.push({ assignedTo: { $in: userIds } });
      }
    } else if (userId && mongoose.Types.ObjectId.isValid(userId)) {
      andConditions.push({ assignedTo: userId });
    }

    if (createdBy) {
      andConditions.push({ createdBy });
    }
  }

  // 🔍 SEARCH
  if (search && search.trim()) {
    const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    andConditions.push({
      $or: [
        { title: { $regex: escapedSearch, $options: "i" } },
        { TaskId: { $regex: escapedSearch, $options: "i" } },
        { description: { $regex: escapedSearch, $options: "i" } },
      ],
    });
  }

  // 📊 STAT FILTER (🟢 FIXED STANDARD TASK OVERDUE FILTER)
  // if (stat === "overdue") {
  //   andConditions.push({
  //     $or: [
  //       { status: "Overdue" },
  //       {
  //         dueDate: { $lt: now },
  //         status: { $nin: ["Completed", "Stopped", "Not Done"] },
  //       },
  //       {
  //         endDate: { $lt: now },
  //         status: { $nin: ["Completed", "Stopped", "Not Done"] },
  //       },
  //     ],
  //   });
  // }
  // if (stat === "dueToday") {
  //   andConditions.push({
  //     dueDate: { $gte: todayStart, $lte: todayEnd },
  //   });
  // }

  // if (stat === "completed") {
  //   query.status = "Completed";
  // }
  // if (stat === "pending") {
  //   query.status = "Pending";
  // }

  // // 📌 TAB CATEGORY
  // if (!stat) {
  //   if (taskCategory === "today_backlog") {
  //     const start = startOfDay(new Date());
  //     const end = endOfDay(new Date());
  //     andConditions.push({
  //       status: { $in: ["Pending", "Delayed", "Overdue"] },
  //     });
  //     andConditions.push({
  //       taskType: "DelegationTask",
  //     });
  //     andConditions.push({
  //       startDate: { $gte: start, $lte: end },
  //     });
  //   }

  //   if (taskCategory === "upcoming") {
  //     query.status = "Upcoming";
  //   }

  //   if (taskCategory === "completed") {
  //     query.status = "Completed";
  //   }
  // }
  // 📊 STAT FILTER (Due Date based)
  if (stat === "overdue") {
    andConditions.push({
      dueDate: { $lt: now },
      status: { $nin: ["Completed", "Stopped", "Not Done"] },
    });
  }

  if (stat === "dueToday" || stat === "today") {
    andConditions.push({
      dueDate: { $gte: todayStart, $lte: todayEnd },
    });
  }

  if (stat === "completed") {
    query.status = "Completed";
  }

  if (stat === "pending") {
    query.status = "Pending";
  }

  // 📌 TAB CATEGORY (Due Date based)
  if (!stat) {
    if (taskCategory === "today_backlog" || taskCategory === "today") {
      andConditions.push({
        status: { $in: ["Pending", "Delayed", "Overdue"] },
        dueDate: { $gte: todayStart, $lte: todayEnd },
      });
    }

    if (taskCategory === "upcoming") {
      andConditions.push({
        dueDate: { $gt: todayEnd },
        status: { $nin: ["Completed", "Stopped", "Not Done"] },
      });
    }

    if (taskCategory === "overdue") {
      andConditions.push({
        dueDate: { $lt: now },
        status: { $nin: ["Completed", "Stopped", "Not Done"] },
      });
    }

    if (taskCategory === "completed") {
      query.status = "Completed";
    }
  }
  // 📊 STATUS FILTER
  if (status && status !== "all") {
    query.status = status;
  }

  // 🔁 TASK TYPE
  if (taskType === "RecurringTask") {
    query.taskType = "DelegationTask";
    query.frequency = {
      $exists: true,
      $ne: null,
    };
  } else if (taskType === "DelegationTask") {
    query.taskType = "DelegationTask";
    query.$or = [{ frequency: { $exists: false } }, { frequency: null }];
  } else if (taskType === "All") {
    query.taskType = "DelegationTask";
  } else if (taskType === "recurring") {
    query.taskType = "RecurringTask";
  } else {
    query.taskType = { $ne: "RecurringTask" };
  }

  // 📅 DATE RANGE FILTER
  if (startDate || endDate) {
    const filter = {};

    if (startDate) {
      filter.$gte = startOfDay(parseISO(startDate));
    }

    if (endDate) {
      filter.$lte = endOfDay(parseISO(endDate));
    }

    andConditions.push({
      startDate: filter,
    });

    andConditions.push({
      dueDate: filter,
    });
  }

  // ✅ MERGE CONDITIONS
  if (andConditions.length > 0) {
    query.$and = andConditions;
  }

  if (query.status !== "Upcoming" && taskType !== "All") {
    andConditions.push({
      isVisible: true,
    });
  }

  // MODULE ENABLE CHECK
  const moduleSettings = await ModuleSetting.find({
    moduleKey: { $in: ["FMS_ENGINE", "DO_THIS2"] },
  }).lean();

  const isModuleEnabled = (key) => {
    const mod = moduleSettings.find((m) => m.moduleKey === key);
    return mod ? mod.isEnabled : true;
  };

  const isFmsEnabled = isModuleEnabled("FMS_ENGINE");
  const isDoThisEnabled = isModuleEnabled("DO_THIS2");

  // 🟢 ORIGINAL Task.find(query) — Keeps Mongoose ObjectId casting intact
  const [tasks, total] = await Promise.all([
    isDoThisEnabled
      ? Task.find(query)
          .populate("assignedTo", "name email department assignShift")
          .populate("assignedBy", "name email")
          .populate("departmentOfAssignToUser", "name")
          .populate("dependencyConfig.taskDependent", "title")
          .sort(mongoSort)
          .lean()
      : Promise.resolve([]),

    isDoThisEnabled ? Task.countDocuments(query) : Promise.resolve(0),
  ]);

  // RECURRING TEMPLATES
  const recurringQuery = {
    taskType: "RecurringTask",
  };

  if (andConditions.length > 0) {
    recurringQuery.$and = andConditions.filter((cond) => {
      return !(cond.startDate || cond.dueDate);
    });
  }

  const recurringTemplates = isDoThisEnabled
    ? await Task.find({
        ...recurringQuery,
        taskType: "RecurringTask",
        assignedTo: userId,
        startDate: { $exists: true },
        frequency: { $ne: "Daily" },
      })
        .populate("assignedTo", "name email department assignShift")
        .populate("assignedBy", "name email")
        .populate("departmentOfAssignToUser", "name")
        .populate("dependencyConfig.taskDependent", "title")
        .lean()
    : [];

  const recurringIds = recurringTemplates.map((t) => t._id);

  const existingInstances = await Task.find({
    recurrenceTaskId: { $in: recurringIds },
    taskType: "DelegationTask",
  }).select("recurrenceTaskId startDate");

  const existingMap = new Map();
  existingInstances.forEach((task) => {
    const key = `${task.recurrenceTaskId}_${format(
      startOfDay(task.startDate),
      "yyyy-MM-dd",
    )}`;
    existingMap.set(key, true);
  });

  const getNextOccurrence = async (template, existingMap) => {
    const today = startOfDay(new Date());

    const searchDays =
      template.frequency === "Yearly"
        ? 366
        : template.frequency === "Half Yearly"
          ? 366
          : template.frequency === "Quarterly"
            ? 366
            : 120;

    const activationDate = startOfDay(new Date(template.startDate));
    let searchDate = today > activationDate ? today : activationDate;

    const templateEndDate = template.endDate
      ? endOfDay(new Date(template.endDate))
      : null;

    const workShift = await WorkShift.findById(
      template.assignedTo?.assignShift,
    );

    const targetUserId =
      template.departmentOfAssignToUser?._id ||
      template.departmentOfAssignToUser ||
      template.assignedTo?._id ||
      template.assignedTo;

    for (let i = 0; i < searchDays; i++) {
      let date = addDays(searchDate, i);

      if (templateEndDate && date > templateEndDate) {
        break;
      }

      let isValid = false;

      if (template.frequency === "Daily") {
        isValid = true;
      } else if (template.frequency === "Weekly") {
        const currentDay = format(date, "EEEE").toLowerCase();
        isValid = template.weekDays?.includes(currentDay);
      } else if (template.frequency === "Bi-weekly") {
        const weekDays = [
          "sunday",
          "monday",
          "tuesday",
          "wednesday",
          "thursday",
          "friday",
          "saturday",
        ];

        const startIndex = weekDays.indexOf(
          template.weekStartDay?.toLowerCase(),
        );

        if (startIndex === -1) {
          isValid = false;
        } else {
          const repeatAfter = Number(template.repeatAfter || 0);
          const currentIndex = date.getDay();

          if (currentIndex === startIndex) {
            isValid = true;
          } else {
            const secondIndex = (startIndex + repeatAfter) % 7;
            isValid = currentIndex === secondIndex;
          }
        }
      } else if (template.frequency === "Fortnightly") {
        const currentDay = format(date, "EEEE").toLowerCase();
        const daysDiff = differenceInCalendarDays(date, activationDate);

        isValid =
          daysDiff >= 0 &&
          daysDiff % 14 === 0 &&
          template.weekDays?.includes(currentDay);
      } else if (template.frequency === "Monthly") {
        isValid = date.getDate() === activationDate.getDate();
      } else if (template.frequency === "Quarterly") {
        const monthsDiff =
          (date.getFullYear() - activationDate.getFullYear()) * 12 +
          (date.getMonth() - activationDate.getMonth());

        isValid =
          monthsDiff >= 0 &&
          monthsDiff % 3 === 0 &&
          date.getDate() === activationDate.getDate();
      } else if (template.frequency === "Half Yearly") {
        const monthsDiff =
          (date.getFullYear() - activationDate.getFullYear()) * 12 +
          (date.getMonth() - activationDate.getMonth());

        isValid =
          monthsDiff >= 0 &&
          monthsDiff % 6 === 0 &&
          date.getDate() === activationDate.getDate();
      } else if (template.frequency === "Yearly") {
        isValid =
          date.getMonth() === activationDate.getMonth() &&
          date.getDate() === activationDate.getDate();
      }

      if (!isValid) continue;

      const isHolidayDate = await isHoliday(date, targetUserId);
      const isWorking = await isWorkingDay(date, workShift, targetUserId);

      if (isHolidayDate || !isWorking) {
        if (template.frequency === "Weekly") continue;
        date = await getNextWorkingDate(date, workShift, targetUserId);
      }

      const key = `${template._id}_${format(startOfDay(date), "yyyy-MM-dd")}`;

      if (existingMap.has(key)) continue;

      return date;
    }

    return null;
  };

  const futureRecurring = await Promise.all(
    recurringTemplates.map(async (template) => {
      const nextOccurrence = await getNextOccurrence(template, existingMap);

      if (!nextOccurrence) return null;

      return {
        ...template,
        originalTaskType: template.taskType,
        taskType: "FutureRecurringTask",
        displayTaskType: "DelegationTask",
        startDate: nextOccurrence,
        dueDate: nextOccurrence,
        status: "Upcoming",
        isVirtualRecurring: true,
      };
    }),
  );

  let filteredRecurring = futureRecurring.filter(Boolean);

  if (startDate || endDate) {
    const startBoundary = startDate ? startOfDay(parseISO(startDate)) : null;
    const endBoundary = endDate ? endOfDay(parseISO(endDate)) : null;

    filteredRecurring = futureRecurring.filter((task) => {
      const taskDate = new Date(task.virtualNextOccurrence || task.startDate);

      if (startBoundary && taskDate < startBoundary) return false;
      if (endBoundary && taskDate > endBoundary) return false;

      return true;
    });
  }

  let finalVirtualRecurring = filteredRecurring;

  if (status && status !== "all") {
    finalVirtualRecurring = finalVirtualRecurring.filter(
      (task) => task.status === status,
    );
  }

  if (taskType) {
    finalVirtualRecurring = finalVirtualRecurring.filter(
      (task) => task.taskType === taskType || task.isVirtualRecurring,
    );
  }

  if (search && search.trim()) {
    const q = search.trim().toLowerCase();
    finalVirtualRecurring = finalVirtualRecurring.filter(
      (task) =>
        task.title?.toLowerCase().includes(q) ||
        task.TaskId?.toLowerCase().includes(q),
    );
  }

  // FMS TASKS QUERY
  const fmsQuery = {};

  if (creatorOrAssignorId) {
    fmsQuery.$or = [
      { updatedBy: creatorOrAssignorId },
      { assignedTo: creatorOrAssignorId },
    ];
  } else if (departmentId) {
    const usersInDept = await User.find({ department: departmentId }).select(
      "_id",
    );
    fmsQuery.assignedTo = { $in: usersInDept.map((u) => u._id) };
  } else if (userId) {
    fmsQuery.assignedTo = userId;
  }
  if (createdBy) fmsQuery.updatedBy = createdBy;

  if (search && search.trim()) {
    const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    fmsQuery.$and = fmsQuery.$and || [];
    fmsQuery.$and.push({
      $or: [
        { description: { $regex: escapedSearch, $options: "i" } },
        { taskId: { $regex: escapedSearch, $options: "i" } },
      ],
    });
  }

  if (status && status !== "all") fmsQuery.status = status;

  if (startDate || endDate) {
    const dateFilter = {};
    if (startDate) dateFilter.$gte = startOfDay(parseISO(startDate));
    if (endDate) dateFilter.$lte = endOfDay(parseISO(endDate));
    fmsQuery.$or = [
      { plannedStartDate: dateFilter },
      { plannedDueDate: dateFilter },
    ];
  }

  // 📊 STAT FILTER (🟢 FIXED FMS TASK OVERDUE FILTER)
  if (stat === "overdue") {
    fmsQuery.$or = [
      { status: "Overdue" },
      {
        plannedDueDate: { $lt: now },
        status: { $nin: ["Completed", "Stopped", "Not Done"] },
      },
    ];
  }

  if (stat === "dueToday") {
    fmsQuery.plannedDueDate = { $gte: todayStart, $lte: todayEnd };
  }

  if (stat === "completed") {
    fmsQuery.status = "Completed";
  }

  if (stat === "pending") {
    fmsQuery.status = "Pending";
  }

  if (!stat) {
    if (taskCategory === "today_backlog") {
      const start = startOfDay(new Date());
      const end = endOfDay(new Date());

      fmsQuery.status = { $in: ["Pending", "Delayed", "Overdue"] };
      fmsQuery.plannedStartDate = { $gte: start, $lte: end };
    }

    if (taskCategory === "upcoming") {
      fmsQuery.status = "Upcoming";
    }

    if (taskCategory === "completed") {
      fmsQuery.status = "Completed";
    }
  }

  if (taskCategory !== "upcoming" && status && status !== "all") {
    fmsQuery.status = status;
  }

  const [fmsTasks, fmsTotal] = await Promise.all([
    isFmsEnabled
      ? FmsInstanceTask.find(fmsQuery)
          .populate("assignedTo", "name email department assignShift")
          .populate("assignedBy", "name email")
          .populate("updatedBy", "name email")
          .populate("departmentOfAssignToUser", "name")
          .sort({ createdAt: -1 })
          .lean()
      : Promise.resolve([]),
    isFmsEnabled
      ? FmsInstanceTask.countDocuments(fmsQuery)
      : Promise.resolve(0),
  ]);

  const mappedFmsTasks = isFmsEnabled
    ? fmsTasks.map((task) => ({
        ...task,
        _id: task._id,
        TaskId: task.taskId,
        title: task.description,
        description: task.description,
        startDate: task.plannedStartDate,
        dueDate: task.plannedDueDate,
        status: task.status,
        assignedTo: task.assignedTo,
        assignedBy: task.assignedBy || null,
        departmentOfAssignToUser: task.departmentOfAssignToUser,
        taskType: "FmsInstanceTask",
        isVisible: task.isVisible,
        checklist: task.checklist || [],
        createdAt: task.createdAt,
      }))
    : [];

  // 🟢 Proper chronological sorting (null/missing dates always at bottom)
  const sortList = (list) =>
    list.sort((a, b) => {
      if (isDateField) {
        const rawA = a[targetSortField];
        const rawB = b[targetSortField];

        const timeA = rawA ? new Date(rawA).getTime() : NaN;
        const timeB = rawB ? new Date(rawB).getTime() : NaN;

        const isValidA = !Number.isNaN(timeA);
        const isValidB = !Number.isNaN(timeB);

        if (!isValidA && !isValidB) {
          return new Date(b.createdAt) - new Date(a.createdAt);
        }
        if (!isValidA) return 1;
        if (!isValidB) return -1;

        if (timeA !== timeB) {
          return (timeA - timeB) * sortDirection;
        }
        return new Date(b.createdAt) - new Date(a.createdAt);
      }

      const valA = String(a[targetSortField] || "").toLowerCase();
      const valB = String(b[targetSortField] || "").toLowerCase();
      const cmp = valA.localeCompare(valB);
      if (cmp !== 0) return cmp * sortDirection;

      return new Date(b.createdAt) - new Date(a.createdAt);
    });

  let allTasks = sortList([...tasks]);

  const totalTasks = allTasks.length;
  const paginatedTasks = allTasks.slice(skip, skip + Number(limit));

  let recurringResponse = [];
  const shouldShowFutureRecurring =
    taskCategory === "upcoming" && (!taskType || taskType === "RecurringTask");

  if (shouldShowFutureRecurring) {
    recurringResponse = sortList([...finalVirtualRecurring]);
  }

  res.json({
    success: true,
    data: paginatedTasks,
    upcomingRecurringTasks: isDoThisEnabled ? recurringResponse : [],
    totalTasks: totalTasks,
    currentPage: page,
    totalPages: Math.ceil(totalTasks / limit),
  });
});
export const filterFMSTasks = handleAsync(async (req, res) => {
  const {
    userId,
    role,
    page = 1,
    limit = 10,
    search,
    filters = {},
    creatorOrAssignorId,
    departmentId,
    createdBy,
    assignedBy,
    startDate,
    endDate,
  } = req.body;

  const skip = (page - 1) * limit;

  const { stat, taskCategory, status, taskType } = filters;

  const now = new Date(); // 🟢 Exact current date & time
  const todayStart = startOfDay(now);
  const todayEnd = endOfDay(now);

  // =========================
  // MODULE ENABLE CHECK
  // =========================
  const moduleSettings = await ModuleSetting.find({
    moduleKey: { $in: ["FMS_ENGINE", "DO_THIS2"] },
  }).lean();

  const isModuleEnabled = (key) => {
    const mod = moduleSettings.find((m) => m.moduleKey === key);
    return mod ? mod.isEnabled : true;
  };

  const isFmsEnabled = isModuleEnabled("FMS_ENGINE");

  // =========================
  // FMS BASE QUERY
  // =========================
  const fmsQuery = {
    isTerminated: { $ne: true },
    status: { $nin: ["Terminated"] },
  };

  // USER FILTERS
  if (creatorOrAssignorId) {
    fmsQuery.$or = [
      { updatedBy: creatorOrAssignorId },
      { assignedTo: creatorOrAssignorId },
    ];
  } else if (departmentId) {
    const usersInDept = await User.find({ department: departmentId }).select(
      "_id",
    );
    fmsQuery.assignedTo = { $in: usersInDept.map((u) => u._id) };
  } else if (userId) {
    fmsQuery.assignedTo = userId;
  }
  if (createdBy) fmsQuery.updatedBy = createdBy;
  if (assignedBy) fmsQuery.assignedBy = assignedBy;
  if (search && search.trim()) {
    const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    fmsQuery.$and = fmsQuery.$and || [];
    fmsQuery.$and.push({
      $or: [
        { description: { $regex: escapedSearch, $options: "i" } },
        { taskId: { $regex: escapedSearch, $options: "i" } },
      ],
    });
  }
  // SEARCH
  // if (search) {
  //   fmsQuery.$or = [
  //     { description: { $regex: search, $options: "i" } },
  //     { taskId: search },
  //   ];
  // }

  // STATUS
  if (status && status !== "all") fmsQuery.status = status;

  // DATE RANGE
  if (startDate || endDate) {
    const dateFilter = {};
    if (startDate) dateFilter.$gte = startOfDay(parseISO(startDate));
    if (endDate) dateFilter.$lte = endOfDay(parseISO(endDate));
    fmsQuery.$or = [
      { plannedStartDate: dateFilter },
      { plannedDueDate: dateFilter },
    ];
  }

  // =========================
  // 📊 STATUS / STAT FILTER (🟢 FIXED OVERDUE FILTER)
  // =========================
  if (stat === "overdue") {
    fmsQuery.$or = [
      { status: "Overdue" },
      {
        plannedDueDate: { $lt: now },
        status: { $nin: ["Completed", "Stopped", "Not Done"] },
      },
    ];
  }

  if (stat === "dueToday") {
    fmsQuery.plannedDueDate = { $gte: todayStart, $lte: todayEnd };
  }

  if (stat === "completed") {
    fmsQuery.status = "Completed";
  }

  if (stat === "pending") {
    fmsQuery.status = "Pending";
  }

  // =========================
  // 📌 TAB CATEGORY
  // =========================
  if (!stat) {
    if (taskCategory === "today_backlog") {
      const start = startOfDay(new Date());
      const end = endOfDay(new Date());

      fmsQuery.status = { $in: ["Pending", "Delayed", "Overdue"] };
      fmsQuery.plannedStartDate = { $gte: start, $lte: end };
    }

    if (taskCategory === "upcoming") {
      fmsQuery.status = "Upcoming";
    }

    if (taskCategory === "completed") {
      fmsQuery.status = "Completed";
    }
  }

  // DIRECT STATUS FILTER OVERRIDE
  if (taskCategory !== "upcoming" && status && status !== "all") {
    fmsQuery.status = status;
  }

  // =========================
  // EXECUTE QUERIES
  // =========================
  const [fmsTasks, fmsTotal] = await Promise.all([
    isFmsEnabled
      ? FmsInstanceTask.find(fmsQuery)
          .populate("assignedTo", "name email department assignShift")
          .populate("assignedBy", "name email")
          .populate("notDoneBy", "name email")
          .populate("updatedBy", "name email")
          .populate("departmentOfAssignToUser", "name")
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(Number(limit))
          .lean()
      : Promise.resolve([]),
    isFmsEnabled
      ? FmsInstanceTask.countDocuments(fmsQuery)
      : Promise.resolve(0),
  ]);

  const mappedFmsTasks = isFmsEnabled
    ? fmsTasks.map((task) => ({
        ...task,
        _id: task._id,
        TaskId: task.taskId,
        title: task.description,
        description: task.description,
        startDate: task.plannedStartDate,
        dueDate: task.plannedDueDate,
        status: task.status,
        assignedTo: task.assignedTo,
        assignedBy: task.assignedBy || null,
        departmentOfAssignToUser: task.departmentOfAssignToUser,
        taskType: "FmsInstanceTask",
        isVisible: task.isVisible,
        checklist: task.checklist || [],
        createdAt: task.createdAt,
      }))
    : [];

  res.json({
    success: true,
    data: mappedFmsTasks,
    totalTasks: fmsTotal,
    currentPage: Number(page),
    totalPages: Math.ceil(fmsTotal / limit),
  });
});
//**export my task */
export const exportMYTasks = handleAsync(async (req, res) => {
  const {
    userId,
    search,
    filters = {},
    creatorOrAssignorId,
    departmentId,
    createdBy,
    assignedBy,
    startDate,
    endDate,
  } = req.body;

  const { stat, taskCategory, status, taskType } = filters;

  const query = { isDeleted: { $ne: true } };
  const andConditions = [];

  const todayStart = startOfDay(new Date());
  const todayEnd = endOfDay(new Date());
  if (creatorOrAssignorId) {
    andConditions.push({
      $or: [
        { createdBy: creatorOrAssignorId },
        { assignedBy: creatorOrAssignorId },
      ],
    });
  } else {
    if (departmentId && mongoose.Types.ObjectId.isValid(departmentId)) {
      const usersInDept = await User.find({ department: departmentId }).select(
        "_id",
      );
      const userIds = usersInDept.map((u) => u._id);

      if (userId && mongoose.Types.ObjectId.isValid(userId)) {
        if (userIds.some((id) => id.equals(userId))) {
          andConditions.push({ assignedTo: userId });
        } else {
          return res.status(200).json({
            success: true,
            data: [],
            totalTasks: 0,
          });
        }
      } else {
        andConditions.push({ assignedTo: { $in: userIds } });
      }
    } else if (userId && mongoose.Types.ObjectId.isValid(userId)) {
      andConditions.push({ assignedTo: userId });
    }

    if (createdBy) {
      andConditions.push({ createdBy });
    }
  }

  // 🔍 SEARCH
  if (search && search.trim()) {
    const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    andConditions.push({
      $or: [
        { title: { $regex: escapedSearch, $options: "i" } },
        { TaskId: { $regex: escapedSearch, $options: "i" } },
        { description: { $regex: escapedSearch, $options: "i" } },
      ],
    });
  }

  // 📊 STAT FILTER
  // 📊 STAT FILTER
  if (stat === "overdue") {
    const now = new Date();
    andConditions.push({
      $or: [
        {
          taskType: "DelegationTask",
          $or: [
            { dueDate: { $lt: todayStart } },
            { dueDate: { $lt: now }, status: "Overdue" },
          ],
        },
        {
          taskType: "RecurringTask",
          endDate: { $lt: todayStart },
        },
      ],
    });

    andConditions.push({
      status: { $ne: "Completed" },
    });
  }
  if (stat === "dueToday") {
    andConditions.push({
      dueDate: { $gte: todayStart, $lte: todayEnd },
    });
  }

  if (stat === "completed") {
    query.status = "Completed";
  }
  if (stat === "pending") {
    query.status = "Pending";
  }

  // 📌 TAB CATEGORY
  if (!stat) {
    if (taskCategory === "today_backlog") {
      const start = startOfDay(new Date());
      const end = endOfDay(new Date());
      andConditions.push({
        status: { $in: ["Pending", "Delayed", "Overdue"] },
      });
      andConditions.push({
        taskType: "DelegationTask",
      });
      andConditions.push({
        dueDate: { $gte: start, $lte: end }, // 🟢 dueDate se filter
      });
    }

    if (taskCategory === "upcoming") {
      andConditions.push({
        $or: [
          { status: "Upcoming" },
          {
            dueDate: { $gt: todayEnd },
            status: { $nin: ["Completed", "Stopped", "Not Done"] },
          },
        ],
      });
    }

    if (taskCategory === "completed") {
      query.status = "Completed";
    }
  }

  // 📊 STATUS FILTER
  if (status && status !== "all") {
    query.status = status;
  }

  // 🔁 TASK TYPE
  if (taskType === "RecurringTask") {
    if (taskCategory === "upcoming") {
      // Upcoming tab uses virtual recurring templates (Step 2)
      query.taskType = "__NO_TASKS__";
    } else {
      // Today/Backlog/Completed: recurring instances are stored as DelegationTask with recurrenceTaskId
      query.taskType = "DelegationTask";
      andConditions.push({
        recurrenceTaskId: { $exists: true, $ne: null },
      });
    }
  } else if (taskType && taskType !== "FmsInstanceTask") {
    query.taskType = taskType;
    if (taskType === "DelegationTask") {
      // Optional: exclude recurring instances if user specifically selected pure DelegationTask
      andConditions.push({
        $or: [
          { recurrenceTaskId: { $exists: false } },
          { recurrenceTaskId: null },
        ],
      });
    }
  } else if (taskType === "FmsInstanceTask") {
    query.taskType = "__NO_TASKS__"; // Only fetch from FmsInstanceTask
  } else {
    // Default: hide parent recurring templates
    query.taskType = { $ne: "RecurringTask" };
  }

  // 📅 DATE RANGE FILTER (FIXED)
  if (startDate || endDate) {
    const filter = {};

    if (startDate) {
      filter.$gte = startOfDay(parseISO(startDate));
    }

    if (endDate) {
      filter.$lte = endOfDay(parseISO(endDate));
    }

    andConditions.push({
      startDate: filter, // ✅ start must be inside
    });

    andConditions.push({
      dueDate: filter, // ✅ due must be inside
    });
  }

  // ✅ MERGE CONDITIONS
  if (andConditions.length > 0) {
    query.$and = andConditions;
  }
  if (taskCategory !== "upcoming" && query.status !== "Upcoming") {
    query.isVisible = true;
  }

  // =========================
  // MODULE ENABLE CHECK
  // =========================
  const moduleSettings = await ModuleSetting.find({
    moduleKey: { $in: ["FMS_ENGINE", "DO_THIS2"] },
  }).lean();

  const isModuleEnabled = (key) => {
    const mod = moduleSettings.find((m) => m.moduleKey === key);
    return mod ? mod.isEnabled : true;
  };

  const isFmsEnabled = isModuleEnabled("FMS_ENGINE");
  const isDoThisEnabled = isModuleEnabled("DO_THIS2");

  // 🚀 QUERY EXECUTION
  const [tasks, total] = await Promise.all([
    isDoThisEnabled
      ? Task.find(query)
          .populate("assignedTo", "name email department assignShift")
          .populate("assignedBy", "name email")
          .populate("departmentOfAssignToUser", "name")
          .populate("dependencyConfig.taskDependent", "title")
          .sort({ createdAt: -1 })
      : Promise.resolve([]),

    isDoThisEnabled ? Task.countDocuments(query) : Promise.resolve(0),
  ]);

  //**get recurring task in upcoming section  */
  // 🔥 STEP 2: Get recurring TEMPLATES (not instances)
  const recurringQuery = {
    taskType: "RecurringTask",
  };

  // reuse same AND conditions except date + taskType
  if (andConditions.length > 0) {
    recurringQuery.$and = andConditions.filter((cond) => {
      // ❌ remove date filters & upcoming $or filter
      return !(cond.startDate || cond.dueDate || cond.$or);
    });
  }
  const recurringTemplates = isDoThisEnabled
    ? await Task.find({
        ...recurringQuery,
        taskType: "RecurringTask",
        assignedTo: userId,
        startDate: { $exists: true },
        frequency: { $ne: "Daily" },
      })
        .populate("assignedTo", "name email department assignShift")
        .populate("assignedBy", "name email")
        .populate("departmentOfAssignToUser", "name")
        .populate("dependencyConfig.taskDependent", "title")
        .lean()
    : [];
  const recurringIds = recurringTemplates.map((t) => t._id);

  const existingInstances = await Task.find({
    recurrenceTaskId: { $in: recurringIds },
    taskType: "DelegationTask",
  }).select("recurrenceTaskId startDate");
  const existingMap = new Map();

  existingInstances.forEach((task) => {
    const key = `${task.recurrenceTaskId}_${format(
      startOfDay(task.startDate),
      "yyyy-MM-dd",
    )}`;

    existingMap.set(key, true);
  });
  const getNextOccurrence = async (template, existingMap) => {
    const today = startOfDay(new Date());

    const searchDays =
      template.frequency === "Yearly"
        ? 366
        : template.frequency === "Half Yearly"
          ? 366
          : template.frequency === "Quarterly"
            ? 366
            : 120;

    const activationDate = startOfDay(new Date(template.startDate));

    let searchDate = today > activationDate ? today : activationDate;

    const templateEndDate = template.endDate
      ? endOfDay(new Date(template.endDate))
      : null;

    // user shift
    const workShift = await WorkShift.findById(
      template.assignedTo?.assignShift,
    );

    const targetUserId =
      template.departmentOfAssignToUser?._id ||
      template.departmentOfAssignToUser ||
      template.assignedTo?._id ||
      template.assignedTo;

    for (let i = 0; i < searchDays; i++) {
      let date = addDays(searchDate, i);

      if (templateEndDate && date > templateEndDate) {
        break;
      }

      let isValid = false;

      // ==================================================
      // DAILY
      // ==================================================
      if (template.frequency === "Daily") {
        isValid = true;
      }

      // ==================================================
      // WEEKLY
      // ==================================================
      else if (template.frequency === "Weekly") {
        const currentDay = format(date, "EEEE").toLowerCase();

        isValid = template.weekDays?.includes(currentDay);
      }

      // ==================================================
      // FORTNIGHTLY
      // ==================================================
      else if (template.frequency === "Fortnightly") {
        const currentDay = format(date, "EEEE").toLowerCase();

        const daysDiff = differenceInCalendarDays(date, activationDate);

        isValid =
          daysDiff >= 0 &&
          daysDiff % 14 === 0 &&
          template.weekDays?.includes(currentDay);
      }

      // ==================================================
      // MONTHLY
      // ==================================================
      else if (template.frequency === "Monthly") {
        isValid = date.getDate() === activationDate.getDate();
      }

      // ==================================================
      // QUARTERLY
      // ==================================================
      else if (template.frequency === "Quarterly") {
        const monthsDiff =
          (date.getFullYear() - activationDate.getFullYear()) * 12 +
          (date.getMonth() - activationDate.getMonth());

        isValid =
          monthsDiff >= 0 &&
          monthsDiff % 3 === 0 &&
          date.getDate() === activationDate.getDate();
      }

      // ==================================================
      // HALF YEARLY
      // ==================================================
      else if (template.frequency === "Half Yearly") {
        const monthsDiff =
          (date.getFullYear() - activationDate.getFullYear()) * 12 +
          (date.getMonth() - activationDate.getMonth());

        isValid =
          monthsDiff >= 0 &&
          monthsDiff % 6 === 0 &&
          date.getDate() === activationDate.getDate();
      }

      // ==================================================
      // YEARLY
      // ==================================================
      else if (template.frequency === "Yearly") {
        isValid =
          date.getMonth() === activationDate.getMonth() &&
          date.getDate() === activationDate.getDate();
      }

      if (!isValid) continue;

      // ==================================================
      // CHECK HOLIDAY / WORKING DAY
      // ==================================================
      const isHolidayDate = await isHoliday(date, targetUserId);

      const isWorking = await isWorkingDay(date, workShift, targetUserId);

      if (isHolidayDate || !isWorking) {
        // Weekly/Fortnightly:
        // skip this weekday and continue searching
        if (template.frequency === "Weekly") {
          continue;
        }

        // Monthly/Quarterly/HalfYearly/Yearly:
        // push to next working day
        date = await getNextWorkingDate(date, workShift, targetUserId);
      }
      // ==================================================
      // SKIP already created occurrence
      // ==================================================
      const key = `${template._id}_${format(startOfDay(date), "yyyy-MM-dd")}`;

      if (existingMap.has(key)) {
        continue;
      }

      return date;
    }

    return null;
  };
  const futureRecurring = await Promise.all(
    recurringTemplates.map(async (template) => {
      const nextOccurrence = await getNextOccurrence(template, existingMap);

      if (!nextOccurrence) return null;

      return {
        ...template,

        originalTaskType: template.taskType,

        taskType: "FutureRecurringTask",

        displayTaskType: "DelegationTask",

        startDate: nextOccurrence,

        dueDate: nextOccurrence,

        status: "Upcoming",

        isVirtualRecurring: true,
      };
    }),
  );

  let filteredRecurring = futureRecurring.filter(Boolean);

  if (startDate || endDate) {
    const startBoundary = startDate ? startOfDay(parseISO(startDate)) : null;
    const endBoundary = endDate ? endOfDay(parseISO(endDate)) : null;

    filteredRecurring = futureRecurring.filter((task) => {
      const taskDate = new Date(task.virtualNextOccurrence || task.startDate);

      if (startBoundary && taskDate < startBoundary) return false;
      if (endBoundary && taskDate > endBoundary) return false;

      return true;
    });
  }

  // 🔥 APPLY SAME FILTERS as main query
  let finalVirtualRecurring = filteredRecurring;

  // 1. STATUS FILTER
  if (status && status !== "all") {
    finalVirtualRecurring = finalVirtualRecurring.filter(
      (task) => task.status === status,
    );
  }

  // 2. TASK TYPE FILTER
  if (taskType) {
    finalVirtualRecurring = finalVirtualRecurring.filter(
      (task) => task.taskType === taskType || task.isVirtualRecurring,
    );
  }

  // 3. OTHER FILTERS (search, stat, etc.)
  if (search && search.trim()) {
    const q = search.trim().toLowerCase();
    finalVirtualRecurring = finalVirtualRecurring.filter(
      (task) =>
        task.title?.toLowerCase().includes(q) ||
        task.TaskId?.toLowerCase().includes(q),
    );
  }

  //**GETING FMS TASKS */
  const fmsQuery = {};

  // USER FILTERS
  if (creatorOrAssignorId) {
    fmsQuery.$or = [
      { updatedBy: creatorOrAssignorId },
      { assignedTo: creatorOrAssignorId },
    ];
  } else if (departmentId) {
    const usersInDept = await User.find({ department: departmentId }).select(
      "_id",
    );
    fmsQuery.assignedTo = { $in: usersInDept.map((u) => u._id) };
  } else if (userId) {
    fmsQuery.assignedTo = userId;
  }
  if (createdBy) fmsQuery.updatedBy = createdBy;

  // SEARCH
  if (search && search.trim()) {
    const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    fmsQuery.$and = fmsQuery.$and || [];
    fmsQuery.$and.push({
      $or: [
        { description: { $regex: escapedSearch, $options: "i" } },
        { taskId: { $regex: escapedSearch, $options: "i" } },
      ],
    });
  }

  // STATUS
  if (status && status !== "all") fmsQuery.status = status;

  // DATE RANGE
  if (startDate || endDate) {
    const dateFilter = {};
    if (startDate) dateFilter.$gte = startOfDay(parseISO(startDate));
    if (endDate) dateFilter.$lte = endOfDay(parseISO(endDate));
    fmsQuery.$or = [
      { plannedStartDate: dateFilter },
      { plannedDueDate: dateFilter },
    ];
  }

  // =========================
  // 📊 STATUS / STAT FILTER
  // =========================
  if (stat === "overdue") {
    fmsQuery.$and = fmsQuery.$and || [];
    fmsQuery.$and.push({
      $or: [
        { plannedDueDate: { $lt: todayStart } },
        { plannedDueDate: { $lt: new Date() }, status: "Overdue" },
      ],
    });
    fmsQuery.status = { $nin: ["Completed", "Stopped"] };
  }

  if (stat === "dueToday") {
    fmsQuery.plannedDueDate = { $gte: todayStart, $lte: todayEnd };
  }

  if (stat === "completed") {
    fmsQuery.status = "Completed";
  }

  if (stat === "pending") {
    fmsQuery.status = "Pending";
  }

  // =========================
  // 📌 TAB CATEGORY
  // =========================
  if (!stat) {
    if (taskCategory === "today_backlog") {
      const start = startOfDay(new Date());
      const end = endOfDay(new Date());

      fmsQuery.status = { $in: ["Pending", "Delayed", "Overdue"] };
      fmsQuery.plannedDueDate = { $gte: start, $lte: end }; // 🟢 plannedDueDate se filter
    }

    if (taskCategory === "upcoming") {
      fmsQuery.$and = fmsQuery.$and || [];
      fmsQuery.$and.push({
        $or: [
          { status: "Upcoming" },
          {
            plannedDueDate: { $gt: todayEnd },
            status: { $nin: ["Completed", "Stopped", "Not Done"] },
          },
        ],
      });
    }

    if (taskCategory === "completed") {
      fmsQuery.status = "Completed";
    }
  }

  // =========================
  // 📊 DIRECT STATUS FILTER
  // =========================
  if (taskCategory !== "upcoming" && status && status !== "all") {
    fmsQuery.status = status;
  }

  const shouldFetchFms =
    isFmsEnabled && (!taskType || taskType === "FmsInstanceTask");

  const [fmsTasks, fmsTotal] = await Promise.all([
    shouldFetchFms
      ? FmsInstanceTask.find(fmsQuery)
          .populate("assignedTo", "name email department assignShift")
          .populate("assignedBy", "name email")
          .populate("updatedBy", "name email")
          .populate("departmentOfAssignToUser", "name")
          .sort({ createdAt: -1 })
          .lean()
      : Promise.resolve([]),

    shouldFetchFms
      ? FmsInstanceTask.countDocuments(fmsQuery)
      : Promise.resolve(0),
  ]);
  const mappedFmsTasks = isFmsEnabled
    ? fmsTasks.map((task) => ({
        ...task,
        _id: task._id,
        TaskId: task.taskId,

        title: task.description,
        description: task.description,

        startDate: task.plannedStartDate,
        dueDate: task.plannedDueDate,

        status: task.status,

        assignedTo: task.assignedTo,
        assignedBy: task.assignedBy || null,

        departmentOfAssignToUser: task.departmentOfAssignToUser,

        taskType: "FmsInstanceTask",

        isVisible: task.isVisible,

        checklist: task.checklist || [],

        createdAt: task.createdAt,
      }))
    : [];
  let allTasks = [...tasks, ...mappedFmsTasks];
  if (taskCategory === "upcoming") {
    allTasks.push(...finalVirtualRecurring);
  }
  const finalData = [...allTasks];

  res.json({
    success: true,
    total: finalData.length,
    data: finalData,
  });
});
export const exportMYFMSTasks = handleAsync(async (req, res) => {
  const {
    userId,
    search,
    filters = {},
    creatorOrAssignorId,
    departmentId,
    createdBy,
    assignedBy,
    startDate,
    endDate,
  } = req.body;

  const { stat, taskCategory, status, taskType } = filters;

  const todayStart = startOfDay(new Date());
  const todayEnd = endOfDay(new Date());

  const moduleSettings = await ModuleSetting.find({
    moduleKey: { $in: ["FMS_ENGINE", "DO_THIS2"] },
  }).lean();

  const isModuleEnabled = (key) => {
    const mod = moduleSettings.find((m) => m.moduleKey === key);
    return mod ? mod.isEnabled : true;
  };

  const isFmsEnabled = isModuleEnabled("FMS_ENGINE");
  const isDoThisEnabled = isModuleEnabled("DO_THIS2");

  const fmsQuery = {};

  if (creatorOrAssignorId) {
    fmsQuery.$or = [
      { updatedBy: creatorOrAssignorId },
      { assignedTo: creatorOrAssignorId },
    ];
  } else if (departmentId) {
    const usersInDept = await User.find({ department: departmentId }).select(
      "_id",
    );
    fmsQuery.assignedTo = { $in: usersInDept.map((u) => u._id) };
  } else if (userId) {
    fmsQuery.assignedTo = userId;
  }
  if (createdBy) fmsQuery.updatedBy = createdBy;

  if (search && search.trim()) {
    const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    fmsQuery.$and = fmsQuery.$and || [];
    fmsQuery.$and.push({
      $or: [
        { description: { $regex: escapedSearch, $options: "i" } },
        { taskId: { $regex: escapedSearch, $options: "i" } },
      ],
    });
  }

  if (status && status !== "all") fmsQuery.status = status;

  if (startDate || endDate) {
    const dateFilter = {};
    if (startDate) dateFilter.$gte = startOfDay(parseISO(startDate));
    if (endDate) dateFilter.$lte = endOfDay(parseISO(endDate));
    fmsQuery.$or = [
      { plannedStartDate: dateFilter },
      { plannedDueDate: dateFilter },
    ];
  }

  if (stat === "overdue") {
    fmsQuery.plannedDueDate = { $lt: todayStart };
    fmsQuery.status = { $nin: ["Completed", "Stopped"] };
  }

  if (stat === "dueToday") {
    fmsQuery.plannedDueDate = { $gte: todayStart, $lte: todayEnd };
  }

  if (stat === "completed") {
    fmsQuery.status = "Completed";
  }

  if (stat === "pending") {
    fmsQuery.status = "Pending";
  }

  if (!stat) {
    if (taskCategory === "today_backlog") {
      const start = startOfDay(new Date());
      const end = endOfDay(new Date());

      fmsQuery.status = { $in: ["Pending", "Delayed", "Overdue"] };
      fmsQuery.plannedStartDate = { $gte: start, $lte: end };
    }

    if (taskCategory === "upcoming") {
      fmsQuery.status = "Upcoming";
    }

    if (taskCategory === "completed") {
      fmsQuery.status = "Completed";
    }
  }

  if (taskCategory !== "upcoming" && status && status !== "all") {
    fmsQuery.status = status;
  }

  const [fmsTasks, fmsTotal] = await Promise.all([
    isFmsEnabled
      ? FmsInstanceTask.find(fmsQuery)
          .populate("assignedTo", "name email department assignShift")
          .populate("assignedBy", "name email")
          .populate("updatedBy", "name email") // use as assignedBy fallback
          .populate("departmentOfAssignToUser", "name")
          .sort({ createdAt: -1 })
          .lean()
      : Promise.resolve([]),

    isFmsEnabled
      ? FmsInstanceTask.countDocuments(fmsQuery)
      : Promise.resolve(0),
  ]);
  const mappedFmsTasks = isFmsEnabled
    ? fmsTasks.map((task) => ({
        ...task,
        _id: task._id,
        TaskId: task.taskId,

        title: task.description,
        description: task.description,

        startDate: task.plannedStartDate,
        dueDate: task.plannedDueDate,

        status: task.status,

        assignedTo: task.assignedTo,
        assignedBy: task.assignedBy || null,

        departmentOfAssignToUser: task.departmentOfAssignToUser,

        taskType: "FmsInstanceTask",

        isVisible: task.isVisible,

        checklist: task.checklist || [],

        createdAt: task.createdAt,
      }))
    : [];
  let allTasks = [...mappedFmsTasks];

  const totalTasks = allTasks.length;

  const finalData = [...allTasks];

  res.json({
    success: true,
    total: finalData.length,
    data: finalData,
  });
});

export const getTaskStats = handleAsync(async (req, res) => {
  const { userId, creatorOrAssignorId, departmentId, createdBy } = req.body;

  const baseConditions = [];

  const todayStart = startOfDay(new Date());
  const now = new Date();
  const todayEnd = endOfDay(new Date());

  const moduleSettings = await ModuleSetting.find({
    moduleKey: { $in: ["FMS_ENGINE", "DO_THIS2"] },
  }).lean();

  const isModuleEnabled = (key) => {
    const mod = moduleSettings.find((m) => m.moduleKey === key);
    return mod ? mod.isEnabled : true;
  };

  const isFmsEnabled = isModuleEnabled("FMS_ENGINE");
  const isDoThisEnabled = isModuleEnabled("DO_THIS2");

  if (creatorOrAssignorId) {
    baseConditions.push({
      $or: [
        { createdBy: creatorOrAssignorId },
        { assignedBy: creatorOrAssignorId },
      ],
    });
  } else {
    if (departmentId && mongoose.Types.ObjectId.isValid(departmentId)) {
      const usersInDept = await User.find({ department: departmentId }).select(
        "_id",
      );
      const userIds = usersInDept.map((u) => u._id);

      if (userId && mongoose.Types.ObjectId.isValid(userId)) {
        if (userIds.some((id) => id.equals(userId))) {
          baseConditions.push({ assignedTo: userId });
        } else {
          return res.json({
            success: true,
            stats: { total: 0, overdue: 0, pending: 0, completed: 0 },
          });
        }
      } else {
        baseConditions.push({ assignedTo: { $in: userIds } });
      }
    } else if (userId && mongoose.Types.ObjectId.isValid(userId)) {
      baseConditions.push({ assignedTo: userId });
    }

    if (createdBy) {
      baseConditions.push({ createdBy });
    }
  }

  const baseQuery = { isDeleted: { $ne: true } };

  if (baseConditions.length > 0) {
    baseQuery.$and = baseConditions;
  }

  baseQuery.isVisible = true;

  const [total, completed, pending, overdue] = await Promise.all([
    isDoThisEnabled
      ? Task.countDocuments({
          ...baseQuery,
          taskType: { $ne: "RecurringTask" },
        })
      : Promise.resolve(0),

    isDoThisEnabled
      ? Task.countDocuments({
          ...baseQuery,
          taskType: { $ne: "RecurringTask" },
          status: "Completed",
        })
      : Promise.resolve(0),

    isDoThisEnabled
      ? Task.countDocuments({
          ...baseQuery,
          taskType: { $ne: "RecurringTask" },
          status: "Pending",
        })
      : Promise.resolve(0),

    isDoThisEnabled
      ? Task.countDocuments({
          ...baseQuery,
          taskType: { $ne: "RecurringTask" },
          $and: [
            ...(baseQuery.$and || []),
            {
              taskType: "DelegationTask",
              $or: [
                { dueDate: { $lt: todayStart } },
                { dueDate: { $lt: now }, status: "Overdue" },
              ],
            },
            {
              status: { $ne: "Completed" },
            },
          ],
        })
      : Promise.resolve(0),
  ]);

  const fmsQuery = {};

  if (creatorOrAssignorId) {
    fmsQuery.$or = [
      { updatedBy: creatorOrAssignorId },
      { assignedTo: creatorOrAssignorId },
    ];
  } else if (departmentId) {
    const usersInDept = await User.find({ department: departmentId }).select(
      "_id",
    );
    fmsQuery.assignedTo = { $in: usersInDept.map((u) => u._id) };
  } else if (userId) {
    fmsQuery.assignedTo = userId;
  }

  if (createdBy) fmsQuery.updatedBy = createdBy;

  const [fmsTotal, fmsCompleted, fmsPending, fmsOverdue] = await Promise.all([
    isFmsEnabled
      ? FmsInstanceTask.countDocuments(fmsQuery)
      : Promise.resolve(0),

    isFmsEnabled
      ? FmsInstanceTask.countDocuments({
          ...fmsQuery,
          status: "Completed",
        })
      : Promise.resolve(0),

    isFmsEnabled
      ? FmsInstanceTask.countDocuments({
          ...fmsQuery,
          status: "Pending",
        })
      : Promise.resolve(0),

    isFmsEnabled
      ? FmsInstanceTask.countDocuments({
          ...fmsQuery,
          plannedDueDate: { $lt: todayStart },
          status: { $nin: ["Completed", "Stopped"] },
        })
      : Promise.resolve(0),
  ]);

  res.json({
    success: true,
    stats: {
      total: total,
      completed: completed,
      pending: pending,
      overdue: overdue,
    },
  });
});

export const getFMSTaskStats = handleAsync(async (req, res) => {
  const { userId, role, creatorOrAssignorId, departmentId, createdBy } =
    req.body;

  const now = new Date(); // 🟢 Exact current timestamp with hours & minutes

  const moduleSettings = await ModuleSetting.find({
    moduleKey: { $in: ["FMS_ENGINE", "DO_THIS2"] },
  }).lean();

  const isModuleEnabled = (key) => {
    const mod = moduleSettings.find((m) => m.moduleKey === key);
    return mod ? mod.isEnabled : true;
  };

  const isFmsEnabled = isModuleEnabled("FMS_ENGINE");

  const fmsQuery = {
    isTerminated: { $ne: true },
    status: { $nin: ["Terminated"] },
  };

  if (creatorOrAssignorId) {
    fmsQuery.$or = [
      { updatedBy: creatorOrAssignorId },
      { assignedTo: creatorOrAssignorId },
    ];
  } else if (departmentId) {
    const usersInDept = await User.find({ department: departmentId }).select(
      "_id",
    );
    fmsQuery.assignedTo = { $in: usersInDept.map((u) => u._id) };
  } else if (userId) {
    fmsQuery.assignedTo = userId;
  }

  if (createdBy) fmsQuery.updatedBy = createdBy;

  const [fmsTotal, fmsCompleted, fmsPending, fmsOverdue] = await Promise.all([
    isFmsEnabled
      ? FmsInstanceTask.countDocuments(fmsQuery)
      : Promise.resolve(0),

    isFmsEnabled
      ? FmsInstanceTask.countDocuments({
          ...fmsQuery,
          status: "Completed",
        })
      : Promise.resolve(0),

    isFmsEnabled
      ? FmsInstanceTask.countDocuments({
          ...fmsQuery,
          status: "Pending",
        })
      : Promise.resolve(0),

    // 🟢 FIXED OVERDUE COUNT (Check status OR exact time past plannedDueDate)
    isFmsEnabled
      ? FmsInstanceTask.countDocuments({
          ...fmsQuery,
          $or: [
            { status: "Overdue" },
            {
              plannedDueDate: { $lt: now },
              status: { $nin: ["Completed", "Stopped", "Not Done"] },
            },
          ],
        })
      : Promise.resolve(0),
  ]);

  res.json({
    success: true,
    stats: {
      total: fmsTotal,
      completed: fmsCompleted,
      pending: fmsPending,
      overdue: fmsOverdue,
    },
  });
});
export const getRoleBasedTasks = handleAsync(async (req, res) => {
  const {
    userId,
    role: rawRole,
    departmentId,
    page = 1,
    limit = 10,
    search,
    filters = {},
    assignedBy,
    selectedDoer,
    selectedManager,
    selectedSrManager,
    selectedTemplate,
    taskTypeFilter = "all", // "all" | "dothis" | "fms"
    sortBy = "createdAt", // 🟢 Added
    sortOrder = "desc", // 🟢 Added
  } = req.body;

  const allowedSortFields = {
    startDate: "startDate",
    dueDate: "dueDate",
    completedAt: "completedAt",
    status: "status",
    createdAt: "createdAt",
  };

  // FMS ke field names thode alag hain (plannedStartDate, plannedDueDate)
  const allowedFmsSortFields = {
    startDate: "plannedStartDate",
    dueDate: "plannedDueDate",
    completedAt: "completedAt",
    status: "status",
    createdAt: "createdAt",
  };

  const targetSortField = allowedSortFields[sortBy] || "createdAt";
  const targetFmsSortField = allowedFmsSortFields[sortBy] || "createdAt";
  const sortDirection = sortOrder === "asc" ? 1 : -1;
  const isDateField = [
    "startDate",
    "dueDate",
    "completedAt",
    "createdAt",
  ].includes(targetSortField);

  const mongoSort = { [targetSortField]: sortDirection };
  const fmsMongoSort = { [targetFmsSortField]: sortDirection };
  const role = rawRole ? rawRole.toLowerCase().replace(/\s+/g, "") : "";
  const pageNum = Number(page);
  const limitNum = Number(limit);
  const skip = (pageNum - 1) * limitNum;

  const { stat, taskCategory, status, taskType } = filters;

  const now = new Date(); // 🟢 Exact current date & time
  const todayStart = startOfDay(now);
  const todayEnd = endOfDay(now);

  const moduleSettings = await ModuleSetting.find({
    moduleKey: { $in: ["FMS_ENGINE", "DO_THIS2"] },
  }).lean();

  const isModuleEnabled = (key) => {
    const mod = moduleSettings.find((m) => m.moduleKey === key);
    return mod ? mod.isEnabled : true;
  };

  const shouldFetchDoThis =
    isModuleEnabled("DO_THIS2") &&
    (taskTypeFilter === "all" || taskTypeFilter === "dothis");

  const shouldFetchFms =
    isModuleEnabled("FMS_ENGINE") &&
    (taskTypeFilter === "all" || taskTypeFilter === "fms");

  const query = { isDeleted: { $ne: true } };
  const andConditions = [];

  if (shouldFetchDoThis) {
    if (
      role === "admin" ||
      role === "owner" ||
      role === "pc" ||
      role === "delegator"
    ) {
      if (selectedDoer && selectedDoer !== "all") {
        andConditions.push({ assignedTo: selectedDoer });
      }
      if (selectedManager && selectedManager !== "all") {
        andConditions.push({
          $or: [
            { assignedBy: selectedManager },
            { assignedTo: selectedManager },
          ],
        });
      }
      if (selectedSrManager && selectedSrManager !== "all") {
        andConditions.push({
          $or: [
            { assignedBy: selectedSrManager },
            { assignedTo: selectedSrManager },
          ],
        });
      }
    } else if (role === "sr.manager" || role === "srmanager") {
      const managers = await User.find({ reportingManager: userId })
        .select("_id")
        .lean();
      const managerIds = managers.map((m) => m._id);

      const members = await User.find({ reportingManager: { $in: managerIds } })
        .select("_id")
        .lean();
      const memberIds = members.map((m) => m._id);

      const allIds = [userId, ...managerIds, ...memberIds];
      andConditions.push({
        $or: [{ assignedBy: { $in: allIds } }, { assignedTo: { $in: allIds } }],
      });

      if (selectedManager && selectedManager !== "all") {
        andConditions.push({
          $or: [
            { assignedBy: selectedManager },
            { assignedTo: selectedManager },
          ],
        });
      }
      if (selectedDoer && selectedDoer !== "all") {
        andConditions.push({ assignedTo: selectedDoer });
      }
    } else if (role === "manager") {
      const memberUsers = await User.find({ reportingManager: userId })
        .populate("role", "name displayName")
        .select("_id role")
        .lean();

      const memberIds = memberUsers
        .filter((u) => u.role?.name === "Member" || u.role?.name === "Employee")
        .map((u) => u._id);

      const allIds = [userId, ...memberIds];
      andConditions.push({
        $or: [{ assignedBy: { $in: allIds } }, { assignedTo: { $in: allIds } }],
      });

      if (selectedDoer && selectedDoer !== "all") {
        andConditions.push({ assignedTo: selectedDoer });
      }
    } else {
      if (userId && mongoose.Types.ObjectId.isValid(userId)) {
        andConditions.push({ assignedTo: userId });
      }
    }

    // 🔍 SEARCH
    if (search && search.trim()) {
      const escapedSearch = search
        .trim()
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      andConditions.push({
        $or: [
          { title: { $regex: escapedSearch, $options: "i" } },
          { TaskId: { $regex: escapedSearch, $options: "i" } },
          { description: { $regex: escapedSearch, $options: "i" } },
        ],
      });
    }

    // 🟢 FIXED OVERDUE FILTER (Check status OR exact time past due date)
    if (stat === "overdue") {
      andConditions.push({
        $or: [
          { status: "Overdue" },
          {
            dueDate: { $lt: now },
            status: { $nin: ["Completed", "Stopped", "Not Done"] },
          },
          {
            endDate: { $lt: now },
            status: { $nin: ["Completed", "Stopped", "Not Done"] },
          },
        ],
      });
    }

    if (stat === "dueToday") {
      andConditions.push({ dueDate: { $gte: todayStart, $lte: todayEnd } });
    }

    if (stat === "completed") {
      andConditions.push({ status: "Completed" });
    }

    if (!stat) {
      if (taskCategory === "today_backlog") {
        andConditions.push({
          status: { $in: ["Pending", "Delayed", "Overdue"] },
          taskType: "DelegationTask",
          dueDate: { $gte: todayStart, $lte: todayEnd }, // 🟢 dueDate se filter
        });
      }
      if (taskCategory === "upcoming") {
        andConditions.push({
          $or: [
            { status: "Upcoming" },
            {
              dueDate: { $gt: todayEnd },
              status: { $nin: ["Completed", "Stopped", "Not Done"] },
            },
          ],
        });
      }
      if (taskCategory === "completed") query.status = "Completed";
    }

    if (status && status !== "all") {
      if (status === "Reopened") {
        andConditions.push({ isReopen: true });
      } else {
        andConditions.push({ status });
      }
    }

    if (taskType === "RecurringTask") {
      andConditions.push({ taskType: "__NO_TASKS__" });
    } else if (taskType) {
      andConditions.push({ taskType });
    } else {
      andConditions.push({ taskType: { $ne: "RecurringTask" } });
    }

    if (assignedBy && mongoose.Types.ObjectId.isValid(assignedBy)) {
      andConditions.push({ assignedBy });
    }

    if (andConditions.length > 0) {
      query.$and = andConditions;
    }
  }

  const fmsQuery = {
    isTerminated: { $ne: true },
    status: { $nin: ["Terminated"] },
  };
  const fmsAndConditions = [];

  if (shouldFetchFms) {
    if (selectedTemplate && selectedTemplate !== "all") {
      const matchingInstances = await FmsInstance.find({
        fmsTemplateId: selectedTemplate,
      })
        .select("_id")
        .lean();

      const instanceIds = matchingInstances.map((i) => i._id);
      fmsAndConditions.push({ fmsInstanceId: { $in: instanceIds } });
    }
    if (
      role === "admin" ||
      role === "owner" ||
      role === "pc" ||
      role === "delegator"
    ) {
      if (selectedDoer && selectedDoer !== "all") {
        fmsAndConditions.push({ assignedTo: selectedDoer });
      }
      if (selectedManager && selectedManager !== "all") {
        fmsAndConditions.push({
          $or: [
            { updatedBy: selectedManager },
            { assignedTo: selectedManager },
          ],
        });
      }
      if (selectedSrManager && selectedSrManager !== "all") {
        fmsAndConditions.push({
          $or: [
            { updatedBy: selectedSrManager },
            { assignedTo: selectedSrManager },
          ],
        });
      }
    } else if (role === "sr.manager" || role === "srmanager") {
      const managers = await User.find({ reportingManager: userId })
        .select("_id")
        .lean();
      const managerIds = managers.map((m) => m._id);

      const members = await User.find({ reportingManager: { $in: managerIds } })
        .select("_id")
        .lean();
      const memberIds = members.map((m) => m._id);

      const allIds = [userId, ...managerIds, ...memberIds];
      fmsAndConditions.push({ assignedTo: { $in: allIds } });
    } else if (role === "manager") {
      const members = await User.find({ reportingManager: userId })
        .select("_id")
        .lean();
      const memberIds = members.map((m) => m._id);

      const allIds = [userId, ...memberIds];
      fmsAndConditions.push({ assignedTo: { $in: allIds } });
    } else {
      fmsAndConditions.push({ assignedTo: userId });
    }

    if (search && search.trim()) {
      const escapedSearch = search
        .trim()
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      fmsAndConditions.push({
        $or: [
          { description: { $regex: escapedSearch, $options: "i" } },
          { taskId: { $regex: escapedSearch, $options: "i" } },
        ],
      });
    }

    if (status && status !== "all") {
      fmsAndConditions.push({ status });
    }

    // 🟢 FIXED FMS OVERDUE FILTER
    if (stat === "overdue") {
      fmsAndConditions.push({
        $or: [
          { status: "Overdue" },
          {
            plannedDueDate: { $lt: now },
            status: { $nin: ["Completed", "Stopped", "Not Done"] },
          },
        ],
      });
    }

    if (stat === "dueToday") {
      fmsAndConditions.push({
        plannedDueDate: { $gte: todayStart, $lte: todayEnd },
      });
    }

    if (!stat) {
      if (taskCategory === "today_backlog") {
        fmsAndConditions.push({
          status: { $in: ["Pending", "Delayed", "Overdue"] },
          plannedDueDate: { $gte: todayStart, $lte: todayEnd }, // 🟢 plannedDueDate se filter
        });
      }
      if (taskCategory === "upcoming") {
        fmsAndConditions.push({
          $or: [
            { status: "Upcoming" },
            {
              plannedDueDate: { $gt: todayEnd },
              status: { $nin: ["Completed", "Stopped", "Not Done"] },
            },
          ],
        });
      }
      if (taskCategory === "completed")
        fmsAndConditions.push({ status: "Completed" });
    }

    if (fmsAndConditions.length > 0) {
      fmsQuery.$and = fmsAndConditions;
    }
  }

  const [tasksResult, tasksTotal, fmsTasksResult, fmsTotal] = await Promise.all(
    [
      shouldFetchDoThis
        ? Task.find(query)
            .populate("assignedTo", "name email department")
            .populate("assignedBy", "name email")
            .populate("departmentOfAssignToUser", "name")
            .populate("dependencyConfig.taskDependent", "title")
            .populate("bucketId", "status bucketId title")
            .sort(mongoSort)
            .lean()
        : Promise.resolve([]),

      shouldFetchDoThis ? Task.countDocuments(query) : Promise.resolve(0),

      shouldFetchFms
        ? FmsInstanceTask.find(fmsQuery)
            .populate("assignedTo", "name email department assignShift")
            .populate("assignedBy", "name email")
            .populate("updatedBy", "name email")
            .populate("departmentOfAssignToUser", "name")
            .sort(fmsMongoSort)
            .lean()
        : Promise.resolve([]),

      shouldFetchFms
        ? FmsInstanceTask.countDocuments(fmsQuery)
        : Promise.resolve(0),
    ],
  );

  const mappedFmsTasks =
    shouldFetchFms && Array.isArray(fmsTasksResult)
      ? fmsTasksResult.map((task) => ({
          ...task,
          _id: task._id,
          TaskId: task.taskId,
          title: task.description,
          description: task.description,
          startDate: task.plannedStartDate,
          dueDate: task.plannedDueDate,
          status: task.status,
          assignedTo: task.assignedTo,
          assignedBy: task.assignedBy || task.updatedBy || null,
          departmentOfAssignToUser: task.departmentOfAssignToUser,
          taskType: "FmsInstanceTask",
          isVisible: task.isVisible,
          checklist: task.checklist || [],
          createdAt: task.createdAt,
        }))
      : [];

  const mappedTasks =
    shouldFetchDoThis && Array.isArray(tasksResult)
      ? tasksResult.map((task) => normalizeTask(task))
      : [];

  // 🟢 PROPER DYNAMIC SORT ON MERGED ARRAY (Null dates always at bottom)
  const merged = [...mappedTasks, ...mappedFmsTasks].sort((a, b) => {
    if (isDateField) {
      const rawA = a[targetSortField];
      const rawB = b[targetSortField];

      const timeA = rawA ? new Date(rawA).getTime() : NaN;
      const timeB = rawB ? new Date(rawB).getTime() : NaN;

      const isValidA = !Number.isNaN(timeA);
      const isValidB = !Number.isNaN(timeB);

      if (!isValidA && !isValidB) {
        return new Date(b.createdAt) - new Date(a.createdAt);
      }
      if (!isValidA) return 1; // Null/invalid date always goes to bottom
      if (!isValidB) return -1;

      if (timeA !== timeB) {
        return (timeA - timeB) * sortDirection;
      }
      return new Date(b.createdAt) - new Date(a.createdAt);
    }

    // String field sorting (e.g., status)
    const valA = String(a[targetSortField] || "").toLowerCase();
    const valB = String(b[targetSortField] || "").toLowerCase();
    const cmp = valA.localeCompare(valB);
    if (cmp !== 0) return cmp * sortDirection;

    return new Date(b.createdAt) - new Date(a.createdAt);
  });

  const totalTasks = tasksTotal + fmsTotal;
  const paginatedTasks = merged.slice(skip, skip + limitNum);

  res.json({
    success: true,
    data: paginatedTasks,
    totalTasks,
    currentPage: pageNum,
    totalPages: Math.ceil(totalTasks / limitNum) || 1,
  });
});

export const exportRoleBasedTasks = handleAsync(async (req, res) => {
  const {
    userId,
    role: rawRole,
    departmentId,
    search,
    filters = {},
    assignedBy,
    selectedDoer,
    selectedManager,
    selectedSrManager,
    selectedTemplate,
    taskTypeFilter = "all",
  } = req.body;

  const role = rawRole ? rawRole.toLowerCase().replace(/\s+/g, "") : "";
  const { stat, taskCategory, status, taskType } = filters || {};

  const now = new Date();
  const todayStart = startOfDay(now);
  const todayEnd = endOfDay(now);

  const moduleSettings = await ModuleSetting.find({
    moduleKey: { $in: ["FMS_ENGINE", "DO_THIS2"] },
  }).lean();

  const isModuleEnabled = (key) => {
    const mod = moduleSettings.find((m) => m.moduleKey === key);
    return mod ? mod.isEnabled : true;
  };

  const shouldFetchDoThis =
    isModuleEnabled("DO_THIS2") &&
    (taskTypeFilter === "all" || taskTypeFilter === "dothis");

  const shouldFetchFms =
    isModuleEnabled("FMS_ENGINE") &&
    (taskTypeFilter === "all" || taskTypeFilter === "fms");

  const query = { isDeleted: { $ne: true } };
  const andConditions = [];

  /* ---------------------- DO THIS FILTERS ---------------------- */
  if (shouldFetchDoThis) {
    if (
      role === "admin" ||
      role === "owner" ||
      role === "pc" ||
      role === "delegator"
    ) {
      if (selectedDoer && selectedDoer !== "all") {
        andConditions.push({ assignedTo: selectedDoer });
      }
      if (selectedManager && selectedManager !== "all") {
        andConditions.push({
          $or: [
            { assignedBy: selectedManager },
            { assignedTo: selectedManager },
          ],
        });
      }
      if (selectedSrManager && selectedSrManager !== "all") {
        andConditions.push({
          $or: [
            { assignedBy: selectedSrManager },
            { assignedTo: selectedSrManager },
          ],
        });
      }
    } else if (role === "sr.manager" || role === "srmanager") {
      const managers = await User.find({ reportingManager: userId })
        .select("_id")
        .lean();
      const managerIds = managers.map((m) => m._id);

      const members = await User.find({ reportingManager: { $in: managerIds } })
        .select("_id")
        .lean();
      const memberIds = members.map((m) => m._id);

      const allIds = [userId, ...managerIds, ...memberIds];
      andConditions.push({
        $or: [{ assignedBy: { $in: allIds } }, { assignedTo: { $in: allIds } }],
      });

      if (selectedManager && selectedManager !== "all") {
        andConditions.push({
          $or: [
            { assignedBy: selectedManager },
            { assignedTo: selectedManager },
          ],
        });
      }
      if (selectedDoer && selectedDoer !== "all") {
        andConditions.push({ assignedTo: selectedDoer });
      }
    } else if (role === "manager") {
      const memberUsers = await User.find({ reportingManager: userId })
        .populate("role", "name displayName")
        .select("_id role")
        .lean();

      const memberIds = memberUsers
        .filter((u) => u.role?.name === "Member" || u.role?.name === "Employee")
        .map((u) => u._id);

      const allIds = [userId, ...memberIds];
      andConditions.push({
        $or: [{ assignedBy: { $in: allIds } }, { assignedTo: { $in: allIds } }],
      });

      if (selectedDoer && selectedDoer !== "all") {
        andConditions.push({ assignedTo: selectedDoer });
      }
    } else {
      if (userId && mongoose.Types.ObjectId.isValid(userId)) {
        andConditions.push({ assignedTo: userId });
      }
    }

    if (search && search.trim()) {
      const escapedSearch = search
        .trim()
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      andConditions.push({
        $or: [
          { title: { $regex: escapedSearch, $options: "i" } },
          { TaskId: { $regex: escapedSearch, $options: "i" } },
          { description: { $regex: escapedSearch, $options: "i" } },
        ],
      });
    }

    if (stat === "overdue") {
      andConditions.push({
        $or: [
          { status: "Overdue" },
          {
            dueDate: { $lt: now },
            status: { $nin: ["Completed", "Stopped", "Not Done"] },
          },
          {
            endDate: { $lt: now },
            status: { $nin: ["Completed", "Stopped", "Not Done"] },
          },
        ],
      });
    }

    if (stat === "dueToday") {
      andConditions.push({ dueDate: { $gte: todayStart, $lte: todayEnd } });
    }

    if (stat === "completed") {
      andConditions.push({ status: "Completed" });
    }

    if (!stat) {
      if (taskCategory === "today_backlog") {
        andConditions.push({
          status: { $in: ["Pending", "Delayed", "Overdue"] },
          taskType: "DelegationTask",
          dueDate: { $gte: todayStart, $lte: todayEnd }, // 🟢 dueDate se filter
        });
      }
      if (taskCategory === "upcoming") {
        andConditions.push({
          $or: [
            { status: "Upcoming" },
            {
              dueDate: { $gt: todayEnd },
              status: { $nin: ["Completed", "Stopped", "Not Done"] },
            },
          ],
        });
      }
      if (taskCategory === "completed") query.status = "Completed";
    }

    // Status filter (case-safe regex match)
    if (status && status !== "all") {
      if (status === "Reopened") {
        andConditions.push({ isReopen: true });
      } else {
        andConditions.push({
          status: { $regex: new RegExp(`^${status.trim()}$`, "i") },
        });
      }
    }

    if (taskType === "RecurringTask") {
      andConditions.push({ taskType: "__NO_TASKS__" });
    } else if (taskType) {
      andConditions.push({ taskType });
    } else {
      andConditions.push({ taskType: { $ne: "RecurringTask" } });
    }

    if (assignedBy && mongoose.Types.ObjectId.isValid(assignedBy)) {
      andConditions.push({ assignedBy });
    }

    if (andConditions.length > 0) {
      query.$and = andConditions;
    }
  }

  /* ---------------------- FMS FILTERS ---------------------- */
  const fmsQuery = {
    isTerminated: { $ne: true },
    status: { $nin: ["Terminated"] },
  };
  const fmsAndConditions = [];

  if (shouldFetchFms) {
    if (selectedTemplate && selectedTemplate !== "all") {
      const matchingInstances = await FmsInstance.find({
        fmsTemplateId: selectedTemplate,
      })
        .select("_id")
        .lean();

      const instanceIds = matchingInstances.map((i) => i._id);
      fmsAndConditions.push({ fmsInstanceId: { $in: instanceIds } });
    }
    if (
      role === "admin" ||
      role === "owner" ||
      role === "pc" ||
      role === "delegator"
    ) {
      if (selectedDoer && selectedDoer !== "all") {
        fmsAndConditions.push({ assignedTo: selectedDoer });
      }
      if (selectedManager && selectedManager !== "all") {
        fmsAndConditions.push({
          $or: [
            { updatedBy: selectedManager },
            { assignedTo: selectedManager },
          ],
        });
      }
      if (selectedSrManager && selectedSrManager !== "all") {
        fmsAndConditions.push({
          $or: [
            { updatedBy: selectedSrManager },
            { assignedTo: selectedSrManager },
          ],
        });
      }
    } else if (role === "sr.manager" || role === "srmanager") {
      const managers = await User.find({ reportingManager: userId })
        .select("_id")
        .lean();
      const managerIds = managers.map((m) => m._id);

      const members = await User.find({ reportingManager: { $in: managerIds } })
        .select("_id")
        .lean();
      const memberIds = members.map((m) => m._id);

      const allIds = [userId, ...managerIds, ...memberIds];
      fmsAndConditions.push({ assignedTo: { $in: allIds } });
    } else if (role === "manager") {
      const members = await User.find({ reportingManager: userId })
        .select("_id")
        .lean();
      const memberIds = members.map((m) => m._id);

      const allIds = [userId, ...memberIds];
      fmsAndConditions.push({ assignedTo: { $in: allIds } });
    } else {
      fmsAndConditions.push({ assignedTo: userId });
    }

    if (search && search.trim()) {
      const escapedSearch = search
        .trim()
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      fmsAndConditions.push({
        $or: [
          { description: { $regex: escapedSearch, $options: "i" } },
          { taskId: { $regex: escapedSearch, $options: "i" } },
        ],
      });
    }

    if (status && status !== "all") {
      fmsAndConditions.push({
        status: { $regex: new RegExp(`^${status.trim()}$`, "i") },
      });
    }

    if (stat === "overdue") {
      fmsAndConditions.push({
        $or: [
          { status: "Overdue" },
          {
            plannedDueDate: { $lt: now },
            status: { $nin: ["Completed", "Stopped", "Not Done"] },
          },
        ],
      });
    }

    if (stat === "dueToday") {
      fmsAndConditions.push({
        plannedDueDate: { $gte: todayStart, $lte: todayEnd },
      });
    }

    if (!stat) {
      if (taskCategory === "today_backlog") {
        fmsAndConditions.push({
          status: { $in: ["Pending", "Delayed", "Overdue"] },
          plannedDueDate: { $gte: todayStart, $lte: todayEnd }, // 🟢 plannedDueDate se filter
        });
      }
      if (taskCategory === "upcoming") {
        fmsAndConditions.push({
          $or: [
            { status: "Upcoming" },
            {
              plannedDueDate: { $gt: todayEnd },
              status: { $nin: ["Completed", "Stopped", "Not Done"] },
            },
          ],
        });
      }
      if (taskCategory === "completed")
        fmsAndConditions.push({ status: "Completed" });
    }

    if (fmsAndConditions.length > 0) {
      fmsQuery.$and = fmsAndConditions;
    }
  }

  const [tasksResult, fmsTasksResult] = await Promise.all([
    shouldFetchDoThis
      ? Task.find(query)
          .populate("assignedTo", "name email department")
          .populate("assignedBy", "name email")
          .populate("departmentOfAssignToUser", "name")
          .populate("dependencyConfig.taskDependent", "title")
          .sort({ createdAt: -1 })
          .lean()
      : Promise.resolve([]),

    shouldFetchFms
      ? FmsInstanceTask.find(fmsQuery)
          .populate("assignedTo", "name email department assignShift")
          .populate("assignedBy", "name email")
          .populate("updatedBy", "name email")
          .populate("departmentOfAssignToUser", "name")
          .sort({ createdAt: -1 })
          .lean()
      : Promise.resolve([]),
  ]);

  const mappedFmsTasks =
    shouldFetchFms && Array.isArray(fmsTasksResult)
      ? fmsTasksResult.map((task) => ({
          ...task,
          TaskId: task.taskId || "-",
          title: task.description || "-",
          description: task.description || "-",
          startDate: task.plannedStartDate,
          dueDate: task.plannedDueDate,
          status: task.status || "-",
          assignedTo: task.assignedTo,
          assignedBy: task.assignedBy || task.updatedBy || null,
          departmentOfAssignToUser: task.departmentOfAssignToUser,
          taskType: "FmsInstanceTask",
          createdAt: task.createdAt,
        }))
      : [];

  const mappedTasks =
    shouldFetchDoThis && Array.isArray(tasksResult)
      ? tasksResult.map((task) => {
          const t =
            typeof normalizeTask === "function" ? normalizeTask(task) : task;
          return {
            ...t,
            TaskId: t.TaskId || t.taskId || "-",
            title: t.title || "-",
            startDate: t.startDate,
            dueDate: t.dueDate || t.endDate,
            status: t.status || "-",
            assignedTo: t.assignedTo,
            assignedBy: t.assignedBy,
            departmentOfAssignToUser: t.departmentOfAssignToUser,
            taskType: t.taskType || "DoThis Task",
            createdAt: t.createdAt,
          };
        })
      : [];

  const allTasks = [...mappedTasks, ...mappedFmsTasks].sort(
    (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
  );

  // Fallback empty schema headers agar koi record match na kare
  const defaultHeader = [
    "Task ID",
    "Task Title",
    "Description",
    "Task Type",
    "Status",
    "Assigned To",
    "Assigned By",
    "Department",
    "Start Date",
    "Due Date",
    "Completed At",
    // "Created At",
  ];

  let csvContent = "";

  if (allTasks.length === 0) {
    csvContent = defaultHeader.join(",") + "\r\n";
  } else {
    const rows = allTasks.map((item) => ({
      "Task ID": item.TaskId || "-",
      "Task Title": (item.title || item.description || "-").replace(
        /[\r\n]+/g,
        " ",
      ),
      Description: (item.description || "-").replace(/[\r\n]+/g, " "),
      "Task Type": item.taskType || "-",
      Status: item.status || "-",
      "Assigned To": item.assignedTo?.name
        ? `${item.assignedTo.name}${item.assignedTo.email ? ` (${item.assignedTo.email})` : ""}`
        : "-",
      "Assigned By": item.assignedBy?.name
        ? `${item.assignedBy.name}${item.assignedBy.email ? ` (${item.assignedBy.email})` : ""}`
        : "-",
      Department:
        item.departmentOfAssignToUser?.name ||
        item.assignedTo?.department?.name ||
        "-",
      "Start Date": item.startDate
        ? new Date(item.startDate).toLocaleDateString("en-IN")
        : "-",
      "Due Date": item.dueDate
        ? new Date(item.dueDate).toLocaleDateString("en-IN")
        : "-",
      "Completed At": item.completedAt
        ? new Date(item.completedAt).toLocaleDateString("en-IN")
        : "-",
      // "Created At": item.createdAt
      //   ? new Date(item.createdAt).toLocaleDateString("en-IN")
      //   : "-",
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows);
    csvContent = XLSX.utils.sheet_to_csv(worksheet);
  }

  // BOM ko sirf tab include karein jab actual content ho; standard utf-8 binary stream karein
  const csvBuffer = Buffer.from(csvContent, "utf-8");

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename=Tasks_Report_${Date.now()}.csv`,
  );
  res.setHeader("Content-Length", csvBuffer.length);

  return res.end(csvBuffer);
});
// ---------------------------------------------------------
// GET ALL TASKS
// ---------------------------------------------------------
export const getAllTasks = handleAsync(async (req, res, next) => {
  const {
    search,
    status,
    userId,
    createdBy,
    departmentId,
    startDate,
    endDate,
    dateFilter,
    creatorOrAssignorId,
    page = 1,
    limit = 10,
    taskCategory,
    type, // "DelegationTask" ya "RecurringTask"
    frequency,
  } = req.query;

  const skip = (parseInt(page) - 1) * parseInt(limit);
  let tasks = [];
  let total = 0;

  const filterQuery = { isDeleted: { $ne: true } };
  const today = startOfDay(new Date());
  const loggedInUserId = req.cookies.userId || req.user?._id;

  const loggedInUser = await User.findById(loggedInUserId).populate(
    "role",
    "name",
  );

  const roleName = loggedInUser?.role?.name?.toLowerCase();
  const isSuperUser = roleName === "admin" || roleName === "owner";

  if (!isSuperUser) {
    filterQuery.createdBy = loggedInUserId;
  }
  if (frequency) {
    filterQuery.frequency = frequency;
  }
  // --- TAB KE HISAB SE ALAG PAGINATION AUR FILTER (FIX) ---
  if (type) {
    if (type === "DelegationTask") {
      filterQuery.taskType = "DelegationTask";
    } else if (type === "RecurringTask") {
      filterQuery.taskType = "RecurringTask";
    }
  }

  if (creatorOrAssignorId) {
    const creatorFilter = [
      { createdBy: creatorOrAssignorId },
      { assignedBy: creatorOrAssignorId },
    ];
    if (filterQuery.$or) {
      filterQuery.$and = filterQuery.$and || [];
      filterQuery.$and.push({ $or: filterQuery.$or }, { $or: creatorFilter });
      delete filterQuery.$or;
    } else {
      filterQuery.$or = creatorFilter;
    }
  } else {
    if (departmentId && mongoose.Types.ObjectId.isValid(departmentId)) {
      const usersInDept = await User.find({ department: departmentId }).select(
        "_id",
      );
      const userIds = usersInDept.map((u) => u._id);

      if (userId && mongoose.Types.ObjectId.isValid(userId)) {
        if (userIds.some((id) => id.equals(userId))) {
          filterQuery.assignedTo = userId;
        } else {
          return res
            .status(200)
            .json({ success: true, data: [], totalTasks: 0 });
        }
      } else {
        filterQuery.assignedTo = { $in: userIds };
      }
    } else if (userId && mongoose.Types.ObjectId.isValid(userId)) {
      filterQuery.assignedTo = userId;
    }

    if (createdBy) filterQuery.createdBy = createdBy;
  }

  if (taskCategory) {
    let categoryFilter = {};

    if (taskCategory === "today_backlog") {
      const start = startOfDay(new Date());
      const end = endOfDay(new Date());

      categoryFilter = {
        $and: [
          {
            status: { $in: ["Pending", "Delayed", "Overdue"] },
          },
          {
            startDate: {
              $gte: start,
              $lte: end,
            },
          },
        ],
      };
    }

    if (taskCategory === "upcoming") {
      categoryFilter.status = "Upcoming";
    }

    if (taskCategory === "completed") {
      categoryFilter.status = "Completed";
    }

    filterQuery.$and = filterQuery.$and || [];
    filterQuery.$and.push(categoryFilter);
  }

  if (dateFilter) {
    if (dateFilter === "overdue") {
      filterQuery.dueDate = { $lt: today };
    } else if (dateFilter === "dueToday") {
      filterQuery.dueDate = {
        $gte: today,
        $lt: new Date(today.getTime() + 24 * 60 * 60 * 1000),
      };
    }
  }

  if (status && status !== "all") {
    // Case-insensitive regex match (taaki 'pending' aur 'Pending' dono match ho sake)
    filterQuery.status = { $regex: new RegExp(`^${status}$`, "i") };
  }

  let finalQuery = filterQuery;

  if (search && search.trim()) {
    // 1. Regex special characters ko escape karein
    const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    const searchQuery = {
      $or: [
        { title: { $regex: escapedSearch, $options: "i" } },
        { description: { $regex: escapedSearch, $options: "i" } },
        { TaskId: { $regex: escapedSearch, $options: "i" } },
        { taskId: { $regex: escapedSearch, $options: "i" } },
        // 2. Agar TaskId DB mein Number type mein stored ho to string mein convert karke match karein
        {
          $expr: {
            $regexMatch: {
              input: { $toString: { $ifNull: ["$TaskId", ""] } },
              regex: escapedSearch,
              options: "i",
            },
          },
        },
      ],
    };

    finalQuery = { $and: [filterQuery, searchQuery] };
  }

  // Count aur query execution
  total = await Task.countDocuments(finalQuery);

  const rawTasks = await Task.find(finalQuery)
    .populate("assignedTo", "name email department")
    .populate("assignedBy", "name email")
    .populate("departmentOfAssignToUser", "name")
    .populate("dependencyConfig.taskDependent", "title")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(parseInt(limit));

  tasks = rawTasks.map(normalizeTask);

  res.status(200).json({
    success: true,
    data: tasks,
    totalTasks: total,
    currentPage: parseInt(page),
    perPage: parseInt(limit),
    totalPages: Math.ceil(total / parseInt(limit)),
  });
});

// ---------------------------------------------------------
// GET BY ID
// ---------------------------------------------------------
export const getTaskById = handleAsync(async (req, res, next) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id))
    return next(new AppError("Invalid ID", 400));

  const task = await Task.findById(id)
    .populate("assignedTo", "name email")
    .populate("assignedBy", "name email")
    .populate("createdBy", "name email")
    .populate("updatedBy", "name email")
    .populate("dependencyConfig.taskDependent", "title TaskId");

  if (!task) return next(new AppError("Task not found", 404));
  if (task.status === "Completed") {
    try {
      const parentCompletedAt = task.completedAt || new Date();

      const children = await Task.find({
        "dependencyConfig.taskDependent": task._id,
      }).exec();

      for (const child of children) {
        const dep = child.dependencyConfig || {};
        const startSetting = (dep.startTimeSetting || "").toLowerCase();

        if (startSetting === "actual-to-planned") {
          const x =
            dep.xValue !== null && dep.xValue !== undefined
              ? Number(dep.xValue)
              : 0;
          const freqStr = (dep.isDependentFrequency || "").toLowerCase();

          let newStart = new Date(parentCompletedAt);
          if (freqStr.includes("hour")) {
            newStart.setHours(newStart.getHours() + x);
          } else {
            newStart.setDate(newStart.getDate() + x);
          }

          let durationDays = null;
          if (dep.taskEndDays !== null && dep.taskEndDays !== undefined) {
            durationDays = Number(dep.taskEndDays);
          } else if (child.dueDate && child.startDate) {
            const ms =
              new Date(child.dueDate).getTime() -
              new Date(child.startDate).getTime();
            durationDays = Math.ceil(ms / (24 * 60 * 60 * 1000));
          }

          let newDue = null;
          if (durationDays !== null && !isNaN(durationDays)) {
            const addDays = Math.max(0, Number(durationDays) - 1);
            newDue = new Date(newStart);
            newDue.setDate(newDue.getDate() + addDays);
          }

          const update = { startDate: newStart };
          if (newDue) update.dueDate = newDue;

          await Task.findByIdAndUpdate(child._id, update, { new: true }).exec();
        }
      }
    } catch (err) {
      console.error(
        "Failed to update dependent children on parent completion:",
        err,
      );
    }
  }

  res.status(200).json({
    success: true,
    data: normalizeTask(task),
  });
});

export const getConversations = handleAsync(async (req, res) => {
  const { id } = req.params;

  const task = await Task.findById(id).populate({
    path: "conversationId",
    populate: {
      path: "participants",
      select: "name email",
    },
  });

  if (!task || !task.conversationId) {
    return res.status(404).json({
      success: false,
      message: "Task or conversation not found",
    });
  }

  const messages = await Messages.find({
    conversationId: task.conversationId._id,
  })
    .sort({ createdAt: -1 })
    .limit(50)
    .populate("sender", "name email");

  res.json({
    success: true,
    data: {
      conversation: task.conversationId,
      messages,
    },
  });
});

export const toggleTaskCompletion = handleAsync(async (req, res, next) => {
  const { id } = req.params;
  const { completeStatus } = req.body;

  const existingTask = await Task.findById(id)
    .populate("assignedTo", "name email assignShift")
    .populate(
      "assignedBy",
      "name email telegramChatId telegramUserName telegramNotificationsEnabled isDeleted isActive",
    );

  if (!existingTask) return next(new AppError("Task not found", 404));

  let conversation = null;

  if (existingTask.conversationId) {
    conversation = await Conversations.findById(existingTask.conversationId);
  }

  if (!conversation) {
    conversation = await Conversations.create({
      taskId: existingTask._id,
      taskType: existingTask.taskType,
      participants: [
        existingTask.assignedTo?._id,
        existingTask.assignedBy?._id,
      ].filter(Boolean),
    });

    existingTask.conversationId = conversation._id;
    await existingTask.save();
  }

  const oldData = existingTask.toObject();

  const updateData = {
    completeStatus,
    updatedBy: req.user._id,
  };

  if (completeStatus) {
    // 1. CHECKLIST VALIDATION
    if (existingTask.checklist && existingTask.checklist.length > 0) {
      const allChecklistDone = existingTask.checklist.every(
        (item) => item?.isCompleted === true,
      );

      if (!allChecklistDone) {
        return res.status(400).json({
          success: false,
          message:
            "Please complete all checklist items before marking task complete",
        });
      }
    }

    // 2. SOCKET & NOTIFICATIONS (Deduplicated: assignedBy + Bucket createdBy)
    const io = getIO();
    const completedTime = new Date();
    const recipientsMap = new Map();

    // Add assignedBy
    if (existingTask.assignedBy?._id) {
      recipientsMap.set(
        existingTask.assignedBy._id.toString(),
        existingTask.assignedBy,
      );
    }

    // If task belongs to a bucket, fetch bucket & add bucket.createdBy
    if (existingTask.bucketId) {
      const bucket = await TaskBucket.findById(existingTask.bucketId).populate(
        "createdBy",
        "name email telegramChatId telegramUserName telegramNotificationsEnabled isDeleted isActive",
      );

      if (bucket?.createdBy?._id) {
        recipientsMap.set(bucket.createdBy._id.toString(), bucket.createdBy);
      }
    }

    // Exclude the assignee themselves if they completed their own task
    const assigneeIdStr = existingTask.assignedTo?._id?.toString();
    if (assigneeIdStr) {
      recipientsMap.delete(assigneeIdStr);
    }

    const frontendUrl = `${process.env.BASE_URL}/my-day/view`;

    for (const [recipientId, recipient] of recipientsMap.entries()) {
      // Skip deleted or inactive users
      if (recipient.isDeleted || recipient.isActive === false) continue;

      // A. Socket IO Notification
      if (io) {
        io.to(recipientId).emit("notification", {
          type: "TASK_COMPLETED",
          title: "Task Completed",
          description: `Task "${existingTask.title}" completed.`,
          taskId: existingTask._id,
          TaskId: existingTask.TaskId,
        });
      }

      // B. Email Notification
      if (recipient.email) {
        const emailTemplate = taskCompletedTemplate({
          assignedByName: recipient.name || "Manager",
          completedBy: existingTask.assignedTo?.name || "User",
          taskId: existingTask.TaskId,
          title: existingTask.title,
          remark: existingTask.remark || "",
          completedAt: moment(completedTime).format("DD MMM YYYY, hh:mm A"), // Output: "16 Nov 2026, 12:37 PM"
          frontendUrl,
        });

        sendEmail({
          to: recipient.email,
          subject: emailTemplate.subject,
          html: emailTemplate.html,
        });
      }

      // C. Existing Notification Helper (Telegram / Push)
      sendNotification({
        type: "TASK_COMPLETED",
        task: existingTask,
        actor: req.user,
        userId: recipient._id,
      });

      // D. Database In-App Notification
      await Notifications.create({
        user: recipient._id,
        fromUser: existingTask.assignedTo?._id,
        type: "TASK_COMPLETED",
        title: "Task Completed",
        description: `Task "${existingTask.title}" completed please check your email.`,
        relatedId: existingTask._id,
        taskId: existingTask._id,
        conversationId: conversation._id,
      });
    }

    updateData.isReopen = false;
    updateData.reopenedBy = null;
    updateData.reopenedAt = null;
    updateData.reopenedReason = null;

    updateData.status = "Completed";
    updateData.taskDoneBy = req.cookies.userId || req.user._id;
    updateData.completedAt = completedTime;
  } else {
    updateData.status = "Pending";
    updateData.taskDoneBy = null;
    updateData.completedAt = null;
  }

  const updatedTask = await Task.findByIdAndUpdate(id, updateData, {
    new: true,
  });

  const newData = updatedTask.toObject();

  const message = completeStatus
    ? `✅ Task "${updatedTask.title}" marked as completed`
    : `↩️ Task "${updatedTask.title}" marked as pending`;

  await createLog({
    action: "UPDATE",
    module: "TASK",
    documentId: updatedTask._id,
    performedBy: req.user._id,
    oldData,
    newData,
    message,
  });

  const justCompleted =
    completeStatus === true && oldData.status !== "Completed";

  // 3. UNLOCK & CALCULATE DEPENDENT TASKS (ACTUAL-TO-PLANNED - EXACT FMS LOGIC)
  if (justCompleted) {
    const dependentTasks = await Task.find({
      "dependencyConfig.taskDependent": updatedTask._id,
      "dependencyConfig.startTimeSetting": "actual-to-planned",
      waitingForParent: true,
    }).populate({
      path: "assignedTo",
      populate: { path: "assignShift" },
    });

    console.log("Dependent tasks found:", dependentTasks.length);

    for (const depTask of dependentTasks) {
      try {
        const workShift = depTask.assignedTo?.assignShift;
        if (!workShift) continue;

        const targetChildDeptId =
          depTask.departmentOfAssignToUser ||
          depTask.assignedTo?.department ||
          depTask.assignedTo?._id;

        // Parent Completion Time se Start Date Determine Hogi
        let childStart = new Date(updatedTask.completedAt);

        // Working Day & Shift Boundary Check for Child Start Date
        const isTodayWorking = await isWorkingDay(
          childStart,
          workShift,
          targetChildDeptId,
        );
        const isTodayHoli = await isHoliday(childStart, targetChildDeptId);
        const shiftEnd = snapToShiftTime(childStart, workShift, false);

        if (!isTodayWorking || isTodayHoli || childStart >= shiftEnd) {
          let nextDay = new Date(childStart);
          if (childStart >= shiftEnd) {
            nextDay.setDate(nextDay.getDate() + 1);
          }

          const nextWorkingShift = await nextWorkingShiftDate(
            nextDay,
            workShift._id,
            {},
            targetChildDeptId,
          );

          childStart = snapToShiftTime(nextWorkingShift, workShift, true);
        }

        // FMS Frequency Parser ({ isDay: boolean, value: number })
        const freqParsed = parseFrequencyToHours(
          depTask.dependencyConfig?.isDependentFrequency,
          depTask.dependencyConfig?.xValue,
        );

        // Forward Lag Duration always positive
        freqParsed.value = Math.abs(freqParsed.value);

        // FMS Duration Engine for Due Date Calculation
        const childDue = await calculateCalendarDurationWithShiftSnap(
          childStart,
          freqParsed,
          workShift._id,
          targetChildDeptId,
        );

        // Calculate taskEndDays & taskEndTime
        let calculatedTaskEndDays = null;
        let calculatedTaskEndTime = null;

        if (
          childStart &&
          childDue &&
          !isNaN(childStart.getTime()) &&
          !isNaN(childDue.getTime()) &&
          childDue >= childStart
        ) {
          const startDay = new Date(childStart);
          const dueDay = new Date(childDue);

          startDay.setHours(0, 0, 0, 0);
          dueDay.setHours(0, 0, 0, 0);

          const diffMs = dueDay.getTime() - startDay.getTime();
          calculatedTaskEndDays =
            Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1;

          calculatedTaskEndTime = `${String(childDue.getHours()).padStart(2, "0")}:${String(
            childDue.getMinutes(),
          ).padStart(2, "0")}`;
        }

        // SAVE UNLOCKED CHILD TASK
        const childTask = await Task.findById(depTask._id);

        if (childTask) {
          childTask.startDate = childStart;
          childTask.dueDate = childDue;
          childTask.plannedStartDate = childStart;
          childTask.plannedDueDate = childDue;
          childTask.taskEndDays = calculatedTaskEndDays;
          childTask.taskEndTime = calculatedTaskEndTime;
          childTask.waitingForParent = false;
          childTask.status = "Pending";
          childTask.updatedAt = new Date();

          await childTask.save();

          console.log(`✅ UNLOCKED & UPDATED CHILD TASK ${depTask.TaskId}:`);
          console.log(`   Start: ${childStart.toISOString()}`);
          console.log(`   Due: ${childDue.toISOString()}`);
          console.log(`   taskEndDays: ${calculatedTaskEndDays}`);
          console.log(`   taskEndTime: ${calculatedTaskEndTime}`);
        }
      } catch (err) {
        console.error(`❌ Error unlocking child task ${depTask.TaskId}:`, err);
      }
    }
  }

  res.status(200).json({
    success: true,
    data: normalizeTask(updatedTask),
  });
});

// ---------------------------------------------------------
// DELETE
// ---------------------------------------------------------
export const deleteTask = handleAsync(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.Types.ObjectId.isValid(id))
    return next(new AppError("Invalid ID", 400));

  try {
    const task = await Task.findById(id);
    if (!task) {
      return next(new AppError("Task not found", 404));
    }

    if (task.bucketId) {
      await TaskBucket.findByIdAndUpdate(task.bucketId, {
        $pull: {
          generatedTasks: task._id,
        },
      });
    }

    task.isDeleted = true;
    await task.save();

    const historyDoc = await DeleteTaskHistory.create({
      deleteParentTaskId: task.recurrenceTaskId || null,
      deletedBy: req.cookies?.userId || req.user?._id || null,
      remark: "Soft deleted task",
      deletedTasksCount: 1,
      deletedTaskIds: [task._id],
    });

    res.status(200).json({
      success: true,
      message: "Task deleted successfully",
      deletedCount: 1,
      deletedTaskIds: [task._id],
      historyId: historyDoc._id,
    });
  } catch (err) {
    return next(err);
  }
});

export const deleteParentAndChildren = handleAsync(async (req, res, next) => {
  const { id } = req.params;
  const { remark } = req.body || {};

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return next(new AppError("Invalid ID", 400));
  }

  const parent = await Task.findById(id);
  if (!parent) {
    return next(new AppError("Task not found", 404));
  }

  const toDeleteIds = [parent._id];
  let queue = [parent._id];

  while (queue.length > 0) {
    const children = await Task.find({
      "dependencyConfig.taskDependent": { $in: queue },
    }).select("_id");

    if (!children.length) break;

    const childIds = children.map((c) => c._id);

    const newIds = childIds.filter(
      (cid) => !toDeleteIds.some((existing) => existing.equals(cid)),
    );

    if (!newIds.length) break;

    toDeleteIds.push(...newIds);
    queue = newIds;
  }

  await Task.deleteMany({ _id: { $in: toDeleteIds } });

  if (parent.bucketId) {
    await TaskBucket.updateOne(
      { _id: parent.bucketId },
      { $pull: { generatedTasks: { $in: toDeleteIds } } },
    );
  }

  const historyDoc = await DeleteTaskHistory.create({
    deleteParentTaskId: parent.TaskId || parent._id.toString(),
    deletedBy: req.user?._id || null,
    remark: remark || "",
    deletedTasksCount: toDeleteIds.length,
    deletedTaskIds: toDeleteIds,
  });

  return res.status(200).json({
    success: true,
    message: `Parent task and ${toDeleteIds.length - 1} dependent task(s) deleted`,
    deletedCount: toDeleteIds.length,
    deletedTaskIds: toDeleteIds,
    historyId: historyDoc?._id || null,
  });
});

// ---------------------------------------------------------
// HELPER: Normalize Response
// ---------------------------------------------------------
function normalizeTask(task) {
  if (!task) return null;
  const obj =
    typeof task.toObject === "function" ? task.toObject() : { ...task };
  const dep = obj.dependencyConfig || {};

  return {
    ...obj,
    id: obj._id,
    taskId: obj.TaskId,
    asignBy: obj.assignedBy,
    parentTask: dep.taskDependent,
    startTimeSetting: dep.startTimeSetting,
    isDependentFrequency: dep.isDependentFrequency,
    xValue: dep.xValue,
    taskEndDays: obj.taskEndDays ?? null,
    taskType:
      obj.taskType || (obj.frequency ? "RecurringTask" : "DelegationTask"),
  };
}
export const downloadAttachment = handleAsync(async (req, res, next) => {
  const { filePath } = req.query;

  if (!filePath) {
    return next(new AppError("File path is required", 400));
  }

  if (filePath.includes("..")) {
    return next(new AppError("Invalid file path", 400));
  }

  const fullPath = path.join(process.cwd(), "uploads", filePath);

  if (!fs.existsSync(fullPath)) {
    return next(new AppError("File not found", 404));
  }

  res.sendFile(fullPath);
});

export const uploadAttachment = handleAsync(async (req, res, next) => {
  if (!req.files || req.files.length === 0) {
    return next(new AppError("No files uploaded.", 400));
  }

  const filenames = req.files.map((file) => file.filename);

  res.status(200).json({
    success: true,
    message: "Files uploaded successfully",
    data: { filenames: filenames },
  });
});

const parseFlexibleDate = (dateStr) => {
  if (!dateStr) return null;

  const parts = dateStr.split(/[-/]/).map((p) => parseInt(p, 10));

  if (parts.length !== 3) return null;

  let day, month, year;

  if (parts[0] > 1000) {
    [year, month, day] = parts;
  } else {
    const [p1, p2, p3] = parts;

    year = p3;

    if (p2 > 12) {
      day = p2;
      month = p1;
    } else if (p1 > 12) {
      day = p1;
      month = p2;
    } else {
      day = p1;
      month = p2;
    }
  }

  const date = new Date(year, month - 1, day);

  return isNaN(date.getTime()) ? null : date;
};

export const importTasks = handleAsync(async (req, res, next) => {
  if (!req.file) {
    return next(new AppError("No file uploaded.", 400));
  }

  const filePath = req.file.path;

  const importLog = [];
  const validTasks = [];
  let rows = [];
  let rowCount = 0;

  try {
    if (
      req.file.mimetype === "text/csv" ||
      req.file.originalname.toLowerCase().endsWith(".csv")
    ) {
      rows = await new Promise((resolve, reject) => {
        const results = [];
        fs.createReadStream(filePath)
          .pipe(csv())
          .on("data", (data) => results.push(data))
          .on("end", () => resolve(results))
          .on("error", (error) => reject(error));
      });
    } else {
      const workbook = XLSX.readFile(filePath);
      const sheetName = workbook.SheetNames[0];
      rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName]);
    }

    if (rows.length === 0) {
      fs.unlinkSync(filePath);
      return next(
        new AppError(
          "The uploaded file is empty or in an unsupported format.",
          400,
        ),
      );
    }

    const headers = Object.keys(rows[0] || {}).map((h) => String(h).trim());
    const normalize = (s) =>
      String(s)
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
    const normalized = headers.map(normalize);

    const required = {
      delegation: [
        "tasktitle",
        "taskdescription",
        "assigntoemail",
        "assigntouserdepartment",
        "startdate",
        "taskenddays",
      ],
      recurring: [
        "tasktitle",
        "taskdescription",
        "assigntoemail",
        "assigntouserdepartment",
        "startdate",
        "frequency",
        "enddate",
      ],
      dependent: [
        "taskid",
        "tasktitle",
        "taskdescription",
        "assigntoemail",
        "assigntouserdepartment",
        "starttimesetting",
        "frequency",
        "xvalue",
      ],
    };

    let detected = "delegation";
    if (normalized.includes("taskid")) detected = "dependent";
    else if (normalized.includes("frequency") && normalized.includes("enddate"))
      detected = "recurring";

    const missing = required[detected].filter((h) => !normalized.includes(h));
    if (missing.length > 0) {
      const suspects = headers.filter((h) =>
        missing.some(
          (m) =>
            h.toLowerCase().includes(m.replace(/([a-z])([A-Z])/g, "$1 $2")) ||
            m.includes(h.toLowerCase().replace(/[^a-z0-9]/g, "")),
        ),
      );
      fs.unlinkSync(filePath);
      return next(
        new AppError(
          `Missing required column(s) for ${detected} import: ${missing.join(", ")}. Please use exact header names.${suspects.length ? " Suspect headers: " + suspects.join(", ") : ""}`,
          400,
        ),
      );
    }

    for (const row of rows) {
      rowCount++;

      try {
        const {
          "Task Title": title,
          "Task Description": description,
          "Assign To(Email)": assignToEmail,
          "Assign To(Name)": assignToName,
          "Assign To UserDepartment": departmentName,
          "Start Date": startDateStr,
          "Due Date": dueDateStr,
          "Task End Days": taskEndDaysStr,
          isDependent: isDependentStr,
          "Attachment File": attachmentFile,
          "Check List": checkListStr,
          Frequency: frequency,
          "Task ID": parentTaskId,
          "Start Time Setting": startTimeSetting,
          "X Value": xValue,
          "End Date": endDateStr,
          "Week Days": weekDaysStr,
        } = row;

        const trimStr = (v) => (v ? String(v).trim() : "");

        const trimmedStartDateStr = trimStr(startDateStr);
        const trimmedTaskEndDays = trimStr(taskEndDaysStr);
        const trimmedDueDateStr = trimStr(dueDateStr);
        const trimmedEndDateStr = trimStr(endDateStr);
        const trimmedIsDependentStr = trimStr(isDependentStr);
        const trimmedParentTaskId = trimStr(parentTaskId);
        const trimmedStartTimeSetting = trimStr(startTimeSetting);
        const trimmedXValue = trimStr(xValue);
        const trimmedFrequency = trimStr(frequency);

        const weekDaysArr = weekDaysStr
          ? String(weekDaysStr)
              .split(",")
              .map((d) => d.trim().toLowerCase())
              .filter(Boolean)
          : [];

        if (!title || !description || !assignToEmail || !departmentName) {
          throw new Error(
            "Missing required fields: Task Title, Task Description, Assign To(Email), Assign To UserDepartment.",
          );
        }

        const assignToEmails = assignToEmail
          .split(",")
          .map((e) => e.trim())
          .filter(Boolean);
        const assignToNames = assignToName
          ? String(assignToName)
              .split(",")
              .map((n) => n.trim())
              .filter(Boolean)
          : [];
        const departmentNames = departmentName
          .split(",")
          .map((d) => d.trim())
          .filter(Boolean);

        if (assignToEmails.length === 0) {
          throw new Error('At least one "Assign To(Email)" is required.');
        }
        if (
          assignToNames.length > 0 &&
          assignToNames.length !== assignToEmails.length
        ) {
          throw new Error(
            "Assign To(Name) count must match Assign To(Email) count.",
          );
        }

        const usersForThisRow = [];

        if (assignToEmails.length === 1 && departmentNames.length >= 1) {
          const query = { email: assignToEmails[0] };
          if (assignToNames[0]) query.name = assignToNames[0];

          // Populate assignShift for FMS Date Calculations
          const user = await User.findOne(query).populate("assignShift");
          if (!user) throw new Error(`User "${assignToEmails[0]}" not found.`);

          for (const deptName of departmentNames) {
            const escapedDept = deptName
              .trim()
              .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

            const department = await Department.findOne({
              name: { $regex: `^\\s*${escapedDept}\\s*$`, $options: "i" },
            });
            if (!department)
              throw new Error(`Department "${deptName}" not found.`);

            const userDepts = Array.isArray(user.department)
              ? user.department
              : user.department
                ? [user.department]
                : [];

            const belongs = userDepts.some((d) => {
              const deptId = d?._id || d?.department || d;
              return deptId && deptId.toString() === department._id.toString();
            });

            if (!belongs)
              throw new Error(
                `User "${assignToEmails[0]}" does not belong to "${deptName}".`,
              );

            usersForThisRow.push({
              user,
              departmentId: department._id,
              departmentName: deptName,
            });
          }
        } else {
          if (assignToEmails.length !== departmentNames.length) {
            throw new Error(
              "When using multiple users, department count must match user count.",
            );
          }
          for (let i = 0; i < assignToEmails.length; i++) {
            const deptName = departmentNames[i];
            const department = await Department.findOne({
              name: { $regex: `^${deptName}$`, $options: "i" },
            });
            if (!department)
              throw new Error(`Department "${deptName}" not found.`);

            const query = { email: assignToEmails[i] };
            if (assignToNames[i]) query.name = assignToNames[i];

            const user = await User.findOne(query).populate("assignShift");
            if (!user)
              throw new Error(`User "${assignToEmails[i]}" not found.`);

            const belongs =
              Array.isArray(user.department) &&
              user.department.some(
                (id) => id.toString() === department._id.toString(),
              );
            if (!belongs)
              throw new Error(
                `User "${assignToEmails[i]}" does not belong to "${deptName}".`,
              );

            usersForThisRow.push({
              user,
              departmentId: department._id,
              departmentName: deptName,
            });
          }
        }

        const isDependent =
          trimmedIsDependentStr.toLowerCase() === "true" ||
          Boolean(trimmedParentTaskId);
        const isRecurrent = detected === "recurring";

        let parsedStartDate = trimmedStartDateStr
          ? parseFlexibleDate(trimmedStartDateStr)
          : null;
        let parsedDueDate = trimmedDueDateStr
          ? parseFlexibleDate(trimmedDueDateStr)
          : null;
        let endDate = trimmedEndDateStr
          ? parseFlexibleDate(trimmedEndDateStr)
          : null;
        const taskEndDays = trimmedTaskEndDays
          ? Number(trimmedTaskEndDays)
          : null;

        if (!isDependent && !isRecurrent) {
          if (!taskEndDays || isNaN(taskEndDays)) {
            throw new Error(
              "Task End Days must be a valid number for delegation tasks.",
            );
          }
        }
        if (!isDependent && !parsedStartDate) {
          throw new Error(
            "Start Date is required for delegation and recurring tasks.",
          );
        }
        if (isDependent && trimmedStartDateStr && !parsedStartDate) {
          throw new Error(
            "Invalid Start Date format. Use DD-MM-YYYY or YYYY-MM-DD.",
          );
        }

        let depFreqNormalized = null;
        if (isDependent) {
          if (!trimmedFrequency)
            throw new Error(
              'Frequency is required for dependent tasks. Use "T+X in days" or "T+X in hours".',
            );
          const f = trimmedFrequency.toLowerCase();
          if (/t\+x\s*.*days|t\+xdays/i.test(f))
            depFreqNormalized = "T+X in days";
          else if (/t\+x\s*.*hours|t-?x\s*.*hours|t\+xhours/i.test(f))
            depFreqNormalized = "T-X in hours";
          else
            throw new Error(
              `Invalid Frequency "${trimmedFrequency}". Allowed: "T+X in days" or "T+X in hours".`,
            );
        }

        let finalAttachmentPath = null;
        if (attachmentFile) {
          const attachmentPath = path.join(
            process.cwd(),
            "uploads",
            String(attachmentFile).trim(),
          );
          if (!fs.existsSync(attachmentPath)) {
            throw new Error(
              `Attachment file "${attachmentFile}" not found in uploads directory.`,
            );
          }
          finalAttachmentPath = String(attachmentFile).trim();
        }

        const checklist = checkListStr
          ? String(checkListStr)
              .split(",")
              .map((item) => ({ text: item.trim() }))
          : [];
        const assignByEmpCodeKey = Object.keys(row).find((k) =>
          [
            "assignbyemployeecode",
            "assignedbyemployeecode",
            "employeecode",
          ].includes(normalize(k)),
        );
        const trimmedAssignByEmpCode = trimStr(
          assignByEmpCodeKey ? row[assignByEmpCodeKey] : "",
        );

        let assignedByUserId = req.user._id;
        if (trimmedAssignByEmpCode) {
          const assignByUser = await User.findOne({
            employeeCode: {
              $regex: `^${trimmedAssignByEmpCode.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
              $options: "i",
            },
          }).select("_id");

          if (!assignByUser) {
            throw new Error(
              `Assign By user with Employee Code "${trimmedAssignByEmpCode}" not found.`,
            );
          }
          assignedByUserId = assignByUser._id;
        }
        const rowCreated = [];

        for (const item of usersForThisRow) {
          const { user, departmentId, departmentName: deptLabel } = item;
          const workShift = user.assignShift;

          if (!workShift) {
            throw new Error(`No workshift assigned to user ${user.email}.`);
          }

          let finalStartDate = parsedStartDate;
          let finalDueDate = parsedDueDate;
          let isActualToPlanned = false;

          // =========================================================
          // 🟢 FMS DATE ENGINE FOR IMPORTED TASKS
          // =========================================================
          if (isDependent) {
            const parentTask = await Task.findOne({
              TaskId: trimmedParentTaskId,
            });
            if (!parentTask)
              throw new Error(
                `Parent task ID "${trimmedParentTaskId}" not found.`,
              );

            const startTimeSettingNormalized =
              trimmedStartTimeSetting === "Planned to Planned" ||
              trimmedStartTimeSetting === "planned-to-planned"
                ? "planned-to-planned"
                : "actual-to-planned";

            isActualToPlanned =
              startTimeSettingNormalized === "actual-to-planned";

            if (isActualToPlanned) {
              finalStartDate = null;
              finalDueDate = null;
            } else {
              // Planned-to-planned: Calculate dates using FMS pipeline
              const assignedParentUser = await User.findById(
                parentTask.assignedTo,
              ).populate("assignShift");
              const parentWorkShift = assignedParentUser?.assignShift;
              const isSameShift =
                String(workShift?._id) === String(parentWorkShift?._id);

              const parentStart =
                parentTask.startDate || parentTask.plannedStartDate;
              const parentDue = parentTask.dueDate || parentTask.plannedDueDate;

              let taskStartDate = parentDue
                ? new Date(parentDue)
                : parentStart
                  ? new Date(parentStart)
                  : new Date();

              const isWorking = await isWorkingDay(
                taskStartDate,
                workShift,
                departmentId,
              );
              const isHoli = await isHoliday(taskStartDate, departmentId);
              const shiftEnd = snapToShiftTime(taskStartDate, workShift, false);

              if (
                !isWorking ||
                isHoli ||
                taskStartDate >= shiftEnd ||
                !isSameShift
              ) {
                let nextDay = new Date(taskStartDate);
                if (taskStartDate >= shiftEnd) {
                  nextDay.setDate(nextDay.getDate() + 1);
                }

                const nextWorkingShift = await nextWorkingShiftDate(
                  nextDay,
                  workShift._id,
                  {},
                  departmentId,
                );

                taskStartDate = snapToShiftTime(
                  nextWorkingShift,
                  workShift,
                  true,
                );
              }

              const rawX = Math.abs(Number(trimmedXValue) || 0);
              const isDayFreq = depFreqNormalized === "T+X in days";
              const freqParsed = { isDay: isDayFreq, value: rawX };

              finalStartDate = taskStartDate;
              finalDueDate = await calculateCalendarDurationWithShiftSnap(
                taskStartDate,
                freqParsed,
                workShift._id,
                departmentId,
              );
            }

            const existingDep = await Task.findOne({
              title: title.trim(),
              assignedTo: user._id,
              "dependencyConfig.taskDependent": parentTask._id,
            });
            if (existingDep) {
              importLog.push({
                row: rowCount,
                status: "skipped",
                reason: `Duplicate dependent task for ${user.email} linked to parent ${trimmedParentTaskId}.`,
                user: user.email,
                department: deptLabel,
                taskTitle: title.trim(),
              });
              continue;
            }
          } else {
            // Non-dependent / Standard Task Date calculations
            let taskStartDate = parsedStartDate
              ? new Date(parsedStartDate)
              : new Date();

            if (
              taskStartDate.getHours() === 0 &&
              taskStartDate.getMinutes() === 0
            ) {
              taskStartDate = snapToShiftTime(taskStartDate, workShift, true);
            }

            const isWorking = await isWorkingDay(
              taskStartDate,
              workShift,
              departmentId,
            );
            const isHoli = await isHoliday(taskStartDate, departmentId);
            const shiftEnd = snapToShiftTime(taskStartDate, workShift, false);

            if (!isWorking || isHoli || taskStartDate >= shiftEnd) {
              let nextDay = new Date(taskStartDate);
              if (taskStartDate >= shiftEnd) {
                nextDay.setDate(nextDay.getDate() + 1);
              }

              const nextWorkingShift = await nextWorkingShiftDate(
                nextDay,
                workShift._id,
                {},
                departmentId,
              );

              taskStartDate = snapToShiftTime(
                nextWorkingShift,
                workShift,
                true,
              );
            }

            finalStartDate = taskStartDate;

            if (taskEndDays && !isNaN(taskEndDays)) {
              const endDaysParsed = { isDay: true, value: Number(taskEndDays) };
              finalDueDate = await calculateCalendarDurationWithShiftSnap(
                finalStartDate,
                endDaysParsed,
                workShift._id,
                departmentId,
              );
            } else if (parsedDueDate) {
              finalDueDate = new Date(parsedDueDate);
              if (
                finalDueDate.getHours() === 0 &&
                finalDueDate.getMinutes() === 0
              ) {
                finalDueDate = snapToShiftTime(finalDueDate, workShift, false);
              }
            }

            // Duplicate Check
            const existingTask = await Task.findOne({
              title: title.trim(),
              assignedTo: user._id,
              startDate: {
                $gte: startOfDay(finalStartDate),
                $lt: startOfDay(new Date(finalStartDate.getTime() + 86400000)),
              },
            });
            if (existingTask) {
              importLog.push({
                row: rowCount,
                status: "skipped",
                reason: `Duplicate: task "${title.trim()}" for ${user.email} on same start date already exists.`,
                user: user.email,
                department: deptLabel,
                taskTitle: title.trim(),
              });
              continue;
            }
          }

          // Calculate TaskEndDays
          let calculatedTaskEndDays = taskEndDays;
          if (finalStartDate && finalDueDate) {
            const startDay = new Date(finalStartDate);
            const dueDay = new Date(finalDueDate);
            startDay.setHours(0, 0, 0, 0);
            dueDay.setHours(0, 0, 0, 0);

            const diffMs = dueDay.getTime() - startDay.getTime();
            calculatedTaskEndDays =
              Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1;
          }

          const taskData = {
            title: title.trim(),
            description: description.trim(),
            assignedTo: user._id,
            assignedBy: assignedByUserId,
            createdBy: req.user._id,
            startDate: finalStartDate,
            dueDate: finalDueDate,
            plannedStartDate: finalStartDate,
            plannedDueDate: finalDueDate,
            taskEndDays: calculatedTaskEndDays,
            attachmentFile: finalAttachmentPath,
            isDependent,
            waitingForParent: isActualToPlanned,
            departmentOfAssignToUser: departmentId,
            checklist,
          };

          let taskInstance;

          if (isDependent) {
            const parentTask = await Task.findOne({
              TaskId: trimmedParentTaskId,
            });

            taskInstance = new DelegationTask({
              ...taskData,
              dependencyConfig: {
                taskDependent: parentTask._id,
                startTimeSetting:
                  trimmedStartTimeSetting === "Planned to Planned" ||
                  trimmedStartTimeSetting === "planned-to-planned"
                    ? "planned-to-planned"
                    : "actual-to-planned",
                isDependentFrequency: depFreqNormalized,
                xValue: Math.abs(Number(trimmedXValue) || 0),
              },
            });
          } else if (trimmedFrequency) {
            taskInstance = new RecurringTask({
              ...taskData,
              endDate,
              weekDays: weekDaysArr,
              frequency: trimmedFrequency,
            });
          } else {
            taskInstance = new DelegationTask(taskData);
          }

          // Counter for TaskId
          const now = new Date();
          const yy = String(now.getFullYear()).slice(-2);
          const mm = String(now.getMonth() + 1).padStart(2, "0");
          const period = `${yy}${mm}`;
          const counter = await Counter.findByIdAndUpdate(
            { _id: `taskId-${period}` },
            { $inc: { seq: 1 } },
            { new: true, upsert: true },
          );
          taskInstance.TaskId = `${period}${counter.seq.toString().padStart(4, "0")}`;

          validTasks.push(taskInstance);
          rowCreated.push({
            user: user.email,
            department: deptLabel,
            taskId: taskInstance.TaskId,
          });
        }

        rowCreated.forEach(({ user: email, department: dept, taskId }) => {
          importLog.push({
            row: rowCount,
            status: "imported",
            reason: "OK",
            user: email,
            department: dept,
            taskTitle: title.trim(),
            taskId,
          });
        });
      } catch (rowError) {
        importLog.push({
          row: rowCount,
          status: "error",
          reason: rowError.message,
          user: row["Assign To(Email)"] || "",
          department: row["Assign To UserDepartment"] || "",
          taskTitle: row["Task Title"] || "",
          taskId: null,
        });
      }
    }

    let insertedCount = 0;
    if (validTasks.length > 0) {
      await Task.insertMany(validTasks);
      insertedCount = validTasks.length;
    }

    const importedRows = importLog.filter((l) => l.status === "imported");
    const skippedRows = importLog.filter((l) => l.status === "skipped");
    const errorRows = importLog.filter((l) => l.status === "error");

    let errorFile = null;
    const failedRows = [...skippedRows, ...errorRows];
    if (failedRows.length > 0) {
      const parser = new Parser({
        fields: [
          "row",
          "status",
          "reason",
          "user",
          "department",
          "taskTitle",
          "taskId",
        ],
      });
      const csvContent = parser.parse(failedRows);
      const errorFileName = `${Date.now()}-import-errors.csv`;
      const errorFilePath = path.join(process.cwd(), "uploads", errorFileName);
      fs.writeFileSync(errorFilePath, csvContent);
      errorFile = errorFileName;
    }

    return res.status(200).json({
      success: insertedCount > 0,
      message:
        insertedCount > 0
          ? `Import complete. ${insertedCount} task(s) created across ${importedRows.length} row(s).`
          : "No tasks were imported. All rows had errors or duplicates.",
      summary: {
        totalRows: rowCount,
        imported: importedRows.length,
        skipped: skippedRows.length,
        errors: errorRows.length,
      },
      log: importLog,
      errorFile,
    });
  } catch (topLevelError) {
    return next(new AppError(topLevelError.message, 500));
  } finally {
    fs.unlink(filePath, (err) => {
      if (err) console.error(`Error deleting uploaded file ${filePath}:`, err);
    });
  }
});

// ---------------------------------------------------------
// FINAL MERGED UPDATE TASK CONTROLLER
// ---------------------------------------------------------
export const updateChecklistItem = handleAsync(async (req, res, next) => {
  const { id } = req.params;
  const { index, completed } = req.body;

  const idx = parseInt(index);
  if (isNaN(idx) || idx < 0) {
    return next(new AppError("Invalid checklist index", 400));
  }
  const isCompleted = completed === true || completed === "true";

  const task = await Task.findById(id);
  if (!task) {
    return next(new AppError("Task not found", 404));
  }

  if (
    !task.checklist ||
    !Array.isArray(task.checklist) ||
    task.checklist.length <= idx
  ) {
    return next(new AppError("Invalid checklist index", 400));
  }

  const oldData = task.toObject();

  task.checklist[idx].isCompleted = isCompleted;
  task.updatedBy = req.user._id;
  task.updatedAt = new Date();

  const updatedTask = await task.save();

  await createLog({
    action: "UPDATE_CHECKLIST",
    module: "TASK",
    documentId: task._id,
    performedBy: req.user._id,
    oldData,
    newData: updatedTask,
    message: `Checklist item ${idx} updated to ${isCompleted ? "completed" : "pending"} | Task: ${task.title}`,
  });

  const progress =
    task.checklist.length > 0
      ? Math.round(
          (task.checklist.filter((item) => item.isCompleted).length /
            task.checklist.length) *
            100,
        )
      : 100;

  res.status(200).json({
    success: true,
    message: `Checklist item ${idx} updated`,
    data: {
      checklist: task.checklist,
      progress: `${progress}%`,
      taskId: task.TaskId,
    },
  });
});

const applyTaskEndTime = (date, taskEndTime) => {
  if (!date || !taskEndTime) return date;

  const [hours, minutes] = taskEndTime.split(":").map(Number);

  date.setHours(hours, minutes, 0, 0);

  return date;
};

// =========================================================
// ✅ UPDATE TASK CONTROLLER
// =========================================================
const FREQUENCY_ENUM_MAP = {
  daily: "Daily",
  weekly: "Weekly",
  "bi-weekly": "Bi-weekly",
  biweekly: "Bi-weekly",
  fortnightly: "Fortnightly",
  monthly: "Monthly",
  quarterly: "Quarterly",
  "half-yearly": "Half Yearly",
  "half yearly": "Half Yearly",
  halfyearly: "Half Yearly",
  yearly: "Yearly",
};

const normalizeFrequency = (val) => {
  const cleaned = cleanField(val);
  if (!cleaned) return cleaned;
  return FREQUENCY_ENUM_MAP[cleaned.toLowerCase()] || cleaned;
};
export const updateTask = handleAsync(async (req, res, next) => {
  const { id } = req.params;

  const task = await Task.findById(id);
  if (!task) {
    return next(new AppError("Task not found", 404));
  }

  const oldData = task.toObject();

  const {
    isRecurrent,
    parentTask,
    startTimeSetting,
    isDependentFrequency,
    xValue,
    assignedTo,
    departmentOfAssignToUser,
    checklist,
    startDate,
    dueDate,
    frequency,
    endDate,
    weekDays,
    status,
    taskEndDays,
    taskEndTime,
    ...otherUpdates
  } = req.body;

  Object.assign(task, otherUpdates);

  if (status !== undefined) {
    task.status = status;
  }

  const oldAssignedTo = task.assignedTo?.toString();
  const isAssigneeOrDeptChanged =
    (assignedTo && oldAssignedTo !== assignedTo.toString()) ||
    (departmentOfAssignToUser &&
      task.departmentOfAssignToUser?.toString() !==
        departmentOfAssignToUser.toString());

  if (assignedTo) task.assignedTo = assignedTo;
  if (departmentOfAssignToUser)
    task.departmentOfAssignToUser = departmentOfAssignToUser;

  // File Handling
  let existingFiles = [];
  let removedFiles = [];
  try {
    existingFiles = JSON.parse(req.body.existingFiles || "[]");
    removedFiles = JSON.parse(req.body.removedFiles || "[]");
  } catch (err) {
    console.error("Error parsing file arrays:", err);
  }

  removedFiles.forEach((filePath) => {
    const fullPath = path.join(process.cwd(), "uploads", filePath);
    if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
  });

  const newFiles = req.files
    ? req.files.map((file) => `${req.uploadFolder}/${file.filename}`)
    : [];

  task.attachmentFile = [...existingFiles, ...newFiles];
  task.updatedBy = req.user._id;

  if (otherUpdates.isDependent !== undefined) {
    task.isDependent =
      otherUpdates.isDependent === "true" || otherUpdates.isDependent === true;
  }

  if (checklist !== undefined) {
    try {
      task.checklist = checklist
        ? typeof checklist === "string"
          ? JSON.parse(checklist)
          : checklist
        : [];
    } catch (e) {
      console.error("Failed to parse checklist on update", e);
    }
  }

  const currentAssignedTo = assignedTo || task.assignedTo;
  const targetDeptId =
    departmentOfAssignToUser ||
    task.departmentOfAssignToUser ||
    currentAssignedTo;

  let assignedUser = null;
  let workShift = null;

  if (currentAssignedTo) {
    assignedUser =
      await User.findById(currentAssignedTo).populate("assignShift");
    if (!assignedUser)
      return next(
        new AppError(`User with ID ${currentAssignedTo} not found`, 404),
      );
    workShift = assignedUser.assignShift;
    if (!workShift)
      return next(
        new AppError(`No workshift assigned to user ${assignedUser.name}`, 400),
      );
  }

  const hasStartDate = startDate !== undefined && cleanField(startDate);
  const hasDueDate = dueDate !== undefined && cleanField(dueDate);
  const hasTaskEndDays =
    taskEndDays !== undefined &&
    taskEndDays !== null &&
    String(taskEndDays).trim() !== "";
  const hasTaskEndTime = taskEndTime !== undefined && cleanField(taskEndTime);

  // 🟢 DETECT IF START DATE ACTUALLY CHANGED FROM EXISTING DB VALUE
  let isStartDateRealChange = false;
  if (hasStartDate && task.startDate) {
    const incomingStart = parseDateIST(startDate);
    const existingStart = new Date(task.startDate);

    // Day/Month/Year Comparison
    if (
      incomingStart.getFullYear() !== existingStart.getFullYear() ||
      incomingStart.getMonth() !== existingStart.getMonth() ||
      incomingStart.getDate() !== existingStart.getDate()
    ) {
      isStartDateRealChange = true;
    }
  } else if (hasStartDate && !task.startDate) {
    isStartDateRealChange = true;
  }

  // 🟢 DETECT IF DUE DATE ACTUALLY CHANGED FROM EXISTING DB VALUE
  let isDueDateRealChange = false;
  if (hasDueDate && task.dueDate) {
    const incomingDue = parseDateIST(dueDate);
    const existingDue = new Date(task.dueDate);

    if (
      incomingDue.getFullYear() !== existingDue.getFullYear() ||
      incomingDue.getMonth() !== existingDue.getMonth() ||
      incomingDue.getDate() !== existingDue.getDate()
    ) {
      isDueDateRealChange = true;
    }
  } else if (hasDueDate && !task.dueDate) {
    isDueDateRealChange = true;
  }

  // =========================================================================
  // 🟢 1. START DATE PROCESSING
  // =========================================================================
  if (isStartDateRealChange) {
    let parsedStartDate = parseDateIST(startDate);
    if (!parsedStartDate) return next(new AppError("Invalid start date", 400));

    // Snap 12:00 AM to Shift Start
    if (
      parsedStartDate.getHours() === 0 &&
      parsedStartDate.getMinutes() === 0
    ) {
      parsedStartDate = snapToShiftTime(parsedStartDate, workShift, true);
    }

    const isWorking = await isWorkingDay(
      parsedStartDate,
      workShift,
      targetDeptId,
    );
    const isHoli = await isHoliday(parsedStartDate, targetDeptId);
    const shiftEnd = snapToShiftTime(parsedStartDate, workShift, false);

    if (!isWorking || isHoli || parsedStartDate >= shiftEnd) {
      let nextDay = new Date(parsedStartDate);
      if (parsedStartDate >= shiftEnd) nextDay.setDate(nextDay.getDate() + 1);

      const nextWorkingShift = await nextWorkingShiftDate(
        nextDay,
        workShift._id,
        {},
        targetDeptId,
      );
      parsedStartDate = snapToShiftTime(nextWorkingShift, workShift, true);
    }

    task.startDate = parsedStartDate;
  } else if (isAssigneeOrDeptChanged && !task.startDate) {
    const nextValidStart = await nextWorkingShiftDate(
      new Date(),
      workShift._id,
      {},
      targetDeptId,
    );
    task.startDate = snapToShiftTime(nextValidStart, workShift, true);
    isStartDateRealChange = true;
  }

  // =========================================================================
  // 🟢 2. TASK END DAYS / END TIME FIELD UPDATES
  // =========================================================================
  if (hasTaskEndDays) {
    const parsedEndDays = Number(taskEndDays);
    if (!Number.isFinite(parsedEndDays) || parsedEndDays < 0) {
      return next(
        new AppError("taskEndDays must be a valid positive number", 400),
      );
    }
    task.taskEndDays = parsedEndDays;
  }

  if (hasTaskEndTime) {
    task.taskEndTime = cleanField(taskEndTime);
  }

  // =========================================================================
  // 🟢 3. DUE DATE CALCULATION PIPELINE (SAFE FROM DATES OVERRIDE)
  // =========================================================================
  if (task.taskType === "DelegationTask") {
    // CONDITION 1: Real Start Date change OR taskEndDays modified
    if (
      (isStartDateRealChange ||
        (hasTaskEndDays && oldData.taskEndDays !== Number(taskEndDays))) &&
      task.startDate &&
      task.taskEndDays > 0
    ) {
      const endDaysParsed = { isDay: true, value: Number(task.taskEndDays) };

      let calculatedDue = await calculateCalendarDurationWithShiftSnap(
        task.startDate,
        endDaysParsed,
        workShift._id,
        targetDeptId,
      );

      if (task.taskEndTime) {
        const [hours, minutes] = String(task.taskEndTime)
          .split(":")
          .map(Number);
        if (Number.isFinite(hours) && Number.isFinite(minutes)) {
          calculatedDue.setHours(hours, minutes, 0, 0);
        }
      }
      task.dueDate = calculatedDue;
    }
    // CONDITION 2: Real Due Date change from Front-end
    else if (isDueDateRealChange) {
      let parsedDueDate = parseDateIST(dueDate);
      if (!parsedDueDate) return next(new AppError("Invalid due date", 400));

      if (parsedDueDate.getHours() === 0 && parsedDueDate.getMinutes() === 0) {
        parsedDueDate = snapToShiftTime(parsedDueDate, workShift, false);
      }

      if (task.taskEndTime) {
        const [hours, minutes] = String(task.taskEndTime)
          .split(":")
          .map(Number);
        if (Number.isFinite(hours) && Number.isFinite(minutes)) {
          parsedDueDate.setHours(hours, minutes, 0, 0);
        }
      }
      task.dueDate = parsedDueDate;
    }
    // CONDITION 3: ONLY taskEndTime or same form payload submission (DATE REMAINS STRICTLY SAME)
    else if (task.dueDate && task.taskEndTime) {
      const [hours, minutes] = String(task.taskEndTime).split(":").map(Number);
      if (Number.isFinite(hours) && Number.isFinite(minutes)) {
        const currentDueDate = new Date(task.dueDate);
        currentDueDate.setHours(hours, minutes, 0, 0);
        task.dueDate = currentDueDate;
      }
    }
  }

  // Sync taskEndDays ONLY when calendar dates undergo real changes
  if (
    (isStartDateRealChange || isDueDateRealChange) &&
    task.startDate &&
    task.dueDate
  ) {
    const startDay = new Date(task.startDate);
    const dueDay = new Date(task.dueDate);
    startDay.setHours(0, 0, 0, 0);
    dueDay.setHours(0, 0, 0, 0);

    const diffMs = dueDay.getTime() - startDay.getTime();
    task.taskEndDays = Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1;
  }

  // Recurring Tasks Logic
  if (task.taskType === "RecurringTask") {
    if (frequency !== undefined) {
      task.frequency = normalizeFrequency(frequency);
    }
    if (endDate !== undefined) {
      const cleanedEndDate = cleanField(endDate);
      task.endDate = cleanedEndDate ? parseDateIST(cleanedEndDate) : null;
    }
    if (weekDays !== undefined) {
      try {
        if (typeof weekDays === "string" && weekDays.trim().startsWith("[")) {
          task.weekDays = JSON.parse(weekDays);
        } else if (Array.isArray(weekDays)) {
          task.weekDays = weekDays;
        } else if (!weekDays) {
          task.weekDays = [];
        }
      } catch (e) {
        console.error("Failed to parse weekDays on update", e);
      }
    }
  }

  if (status === "Completed") {
    task.completedAt = new Date();
  } else if (status && status !== "Completed") {
    task.completedAt = null;
  }

  const updatedTask = await task.save();

  if (
    task.taskType === "RecurringTask" &&
    assignedTo &&
    oldAssignedTo !== assignedTo.toString()
  ) {
    await updateRecurringGeneratedTaskAssignee({
      recurringTaskId: task._id,
      assignedTo,
      updatedBy: req.user._id,
    });
  }

  await createLog({
    action: "UPDATE",
    module: "TASK",
    documentId: task._id,
    performedBy: req.cookies?.userId || req.user?._id || null,
    oldData,
    newData: task,
    message: `Task Updated | Title: ${task.title} | ID: ${task.TaskId}`,
  });

  // Unlock Dependent Tasks
  const justCompleted =
    status === "Completed" && oldData.status !== "Completed";

  if (justCompleted) {
    const dependentTasks = await Task.find({
      "dependencyConfig.taskDependent": task._id,
      "dependencyConfig.startTimeSetting": "actual-to-planned",
      waitingForParent: true,
    }).populate({
      path: "assignedTo",
      populate: { path: "assignShift" },
    });

    for (const depTask of dependentTasks) {
      try {
        const childWorkShift = depTask.assignedTo?.assignShift;
        if (!childWorkShift) continue;

        const targetChildDeptId =
          depTask.departmentOfAssignToUser ||
          depTask.assignedTo?.department ||
          depTask.assignedTo?._id;

        let childStart = new Date(task.completedAt);

        const isTodayWorking = await isWorkingDay(
          childStart,
          childWorkShift,
          targetChildDeptId,
        );
        const isTodayHoli = await isHoliday(childStart, targetChildDeptId);
        const shiftEnd = snapToShiftTime(childStart, childWorkShift, false);

        if (!isTodayWorking || isTodayHoli || childStart >= shiftEnd) {
          let nextDay = new Date(childStart);
          if (childStart >= shiftEnd) nextDay.setDate(nextDay.getDate() + 1);

          const nextWorkingShift = await nextWorkingShiftDate(
            nextDay,
            childWorkShift._id,
            {},
            targetChildDeptId,
          );
          childStart = snapToShiftTime(nextWorkingShift, childWorkShift, true);
        }

        const freqParsed = parseFrequencyToHours(
          depTask.dependencyConfig?.isDependentFrequency,
          depTask.dependencyConfig?.xValue,
        );
        freqParsed.value = Math.abs(freqParsed.value);

        const childDue = await calculateCalendarDurationWithShiftSnap(
          childStart,
          freqParsed,
          childWorkShift._id,
          targetChildDeptId,
        );

        let calculatedTaskEndDays = null;
        let calculatedTaskEndTime = null;

        if (
          childStart &&
          childDue &&
          !isNaN(childStart.getTime()) &&
          !isNaN(childDue.getTime()) &&
          childDue >= childStart
        ) {
          const startDay = new Date(childStart);
          const dueDay = new Date(childDue);
          startDay.setHours(0, 0, 0, 0);
          dueDay.setHours(0, 0, 0, 0);

          const diffMs = dueDay.getTime() - startDay.getTime();
          calculatedTaskEndDays =
            Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1;
          calculatedTaskEndTime = `${String(childDue.getHours()).padStart(2, "0")}:${String(childDue.getMinutes()).padStart(2, "0")}`;
        }

        const childTask = await Task.findById(depTask._id);
        if (childTask) {
          childTask.startDate = childStart;
          childTask.dueDate = childDue;
          childTask.plannedStartDate = childStart;
          childTask.plannedDueDate = childDue;
          childTask.taskEndDays = calculatedTaskEndDays;
          childTask.taskEndTime = calculatedTaskEndTime;
          childTask.waitingForParent = false;
          childTask.status = "Pending";
          childTask.updatedAt = new Date();

          await childTask.save();
        }
      } catch (err) {
        console.error(`Error updating child task ${depTask.TaskId}:`, err);
      }
    }
  }

  await updatedTask.populate("assignedTo");

  res.status(200).json({
    success: true,
    data: normalizeTask(updatedTask),
  });
});

export const updateRecurringGeneratedTaskAssignee = async ({
  recurringTaskId,
  assignedTo,
  updatedBy,
}) => {
  try {
    if (!recurringTaskId || !assignedTo) return;

    const assignedUser =
      await User.findById(assignedTo).populate("assignShift");

    const generatedTasks = await Task.find({
      recurrenceTaskId: recurringTaskId,
      taskType: "DelegationTask",
      status: { $ne: "Completed" },
    });
    console.log("generatedTasks", generatedTasks);
    console.log(
      `🔁 Updating ${generatedTasks.length} recurring generated tasks`,
    );

    for (const task of generatedTasks) {
      task.assignedTo = assignedTo;

      task.updatedBy = updatedBy;
      task.updatedAt = new Date();

      await task.save();
    }

    console.log(`✅ Successfully updated generated recurring tasks`);
  } catch (error) {
    console.error("❌ updateRecurringGeneratedTaskAssignee Error:", error);
  }
};

const parseSheetDateOnly = (rawDate) => {
  if (!rawDate) return null;

  // Excel serial number handle karne ke liye
  if (typeof rawDate === "number") {
    const parsed = XLSX.SSF.parse_date_code(rawDate);
    if (!parsed) return null;
    const yyyy = String(parsed.y).padStart(4, "0");
    const mm = String(parsed.m).padStart(2, "0");
    const dd = String(parsed.d).padStart(2, "0");
    return new Date(`${yyyy}-${mm}-${dd}T00:00:00.000+05:30`);
  }

  // String jaise "2026-11-26 09" me se sirf "2026-11-26" nikalein
  const datePart = String(rawDate)
    .trim()
    .split(/[\sT]+/)[0];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return null;

  // IST 00:00:00 ke hisab se Date object (agar UTC chahiye to "+05:30" ki jagah "Z" kar dein)
  const dt = new Date(`${datePart}T00:00:00.000+05:30`);
  return Number.isNaN(dt.getTime()) ? null : dt;
};

export const matchAndUpdateNov4Tasks = handleAsync(async (req, res, next) => {
  if (!req.file || !req.file.path) {
    return next(new AppError("Please upload a CSV or Excel sheet", 400));
  }

  // 1. File read aur cleanup
  const fileBuffer = fs.readFileSync(req.file.path);
  const workbook = XLSX.read(fileBuffer, { type: "buffer" });

  if (fs.existsSync(req.file.path)) {
    fs.unlinkSync(req.file.path);
  }

  const sheetName = workbook.SheetNames?.[0];
  if (!sheetName) {
    return next(new AppError("Uploaded file has no sheets", 400));
  }

  const sheetRows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName]);

  // 2. MongoDB se 04 Nov 2026 ke Recurring Tasks nikalein
  const dbTasks = await Task.aggregate([
    {
      $match: {
        taskType: "RecurringTask",
        frequency: { $nin: ["Daily", "Weekly", "Bi-weekly"] },
        startDate: {
          $gte: new Date("2026-11-03T18:30:00.000Z"),
          $lte: new Date("2026-11-04T18:29:59.999Z"),
        },
      },
    },
    {
      $lookup: {
        from: "users",
        localField: "assignedTo",
        foreignField: "_id",
        as: "doer",
      },
    },
    {
      $unwind: {
        path: "$doer",
        preserveNullAndEmptyArrays: true,
      },
    },
    {
      $project: {
        _id: 1,
        TaskId: 1,
        title: 1,
        startDate: 1,
        endDate: 1,
        taskType: 1,
        frequency: 1,
        assignedToName: "$doer.name",
        employeeCode: "$doer.employeeCode",
      },
    },
  ]);

  const normalizeFreq = (f) =>
    String(f || "")
      .trim()
      .toLowerCase()
      .replace(/[-\s]/g, "");

  const sheetMap = new Map();
  for (const row of sheetRows) {
    const id = String(row.taskid || "").trim();
    if (id) {
      sheetMap.set(id, row);
    }
  }

  const bulkOps = [];
  const updatedLogs = [];
  const skippedNoValidDate = [];

  for (const task of dbTasks) {
    const dbTaskId = String(task.TaskId || "").trim();
    const sheetRow = sheetMap.get(dbTaskId);
    if (!sheetRow) continue;

    const freqMatch =
      normalizeFreq(task.frequency) === normalizeFreq(sheetRow.frequency);
    const userMatch =
      String(task.employeeCode || "").trim() ===
      String(sheetRow.task_asign_to || "").trim();

    // Sirf Exact Match wale tasks ko update karein
    if (freqMatch && userMatch) {
      const parsedStartDate = parseSheetDateOnly(sheetRow.start_date);

      if (!parsedStartDate) {
        skippedNoValidDate.push({
          dbTaskId,
          rawSheetStartDate: sheetRow.start_date ?? null,
          reason: "Invalid or empty start_date in sheet",
        });
        continue;
      }

      // Sirf startDate update karein (endDate aur baaki saari fields untouched rahengi)
      bulkOps.push({
        updateOne: {
          filter: { _id: task._id },
          update: {
            $set: {
              startDate: parsedStartDate,
            },
          },
        },
      });

      updatedLogs.push({
        dbTaskId,
        title: task.title,
        oldStartDate: task.startDate,
        rawSheetStartDate: sheetRow.start_date,
        newStartDate: parsedStartDate,
        endDate: task.endDate ?? null,
      });
    }
  }

  let modifiedCount = 0;
  if (bulkOps.length > 0) {
    const bulkResult = await Task.bulkWrite(bulkOps);
    modifiedCount = bulkResult.modifiedCount;
  }

  res.status(200).json({
    success: true,
    summary: {
      totalDbTasksChecked: dbTasks.length,
      exactMatchedQueued: bulkOps.length,
      dbModifiedCount: modifiedCount,
      skippedNoValidDateCount: skippedNoValidDate.length,
    },
    updatedTasks: updatedLogs,
    skippedNoValidDate,
  });
});

export const logNov4MonthlyRecurringTasks = handleAsync(async (req, res) => {
  // Target date: 4 Nov (default 2026 ya query param ?date=2026-11-04 se override kar sakte hain)
  const targetDateStr = req.query.date || "2026-11-04";
  const targetIST = moment.tz(targetDateStr, "YYYY-MM-DD", "Asia/Kolkata");

  const startOfDayIST = targetIST.clone().startOf("day").toDate();
  const endOfDayIST = targetIST.clone().endOf("day").toDate();

  // 1. Fetch all active Monthly RecurringTasks
  const monthlyRecurringTasks = await RecurringTask.find({
    taskType: "RecurringTask",
    // frequency: "Monthly",
    isDeleted: { $ne: true },
  })
    .populate("assignedTo", "name email")
    .populate("assignedBy", "name email")
    .populate("departmentOfAssignToUser", "name")
    .lean();

  // 2. Filter tasks jinki startDate 4 Nov ko hai (ya har mahine ki 4 tarikh ko due hain)
  const matchedTasks = monthlyRecurringTasks.filter((task) => {
    if (!task.startDate) return false;

    const taskStartIST = moment(task.startDate).tz("Asia/Kolkata");

    // Exact 4 Nov date match (startDate 4 Nov ho)
    const isExact4Nov =
      taskStartIST.date() === targetIST.date() &&
      taskStartIST.month() === targetIST.month() &&
      taskStartIST.year() === targetIST.year();

    // Ya agar endDate 4 Nov ko ho
    const taskEndIST = task.endDate
      ? moment(task.endDate).tz("Asia/Kolkata")
      : null;
    const isEnd4Nov =
      taskEndIST &&
      taskEndIST.date() === targetIST.date() &&
      taskEndIST.month() === targetIST.month() &&
      taskEndIST.year() === targetIST.year();

    return isExact4Nov || isEnd4Nov;
  });

  // 3. Console Logs (Dry-Run / Audit Log)
  console.log("==================================================");
  console.log(
    `📋 LOG ONLY: Monthly Recurring Tasks for ${targetDateStr} (IST)`,
  );
  console.log(
    `Total Monthly Recurring Tasks Checked: ${monthlyRecurringTasks.length}`,
  );
  console.log(`Matched 4 Nov Monthly Recurring Tasks: ${matchedTasks.length}`);
  console.log("--------------------------------------------------");

  const logSummary = matchedTasks.map((t, idx) => {
    const entry = {
      sr: idx + 1,
      _id: t._id,
      TaskId: t.TaskId,
      title: t.title,
      taskType: t.taskType,
      frequency: t.frequency,
      monthlyScheduleType: t.monthlyScheduleType || "date",
      assignedTo: t.assignedTo?.name || t.assignedTo || "-",
      department: t.departmentOfAssignToUser?.name || "-",
      startDateIST: t.startDate
        ? moment(t.startDate).tz("Asia/Kolkata").format("YYYY-MM-DD HH:mm:ss")
        : null,
      endDateIST: t.endDate
        ? moment(t.endDate).tz("Asia/Kolkata").format("YYYY-MM-DD HH:mm:ss")
        : null,
      status: t.status,
    };

    console.log(
      `[${entry.sr}] ${entry.TaskId} | "${entry.title}" | User: ${entry.assignedTo} | Start: ${entry.startDateIST} | End: ${entry.endDateIST}`,
    );

    return entry;
  });

  console.log("==================================================");

  return res.status(200).json({
    success: true,
    mode: "LOG_ONLY",
    targetDate: targetDateStr,
    windowIST: {
      start: startOfDayIST,
      end: endOfDayIST,
    },
    totalChecked: monthlyRecurringTasks.length,
    matchedCount: logSummary.length,
    data: logSummary,
  });
});
const xlsxLib = XLSX.default || XLSX;

const VALID_OCCURRENCES = ["first", "second", "third", "fourth", "last"];
const VALID_WEEK_DAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];

// POST /api/tasks/update-monthly-weekwise-sheet
export const updateMonthlyWeekWiseFromSheet = handleAsync(
  async (req, res, next) => {
    if (!req.file) {
      return next(new AppError("Please upload an Excel or CSV file", 400));
    }

    // Read file buffer via fs (works cleanly in ESM with memoryStorage or diskStorage)
    const fileBuffer = req.file.buffer || fs.readFileSync(req.file.path);
    const workbook = xlsxLib.read(fileBuffer, { type: "buffer" });

    const sheetName = workbook.SheetNames[0];
    const rows = xlsxLib.utils.sheet_to_json(workbook.Sheets[sheetName], {
      defval: "",
    });

    if (!rows.length) {
      return next(new AppError("Uploaded sheet is empty", 400));
    }

    const bulkOps = [];
    const skippedRows = [];

    for (const [index, row] of rows.entries()) {
      const taskId = String(row.taskid || row.TaskId || "").trim();
      const occurrenceRaw = String(row.occurrence || "")
        .trim()
        .toLowerCase();
      const occurDayRaw = String(row.occurday || "")
        .trim()
        .toLowerCase();

      if (!taskId) {
        skippedRows.push({ row: index + 2, reason: "Missing taskid" });
        continue;
      }

      if (!VALID_OCCURRENCES.includes(occurrenceRaw)) {
        skippedRows.push({
          row: index + 2,
          taskId,
          reason: `Invalid occurrence: "${row.occurrence}"`,
        });
        continue;
      }

      if (!VALID_WEEK_DAYS.includes(occurDayRaw)) {
        skippedRows.push({
          row: index + 2,
          taskId,
          reason: `Invalid occurday: "${row.occurday}"`,
        });
        continue;
      }

      bulkOps.push({
        updateOne: {
          filter: {
            TaskId: taskId,
            taskType: "RecurringTask",
            isDeleted: { $ne: true },
          },
          update: {
            $set: {
              monthlyScheduleType: "week",
              monthlyOccurrence: occurrenceRaw,
              monthlyWeekDay: occurDayRaw,
              startDate: null,
              endDate: null,
            },
          },
        },
      });
    }

    // Optional: diskStorage ki temp file clean kar dein
    if (req.file.path && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    if (bulkOps.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid rows found to update",
        skippedRows,
      });
    }

    const result = await RecurringTask.bulkWrite(bulkOps);

    return res.status(200).json({
      success: true,
      message: "Monthly week-wise schedule updated successfully",
      summary: {
        totalSheetRows: rows.length,
        validQueriesPrepared: bulkOps.length,
        matchedInDB: result.matchedCount,
        modifiedInDB: result.modifiedCount,
        skippedCount: skippedRows.length,
      },
      skippedRows,
    });
  },
);
export const updateRecurringTaskAssigneesFromSheet = handleAsync(
  async (req, res, next) => {
    if (!req.file) {
      return next(new AppError("Please upload a CSV or Excel file", 400));
    }

    // 1. Read file buffer safely in ESM
    const fileBuffer = req.file.buffer || fs.readFileSync(req.file.path);
    const workbook = xlsxLib.read(fileBuffer, { type: "buffer" });
    const sheetName = workbook.SheetNames[0];
    const rows = xlsxLib.utils.sheet_to_json(workbook.Sheets[sheetName], {
      defval: "",
    });

    // Clean up temp disk file if present
    if (req.file.path && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    if (!rows.length) {
      return next(new AppError("Uploaded sheet is empty", 400));
    }

    // 2. Load all users and map strictly by Employee Code
    const allUsers = await User.find({ isDeleted: { $ne: true } })
      .select("_id name employeeCode empCode employeeId")
      .lean();

    const userByEmpCode = new Map();
    for (const u of allUsers) {
      const code = u.employeeCode ?? u.empCode ?? u.employeeId;
      if (code !== undefined && code !== null && String(code).trim() !== "") {
        userByEmpCode.set(String(code).trim().toLowerCase(), u);
      }
    }

    const bulkOps = [];
    const skippedRows = [];
    const unmatchedEmployeeCodes = [];

    // 3. Process each row using strictly Employee Code
    for (const [index, row] of rows.entries()) {
      const rowNum = index + 2;
      const taskId = String(row.taskid ?? row.TaskId ?? "").trim();
      const rawAssignToCode = String(
        row.assigned_to ?? row.task_asign_to ?? "",
      ).trim();
      const rawAssignByCode = String(
        row.assigned_by ?? row.task_asign_by ?? "",
      ).trim();

      if (!taskId) {
        skippedRows.push({ row: rowNum, reason: "Missing taskid" });
        continue;
      }

      const updateFields = {};

      if (rawAssignToCode && rawAssignToCode.toUpperCase() !== "NULL") {
        const toUser = userByEmpCode.get(rawAssignToCode.toLowerCase());
        if (toUser) {
          updateFields.assignedTo = toUser._id;
        } else {
          unmatchedEmployeeCodes.push({
            row: rowNum,
            taskId,
            field: "assigned_to",
            employeeCode: rawAssignToCode,
          });
        }
      }

      if (rawAssignByCode && rawAssignByCode.toUpperCase() !== "NULL") {
        const byUser = userByEmpCode.get(rawAssignByCode.toLowerCase());
        if (byUser) {
          updateFields.assignedBy = byUser._id;
        } else {
          unmatchedEmployeeCodes.push({
            row: rowNum,
            taskId,
            field: "assigned_by",
            employeeCode: rawAssignByCode,
          });
        }
      }

      if (Object.keys(updateFields).length === 0) {
        skippedRows.push({
          row: rowNum,
          taskId,
          reason: `Employee code not matched in DB (assigned_to: "${rawAssignToCode}", assigned_by: "${rawAssignByCode}")`,
        });
        continue;
      }

      bulkOps.push({
        updateOne: {
          filter: {
            TaskId: taskId,
            taskType: "RecurringTask",
            isDeleted: { $ne: true },
          },
          update: {
            $set: updateFields,
          },
        },
      });
    }

    if (bulkOps.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid rows matched by employee code",
        unmatchedEmployeeCodes,
        skippedRows,
      });
    }

    // 4. Bulk update only assignedTo and/or assignedBy on RecurringTasks
    const result = await RecurringTask.bulkWrite(bulkOps);

    return res.status(200).json({
      success: true,
      message: "Recurring tasks assignedTo & assignedBy updated successfully",
      summary: {
        totalSheetRows: rows.length,
        preparedUpdates: bulkOps.length,
        matchedTasksInDB: result.matchedCount,
        modifiedTasksInDB: result.modifiedCount,
        skippedRowsCount: skippedRows.length,
        unmatchedEmployeeCodesCount: unmatchedEmployeeCodes.length,
      },
      unmatchedEmployeeCodes,
      skippedRows,
    });
  },
);

export const updateDelegationTaskAssigneesFromSheet = handleAsync(
  async (req, res, next) => {
    if (!req.file) {
      return next(new AppError("Please upload a CSV or Excel file", 400));
    }

    // 1. Read file buffer safely in ESM
    const fileBuffer = req.file.buffer || fs.readFileSync(req.file.path);
    const workbook = xlsxLib.read(fileBuffer, { type: "buffer" });
    const sheetName = workbook.SheetNames[0];
    const rows = xlsxLib.utils.sheet_to_json(workbook.Sheets[sheetName], {
      defval: "",
    });

    // Clean up temp disk file if present
    if (req.file.path && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    if (!rows.length) {
      return next(new AppError("Uploaded sheet is empty", 400));
    }

    // 2. Load all users and map strictly by Employee Code
    const allUsers = await User.find({ isDeleted: { $ne: true } })
      .select("_id name employeeCode empCode employeeId")
      .lean();

    const userByEmpCode = new Map();
    for (const u of allUsers) {
      const code = u.employeeCode ?? u.empCode ?? u.employeeId;
      if (code !== undefined && code !== null && String(code).trim() !== "") {
        userByEmpCode.set(String(code).trim().toLowerCase(), u);
      }
    }

    const bulkOps = [];
    const skippedRows = [];
    const unmatchedEmployeeCodes = [];

    // 3. Process each row using strictly Employee Code
    for (const [index, row] of rows.entries()) {
      const rowNum = index + 2;
      const taskId = String(row.taskid ?? row.TaskId ?? "").trim();
      const rawAssignToCode = String(
        row.assigned_to ?? row.task_asign_to ?? "",
      ).trim();
      const rawAssignByCode = String(
        row.assigned_by ?? row.task_asign_by ?? "",
      ).trim();

      if (!taskId) {
        skippedRows.push({ row: rowNum, reason: "Missing taskid" });
        continue;
      }

      const updateFields = {};

      if (rawAssignToCode && rawAssignToCode.toUpperCase() !== "NULL") {
        const toUser = userByEmpCode.get(rawAssignToCode.toLowerCase());
        if (toUser) {
          updateFields.assignedTo = toUser._id;
        } else {
          unmatchedEmployeeCodes.push({
            row: rowNum,
            taskId,
            field: "assigned_to",
            employeeCode: rawAssignToCode,
          });
        }
      }

      if (rawAssignByCode && rawAssignByCode.toUpperCase() !== "NULL") {
        const byUser = userByEmpCode.get(rawAssignByCode.toLowerCase());
        if (byUser) {
          updateFields.assignedBy = byUser._id;
        } else {
          unmatchedEmployeeCodes.push({
            row: rowNum,
            taskId,
            field: "assigned_by",
            employeeCode: rawAssignByCode,
          });
        }
      }

      if (Object.keys(updateFields).length === 0) {
        skippedRows.push({
          row: rowNum,
          taskId,
          reason: `Employee code not matched in DB (assigned_to: "${rawAssignToCode}", assigned_by: "${rawAssignByCode}")`,
        });
        continue;
      }

      bulkOps.push({
        updateOne: {
          filter: {
            TaskId: taskId,
            taskType: "DelegationTask",
            isDeleted: { $ne: true },
          },
          update: {
            $set: updateFields,
          },
        },
      });
    }

    if (bulkOps.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid rows matched by employee code",
        unmatchedEmployeeCodes,
        skippedRows,
      });
    }

    // 4. Bulk update only assignedTo and/or assignedBy on DelegationTasks
    const result = await DelegationTask.bulkWrite(bulkOps);

    return res.status(200).json({
      success: true,
      message: "Delegation tasks assignedTo & assignedBy updated successfully",
      summary: {
        totalSheetRows: rows.length,
        preparedUpdates: bulkOps.length,
        matchedTasksInDB: result.matchedCount,
        modifiedTasksInDB: result.modifiedCount,
        skippedRowsCount: skippedRows.length,
        unmatchedEmployeeCodesCount: unmatchedEmployeeCodes.length,
      },
      unmatchedEmployeeCodes,
      skippedRows,
    });
  },
);
export const hideTasksOfDeletedUsers = handleAsync(async (req, res) => {
  // 1. Fetch all active (non-deleted) user IDs and soft-deleted user IDs
  const [activeUsers, deletedUsers] = await Promise.all([
    User.find({ isDeleted: { $ne: true } })
      .select("_id")
      .lean(),
    User.find({ isDeleted: true }).select("_id").lean(),
  ]);

  const activeUserIds = activeUsers.map((u) => u._id);
  const deletedUserIds = deletedUsers.map((u) => u._id);

  // Condition: assignedTo soft-deleted user ho YA User collection me exist hi na karta ho
  const filter = {
    isVisible: { $ne: false },
    $or: [
      { assignedTo: { $in: deletedUserIds } },
      { assignedTo: { $nin: activeUserIds, $ne: null } },
    ],
  };

  // 2. Update both DelegationTask & RecurringTask in parallel
  const [delegationRes, recurringRes] = await Promise.all([
    DelegationTask.updateMany(filter, { $set: { isVisible: false } }),
    RecurringTask.updateMany(filter, { $set: { isVisible: false } }),
  ]);

  return res.status(200).json({
    success: true,
    message:
      "Tasks assigned to deleted users have been hidden (isVisible: false)",
    summary: {
      deletedUsersCount: deletedUserIds.length,
      delegationTasks: {
        matched: delegationRes.matchedCount,
        modified: delegationRes.modifiedCount,
      },
      recurringTasks: {
        matched: recurringRes.matchedCount,
        modified: recurringRes.modifiedCount,
      },
    },
  });
});

export const bulkCreateDelegationFromRecurringSheet = handleAsync(
  async (req, res, next) => {
    if (!req.file?.path && !req.file?.buffer) {
      return next(new AppError("Please upload an Excel or CSV file", 400));
    }

    let workbook;
    try {
      const fileBuffer = req.file.buffer || fs.readFileSync(req.file.path);
      workbook = XLSX.read(fileBuffer, { type: "buffer" });
    } finally {
      if (req.file?.path && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
    }

    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    // raw: false se Excel/CSV cell ki exact text date ("14-11-2026") bina UTC shift ke milti hai
    const rows = XLSX.utils.sheet_to_json(sheet, { defval: "", raw: false });

    if (!rows.length) {
      return next(new AppError("Uploaded sheet is empty", 400));
    }

    // Helper: Sheet date -> exact YYYY-MM-DD (Zero timezone shift)
    const toDateStr = (val) => {
      if (!val && val !== 0) return null;

      if (typeof val === "number") {
        const d = XLSX.SSF.parse_date_code(val);
        return d
          ? `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`
          : null;
      }

      const str = String(val).trim();

      // DD-MM-YYYY or DD/MM/YYYY (e.g., 14-11-2026)
      const dmy = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
      if (dmy) {
        return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
      }

      // YYYY-MM-DD (e.g., 2026-11-14)
      const ymd = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
      if (ymd) {
        return `${ymd[1]}-${ymd[2].padStart(2, "0")}-${ymd[3].padStart(2, "0")}`;
      }

      // DD-MM-YY or MM/DD/YY (e.g., 14-11-26 or 11/14/26)
      const shortDate = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2})$/);
      if (shortDate) {
        const [, p1, p2, yy] = shortDate;
        const isDmy = str.includes("-") || Number(p1) > 12;
        const day = isDmy ? p1 : p2;
        const month = isDmy ? p2 : p1;
        return `20${yy}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
      }

      return null;
    };

    // 1. Collect Recurring IDs & User identifiers from sheet
    const recurringIds = [
      ...new Set(
        rows
          .map((r) =>
            String(
              r["Recurring ID"] ?? r.recurringId ?? r.recurring_id ?? "",
            ).trim(),
          )
          .filter(Boolean),
      ),
    ];

    const userKeys = [
      ...new Set(
        rows
          .flatMap((r) => [
            String(r["Assigned To"] ?? r.assignedTo ?? r.assigned_to ?? "")
              .trim()
              .toLowerCase(),
            String(r["Assigned By"] ?? r.assignedBy ?? r.assigned_by ?? "")
              .trim()
              .toLowerCase(),
          ])
          .filter(Boolean),
      ),
    ];

    // 2. Fetch matching RecurringTasks from DB
    const recurringTasks = await Task.find({
      isDeleted: { $ne: true },
      taskType: "RecurringTask",
      TaskId: { $in: recurringIds },
    }).lean();

    const recurringMap = new Map(
      recurringTasks.map((t) => [String(t.TaskId).trim(), t]),
    );

    // 3. Fetch Users (by employeeCode, name, or email prefix like sourabh.choudhary)
    const escapeRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const users = await User.find({
      isDeleted: { $ne: true },
      $or: [
        {
          employeeCode: {
            $in: userKeys.map((k) => new RegExp(`^${escapeRx(k)}$`, "i")),
          },
        },
        {
          name: {
            $in: userKeys.map(
              (k) => new RegExp(`^${escapeRx(k.replace(/\./g, " "))}$`, "i"),
            ),
          },
        },
        {
          email: {
            $in: userKeys.map((k) => new RegExp(`^${escapeRx(k)}@`, "i")),
          },
        },
      ],
    })
      .populate("assignShift")
      .lean();

    const userMap = new Map();
    for (const u of users) {
      if (u.employeeCode)
        userMap.set(String(u.employeeCode).trim().toLowerCase(), u);
      if (u.name) {
        const n = u.name.trim().toLowerCase();
        userMap.set(n, u);
        userMap.set(n.replace(/\s+/g, "."), u);
      }
      if (u.email) {
        const prefix = u.email.split("@")[0].trim().toLowerCase();
        if (!userMap.has(prefix)) userMap.set(prefix, u);
      }
    }

    const performedBy = req.cookies?.userId || req.user?._id || null;
    const createdTasks = [];
    const unmatchedRecurringRows = [];
    const skippedRows = [];

    // 4. Process each row
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNumber = i + 2;

      const recurringId = String(
        row["Recurring ID"] ?? row.recurringId ?? row.recurring_id ?? "",
      ).trim();
      const assignedToRaw = String(
        row["Assigned To"] ?? row.assignedTo ?? row.assigned_to ?? "",
      ).trim();
      const assignedByRaw = String(
        row["Assigned By"] ?? row.assignedBy ?? row.assigned_by ?? "",
      ).trim();
      const startStr = toDateStr(
        row["Start Date"] ?? row.startDate ?? row.start_date,
      );
      const endStr = toDateStr(
        row["End Date"] ??
          row.endDate ??
          row.end_date ??
          row["Due Date"] ??
          startStr,
      );

      // Skip if Recurring ID does not exist in DB
      const parentTask = recurringMap.get(recurringId);
      if (!parentTask) {
        unmatchedRecurringRows.push({
          rowNumber,
          recurringId: recurringId || null,
          title: row.Title || "",
          assignedTo: assignedToRaw,
          assignedBy: assignedByRaw,
          startDate: row["Start Date"] || null,
          endDate: row["End Date"] || null,
          reason: "Recurring task not found in DB",
        });
        continue;
      }

      const assignedToUser = userMap.get(assignedToRaw.toLowerCase());
      const assignedByUser = userMap.get(assignedByRaw.toLowerCase());

      if (!assignedToUser || !assignedByUser || !startStr || !endStr) {
        skippedRows.push({
          rowNumber,
          recurringId,
          assignedTo: assignedToRaw,
          assignedBy: assignedByRaw,
          reason: !assignedToUser
            ? `Assigned To user '${assignedToRaw}' not found`
            : !assignedByUser
              ? `Assigned By user '${assignedByRaw}' not found`
              : "Invalid Start/End Date",
        });
        continue;
      }

      // Exact sheet date parse karein (bina date change kiye)
      const taskStartDate = parseDateIST(startStr);
      const taskDueDate = parseDateIST(endStr);

      if (assignedToUser.assignShift) {
        const [startH, startM] = (
          assignedToUser.assignShift.startTime || "09:00"
        )
          .split(":")
          .map(Number);
        const [endH, endM] = (assignedToUser.assignShift.endTime || "18:00")
          .split(":")
          .map(Number);
        taskStartDate.setHours(startH || 9, startM || 0, 0, 0);
        taskDueDate.setHours(endH || 18, endM || 0, 0, 0);
      } else {
        taskStartDate.setHours(9, 0, 0, 0);
        taskDueDate.setHours(18, 0, 0, 0);
      }

      const deptId = Array.isArray(assignedToUser.department)
        ? assignedToUser.department[0]?._id || assignedToUser.department[0]
        : assignedToUser.department?._id ||
          assignedToUser.department ||
          parentTask.departmentOfAssignToUser ||
          null;

      const startDay = normalizeDate(taskStartDate);
      const dueDay = normalizeDate(taskDueDate);
      const taskEndDays =
        Math.floor(
          (dueDay.getTime() - startDay.getTime()) / (1000 * 60 * 60 * 24),
        ) + 1;

      const taskEndTime = `${String(taskDueDate.getHours()).padStart(2, "0")}:${String(
        taskDueDate.getMinutes(),
      ).padStart(2, "0")}`;

      const taskPayload = {
        title: String(row.Title || parentTask.title).trim(),
        description: String(
          row.Description || parentTask.description || "",
        ).trim(),
        assignedTo: assignedToUser._id,
        assignedBy: assignedByUser._id,
        createdBy: performedBy || assignedByUser._id,
        updatedBy: performedBy || assignedByUser._id,
        departmentOfAssignToUser: deptId,
        startDate: taskStartDate,
        dueDate: taskDueDate,
        plannedStartDate: taskStartDate,
        plannedDueDate: taskDueDate,
        taskEndDays,
        taskEndTime,
        checklist: (parentTask.checklist || []).map((c) => ({
          text: c.text,
          isCompleted: false,
        })),
        attachmentFile: parentTask.attachmentFile || [],
        recurrenceTaskId: parentTask._id,
        recurringRefId: parentTask.TaskId,
        isVisible: true,
      };

      const newTask = new DelegationTask({
        ...taskPayload,
        status: calculateStatus({ ...taskPayload, completeStatus: false }),
      });

      await newTask.save();
      createdTasks.push(newTask);
    }

    return res.status(201).json({
      success: true,
      message: `${createdTasks.length} delegation task(s) created, ${unmatchedRecurringRows.length} unmatched recurring ID(s) skipped.`,
      summary: {
        totalRows: rows.length,
        createdCount: createdTasks.length,
        unmatchedRecurringCount: unmatchedRecurringRows.length,
        otherSkippedCount: skippedRows.length,
      },
      createdTasks,
      unmatchedRecurringRows,
      skippedRows,
    });
  },
);
