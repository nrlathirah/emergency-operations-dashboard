import { api, WAKE_UP_TIMEOUT_MS } from "./api";

export const vehicleService = {
  async getAll(agencyCode) {
    const params = agencyCode ? { agency: agencyCode } : {};
    const response = await api.get("/vehicles", { params, timeout: WAKE_UP_TIMEOUT_MS });
    return response.data.data;
  },
};
