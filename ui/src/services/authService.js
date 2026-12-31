import { api } from "./api";

// Long enough for the free-tier server to wake up (about a minute), but not
// endless like the axios default.
const LOGIN_TIMEOUT_MS = 90 * 1000;

export const authService = {
  async login(email, password) {
    const response = await api.post("/auth/login", { email, password }, { timeout: LOGIN_TIMEOUT_MS });
    return response.data;
  },

  async requestPasswordReset(email) {
    const response = await api.post("/auth/request-password-reset", { email });
    return response.data;
  },
};
