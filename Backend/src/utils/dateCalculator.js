import moment from "moment";
import { Holiday } from "../models/Holiday.js";
import WorkShift from "../models/WorkShift.js";
import Department from "../models/Department.js";
import WorkingWeek from "../models/WorkingWeek.js";
import User from "../models/User.js";
import { startOfDay, endOfDay, addDays, format } from "date-fns";

// ==================== INTERNAL RESOLVER HELPERS ====================

async function resolveDepartmentId(userOrDeptId) {
  if (!userOrDeptId) return null;

  if (typeof userOrDeptId === "object") {
    if (userOrDeptId.department) {
      const dept = userOrDeptId.department;
      return dept._id || (Array.isArray(dept) ? dept[0]?._id : null);
    }
    return userOrDeptId._id || null;
  }

  const directDept = await Department.findById(userOrDeptId)
    .select("_id")
    .lean();
  if (directDept) {
    return directDept._id;
  }

  const user = await User.findById(userOrDeptId).select("department").lean();
  if (user && user.department) {
    const dept = user.department;
    return Array.isArray(dept) ? dept[0] : dept;
  }

  return userOrDeptId;
}

// ==================== DEPARTMENT SCHEDULE HELPER ====================

export const getDepartmentSchedule = async (userId) => {
  if (!userId) return null;

  const user = await User.findById(userId).populate("department").lean();
  if (!user) {
    throw new Error("User not found");
  }

  const department = user.department;
  const deptId =
    department?._id || (Array.isArray(department) ? department[0]?._id : null);

  let workingDays = null;
  let scheduleType = "GLOBAL_DEFAULT";

  if (department && department.workingWeekDays) {
    workingDays = department.workingWeekDays;
    scheduleType = "DEPARTMENT_CUSTOM";
  } else {
    const globalWeek = await WorkingWeek.findOne().lean();
    workingDays = globalWeek?.workingDays || {
      monday: true,
      tuesday: true,
      wednesday: true,
      thursday: true,
      friday: true,
      saturday: false,
      sunday: false,
    };
  }

  const holidayFilter = {
    $or: [
      { isGlobal: true },
      ...(deptId ? [{ applicableDepartments: deptId }] : []),
    ],
  };

  const holidays = await Holiday.find(holidayFilter)
    .populate("applicableDepartments", "name")
    .sort({ date: 1 })
    .lean();

  return {
    department: department ? { _id: deptId, name: department.name } : null,
    scheduleType,
    workingDays,
    holidays,
  };
};

// ==================== REFACTORED SYSTEM UTILITIES ====================

export async function isHoliday(date, userOrDeptId = null) {
  const startDay = startOfDay(new Date(date));
  const endDay = endOfDay(new Date(date));

  const deptId = await resolveDepartmentId(userOrDeptId);

  const holidayFilter = {
    date: {
      $gte: startDay,
      $lte: endDay,
    },
    $or: [
      { isGlobal: true },
      ...(deptId ? [{ applicableDepartments: deptId }] : []),
    ],
  };

  const holiday = await Holiday.findOne(holidayFilter).lean();
  return !!holiday;
}

export async function isWorkingDay(
  date,
  workShift = null,
  userOrDeptId = null,
) {
  const dayName = format(new Date(date), "EEEE").toLowerCase();

  let targetDeptOrUser = userOrDeptId;
  if (!targetDeptOrUser && workShift && typeof workShift !== "object") {
    targetDeptOrUser = workShift;
  }

  const deptId = await resolveDepartmentId(targetDeptOrUser);

  if (deptId) {
    const department = await Department.findById(deptId)
      .select("workingWeekDays")
      .lean();
    if (department && department.workingWeekDays) {
      return Boolean(department.workingWeekDays[dayName]);
    }
  }

  const globalWeek = await WorkingWeek.findOne().lean();
  if (globalWeek?.workingDays) {
    return Boolean(globalWeek.workingDays[dayName]);
  }

  return dayName !== "saturday" && dayName !== "sunday";
}

export function snapToShiftTime(date, workShift, isStart = true) {
  const day = startOfDay(new Date(date));
  const timeStr = isStart ? workShift?.startTime : workShift?.endTime;

  if (!timeStr) return day;

  const [hours, minutes] = timeStr.split(":").map(Number);
  const snapped = new Date(day);
  snapped.setHours(hours, minutes, 0, 0);

  return snapped;
}

export async function nextWorkingShiftDate(
  baseDate,
  workShiftId,
  options = {},
  userOrDeptId = null,
) {
  const { skipHolidays = true } = options;
  let candidate = startOfDay(new Date(baseDate));

  const workShift =
    typeof workShiftId === "object" && workShiftId?.startTime
      ? workShiftId
      : await WorkShift.findById(workShiftId).lean();
  if (!workShift) throw new Error("WorkShift not found");

  let guard = 0;
  while (guard < 366) {
    if (skipHolidays && (await isHoliday(candidate, userOrDeptId))) {
      candidate = addDays(candidate, 1);
      guard++;
      continue;
    }

    if (await isWorkingDay(candidate, workShift, userOrDeptId)) {
      return snapToShiftTime(candidate, workShift, true);
    }

    candidate = addDays(candidate, 1);
    guard++;
  }
  return snapToShiftTime(candidate, workShift, true);
}

