import type {
  AdminSession,
  Device,
  DeviceEnrollmentTicket,
  DuressAction,
  DuressActionDetail,
  Page,
  UserProfile,
  VerificationDetail,
  VerificationSummary,
} from "./types";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    detail: string,
  ) {
    super(detail);
  }
}

async function request<T>(path: string, token?: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (options.body && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(path, { ...options, headers, cache: "no-store" });
  } catch {
    throw new ApiError(0, "network_error", "Сервер недоступний. Перевірте, чи запущено бекенд.");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new ApiError(response.status, body.code ?? "request_failed", body.detail ?? "Запит не виконано.");
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

function query(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

export function login(email: string, password: string): Promise<AdminSession> {
  return request("/v1/admin/sessions", undefined, {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export class AdminApi {
  constructor(private readonly token: string) {}

  logout(): Promise<void> {
    return request("/v1/admin/sessions/current", this.token, { method: "DELETE" });
  }

  listUsers(q = "", cursor?: string): Promise<Page<UserProfile>> {
    return request(`/v1/admin/users${query({ q, cursor, limit: "25" })}`, this.token);
  }

  getUser(userId: string): Promise<UserProfile> {
    return request(`/v1/admin/users/${encodeURIComponent(userId)}`, this.token);
  }

  createUser(externalUserId: string, displayName: string): Promise<UserProfile> {
    return request("/v1/admin/users", this.token, {
      method: "POST",
      body: JSON.stringify({ external_user_id: externalUserId, display_name: displayName }),
    });
  }

  updateUser(userId: string, data: { display_name?: string; status?: "active" | "disabled" }): Promise<UserProfile> {
    return request(`/v1/admin/users/${encodeURIComponent(userId)}`, this.token, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  }

  listDevices(userId: string): Promise<Device[]> {
    return request(`/v1/admin/users/${encodeURIComponent(userId)}/devices`, this.token);
  }

  revokeDevice(userId: string, deviceId: string): Promise<void> {
    return request(
      `/v1/admin/users/${encodeURIComponent(userId)}/devices/${encodeURIComponent(deviceId)}`,
      this.token,
      { method: "DELETE" },
    );
  }

  issueEnrollment(userId: string): Promise<DeviceEnrollmentTicket> {
    return request(`/v1/admin/users/${encodeURIComponent(userId)}/device-enrollments`, this.token, {
      method: "POST",
    });
  }

  uploadReference(userId: string, photo: File): Promise<{ reference_status: "enrolled" }> {
    const form = new FormData();
    form.set("photo", photo);
    return request(`/v1/admin/users/${encodeURIComponent(userId)}/face-reference`, this.token, {
      method: "PUT",
      body: form,
    });
  }

  setDuressAction(userId: string, action: DuressAction): Promise<void> {
    return request(`/v1/admin/users/${encodeURIComponent(userId)}/duress-action`, this.token, {
      method: "PUT",
      body: JSON.stringify({ action }),
    });
  }

  getDuressAction(userId: string): Promise<DuressActionDetail> {
    return request(`/v1/admin/users/${encodeURIComponent(userId)}/duress-action`, this.token);
  }

  listVerifications(state = "", cursor?: string): Promise<Page<VerificationSummary>> {
    return request(
      `/v1/admin/verifications${query({ state, cursor, limit: "25" })}`,
      this.token,
    );
  }

  getVerification(id: string): Promise<VerificationDetail> {
    return request(`/v1/admin/verifications/${encodeURIComponent(id)}`, this.token);
  }
}
