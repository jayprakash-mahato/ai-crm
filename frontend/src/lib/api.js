import axios from "axios";

export const TOKEN_KEY = "ttp_crm_token";

const baseURL = import.meta.env.VITE_API_URL || "http://localhost:8000/api";
const refreshURL = `${baseURL.replace(/\/$/, "")}/auth/refresh`;
let refreshRequest = null;
let accessToken = null;

export const setAccessToken = (token) => {
  if (typeof token !== "string" || token.length === 0) {
    throw new TypeError("An access token is required");
  }
  accessToken = token;
};

export const clearAccessToken = () => {
  accessToken = null;
};

const api = axios.create({
  baseURL,
  withCredentials: true,
});

export const refreshAccessToken = () => {
  if (!refreshRequest) {
    refreshRequest = axios
      .post(refreshURL, {}, { withCredentials: true })
      .then(({ data }) => {
        if (typeof data?.token !== "string") {
          throw new Error("Refresh response did not include an access token");
        }
        setAccessToken(data.token);
        return data;
      })
      .finally(() => {
        refreshRequest = null;
      });
  }
  return refreshRequest;
};

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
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
        await refreshAccessToken();
        return api(config);
      } catch (refreshError) {
        clearAccessToken();
        return Promise.reject(toApiError(refreshError));
      }
    }

    if (error.response?.status === 401 && config?.url === "/auth/me") {
      clearAccessToken();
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
