import { api, WAKE_UP_TIMEOUT_MS } from "./api";

export const authService = {
  async login(email, password) {
    const response = await api.post("/auth/login", { email, password }, { timeout: WAKE_UP_TIMEOUT_MS });
    return response.data;
  },

  async requestPasswordReset(email) {
    const response = await api.post("/auth/request-password-reset", { email });
    return response.data;
  },
};
