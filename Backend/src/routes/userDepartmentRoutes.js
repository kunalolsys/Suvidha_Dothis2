import express from "express";
import {
  getUsersWithDepartments,
  updateUserDepartmentAndTasks,
  getDepartmentTransferLogs,
} from "../controllers/userDepartmentController.js";
import { authenticateJWT } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/users-list",authenticateJWT, getUsersWithDepartments);
router.put("/users/:userId/department",authenticateJWT, updateUserDepartmentAndTasks);
router.get("/department-logs",authenticateJWT, getDepartmentTransferLogs);

export default router;
