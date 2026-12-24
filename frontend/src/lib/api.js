import axios from "axios";

export const TOKEN_KEY = "ttp_crm_token";

const baseURL = import.meta.env.VITE_API_URL || "http://localhost:8000/api";
const refreshURL = `${baseURL.replace(/\/$/, "")}/auth/refresh`;
let refreshRequest = null;

const api = axios.create({
  baseURL,
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response.data,
  async (error) => {
    const config = error.config;
    const isAuthEntryPoint = /^\/auth\/(login|register|refresh|logout)(\?|$)/.test(
      config?.url || "",
    );

    if (
      error.response?.status === 401 &&
      config &&
      !config._retry &&
      !isAuthEntryPoint
    ) {
      config._retry = true;
      try {
        if (!refreshRequest) {
          refreshRequest = axios
            .post(refreshURL, {}, { withCredentials: true })
            .then(({ data }) => {
              if (typeof data?.token !== "string") {
                throw new Error("Refresh response did not include an access token");
              }
              localStorage.setItem(TOKEN_KEY, data.token);
              return data;
            })
            .finally(() => {
              refreshRequest = null;
            });
        }
        await refreshRequest;
        return api(config);
      } catch (refreshError) {
        localStorage.removeItem(TOKEN_KEY);
        return Promise.reject(toApiError(refreshError));
      }
    }

    if (error.response?.status === 401 && config?.url === "/auth/me") {
      localStorage.removeItem(TOKEN_KEY);
    }
    return Promise.reject(toApiError(error));
  },
);

function toApiError(error) {
  return {
    status: error.response?.status,
    message:
      error.response?.data?.message || error.message || "Something went wrong",
  };
}

export default api;
