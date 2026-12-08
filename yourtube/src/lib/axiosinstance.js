import axios from "axios";
import { SESSION_TOKEN_KEY } from "./deviceClient";

const axiosInstance = axios.create({
  baseURL:
    process.env.NEXT_PUBLIC_BACKEND_URL ||
    "http://localhost:5000",
});

axiosInstance.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    try {
      const token = localStorage.getItem(SESSION_TOKEN_KEY);
      if (token) {
        config.headers = config.headers || {};
        config.headers.Authorization = `Bearer ${token}`;
      }
    } catch {
      // Ignoring storage access errors
    }
  }
  return config;
});

axiosInstance.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const code = error?.response?.data?.code;
    if (
      typeof window !== "undefined" &&
      status === 401 &&
      (code === "SESSION_REVOKED" || code === "INVALID_TOKEN")
    ) {
      window.dispatchEvent(new CustomEvent("yourtube:session-revoked", { detail: { code } }));
    }
    return Promise.reject(error);
  }
);

export default axiosInstance;
