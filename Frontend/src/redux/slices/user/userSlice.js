import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../../lib/api"; // Adjust the import path as needed

// Async thunk to fetch all users
export const fetchUsers = createAsyncThunk(
  "users/fetchUsers",
  async (params = {}, { rejectWithValue }) => {
    try {
      const {
        page = 1,
        limit = 10,
        selectedRole = "",
        selectedDepartment = [],
        selectedShift = "",
        debouncedSearch = "",
        selectedStatus = "all",
        sortBy = "name",
        sortOrder = "asc",
      } = params;

      const payload = {
        page,
        limit,
        role: selectedRole == "all" ? undefined : selectedRole || undefined,
        department:
          selectedDepartment == "all"
            ? undefined
            : selectedDepartment?.length > 0
              ? selectedDepartment
              : undefined,
        assignShift:
          selectedShift == "all" ? undefined : selectedShift || undefined,
        search: debouncedSearch || undefined,
        status: selectedStatus || "all", // "all" | "active" | "inactive" | "deleted"
        sortBy,
        sortOrder,
      };

      const response = await api.post("/setup/users/list", payload);

      return {
        users: response.data.data,
        pagination: response.data.pagination,
      };
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || error.message);
    }
  },
);

// Async thunk to add a new user
export const addUser = createAsyncThunk(
  "users/addUser",
  async (userData, { rejectWithValue }) => {
    try {
      const response = await api.post("/setup/users", userData);
      return response.data.data.user;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || error.message);
    }
  },
);

// Async thunk to import users
export const importUsers = createAsyncThunk(
  "users/importUsers",
  async (file, { rejectWithValue }) => {
    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await api.post("/setup/users/import", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });

      return response.data;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to import users",
      );
    }
  },
);

// Async thunk to get users for dropdown
export const getUserForDrop = createAsyncThunk(
  "users/getAllUserForDrop",
  async (params = {}, { rejectWithValue }) => {
    try {
      const response = await api.get("/setup/users/list-drop");
      return response.data.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || error.message);
    }
  },
);

// Async thunk to fetch a user by ID
export const fetchUserById = createAsyncThunk(
  "users/fetchUserById",
  async (userId, { rejectWithValue }) => {
    try {
      const response = await api.get(`/setup/users/${userId}`);
      return response.data.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || error.message);
    }
  },
);

// Async thunk to update a user
export const updateUser = createAsyncThunk(
  "users/updateUser",
  async ({ userId, userData }, { rejectWithValue }) => {
    try {
      const response = await api.put(`/setup/users/${userId}`, userData);
      return response.data.user;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || error.message);
    }
  },
);

// Async thunk to delete a user
export const deleteUser = createAsyncThunk(
  "users/deleteUser",
  async (userId, { rejectWithValue }) => {
    try {
      await api.delete(`/setup/users/${userId}`);
      return userId;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || error.message);
    }
  },
);

// Async thunk to export users
export const exportUsers = createAsyncThunk(
  "users/exportUsers",
  async (params = {}, { rejectWithValue }) => {
    try {
      const {
        selectedRole = "",
        selectedDepartment = [],
        selectedShift = "",
        searchTerm = "",
      } = params;

      const payload = {
        role: selectedRole == "all" ? undefined : selectedRole || undefined,
        department:
          selectedDepartment == "all"
            ? undefined
            : selectedDepartment?.length > 0
              ? selectedDepartment
              : undefined,
        assignShift:
          selectedShift == "all" ? undefined : selectedShift || undefined,
        search: searchTerm || undefined,
      };

      const response = await api.post("/setup/users/export", payload);

      return response.data.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || error.message);
    }
  },
);

const userSlice = createSlice({
  name: "users",
  initialState: {
    users: [],
    dropdownUsers: [],
    pagination: {
      total: 0,
      page: 1,
      limit: 10,
      totalPages: 1,
    },
    currentUser: null, // Always holds the logged-in user
    selectedUser: null, // Holds the user being viewed/edited
    status: "idle", // 'idle' | 'loading' | 'succeeded' | 'failed'
    error: null,
  },
  reducers: {
    setCurrentUser: (state, action) => {
      state.currentUser = action.payload;
    },
    clearSelectedUser: (state) => {
      state.selectedUser = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch Users
      .addCase(fetchUsers.pending, (state) => {
        state.status = "loading";
      })
      .addCase(fetchUsers.fulfilled, (state, action) => {
        state.status = "succeeded";
        state.users = action.payload.users;
        state.pagination = action.payload.pagination;
      })
      .addCase(fetchUsers.rejected, (state, action) => {
        state.status = "failed";
        state.error = action.payload;
      })

      // Get Users For Dropdown
      .addCase(getUserForDrop.pending, (state) => {
        state.status = "loading";
      })
      .addCase(getUserForDrop.fulfilled, (state, action) => {
        state.status = "succeeded";
        state.dropdownUsers = action.payload;
      })
      .addCase(getUserForDrop.rejected, (state, action) => {
        state.status = "failed";
        state.error = action.payload;
      })

      // Fetch User by ID (Populates selectedUser, never overwrites currentUser)
      .addCase(fetchUserById.pending, (state) => {
        state.status = "loading";
      })
      .addCase(fetchUserById.fulfilled, (state, action) => {
        state.status = "succeeded";
        state.selectedUser = action.payload;
      })
      .addCase(fetchUserById.rejected, (state, action) => {
        state.status = "failed";
        state.error = action.payload;
      })

      // Add User
      .addCase(addUser.pending, (state) => {
        state.status = "loading";
      })
      .addCase(addUser.fulfilled, (state) => {
        state.status = "idle";
      })
      .addCase(addUser.rejected, (state, action) => {
        state.status = "failed";
        state.error = action.payload;
      })

      // Update User
      .addCase(updateUser.pending, (state) => {
        state.status = "loading";
      })
      .addCase(updateUser.fulfilled, (state, action) => {
        state.status = "succeeded";
        if (action.payload?._id) {
          const index = state.users.findIndex(
            (user) => user._id === action.payload._id,
          );
          if (index !== -1) {
            state.users[index] = action.payload;
          }
          state.selectedUser = action.payload;

          // Only update currentUser if the logged-in user edited their own profile
          if (state.currentUser?._id === action.payload._id) {
            state.currentUser = action.payload;
          }
        }
      })
      .addCase(updateUser.rejected, (state, action) => {
        state.status = "failed";
        state.error = action.payload;
      })

      // Delete User
      .addCase(deleteUser.pending, (state) => {
        state.status = "loading";
      })
      .addCase(deleteUser.fulfilled, (state, action) => {
        state.status = "succeeded";
        state.users = state.users.filter((user) => user._id !== action.payload);
      })
      .addCase(deleteUser.rejected, (state, action) => {
        state.status = "failed";
        state.error = action.payload;
      });
  },
});

export const { setCurrentUser, clearSelectedUser } = userSlice.actions;

export default userSlice.reducer;
