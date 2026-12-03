import express from "express";
import setupRoutes from "./setup.js";
import authRoutes from "./auth.js";
import workShiftRoutes from "./workShift.js";
import taskRoutes from "./task.js";
import userRoutes from "./user.js";
import logsRoutes from "./logRoutes.js";
import scheduleHolidayTaskRoutes from "./scheduleHolidayTask.js";
import misReportRoutes from "./misReport.js";
import fmsRoutes from "./fms.js";
import queriesRoutes from "./queries.js";
import threadRoutes from "./thread.js";
import fmsReportRoutes from "./fmsReport.js";
import companyProfileRoutes from "./CompanyRoutes.js";
import openFormRoutes from "./openFormRoutes.js";
import taskBucketsRoutes from "./taskBucketRoutes.js";
import taskAudienceMastersRoutes from "./taskAudienceMasterRoutes.js";
import emailRoutes from "./emailRoutes.js";
import taskBucketsReqRoutes from "./taskBucketReqRoutes.js";
import decisionRoutes from "./decisionStepRoutes.js";
import openFormImportRoutes from "./openFormImportRoutes.js";
import taskExtensionRoutes from "./taskExtensionRoutes.js";
import recurringMonitorRoutes from "./recurringMonitorRoutes.js";
import userDepartmentRoutes from "./userDepartmentRoutes.js";

import { moduleGate } from "../middleware/moduleGate.js";
import { generateRecurringTasks } from "../cron/assignRecurringTask.js";
import { migrateToSingleGeneralShift } from "../controllers/migrationController.js";

const router = express.Router();

router.use("/setup", moduleGate, setupRoutes);

router.use("/auth", authRoutes);

router.use("/work-shifts", moduleGate, workShiftRoutes);

router.use("/tasks", moduleGate, taskRoutes);

router.use("/recurring-monitor", recurringMonitorRoutes);

router.use("/users", userRoutes);

router.use("/logs", logsRoutes);

router.use("/mis", moduleGate, misReportRoutes);

router.use("/schedule-holiday-task", moduleGate, scheduleHolidayTaskRoutes);

router.use("/fms", moduleGate, fmsRoutes);

router.use("/fms-report", moduleGate, fmsReportRoutes);

router.use("/queries", moduleGate, queriesRoutes);

router.use("/thread", threadRoutes);

router.use("/uploads", express.static("uploads"));

router.use("/company", moduleGate, companyProfileRoutes);

router.use("/open-forms", openFormRoutes);

router.use("/task-buckets", taskBucketsRoutes);

router.use("/task-audience-masters", taskAudienceMastersRoutes);
router.use("/user-departments", userDepartmentRoutes);

router.use("/email", emailRoutes);
router.use("/task-buckets-req", taskBucketsReqRoutes);
router.use("/fms-decision", decisionRoutes);
router.use("/open-forms", openFormImportRoutes);
router.use("/task-extension", taskExtensionRoutes);
router.post("/trigger-recurring-cron", async (req, res, next) => {
  try {
    const recurringTaskId =
      req.body?.recurringTaskId || req.query?.recurringTaskId || null;

    await generateRecurringTasks(recurringTaskId);

    return res.status(200).json({
      success: true,
      message: recurringTaskId
        ? `Recurring task (${recurringTaskId}) cron executed successfully.`
        : "All recurring tasks cron executed successfully.",
    });
  } catch (error) {
    next(error);
  }
});
router.post("/migrate-general-shift", migrateToSingleGeneralShift);
export default router;