export async function prevWorkingShiftDate(
  baseDate,
  workShiftId,
  options = {},
  userOrDeptId = null,
) {
  const { skipHolidays = true } = options;
  let candidate = startOfDay(new Date(baseDate));

  const workShift =
    typeof workShiftId === "object" && workShiftId?.endTime
      ? workShiftId
      : await WorkShift.findById(workShiftId).lean();
  if (!workShift) throw new Error("WorkShift not found");

  let guard = 0;
  while (guard < 366) {
    if (skipHolidays && (await isHoliday(candidate, userOrDeptId))) {
      candidate = addDays(candidate, -1);
      guard++;
      continue;
    }

    if (await isWorkingDay(candidate, workShift, userOrDeptId)) {
      return snapToShiftTime(candidate, workShift, false);
    }

    candidate = addDays(candidate, -1);
    guard++;
  }
  return snapToShiftTime(candidate, workShift, false);
}

export async function resolveShiftAlignedStart(
  baseInput,
  workShift,
  userOrDeptId = null,
) {
  const isDateOnlyStr =
    typeof baseInput === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(baseInput.trim());

  let dt;
  if (isDateOnlyStr) {
    const [y, m, d] = baseInput.trim().split("-").map(Number);
    dt = new Date(y, m - 1, d, 0, 0, 0, 0);
    return nextWorkingShiftDate(dt, workShift, {}, userOrDeptId);
  }

  dt = new Date(baseInput);
  const working = await isWorkingDay(dt, workShift, userOrDeptId);
  const holiday = await isHoliday(dt, userOrDeptId);
  const shiftStart = snapToShiftTime(dt, workShift, true);
  const shiftEnd = snapToShiftTime(dt, workShift, false);

  if (!working || holiday || dt >= shiftEnd) {
    const nextDay = dt >= shiftEnd ? addDays(dt, 1) : dt;
    return nextWorkingShiftDate(nextDay, workShift, {}, userOrDeptId);
  }

  if (dt < shiftStart) {
    return shiftStart;
  }

  return dt;
}

export async function addWorkingDaysHoliday(
  startDate,
  daysCount,
  workShiftId,
  isDep = false,
  options = {},
  userOrDeptId = null,
) {
  if (daysCount === null || daysCount === undefined || daysCount === "") {
    return null;
  }

  const numericDays = Number(daysCount);
  if (!Number.isFinite(numericDays)) {
    return null;
  }

  const { skipHolidays = true } = options;

  const workShift =
    typeof workShiftId === "object" && workShiftId?.endTime
      ? workShiftId
      : await WorkShift.findById(workShiftId).lean();

  if (!workShift) {
    throw new Error("WorkShift not found");
  }

  const isNegative = numericDays < 0;
  const step = isNegative ? -1 : 1;
  const targetSteps = Math.abs(Math.trunc(numericDays));

  let current = startOfDay(new Date(startDate));

  let guard = 0;
  while (guard < 366) {
    const holiday = skipHolidays && (await isHoliday(current, userOrDeptId));
    const working = await isWorkingDay(current, workShift, userOrDeptId);
    if (!holiday && working) break;
    current = addDays(current, step);
    guard++;
  }

  let remaining = isNegative ? targetSteps : Math.max(0, targetSteps - 1);

  while (remaining > 0) {
    current = addDays(current, step);
    const holiday = skipHolidays && (await isHoliday(current, userOrDeptId));
    const working = await isWorkingDay(current, workShift, userOrDeptId);
    if (!holiday && working) {
      remaining--;
    }
  }

  return snapToShiftTime(current, workShift, false);
}
/**
 * 🟢 Uniform Hour-Based Offset Calculator (Days converted to * 24 hours)
 * Example:
 * - Anchor: 12 Dec 11:00 AM + 48 hours (2 days) -> 14 Dec 11:00 AM (or snapped to working shift if off/holiday)
 * - Anchor: 12 Dec 11:00 AM - 48 hours (-2 days) -> 10 Dec 11:00 AM
 */
