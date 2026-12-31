// Turns a failed login request into a message for the login page. A wrong
// password, an unknown email and an inactive account all arrive as the same
// 401, so the message never reveals which one it was.
const UNREACHABLE_STATUSES = [502, 503, 504]; // Render can send these while the API starts or deploys

export const getLoginErrorMessage = (error) => {
  const status = error.response?.status;
  if (status === 400 || status === 401) return "Invalid email or password. Please try again.";
  if (status === 429) return "Too many attempts. Please wait up to 15 minutes, then try again.";
  if (error.code === "ECONNABORTED") return "The server is taking too long to respond. Please try again.";
  if (UNREACHABLE_STATUSES.includes(status) || (error.isAxiosError && !status)) {
    return "Can't reach the server. Check your internet connection, or wait a minute and try again.";
  }
  return "Something went wrong on our side. Please try again in a moment.";
};
