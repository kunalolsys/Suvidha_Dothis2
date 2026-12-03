import WorkShift from "../models/WorkShift.js";
import User from "../models/User.js";
import Task from "../models/Task.js";

const buildISTTimeExpr = (fieldName, hour, minute = 0) => ({
  $cond: [
    { $ne: [`$${fieldName}`, null] },
    {
      $dateFromParts: {
        year: { $year: { date: `$${fieldName}`, timezone: "Asia/Kolkata" } },
        month: { $month: { date: `$${fieldName}`, timezone: "Asia/Kolkata" } },
        day: {
          $dayOfMonth: { date: `$${fieldName}`, timezone: "Asia/Kolkata" },
        },
        hour,
        minute,
        second: 0,
        timezone: "Asia/Kolkata",
      },
    },
    null,
  ],
});

export const migrateToSingleGeneralShift = async (req, res) => {
  try {
    // 1. Delete all shifts except "General" and ensure single "General" shift (09:00 - 23:00)
    const deletedShifts = await WorkShift.deleteMany({
      name: { $ne: "General" },
    });

    const generalShift = await WorkShift.findOneAndUpdate(
      { name: "General", isDeleted: false },
      {
        $set: {
          name: "General",
          startTime: "09:00",
          endTime: "23:00",
          isDeleted: false,
        },
      },
      { upsert: true, new: true },
    );

    // 2. Assign "General" shift to ALL existing active users
    const userResult = await User.updateMany(
      { isDeleted: false },
      { $set: { assignShift: generalShift._id } },
    );

    // 3. Update ONLY time (09:00 AM & 11:00 PM IST) on all non-completed tasks (dates preserved)
    const taskResult = await Task.updateMany(
      {
        isDeleted: { $ne: true },
        status: { $ne: "Completed" },
      },
      [
        {
          $set: {
            startDate: buildISTTimeExpr("startDate", 9, 0),
            plannedStartDate: buildISTTimeExpr("plannedStartDate", 9, 0),
            dueDate: buildISTTimeExpr("dueDate", 23, 0),
            plannedDueDate: buildISTTimeExpr("plannedDueDate", 23, 0),
            endDate: buildISTTimeExpr("endDate", 23, 0),
          },
        },
      ],
      { updatePipeline: true },
    );

    return res.status(200).json({
      success: true,
      message: "General shift, users, and task timings updated successfully.",
      summary: {
        shift: {
          id: generalShift._id,
          name: generalShift.name,
          startTime: generalShift.startTime,
          endTime: generalShift.endTime,
          extraShiftsDeleted: deletedShifts.deletedCount,
        },
        usersMatched: userResult.matchedCount,
        usersUpdated: userResult.modifiedCount,
        tasksMatched: taskResult.matchedCount,
        tasksUpdated: taskResult.modifiedCount,
      },
    });
  } catch (error) {
    console.error("Shift & Task Migration Error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to migrate shift and task timings.",
    });
  }
};