export async function calculateOffsetHoursWithShiftSnap(
  anchorDate,
  totalHoursOffset,
  workShiftId,
  userOrDeptId = null,
) {
  const numericHours = Number(totalHoursOffset);
  const workShift =
    typeof workShiftId === "object" && workShiftId?.startTime
      ? workShiftId
      : await WorkShift.findById(workShiftId).lean();

  if (!workShift) {
    throw new Error("WorkShift not found");
  }

  if (!Number.isFinite(numericHours) || numericHours === 0) {
    return snapToShiftTime(anchorDate, workShift, false);
  }

  const isNegative = numericHours < 0;
  // Exact hours offset (e.g., 2 days = 48 * 3600 * 1000 ms)
  const targetTime = new Date(
    new Date(anchorDate).getTime() + numericHours * 60 * 60 * 1000,
  );

  // Check if target landing day is a holiday or non-working weekday
  let adjusted = new Date(targetTime);
  let guard = 0;
  while (guard < 366) {
    const holiday = await isHoliday(adjusted, userOrDeptId);
    const working = await isWorkingDay(adjusted, workShift, userOrDeptId);

    if (!holiday && working) {
      break;
    }

    // Move to next valid working day (or previous if negative offset)
    adjusted = addDays(adjusted, isNegative ? -1 : 1);
    adjusted = snapToShiftTime(adjusted, workShift, false);
    guard++;
  }

  return adjusted;
}
export async function calculateWorkingHoursWithShiftSnap(
  anchorDate,
  hoursOffset,
  workShiftId,
  userOrDeptId = null,
) {
  const numericHours = Number(hoursOffset);
  if (!Number.isFinite(numericHours) || numericHours === 0) {
    return new Date(anchorDate);
  }

  const workShift =
    typeof workShiftId === "object" && workShiftId?.startTime
      ? workShiftId
      : await WorkShift.findById(workShiftId).lean();

  if (!workShift) {
    throw new Error("WorkShift not found");
  }

  const isNegative = numericHours < 0;
  let remainingMs = Math.abs(numericHours) * 60 * 60 * 1000;
  let cursor = new Date(anchorDate);

  let safetyLoop = 0;
  while (remainingMs > 0 && safetyLoop < 366) {
    safetyLoop++;
    const holiday = await isHoliday(cursor, userOrDeptId);
    const working = await isWorkingDay(cursor, workShift, userOrDeptId);

    if (holiday || !working) {
      cursor = isNegative
        ? await prevWorkingShiftDate(
            addDays(cursor, -1),
            workShift,
            {},
            userOrDeptId,
          )
        : await nextWorkingShiftDate(
            addDays(cursor, 1),
            workShift,
            {},
            userOrDeptId,
          );
      continue;
    }

    const shiftStart = snapToShiftTime(cursor, workShift, true);
    const shiftEnd = snapToShiftTime(cursor, workShift, false);

    if (!isNegative) {
      if (cursor < shiftStart) cursor = shiftStart;
      if (cursor >= shiftEnd) {
        cursor = await nextWorkingShiftDate(
          addDays(cursor, 1),
          workShift,
          {},
          userOrDeptId,
        );
        continue;
      }

      const availableMs = shiftEnd.getTime() - cursor.getTime();
      if (remainingMs <= availableMs) {
        return new Date(cursor.getTime() + remainingMs);
      }

      remainingMs -= availableMs;
      cursor = await nextWorkingShiftDate(
        addDays(cursor, 1),
        workShift,
        {},
        userOrDeptId,
      );
    } else {
      if (cursor > shiftEnd) cursor = shiftEnd;
      if (cursor <= shiftStart) {
        cursor = await prevWorkingShiftDate(
          addDays(cursor, -1),
          workShift,
          {},
          userOrDeptId,
        );
        continue;
      }

      const availableMs = cursor.getTime() - shiftStart.getTime();
      if (remainingMs <= availableMs) {
        return new Date(cursor.getTime() - remainingMs);
      }

      remainingMs -= availableMs;
      cursor = await prevWorkingShiftDate(
        addDays(cursor, -1),
        workShift,
        {},
        userOrDeptId,
      );
    }
  }

  return cursor;
}

export async function addWorkingDays(
  startDate,
  daysCount,
  workShiftId,
  options = {},
  userOrDeptId = null,
) {
  if (!daysCount || daysCount <= 0) return null;

  const { skipHolidays = true } = options;
  let current = new Date(startDate);

  const workShift = await WorkShift.findById(workShiftId).lean();
  if (!workShift) throw new Error("WorkShift not found");

  let remainingDays = daysCount - 1;

  while (remainingDays > 0) {
    current = addDays(current, 1);

    if (skipHolidays && (await isHoliday(current, userOrDeptId))) continue;
    if (!(await isWorkingDay(current, workShift, userOrDeptId))) continue;

    remainingDays--;
  }

  return snapToShiftTime(current, workShift, false);
}

export const calculateActivationDate = (baseDate, frequency, xValue) => {
  const date = moment(baseDate);
  if (frequency === "T+X in days") {
    return date.add(xValue, "days").toDate();
  } else if (frequency === "T-X in hours") {
    return date.subtract(xValue, "hours").toDate();
  }
  return date.toDate();
};

export default {
  isHoliday,
  isWorkingDay,
  snapToShiftTime,
  nextWorkingShiftDate,
  prevWorkingShiftDate,
  resolveShiftAlignedStart,
  addWorkingDays,
  calculateActivationDate,
  addWorkingDaysHoliday,
  calculateOffsetHoursWithShiftSnap,
  calculateWorkingHoursWithShiftSnap,
  getDepartmentSchedule,
};
