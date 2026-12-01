import express from "express";
import {
  getUsersWithDepartments,
  updateUserDepartmentAndTasks,
  getDepartmentTransferLogs,
  syncUserDepartmentsFromFtenData,
} from "../controllers/userDepartmentController.js";
import { authenticateJWT } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/users-list",authenticateJWT, getUsersWithDepartments);
router.put("/users/:userId/department",authenticateJWT, updateUserDepartmentAndTasks);
router.get("/department-logs",authenticateJWT, getDepartmentTransferLogs);
router.post("/sync-ften-data",authenticateJWT, syncUserDepartmentsFromFtenData);
export default router;
