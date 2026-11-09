export type AdminRole = "admin_operator" | "security_admin";

export interface AdminSession {
  access_token: string;
  token_type: "Bearer";
  expires_at: string;
  role: AdminRole;
}

export interface UserProfile {
  user_id: string;
  external_user_id: string;
  display_name: string;
  status: "active" | "disabled";
  reference_status: "missing" | "enrolled";
}

export interface Page<T> {
  items: T[];
  next_cursor: string | null;
}

export interface Device {
  device_id: string;
  device_label: string;
  status: "active" | "revoked";
  enrolled_at: string;
}

export interface DeviceEnrollmentTicket {
  enrollment_token: string;
  expires_at: string;
}

export type DuressAction = "smile" | "left_eye_closed" | "right_eye_closed";

export interface DuressActionDetail {
  action: DuressAction | null;
}

export type VerificationState =
  | "created"
  | "claimed"
  | "processing"
  | "completed"
  | "expired";

export interface VerificationSummary {
  verification_id: string;
  user_id: string | null;
  state: VerificationState;
  created_at: string;
  completed_at?: string;
}

export interface VerificationDetail extends VerificationSummary {
  identity?: string;
  liveness?: string;
  liveness_basis?: string;
  duress_signal?: string;
}
