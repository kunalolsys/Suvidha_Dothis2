import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useParams, useNavigate } from "react-router-dom";
import { toast } from "sonner";

import {
  fetchUserById,
  updateUser,
  fetchUsers,
  getUserForDrop,
} from "../../redux/slices/user/userSlice";
import {
  fetchAllDepartments,
  fetchDepartments,
} from "../../redux/slices/department/departmentSlice";
import { fetchRoles } from "../../redux/slices/role/roleSlice";
import { fetchWorkShifts } from "../../redux/slices/workShift/workShiftSlice";

// shadcn/ui components
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";
import { useFormik } from "formik";
import * as Yup from "yup";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import { Switch } from "../../components/ui/switch";

// --- Helper function to safely extract department ID ---
const getDepartmentId = (dept) => {
  if (!dept) return "";
  if (Array.isArray(dept) && dept.length > 0) {
    return dept[0]?._id || dept[0] || "";
  }
  return dept?._id || dept || "";
};

const EditUser = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const { currentUser, status: userStatus } = useSelector(
    (state) => state.users,
  );

  const { allDepartments, status: departmentStatus } = useSelector(
    (state) => state.departments,
  );

  const { roles, status: roleStatus } = useSelector((state) => state.roles);

  const { workShifts, status: workShiftStatus } = useSelector(
    (state) => state.workShifts,
  );
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  // Initial API Calls on Mount
  useEffect(() => {
    dispatch(fetchUserById(id));
    dispatch(fetchDepartments());
    dispatch(fetchAllDepartments());
    dispatch(fetchUsers());
    dispatch(getUserForDrop());
    dispatch(fetchRoles());
    dispatch(fetchWorkShifts());
  }, [dispatch, id]);

  const formik = useFormik({
    enableReinitialize: true,
    initialValues: {
      name: currentUser?.name || "",
      email: currentUser?.email || "",
      phone: currentUser?.phone || "",
      telegramUserName: currentUser?.telegramUserName || "",
      role: currentUser?.role?._id || currentUser?.role || "",
      department: getDepartmentId(currentUser?.department),
      assignShift:
        currentUser?.assignShift?._id || currentUser?.assignShift || "",
      password: "",
      confirmPassword: "",
      employeeCode:
        currentUser?.employeeCode && currentUser?.employeeCode !== "null"
          ? currentUser?.employeeCode
          : "",
      secondaryEmail: currentUser?.secondaryEmail || "",
      mainEmailType: currentUser?.mainEmailType || "email",
      isEmailNotificationEnabled:
        currentUser?.isEmailNotificationEnabled ?? true,
      telegramNotificationsEnabled:
        currentUser?.telegramNotificationsEnabled ?? true,
    },

    validationSchema: Yup.object({
      name: Yup.string().required("Name is required"),
      secondaryEmail: Yup.string().when("mainEmailType", {
        is: "secondaryEmail",
        then: (schema) => schema.required("Secondary email is required"),
        otherwise: (schema) => schema.notRequired(),
      }),
      telegramUserName: Yup.string().when("telegramNotificationsEnabled", {
        is: true,
        then: (schema) => schema.required("Telegram username is required"),
        otherwise: (schema) => schema.notRequired(),
      }),
      phone: Yup.string()
        .matches(/^[0-9]{10}$/, "Phone must be 10 digits")
        .required("Phone is required"),

      department: Yup.string().when("role", {
        is: (roleId) => {
          const selectedRole = roles.find((r) => r._id === roleId);
          return (
            selectedRole?.name !== "Owner" && selectedRole?.name !== "Admin"
          );
        },
        then: (schema) => schema.required("Department is required"),
        otherwise: (schema) => schema.notRequired(),
      }),

      role: Yup.string().required("Role is required"),
      // assignShift: Yup.string().required("Assign Shift is required"),
      password: Yup.string()
        .trim()
        .transform((value) => (value === "" ? undefined : value))
        .min(6, "Password must be at least 6 characters"),
      confirmPassword: Yup.string().when("password", {
        is: (password) => password && password.length > 0,
        then: (schema) =>
          schema
            .required("Confirm Password is required")
            .oneOf([Yup.ref("password")], "Passwords must match"),
        otherwise: (schema) => schema.notRequired(),
      }),
    }),

    onSubmit: async (values) => {
      const userData = {
        ...values,
        department: values.department || undefined,
        assignShift: values.assignShift || undefined,
      };
      delete userData.confirmPassword;

      try {
        await dispatch(updateUser({ userId: id, userData })).unwrap();
        toast.success("User updated successfully!");
        dispatch(fetchUsers());
        navigate("/setup/users");
      } catch (err) {
        toast.error(err || "Failed to update user.");
      }
    },
  });

  const selectedRole = roles.find((r) => r._id === formik.values.role);

  // 🔴 Sabhi APIs ka response aane tak Loading screen roko taaki HTML baad me na bane!
  const isDataLoading =
    userStatus === "loading" ||
    roleStatus === "loading" ||
    departmentStatus === "loading" ||
    workShiftStatus === "loading" ||
    !currentUser;

  if (isDataLoading) {
    return (
      <div className="flex items-center justify-center p-12 h-64">
        <span className="text-gray-500 font-medium">
          Loading user details & options...
        </span>
      </div>
    );
  }

  return (
    <Card className="m-4 sm:m-6 border-slate-200/80 shadow-lg rounded-2xl overflow-hidden bg-white">
      <form onSubmit={formik.handleSubmit}>
        {/* Top Header Banner */}
        <CardHeader className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white px-6 py-5 border-b border-slate-200/10">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate("/setup/users")}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white transition-colors cursor-pointer"
              title="Back to Users"
            >
              <ArrowLeft size={18} />
            </button>
            <div>
              <CardTitle className="text-lg sm:text-xl font-bold tracking-tight text-white">
                Edit User
              </CardTitle>
              <p className="text-xs text-slate-300 mt-0.5">
                Update user profile details, notification channels, operational
                role, and password
              </p>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-6 space-y-6">
          {/* ── Section 1: Basic & Contact Information (3x2 Balanced Grid) ── */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 pb-1.5 border-b border-slate-100">
              <span className="h-2 w-2 rounded-full bg-indigo-600" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Basic & Contact Information
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label
                  htmlFor="employeeCode"
                  className="text-xs font-semibold text-slate-700"
                >
                  Employee Code{" "}
                  <span className="font-normal text-slate-400">(Optional)</span>
                </Label>
                <Input
                  id="employeeCode"
                  placeholder="Enter Employee Code"
                  value={formik.values.employeeCode}
                  onChange={formik.handleChange}
                  className="h-9 rounded-lg border-slate-200 bg-white text-sm focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/15"
                />
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="name"
                  className="text-xs font-semibold text-slate-700"
                >
                  Full Name <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="name"
                  placeholder="Enter full name"
                  value={formik.values.name}
                  onChange={formik.handleChange}
                  onBlur={formik.handleBlur}
                  className="h-9 rounded-lg border-slate-200 bg-white text-sm focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/15"
                />
                {formik.touched.name && formik.errors.name && (
                  <span className="block text-red-500 text-xs">
                    {formik.errors.name}
                  </span>
                )}
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="phone"
                  className="text-xs font-semibold text-slate-700"
                >
                  Mobile Number <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="phone"
                  type="tel"
                  placeholder="Enter mobile number"
                  value={formik.values.phone}
                  onChange={formik.handleChange}
                  onBlur={formik.handleBlur}
                  className="h-9 rounded-lg border-slate-200 bg-white text-sm focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/15"
                />
                {formik.touched.phone && formik.errors.phone && (
                  <span className="block text-red-500 text-xs">
                    {formik.errors.phone}
                  </span>
                )}
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="email"
                  className="text-xs font-semibold text-slate-700"
                >
                  Email Address
                </Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="Enter email address"
                  value={formik.values.email}
                  onChange={formik.handleChange}
                  onBlur={formik.handleBlur}
                  className="h-9 rounded-lg border-slate-200 bg-white text-sm focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/15"
                />
                {formik.touched.email && formik.errors.email && (
                  <span className="block text-red-500 text-xs">
                    {formik.errors.email}
                  </span>
                )}
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="secondaryEmail"
                  className="text-xs font-semibold text-slate-700"
                >
                  Secondary Email{" "}
                  {formik.values.mainEmailType === "email" && (
                    <span className="font-normal text-slate-400">
                      (optional)
                    </span>
                  )}{" "}
                  {formik.errors.secondaryEmail && (
                    <span className="text-red-500">*</span>
                  )}
                </Label>
                <Input
                  id="secondaryEmail"
                  type="email"
                  placeholder="Enter email address"
                  value={formik.values.secondaryEmail}
                  onChange={formik.handleChange}
                  onBlur={formik.handleBlur}
                  className="h-9 rounded-lg border-slate-200 bg-white text-sm focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/15"
                />
                {formik.touched.secondaryEmail &&
                  formik.errors.secondaryEmail && (
                    <span className="block text-red-500 text-xs">
                      {formik.errors.secondaryEmail}
                    </span>
                  )}
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="telegramUserName"
                  className="text-xs font-semibold text-slate-700"
                >
                  Telegram Username{" "}
                  {formik.values.telegramNotificationsEnabled === false && (
                    <span className="font-normal text-slate-400">
                      (optional)
                    </span>
                  )}
                  {formik.values.telegramNotificationsEnabled === true && (
                    <span className="text-red-500">*</span>
                  )}
                </Label>
                <Input
                  id="telegramUserName"
                  type="text"
                  placeholder="Enter username"
                  value={formik.values.telegramUserName}
                  onChange={formik.handleChange}
                  onBlur={formik.handleBlur}
                  className="h-9 rounded-lg border-slate-200 bg-white text-sm focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/15"
                />
                {formik.touched.telegramUserName &&
                  formik.errors.telegramUserName && (
                    <span className="block text-red-500 text-xs">
                      {formik.errors.telegramUserName}
                    </span>
                  )}
              </div>
            </div>
          </div>

          {/* ── Section 2: Notification Preferences ──────────────────────── */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
              {/* Email Type Radio Group */}
              <div className="lg:col-span-5 space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">
                  Email for Receiving Notifications
                </Label>
                <div className="grid grid-cols-2 gap-2.5">
                  <label
                    className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 min-h-[52px] text-xs font-semibold cursor-pointer transition-all ${
                      formik.values.mainEmailType === "email"
                        ? "border-indigo-500 bg-indigo-50/80 text-indigo-700 shadow-2xs"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="mainEmailType"
                      value="email"
                      checked={formik.values.mainEmailType === "email"}
                      onChange={formik.handleChange}
                      className="accent-indigo-600"
                    />
                    <span>Primary Email</span>
                  </label>

                  <label
                    className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 min-h-[52px] text-xs font-semibold cursor-pointer transition-all ${
                      formik.values.mainEmailType === "secondaryEmail"
                        ? "border-indigo-500 bg-indigo-50/80 text-indigo-700 shadow-2xs"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="mainEmailType"
                      value="secondaryEmail"
                      checked={formik.values.mainEmailType === "secondaryEmail"}
                      onChange={formik.handleChange}
                      className="accent-indigo-600"
                    />
                    <span>Secondary Email</span>
                  </label>
                </div>
              </div>

              {/* Notification Switches */}
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 min-h-[52px] shadow-2xs">
                  <div>
                    <span className="block text-xs font-semibold text-slate-800">
                      Email Notification
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Task & alert emails
                    </span>
                  </div>
                  <Switch
                    checked={formik.values.isEmailNotificationEnabled}
                    onCheckedChange={(value) =>
                      formik.setFieldValue("isEmailNotificationEnabled", value)
                    }
                    className="data-[state=checked]:bg-blue-600"
                  />
                </div>

                <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 min-h-[52px] shadow-2xs">
                  <div>
                    <span className="block text-xs font-semibold text-slate-800">
                      Telegram Notification
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Instant bot alerts
                    </span>
                  </div>
                  <Switch
                    checked={formik.values.telegramNotificationsEnabled}
                    onCheckedChange={(value) =>
                      formik.setFieldValue(
                        "telegramNotificationsEnabled",
                        value,
                      )
                    }
                    className="data-[state=checked]:bg-blue-600"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* ── Section 3: Role, Department & Security (4-Col Balanced Grid) ── */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 pb-1.5 border-b border-slate-100">
              <span className="h-2 w-2 rounded-full bg-indigo-600" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Role, Department & Security
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Department Dropdown with Dynamic Key */}
              <div className="space-y-1.5">
                <Label
                  htmlFor="department"
                  className="text-xs font-semibold text-slate-700"
                >
                  Department{" "}
                  {selectedRole?.name !== "Owner" &&
                    selectedRole?.name !== "Admin" && (
                      <span className="text-red-500">*</span>
                    )}
                </Label>
                <Select
                  disabled
                  key={`dept-${formik.values.department}`}
                  onValueChange={(value) =>
                    formik.setFieldValue("department", value)
                  }
                  value={formik.values.department || undefined}
                >
                  <SelectTrigger
                    id="department"
                    className="h-9 w-full rounded-lg border-slate-200 bg-slate-50 text-sm"
                  >
                    <SelectValue placeholder="Select Department" />
                  </SelectTrigger>
                  <SelectContent>
                    {(allDepartments || []).map((dept) => (
                      <SelectItem key={dept._id} value={dept._id}>
                        {dept.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {formik.touched.department && formik.errors.department && (
                  <span className="block text-red-500 text-xs">
                    {formik.errors.department}
                  </span>
                )}
              </div>

              {/* Role Dropdown with Dynamic Key */}
              <div className="space-y-1.5">
                <Label
                  htmlFor="role"
                  className="text-xs font-semibold text-slate-700"
                >
                  Primary Operational Role{" "}
                  <span className="text-red-500">*</span>
                </Label>
                <Select
                  key={`role-${formik.values.role}`}
                  onValueChange={(value) => formik.setFieldValue("role", value)}
                  value={formik.values.role || undefined}
                >
                  <SelectTrigger
                    id="role"
                    className="h-9 w-full rounded-lg border-slate-200 bg-white text-sm"
                  >
                    <SelectValue placeholder="Select Role" />
                  </SelectTrigger>
                  <SelectContent>
                    {roles.map((role) => (
                      <SelectItem key={role._id} value={role._id}>
                        {role.displayName || role.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {formik.touched.role && formik.errors.role && (
                  <span className="block text-red-500 text-xs">
                    {formik.errors.role}
                  </span>
                )}
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="password"
                  className="text-xs font-semibold text-slate-700"
                >
                  Password{" "}
                  <span className="font-normal text-[11px] text-slate-400">
                    (Leave blank to keep current)
                  </span>
                </Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPass ? "text" : "password"}
                    placeholder="New Password"
                    autoComplete="new-password"
                    value={formik.values.password}
                    onChange={formik.handleChange}
                    onBlur={formik.handleBlur}
                    className="h-9 pr-9 rounded-lg border-slate-200 bg-white text-sm focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(!showPass)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {formik.touched.password && formik.errors.password && (
                  <span className="block text-red-500 text-xs">
                    {formik.errors.password}
                  </span>
                )}
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="confirmPassword"
                  className="text-xs font-semibold text-slate-700"
                >
                  Confirm Password{" "}
                  {formik.values.password && (
                    <span className="text-red-500">*</span>
                  )}
                </Label>
                <div className="relative">
                  <Input
                    id="confirmPassword"
                    type={showConfirm ? "text" : "password"}
                    placeholder="Confirm New Password"
                    autoComplete="new-password"
                    value={formik.values.confirmPassword}
                    onChange={formik.handleChange}
                    className="h-9 pr-9 rounded-lg border-slate-200 bg-white text-sm focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm(!showConfirm)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {formik.touched.confirmPassword &&
                  formik.errors.confirmPassword && (
                    <span className="block text-red-500 text-xs">
                      {formik.errors.confirmPassword}
                    </span>
                  )}
              </div>
            </div>
          </div>
        </CardContent>

        <CardFooter className="flex justify-end gap-2.5 bg-slate-50/70 border-t border-slate-200/80 px-6 py-4">
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate("/setup/users")}
            className="h-9 px-4 rounded-lg border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={userStatus === "loading"}
            className="h-9 px-5 rounded-lg bg-slate-900 hover:bg-indigo-600 text-white text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
          >
            {userStatus === "loading" ? "Saving..." : "Save"}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
};

export default EditUser;
