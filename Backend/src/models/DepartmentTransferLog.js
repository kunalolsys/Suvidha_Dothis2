import mongoose from "mongoose";

const departmentTransferLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    oldDepartment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Department",
      default: null,
    },
    newDepartment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Department",
      default: null,
    },
    updatedTasksCount: {
      type: Number,
      default: 0,
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    remarks: {
      type: String,
      trim: true,
      default: "",
    },
  },
  { timestamps: true },
);

const DepartmentTransferLog = mongoose.model(
  "DepartmentTransferLog",
  departmentTransferLogSchema,
);

export default DepartmentTransferLog;
