import { fromBase64Url, toBase64Url } from "./crypto";
import { logger } from "./logger";
import { normalizeUnlockPolicy, type UnlockPolicy } from "./unlockPolicy";
import type { AuthenticationPublicKeyOptions } from "./webauthn";

export interface ApiError {
  error: string;
  message?: string;
  details?: unknown;
}

export interface OpaqueLoginStartRequest {
  email: string;
  request: string; // base64url encoded
}

export interface OpaqueLoginStartResponse {
  message: string;
  sessionId: string;
}

export interface OpaqueLoginFinishRequest {
  finish: string;
  sessionId: string;
}

export interface OpaqueLoginFinishResponse {
  sub: string;
  sessionKey?: string;
  otpRequired?: boolean;
  unverified?: boolean;
  resendAllowed?: boolean;
  email?: string;
  user?: {
    sub: string;
    email: string | null;
    name: string | null;
  };
}

export interface OtpStatusResponse {
  enabled: boolean;
  verified: boolean;
  created_at?: string | null;
  last_used_at?: string | null;
  backup_codes_remaining?: number;
  required?: boolean;
}

export interface OpaqueRegisterStartRequest {
  request: string; // base64url encoded
  email?: string; // optional identity for binding
}

export interface OpaqueRegisterStartResponse {
  message: string; // base64url encoded
  serverPublicKey: string; // base64url encoded
}

export interface OpaqueRegisterFinishRequest {
  email: string;
  name: string;
  message: string; // base64url encoded
  serverPublicKey: string; // base64url encoded
}

export interface OpaqueRegisterFinishResponse {
  sub: string;
  requiresEmailVerification?: boolean;
}

export interface AuthorizeRequest {
  requestId: string;
  approve: boolean;
  automatic?: boolean;
  drkHash?: string;
  zkKeyHash?: string;
  organizationId?: string;
}

export interface AuthorizeResponse {
  redirectUrl: string;
}

export interface SessionResponse {
  authenticated: boolean;
  sub?: string;
  name?: string;
  email?: string;
  passwordResetRequired?: boolean;
  emailVerified?: boolean;
  emailVerifiedAt?: string | null;
  pendingEmail?: string | null;
  pendingEmailSetAt?: string | null;
  signInEmail?: string | null;
  otpRequired?: boolean;
  otpVerified?: boolean;
  mfaRequired?: boolean;
  passkeyRequired?: boolean;
  passkeyUserVerified?: boolean;
  passwordVerified?: boolean;
  keyState?: "locked" | "unlocked" | "setup_required";
  organizationId?: string;
  organizationSlug?: string;
}

export interface SignInResponse {
  id: string;
  created_at: string | null;
  last_active_at: string | null;
  expires_at: string | null;
  user_agent: string | null;
  current: boolean;
}

export interface ClientConsentResponse {
  client_id: string;
  client_name: string | null;
  scopes: string[];
  organization_id: string | null;
  updated_at: string | null;
}

export interface UserProfile {
  sub: string;
  email?: string | null;
  name?: string | null;
  emailVerified?: boolean;
  pendingEmail?: string | null;
  pendingEmailSetAt?: string | null;
  signInEmail?: string | null;
}

export interface ProfileUpdateRequest {
  name: string;
}

export interface EmailChangeResponse {
  success: boolean;
  message: string;
  pendingEmail?: string | null;
  pendingEmailSetAt?: string | null;
}

export interface UserOrganization {
  organizationId: string;
  slug: string;
  name: string;
  forceOtp?: boolean;
  authenticationPolicy?: "default" | "otp" | "mfa" | "phishing_resistant";
  membershipId?: string;
  status?: string;
  roles?: Array<{ id?: string; key?: string; name?: string }>;
}

export interface OrganizationRole {
  id: string;
  key: string;
  name: string;
  description?: string | null;
  assignable?: boolean;
  grantsOrgManage?: boolean;
}

export interface OrganizationMember {
  membershipId: string;
  userSub: string;
  status: string;
  email?: string | null;
  name?: string | null;
  roles: OrganizationRole[];
}

export interface OrganizationInvite {
  id: string;
  email: string;
  expiresAt?: string;
  token?: string;
}

export interface SessionOrganizationResponse {
  organizationId: string;
  organizationSlug?: string;
  returnTo?: string;
  return_to?: string;
  redirectUrl?: string;
  redirect_url?: string;
}

export interface WrappedDrkResponse {
  wrapped_drk: string;
}

export interface AccountKeyResponse {
  key_id: string;
  sub: string;
  version: string;
  status: string;
}

export interface KeyEnvelopeResponse {
  created_at?: string;
  envelope_id: string;
  key_id: string;
  sub: string;
  type: string;
  label?: string | null;
  wrapping_alg: string;
  wrapped_key: string;
  aad: string;
  metadata?: Record<string, unknown>;
  revoked_at?: string | null;
}

export interface PasswordKeysRequest {
  sub: string;
  key_id: string;
  envelope_id: string;
  wrapped_drk: string;
  wrapped_key: string;
}

export interface KeybagResponse {
  allow_legacy_password_fallback?: boolean;
  account_keys: AccountKeyResponse[];
  envelopes: KeyEnvelopeResponse[];
}

export interface TrustedDeviceResponse {
  device_id: string;
  sub?: string;
  label?: string | null;
  public_jwk?: JsonWebKey | null;
  public_key_jwk?: JsonWebKey | null;
  key_handle?: string | null;
  key_handle_metadata?: Record<string, unknown> | null;
  envelope_id?: string | null;
  created_at?: string | null;
  last_seen_at?: string | null;
  last_used_at?: string | null;
  revoked_at?: string | null;
}

export interface DeviceApprovalResponse {
  request_id: string;
  sub?: string;
  new_device_public_jwk?: JsonWebKey | null;
  client_id?: string | null;
  state_hash?: string | null;
  verification_code_hash?: string | null;
  verification_code?: string | null;
  status?: string | null;
  expires_at?: string | null;
  approved_by_device_id?: string | null;
  encrypted_approval?: string | null;
  approval_aad?: string | null;
  created_at?: string | null;
}

export interface RecoveryKeyCreateRequest {
  recoveryKeyId?: string;
  envelopeId?: string;
  keyId: string;
  label?: string | null;
  wrappingAlg: string;
  wrappedKey: string;
  aad: string;
  verifier: string;
  metadata?: Record<string, unknown>;
  revokeExisting?: boolean;
  expectedRecoveryKeyIds?: string[];
}

export interface RecoveryKeyResponse {
  recovery_key_id: string;
  sub?: string;
  envelope_id?: string;
  label?: string | null;
  verifier_alg?: string;
  envelope?: KeyEnvelopeResponse;
  created_at?: string | null;
  last_used_at?: string | null;
  revoked_at?: string | null;
}

export interface WebAuthnCredentialResponse {
  credential_id: string;
  sub: string;
  label?: string | null;
  transports?: string[];
  backup_eligible?: boolean;
  backup_state?: boolean;
  user_verified?: boolean;
  prf_supported?: boolean;
  can_unlock?: boolean;
  prf_envelope_id?: string | null;
  created_at?: string | null;
  last_used_at?: string | null;
  revoked_at?: string | null;
}

export interface WebAuthnRegisterStartResponse {
  challenge_id: string;
  public_key: Omit<
    PublicKeyCredentialCreationOptions,
    "challenge" | "user" | "excludeCredentials"
  > & {
    challenge: string;
    user: Omit<PublicKeyCredentialUserEntity, "id"> & { id: string };
    excludeCredentials?: Array<Omit<PublicKeyCredentialDescriptor, "id"> & { id: string }>;
  };
}

export interface WebAuthnLoginStartResponse {
  challenge_id: string;
  public_key: AuthenticationPublicKeyOptions;
}

export interface WebAuthnLoginFinishResponse {
  sub: string;
  key_state?: "locked";
  credential: WebAuthnCredentialResponse;
}

export interface WebAuthnPrfStartResponse extends WebAuthnLoginStartResponse {
  prf_salt: string;
  envelope: KeyEnvelopeResponse | null;
}

export interface ConnectedIdentityResponse {
  id: string;
  connection_id?: string | null;
  connectionId?: string | null;
  connection_name?: string | null;
  connectionName?: string | null;
  issuer?: string | null;
  external_subject?: string | null;
  externalSubject?: string | null;
  email?: string | null;
  email_verified?: boolean | null;
  emailVerified?: boolean | null;
  created_at?: string | null;
  createdAt?: string | null;
  last_used_at?: string | null;
  lastUsedAt?: string | null;
}

export interface FederationConnectionRoute {
  id: string;
  type: "oidc";
  name: string;
  issuer: string;
  clientId: string;
  authorizationEndpoint: string;
  scopes: string[];
  enabled: boolean;
}

export interface OrgFederationConnection {
  id: string;
  organizationId?: string;
  name: string;
  protocol?: string;
  enabled: boolean;
  discoveryUrl?: string | null;
  issuer?: string | null;
  clientId?: string | null;
  hasClientSecret?: boolean;
  scopes?: string[];
  emailClaim?: string | null;
  nameClaim?: string | null;
  subjectClaim?: string | null;
  jitProvisioning?: boolean;
  membershipOnAuthentication?: boolean;
  requireScimPreProvisioning?: boolean;
  callbackUrl?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface OrgFederationConnectionInput {
  name: string;
  enabled?: boolean;
  discoveryUrl?: string;
  clientId?: string;
  clientSecret?: string;
  scopes?: string[];
  emailClaim?: string;
  nameClaim?: string;
  subjectClaim?: string;
  jitProvisioning?: boolean;
  membershipOnAuthentication?: boolean;
  requireScimPreProvisioning?: boolean;
}

export interface OrgFederationDomain {
  id: string;
  domain: string;
  verificationStatus: string;
  recordName?: string | null;
  recordValue?: string | null;
  lastCheckedAt?: string | null;
  verifiedAt?: string | null;
}

export interface OrgScimConnection {
  id: string;
  organizationId?: string;
  name: string;
  enabled?: boolean;
  baseUrl?: string | null;
  deprovisionAction?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface OrgScimToken {
  id: string;
  prefix?: string | null;
  status?: string | null;
  createdAt?: string | null;
  lastUsedAt?: string | null;
  expiresAt?: string | null;
  token?: string | null;
}

export interface PasswordResetRequestResponse {
  success: boolean;
  message: string;
}

export interface PasswordResetTokenResponse {
  valid: boolean;
  email?: string;
}

export interface PasswordResetStartResponse {
  message: string;
  serverPublicKey: string;
  identityU: string;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function encodeDeviceApprovalEnvelope(value: string): string {
  return value.includes(".") ? toBase64Url(textEncoder.encode(value)) : value;
}

function decodeDeviceApprovalEnvelope(value?: string | null): string | null | undefined {
  if (!value || value.includes(".")) return value;
  try {
    const decoded = textDecoder.decode(fromBase64Url(value));
    return decoded.includes(".") ? decoded : value;
  } catch {
    return value;
  }
}

function normalizeDeviceApproval(approval: DeviceApprovalResponse): DeviceApprovalResponse {
  return {
    ...approval,
    encrypted_approval: decodeDeviceApprovalEnvelope(approval.encrypted_approval),
  };
}

class ApiService {
  private baseUrl: string;
  private onSessionExpired?: () => void;
  private refreshInFlight: Promise<boolean> | null = null;

  constructor() {
    this.baseUrl = "/api/user";
    this.clearLegacyTokens();
  }

  setSessionExpiredCallback(callback: () => void): void {
    this.onSessionExpired = callback;
  }

  clearLegacyTokens(): void {
    try {
      localStorage.removeItem("userAccessToken");
      localStorage.removeItem("userRefreshToken");
    } catch (error) {
      logger.warn(error, "Failed to clear legacy tokens");
    }
  }

  private getClientId(): string {
    const appConfig = window as Window & {
      __APP_CONFIG__?: { clientId?: string; auth?: { clientId?: string } };
    };
    return appConfig.__APP_CONFIG__?.clientId || appConfig.__APP_CONFIG__?.auth?.clientId || "user";
  }

  private isAuthenticationStepRequired(data: unknown): boolean {
    if (!data || typeof data !== "object" || !("error" in data)) return false;
    const error = data.error;
    return (
      error === "OTP verification required" ||
      error === "Verified passkey required" ||
      error === "two_factor_required" ||
      error === "passkey_required" ||
      error === "login_required"
    );
  }

  private async refreshSessionWithToken(): Promise<boolean> {
    if (!this.refreshInFlight) {
      this.refreshInFlight = (async () => {
        const response = await fetch(`${this.baseUrl}/token`, {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            grant_type: "refresh_token",
            client_id: this.getClientId(),
          }),
          credentials: "include",
        });
        if (!response.ok) {
          return false;
        }
        return true;
      })()
        .catch(() => false)
        .finally(() => {
          this.refreshInFlight = null;
        });
    }
    return this.refreshInFlight;
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;

    const headers = new Headers({ "Content-Type": "application/json" });
    if (options.headers) {
      const incoming = new Headers(options.headers as HeadersInit);
      incoming.forEach((v, k) => {
        headers.set(k, v);
      });
    }

    const method = (options.method || "GET").toUpperCase();
    if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
      const csrf = document.cookie
        .split(";")
        .map((part) => part.trim())
        .find((part) => part.startsWith("__Host-DarkAuth-User-Csrf="))
        ?.slice("__Host-DarkAuth-User-Csrf=".length);
      if (csrf) {
        headers.set("x-csrf-token", decodeURIComponent(csrf));
      }
    }

    const config: RequestInit = {
      ...options,
      headers,
      credentials: "include",
    };

    try {
      let response = await fetch(url, config);
      let data = await response.json().catch(() => ({}));
      if (
        response.status === 401 &&
        data?.canRefresh !== false &&
        endpoint !== "/token" &&
        !this.isAuthenticationStepRequired(data)
      ) {
        const refreshed = await this.refreshSessionWithToken();
        if (refreshed) {
          response = await fetch(url, config);
          data = await response.json().catch(() => ({}));
        }
      }

      if (!response.ok) {
        if (response.status === 401 && !this.isAuthenticationStepRequired(data)) {
          this.clearLegacyTokens();
          if (this.onSessionExpired) {
            this.onSessionExpired();
          }
        }

        const err = new Error(
          data.error || `HTTP ${response.status}: ${response.statusText}`
        ) as Error & {
          status?: number;
          code?: string;
          description?: string;
          details?: unknown;
          unverified?: boolean;
          resendAllowed?: boolean;
          email?: string;
        };
        err.status = response.status;
        if (typeof data.code === "string") err.code = data.code;
        if (typeof data.error_description === "string") err.description = data.error_description;
        if (data.details !== undefined) err.details = data.details;
        if (data.unverified === true) err.unverified = true;
        if (data.resendAllowed === true) err.resendAllowed = true;
        if (typeof data.email === "string") err.email = data.email;
        throw err;
      }

      return data;
    } catch (error) {
      if (error instanceof Error) {
        throw error;
      }
      throw new Error("Network error occurred");
    }
  }

  // OPAQUE Authentication
  async opaqueLoginStart(request: OpaqueLoginStartRequest): Promise<OpaqueLoginStartResponse> {
    return this.request("/opaque/login/start", {
      method: "POST",
      body: JSON.stringify(request),
    });
  }

  async opaqueLoginFinish(request: OpaqueLoginFinishRequest): Promise<OpaqueLoginFinishResponse> {
    return this.request<OpaqueLoginFinishResponse>("/opaque/login/finish", {
      method: "POST",
      body: JSON.stringify(request),
    });
  }

  async opaqueRegisterStart(
    request: OpaqueRegisterStartRequest
  ): Promise<OpaqueRegisterStartResponse> {
    const debug = (() => {
      try {
        const b64 = request.request || "";
        const raw = atob(
          b64
            .replace(/-/g, "+")
            .replace(/_/g, "/")
            .padEnd(b64.length + ((4 - (b64.length % 4)) % 4), "=")
        );
        const len = raw.length;
        const head = Array.from(raw.slice(0, 8))
          .map((c) => c.charCodeAt(0).toString(16).padStart(2, "0"))
          .join("");
        return { len, head };
      } catch {
        return { len: -1, head: "" };
      }
    })();
    const payload: OpaqueRegisterStartRequest & { __debug: { len: number; head: string } } = {
      ...request,
      __debug: debug,
    };
    return this.request("/opaque/register/start", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  async opaqueRegisterFinish(
    request: OpaqueRegisterFinishRequest
  ): Promise<OpaqueRegisterFinishResponse> {
    return this.request<OpaqueRegisterFinishResponse>("/opaque/register/finish", {
      method: "POST",
      body: JSON.stringify(request),
    });
  }

  async resendEmailVerification(email: string): Promise<{ success: boolean; message: string }> {
    return this.request("/email/verification/resend", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
  }

  async verifyEmailToken(token: string): Promise<{
    success: boolean;
    message: string;
    purpose?: "signup_verify" | "email_change_verify";
  }> {
    return this.request("/email/verification/verify", {
      method: "POST",
      body: JSON.stringify({ token }),
    });
  }

  async getProfile(): Promise<UserProfile> {
    return this.request("/profile");
  }

  async updateProfile(request: ProfileUpdateRequest): Promise<UserProfile> {
    return this.request("/profile", {
      method: "PUT",
      body: JSON.stringify(request),
    });
  }

  async requestEmailChange(email: string): Promise<EmailChangeResponse> {
    return this.request("/profile/email", {
      method: "PUT",
      body: JSON.stringify({ email }),
    });
  }

  async resendPendingEmailChange(): Promise<EmailChangeResponse> {
    return this.request("/profile/email/resend", {
      method: "POST",
    });
  }

  async cancelPendingEmailChange(): Promise<UserProfile> {
    return this.request("/profile/email/pending", {
      method: "DELETE",
    });
  }

  // Session Management
  async getSession(): Promise<SessionResponse> {
    return this.request("/session");
  }

  async getOrganizations(): Promise<{ organizations: UserOrganization[] }> {
    return this.request("/organizations");
  }

  async getOrganization(organizationId: string): Promise<{ organization: UserOrganization }> {
    return this.request(`/organizations/${encodeURIComponent(organizationId)}`);
  }

  async createOrganization(request: {
    name: string;
    slug?: string;
  }): Promise<{ organization: UserOrganization }> {
    return this.request("/organizations", {
      method: "POST",
      body: JSON.stringify(request),
    });
  }

  async getOrganizationMembers(organizationId: string): Promise<{ members: OrganizationMember[] }> {
    return this.request(`/organizations/${encodeURIComponent(organizationId)}/members`);
  }

  async createOrganizationInvite(
    organizationId: string,
    request: { email: string; roleIds?: string[]; expiresAt?: string }
  ): Promise<{ invite: OrganizationInvite }> {
    return this.request(`/organizations/${encodeURIComponent(organizationId)}/invites`, {
      method: "POST",
      body: JSON.stringify(request),
    });
  }

  async assignOrganizationMemberRoles(
    organizationId: string,
    memberId: string,
    roleIds: string[]
  ): Promise<{ assigned: OrganizationRole[] }> {
    const path = `/organizations/${encodeURIComponent(organizationId)}/members/${encodeURIComponent(
      memberId
    )}/roles`;
    return this.request(path, {
      method: "POST",
      body: JSON.stringify({ roleIds }),
    });
  }

  async removeOrganizationMemberRole(
    organizationId: string,
    memberId: string,
    roleId: string
  ): Promise<{ success: boolean }> {
    const path = `/organizations/${encodeURIComponent(organizationId)}/members/${encodeURIComponent(
      memberId
    )}/roles/${encodeURIComponent(roleId)}`;
    return this.request(path, { method: "DELETE" });
  }

  async getAssignableOrganizationRoles(organizationId: string): Promise<OrganizationRole[]> {
    const data = await this.request<{ roles?: OrganizationRole[] } | OrganizationRole[]>(
      `/organizations/${encodeURIComponent(organizationId)}/roles/assignable`
    );
    return Array.isArray(data) ? data : data.roles || [];
  }

  async removeOrganizationMember(
    organizationId: string,
    memberId: string
  ): Promise<{ success: boolean }> {
    const path = `/organizations/${encodeURIComponent(organizationId)}/members/${encodeURIComponent(
      memberId
    )}`;
    return this.request(path, { method: "DELETE" });
  }

  async leaveOrganization(organizationId: string): Promise<{ success: boolean }> {
    return this.request(`/organizations/${encodeURIComponent(organizationId)}/leave`, {
      method: "POST",
    });
  }

  async deleteOrganization(organizationId: string): Promise<{ success: boolean }> {
    return this.request(`/organizations/${encodeURIComponent(organizationId)}`, {
      method: "DELETE",
      body: JSON.stringify({ confirm: true }),
    });
  }

  async setSessionOrganization(
    organizationId: string,
    options: { returnTo?: string; clientId?: string } = {}
  ): Promise<SessionOrganizationResponse> {
    return this.request("/session/organization", {
      method: "POST",
      body: JSON.stringify({
        organization_id: organizationId,
        return_to: options.returnTo,
        client_id: options.clientId,
      }),
    });
  }

  async getClientScopeDescriptions(
    clientId: string,
    scopes: string[]
  ): Promise<Record<string, string>> {
    const query = new URLSearchParams();
    query.set("client_id", clientId);
    if (scopes.length > 0) {
      query.set("scopes", scopes.join(" "));
    }
    const data = await this.request<{ descriptions?: Record<string, string> }>(
      `/scope-descriptions?${query.toString()}`
    );
    return data.descriptions || {};
  }

  async logout(requestId?: string | null): Promise<void> {
    await this.request("/logout", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(requestId ? { request_id: requestId } : {}).toString(),
    });
    this.clearLegacyTokens();
  }

  async endSession(params: {
    post_logout_redirect_uri?: string;
    client_id?: string;
    state?: string;
  }): Promise<{ logged_out: boolean; redirect_uri?: string }> {
    return this.request("/logout", { method: "POST", body: JSON.stringify(params) });
  }

  async getOtpStatus(): Promise<OtpStatusResponse> {
    return this.request("/otp/status");
  }

  async otpSetupInit(): Promise<{ secret: string; provisioning_uri: string }> {
    return this.request("/otp/setup/init", { method: "POST" });
  }

  async otpSetupVerify(code: string): Promise<{ success: boolean; backup_codes: string[] }> {
    return this.request<{ success: boolean; backup_codes: string[] }>("/otp/setup/verify", {
      method: "POST",
      body: JSON.stringify({ code }),
    });
  }

  async otpVerify(code: string): Promise<{ success: boolean }> {
    return this.request<{ success: boolean }>("/otp/verify", {
      method: "POST",
      body: JSON.stringify({ code }),
    });
  }

  // Password change (self)
  async passwordChangeStart(
    requestB64Url: string
  ): Promise<{ message: string; serverPublicKey: string; identityU: string }> {
    return this.request("/password/change/start", {
      method: "POST",
      body: JSON.stringify({ request: requestB64Url }),
    });
  }

  async passwordChangeFinish(
    recordB64Url: string,
    exportKeyHashB64Url: string,
    reauthToken: string,
    passwordKeys?: PasswordKeysRequest
  ): Promise<{ success: boolean }> {
    return this.request("/password/change/finish", {
      method: "POST",
      body: JSON.stringify({
        record: recordB64Url,
        export_key_hash: exportKeyHashB64Url,
        reauth_token: reauthToken,
        password_keys: passwordKeys,
      }),
    });
  }

  // Password change reauth (OPAQUE verify)
  async passwordVerifyStart(
    requestB64Url: string
  ): Promise<{ message: string; sessionId: string }> {
    return this.request("/password/change/verify/start", {
      method: "POST",
      body: JSON.stringify({ request: requestB64Url }),
    });
  }

  async passwordVerifyFinish(
    finishB64Url: string,
    sessionId: string
  ): Promise<{ reauth_token: string }> {
    return this.request("/password/change/verify/finish", {
      method: "POST",
      body: JSON.stringify({ finish: finishB64Url, sessionId }),
    });
  }

  async passwordRecoveryVerifyStart(
    requestB64Url: string
  ): Promise<{ message: string; sessionId: string }> {
    return this.request("/password/recovery/verify/start", {
      method: "POST",
      body: JSON.stringify({ request: requestB64Url }),
    });
  }

  async passwordRecoveryVerifyFinish(
    finishB64Url: string,
    sessionId: string
  ): Promise<{ success: boolean }> {
    return this.request("/password/recovery/verify/finish", {
      method: "POST",
      body: JSON.stringify({ finish: finishB64Url, sessionId }),
    });
  }

  async requestPasswordReset(email: string): Promise<PasswordResetRequestResponse> {
    return this.request("/password/reset/request", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
  }

  async getPasswordResetToken(token: string): Promise<PasswordResetTokenResponse> {
    const query = new URLSearchParams({ token });
    return this.request(`/password/reset/token?${query.toString()}`);
  }

  async passwordResetStart(
    token: string,
    requestB64Url: string
  ): Promise<PasswordResetStartResponse> {
    return this.request("/password/reset/start", {
      method: "POST",
      body: JSON.stringify({ token, request: requestB64Url }),
    });
  }

  async passwordResetFinish(
    token: string,
    recordB64Url: string,
    exportKeyHashB64Url: string
  ): Promise<{ success: boolean }> {
    return this.request("/password/reset/finish", {
      method: "POST",
      body: JSON.stringify({
        token,
        record: recordB64Url,
        export_key_hash: exportKeyHashB64Url,
      }),
    });
  }

  // Authorization Flow
  async authorize(request: AuthorizeRequest): Promise<AuthorizeResponse> {
    const params = new URLSearchParams();
    params.set("request_id", request.requestId);
    params.set("approve", request.approve ? "true" : "false");
    if (request.automatic) params.set("automatic", "true");
    if (request.drkHash) {
      params.set("drk_hash", request.drkHash);
    }
    if (request.zkKeyHash) {
      params.set("zk_key_hash", request.zkKeyHash);
    }
    if (request.organizationId) {
      params.set("organization_id", request.organizationId);
    }

    const data = await this.request<
      | { redirect_uri: string; code: string; state?: string }
      | {
          redirect_uri: string;
          error: "access_denied";
          error_description?: string;
          state?: string;
        }
    >("/authorize/finalize", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    });

    const redirectUri: string = data.redirect_uri;
    const state: string | undefined = data.state;
    const searchParams = new URLSearchParams();
    if ("code" in data) {
      searchParams.set("code", data.code);
    }
    if ("error" in data) {
      searchParams.set("error", data.error);
      if (data.error_description) {
        searchParams.set("error_description", data.error_description);
      }
    }
    if (state) {
      searchParams.set("state", state);
    }
    const redirectUrl = `${redirectUri}${
      redirectUri.includes("?") ? "&" : "?"
    }${searchParams.toString()}`;

    return { redirectUrl };
  }

  // Zero-Knowledge Delivery
  async getWrappedDrk(): Promise<string> {
    const data = await this.request<WrappedDrkResponse>("/crypto/wrapped-drk");
    return data.wrapped_drk;
  }

  async getKeybag(): Promise<KeybagResponse> {
    return this.request<KeybagResponse>("/crypto/keybag");
  }

  async setupPasswordKeys(keys: PasswordKeysRequest): Promise<void> {
    await this.request("/crypto/keybag/setup", { method: "POST", body: JSON.stringify(keys) });
  }

  async createAccountKey(request: {
    keyId?: string;
    version?: string;
  }): Promise<AccountKeyResponse> {
    const data = await this.request<{ account_key: AccountKeyResponse }>(
      "/crypto/keybag/account-key",
      {
        method: "POST",
        body: JSON.stringify({
          key_id: request.keyId,
          version: request.version,
        }),
      }
    );
    return data.account_key;
  }

  async createKeyEnvelope(request: {
    envelopeId?: string;
    keyId: string;
    type: "password" | "passkey_prf" | "trusted_device" | "recovery";
    label?: string | null;
    wrappingAlg: string;
    wrappedKey: string;
    aad: string;
    metadata?: Record<string, unknown>;
  }): Promise<KeyEnvelopeResponse> {
    const data = await this.request<{ envelope: KeyEnvelopeResponse }>("/crypto/keybag/envelopes", {
      method: "POST",
      body: JSON.stringify({
        envelope_id: request.envelopeId,
        key_id: request.keyId,
        type: request.type,
        label: request.label,
        wrapping_alg: request.wrappingAlg,
        wrapped_key: request.wrappedKey,
        aad: request.aad,
        metadata: request.metadata,
      }),
    });
    return data.envelope;
  }

  async revokeKeyEnvelope(envelopeId: string): Promise<void> {
    await this.request(`/crypto/keybag/envelopes/${encodeURIComponent(envelopeId)}`, {
      method: "DELETE",
    });
  }

  async getTrustedDevices(): Promise<TrustedDeviceResponse[]> {
    const data = await this.request<
      | { devices?: TrustedDeviceResponse[]; trusted_devices?: TrustedDeviceResponse[] }
      | TrustedDeviceResponse[]
    >("/crypto/devices");
    if (Array.isArray(data)) return data;
    return data.devices || data.trusted_devices || [];
  }

  async createTrustedDevice(request: {
    label?: string;
    publicKeyJwk?: JsonWebKey | null;
    keyHandle?: string | null;
    keyHandleMetadata?: Record<string, unknown> | null;
    envelopeId?: string | null;
  }): Promise<TrustedDeviceResponse> {
    const data = await this.request<{ device?: TrustedDeviceResponse } | TrustedDeviceResponse>(
      "/crypto/devices",
      {
        method: "POST",
        body: JSON.stringify({
          label: request.label,
          public_jwk: request.publicKeyJwk,
          key_handle:
            request.keyHandle ??
            (request.keyHandleMetadata ? JSON.stringify(request.keyHandleMetadata) : undefined),
          envelope_id: request.envelopeId,
        }),
      }
    );
    const wrapped = data as { device?: TrustedDeviceResponse };
    return wrapped.device || (data as TrustedDeviceResponse);
  }

  async revokeTrustedDevice(deviceId: string): Promise<void> {
    await this.request(`/crypto/devices/${encodeURIComponent(deviceId)}/revoke`, {
      method: "POST",
    });
  }

  async createDeviceApproval(request: {
    newDevicePublicJwk: JsonWebKey;
    authorizationRequestId?: string;
    clientId: string;
    stateHash: string;
  }): Promise<DeviceApprovalResponse> {
    const data = await this.request<
      | { approval?: DeviceApprovalResponse; request?: DeviceApprovalResponse }
      | DeviceApprovalResponse
    >("/crypto/device-approvals", {
      method: "POST",
      body: JSON.stringify({
        new_device_public_jwk: request.newDevicePublicJwk,
        authorization_request_id: request.authorizationRequestId,
        client_id: request.clientId,
        state_hash: request.stateHash,
      }),
    });
    const wrapped = data as { approval?: DeviceApprovalResponse; request?: DeviceApprovalResponse };
    return normalizeDeviceApproval(
      wrapped.approval || wrapped.request || (data as DeviceApprovalResponse)
    );
  }

  async getDeviceApprovals(): Promise<DeviceApprovalResponse[]> {
    const data = await this.request<
      | {
          approvals?: DeviceApprovalResponse[];
          requests?: DeviceApprovalResponse[];
          device_approval_requests?: DeviceApprovalResponse[];
        }
      | DeviceApprovalResponse[]
    >("/crypto/device-approvals");
    const approvals = Array.isArray(data)
      ? data
      : data.approvals || data.requests || data.device_approval_requests || [];
    return approvals.map(normalizeDeviceApproval);
  }

  async approveDeviceApproval(
    requestId: string,
    request: {
      encryptedApproval: string;
      approvalAad: string;
      approvalProof: string;
      approvedDeviceId?: string;
    }
  ): Promise<DeviceApprovalResponse> {
    const data = await this.request<
      | { approval?: DeviceApprovalResponse; request?: DeviceApprovalResponse }
      | DeviceApprovalResponse
    >(`/crypto/device-approvals/${encodeURIComponent(requestId)}/approve`, {
      method: "POST",
      body: JSON.stringify({
        encrypted_approval: encodeDeviceApprovalEnvelope(request.encryptedApproval),
        approved_device_id: request.approvedDeviceId,
        approval_aad: request.approvalAad,
        approval_proof: request.approvalProof,
      }),
    });
    const wrapped = data as { approval?: DeviceApprovalResponse; request?: DeviceApprovalResponse };
    return normalizeDeviceApproval(
      wrapped.approval || wrapped.request || (data as DeviceApprovalResponse)
    );
  }

  async consumeDeviceApproval(
    requestId: string,
    request: { newDeviceProof: string }
  ): Promise<DeviceApprovalResponse> {
    const data = await this.request<
      | { approval?: DeviceApprovalResponse; request?: DeviceApprovalResponse }
      | DeviceApprovalResponse
    >(`/crypto/device-approvals/${encodeURIComponent(requestId)}/consume`, {
      method: "POST",
      body: JSON.stringify({
        request_id: requestId,
        new_device_proof: request.newDeviceProof,
      }),
    });
    const wrapped = data as { approval?: DeviceApprovalResponse; request?: DeviceApprovalResponse };
    return normalizeDeviceApproval(
      wrapped.approval || wrapped.request || (data as DeviceApprovalResponse)
    );
  }

  async denyDeviceApproval(requestId: string): Promise<void> {
    await this.request(`/crypto/device-approvals/${encodeURIComponent(requestId)}/deny`, {
      method: "POST",
    });
  }

  async createRecoveryKey(request: RecoveryKeyCreateRequest): Promise<RecoveryKeyResponse> {
    const data = await this.request<{ recovery_key: RecoveryKeyResponse } | RecoveryKeyResponse>(
      "/crypto/recovery-keys",
      {
        method: "POST",
        body: JSON.stringify({
          recovery_key_id: request.recoveryKeyId,
          envelope_id: request.envelopeId,
          key_id: request.keyId,
          label: request.label,
          wrapping_alg: request.wrappingAlg,
          wrapped_key: request.wrappedKey,
          aad: request.aad,
          verifier: request.verifier,
          metadata: request.metadata,
          revoke_existing: request.revokeExisting,
          expected_recovery_key_ids: request.expectedRecoveryKeyIds,
        }),
      }
    );
    return "recovery_key" in data ? data.recovery_key : data;
  }

  async getRecoveryKeys(): Promise<RecoveryKeyResponse[]> {
    const data = await this.request<
      { recovery_keys: RecoveryKeyResponse[] } | RecoveryKeyResponse[]
    >("/crypto/recovery-keys");
    return Array.isArray(data) ? data : data.recovery_keys;
  }

  async recordRecoveryKeyUse(
    recoveryKeyId: string,
    verifier: string
  ): Promise<RecoveryKeyResponse> {
    const data = await this.request<{ recovery_key: RecoveryKeyResponse } | RecoveryKeyResponse>(
      `/crypto/recovery-keys/${encodeURIComponent(recoveryKeyId)}/use`,
      {
        method: "POST",
        body: JSON.stringify({ verifier }),
      }
    );
    return "recovery_key" in data ? data.recovery_key : data;
  }

  async revokeRecoveryKey(recoveryKeyId: string): Promise<void> {
    await this.request(`/crypto/recovery-keys/${encodeURIComponent(recoveryKeyId)}/revoke`, {
      method: "POST",
    });
  }

  async rotateRecoveryKey(request: RecoveryKeyCreateRequest): Promise<RecoveryKeyResponse> {
    return this.createRecoveryKey(request);
  }

  async putEncPublicJwk(jwk: JsonWebKey): Promise<void> {
    const body = JSON.stringify({ enc_public_jwk: jwk });
    await this.request("/crypto/enc-pub", { method: "PUT", body });
  }

  async putWrappedEncPrivateJwk(wrappedBase64Url: string): Promise<void> {
    const body = JSON.stringify({ wrapped_enc_private_jwk: wrappedBase64Url });
    await this.request("/crypto/wrapped-enc-priv", { method: "PUT", body });
  }

  async webAuthnRegisterStart(): Promise<WebAuthnRegisterStartResponse> {
    return this.request<WebAuthnRegisterStartResponse>("/webauthn/register/start", {
      method: "POST",
    });
  }

  async webAuthnRegisterFinish(request: {
    challengeId: string;
    response: unknown;
    label?: string | null;
  }): Promise<{ credential: WebAuthnCredentialResponse }> {
    return this.request<{ credential: WebAuthnCredentialResponse }>("/webauthn/register/finish", {
      method: "POST",
      body: JSON.stringify({
        challenge_id: request.challengeId,
        response: request.response,
        label: request.label,
      }),
    });
  }

  async webAuthnLoginStart(requireUserVerification = false): Promise<WebAuthnLoginStartResponse> {
    return this.request<WebAuthnLoginStartResponse>("/webauthn/login/start", {
      method: "POST",
      ...(requireUserVerification && {
        body: JSON.stringify({ require_user_verification: true }),
      }),
    });
  }

  async webAuthnLoginFinish(request: {
    challengeId: string;
    response: unknown;
  }): Promise<WebAuthnLoginFinishResponse> {
    return this.request<WebAuthnLoginFinishResponse>("/webauthn/login/finish", {
      method: "POST",
      body: JSON.stringify({
        challenge_id: request.challengeId,
        response: request.response,
      }),
    });
  }

  async webAuthnPrfStart(credentialId: string): Promise<WebAuthnPrfStartResponse> {
    return this.request<WebAuthnPrfStartResponse>("/webauthn/prf/start", {
      method: "POST",
      body: JSON.stringify({ credential_id: credentialId }),
    });
  }

  async webAuthnPrfFinish(request: {
    challengeId: string;
    response: unknown;
    unlockConfirmed: boolean;
  }): Promise<void> {
    await this.request("/webauthn/prf/finish", {
      method: "POST",
      body: JSON.stringify({
        challenge_id: request.challengeId,
        response: request.response,
        unlock_confirmed: request.unlockConfirmed,
      }),
    });
  }

  async createPasskeyPrfEnvelope(request: {
    credentialId: string;
    keyId: string;
    envelopeId?: string;
    label?: string | null;
    wrappingAlg: string;
    wrappedKey: string;
    aad: string;
    prfSalt: string;
    prfResultConfirmed: true;
    metadata?: Record<string, unknown>;
  }): Promise<KeyEnvelopeResponse> {
    const data = await this.request<{ envelope: KeyEnvelopeResponse }>("/webauthn/prf-envelope", {
      method: "POST",
      body: JSON.stringify({
        credential_id: request.credentialId,
        key_id: request.keyId,
        envelope_id: request.envelopeId,
        label: request.label,
        wrapping_alg: request.wrappingAlg,
        wrapped_key: request.wrappedKey,
        aad: request.aad,
        prf_salt: request.prfSalt,
        prf_result_confirmed: request.prfResultConfirmed,
        metadata: request.metadata,
      }),
    });
    return data.envelope;
  }

  async getWebAuthnCredentials(): Promise<WebAuthnCredentialResponse[]> {
    const data = await this.request<
      { credentials: WebAuthnCredentialResponse[] } | WebAuthnCredentialResponse[]
    >("/webauthn/credentials");
    return Array.isArray(data) ? data : data.credentials;
  }

  async renameWebAuthnCredential(
    credentialId: string,
    label: string
  ): Promise<WebAuthnCredentialResponse> {
    const { credential } = await this.request<{ credential: WebAuthnCredentialResponse }>(
      `/webauthn/credentials/${encodeURIComponent(credentialId)}`,
      { method: "PATCH", body: JSON.stringify({ label }) }
    );
    return credential;
  }

  async revokeWebAuthnCredential(credentialId: string): Promise<WebAuthnCredentialResponse> {
    const data = await this.request<
      { credential: WebAuthnCredentialResponse } | WebAuthnCredentialResponse
    >(`/webauthn/credentials/${encodeURIComponent(credentialId)}/revoke`, {
      method: "POST",
    });
    return "credential" in data ? data.credential : data;
  }

  async getFederationRoute(email: string): Promise<FederationConnectionRoute | null> {
    const query = new URLSearchParams({ email });
    const data = await this.request<{ connection: FederationConnectionRoute | null }>(
      `/federation/route?${query.toString()}`
    );
    return data.connection;
  }

  async getUnlockPolicy(): Promise<UnlockPolicy> {
    const data = await this.request<unknown>("/crypto/unlock-policy");
    return normalizeUnlockPolicy(data);
  }

  async restartExpiredAuthorization(params: {
    clientId: string;
    redirectUri: string;
    state?: string;
    error?: "invalid_request" | "interaction_required" | "consent_required" | "login_required";
  }): Promise<string> {
    const body = new URLSearchParams();
    body.set("client_id", params.clientId);
    body.set("redirect_uri", params.redirectUri);
    if (params.state) body.set("state", params.state);
    if (params.error) body.set("error", params.error);
    const data = await this.request<{ redirect_url: string }>("/authorize/restart", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    return data.redirect_url;
  }

  async getSessionUnlockKey(): Promise<string> {
    const data = await this.request<{ key: string }>("/crypto/session-unlock-key", {
      method: "POST",
    });
    return data.key;
  }

  async getSignIns(): Promise<SignInResponse[]> {
    const data = await this.request<{ sessions?: SignInResponse[] }>("/sessions");
    return data.sessions || [];
  }

  async revokeSignIn(signInId: string): Promise<void> {
    await this.request(`/sessions/${encodeURIComponent(signInId)}/revoke`, { method: "POST" });
  }

  async revokeOtherSignIns(): Promise<void> {
    await this.request("/sessions/revoke-others", { method: "POST" });
  }

  async getConsents(): Promise<ClientConsentResponse[]> {
    const data = await this.request<{ consents?: ClientConsentResponse[] }>("/consents");
    return data.consents || [];
  }

  async revokeConsent(clientId: string): Promise<void> {
    await this.request(`/consents/${encodeURIComponent(clientId)}`, { method: "DELETE" });
  }

  async getConnectedIdentities(): Promise<ConnectedIdentityResponse[]> {
    const data = await this.request<
      | {
          identities?: ConnectedIdentityResponse[];
          connected_identities?: ConnectedIdentityResponse[];
        }
      | ConnectedIdentityResponse[]
    >("/federation/identities");
    return Array.isArray(data) ? data : data.identities || data.connected_identities || [];
  }

  async getOrgFederationConnections(organizationId: string): Promise<OrgFederationConnection[]> {
    const data = await this.request<
      { connections?: OrgFederationConnection[] } | OrgFederationConnection[]
    >(`/organizations/${encodeURIComponent(organizationId)}/federation/connections`);
    return Array.isArray(data) ? data : data.connections || [];
  }

  async getOrgFederationConnection(
    organizationId: string,
    connectionId: string
  ): Promise<OrgFederationConnection> {
    const data = await this.request<
      { connection?: OrgFederationConnection } | OrgFederationConnection
    >(
      `/organizations/${encodeURIComponent(organizationId)}/federation/connections/${encodeURIComponent(
        connectionId
      )}`
    );
    return "connection" in data && data.connection
      ? data.connection
      : (data as OrgFederationConnection);
  }

  async createOrgFederationConnection(
    organizationId: string,
    input: OrgFederationConnectionInput
  ): Promise<OrgFederationConnection> {
    const data = await this.request<
      { connection?: OrgFederationConnection } | OrgFederationConnection
    >(`/organizations/${encodeURIComponent(organizationId)}/federation/connections`, {
      method: "POST",
      body: JSON.stringify(input),
    });
    return "connection" in data && data.connection
      ? data.connection
      : (data as OrgFederationConnection);
  }

  async updateOrgFederationConnection(
    organizationId: string,
    connectionId: string,
    input: Partial<OrgFederationConnectionInput>
  ): Promise<OrgFederationConnection> {
    const data = await this.request<
      { connection?: OrgFederationConnection } | OrgFederationConnection
    >(
      `/organizations/${encodeURIComponent(organizationId)}/federation/connections/${encodeURIComponent(
        connectionId
      )}`,
      {
        method: "PUT",
        body: JSON.stringify(input),
      }
    );
    return "connection" in data && data.connection
      ? data.connection
      : (data as OrgFederationConnection);
  }

  async deleteOrgFederationConnection(
    organizationId: string,
    connectionId: string
  ): Promise<{ success: boolean }> {
    return this.request(
      `/organizations/${encodeURIComponent(organizationId)}/federation/connections/${encodeURIComponent(
        connectionId
      )}`,
      { method: "DELETE" }
    );
  }

  async getOrgFederationDomains(
    organizationId: string,
    connectionId: string
  ): Promise<OrgFederationDomain[]> {
    const data = await this.request<{ domains?: OrgFederationDomain[] } | OrgFederationDomain[]>(
      `/organizations/${encodeURIComponent(organizationId)}/federation/connections/${encodeURIComponent(
        connectionId
      )}/domains`
    );
    return Array.isArray(data) ? data : data.domains || [];
  }

  async createOrgFederationDomain(
    organizationId: string,
    connectionId: string,
    domain: string
  ): Promise<OrgFederationDomain> {
    const data = await this.request<{ domain: OrgFederationDomain } | OrgFederationDomain>(
      `/organizations/${encodeURIComponent(organizationId)}/federation/connections/${encodeURIComponent(
        connectionId
      )}/domains`,
      {
        method: "POST",
        body: JSON.stringify({ domain }),
      }
    );
    const wrapped = data as { domain?: OrgFederationDomain };
    return wrapped.domain && typeof wrapped.domain === "object"
      ? wrapped.domain
      : (data as OrgFederationDomain);
  }

  async deleteOrgFederationDomain(
    organizationId: string,
    connectionId: string,
    domainId: string
  ): Promise<{ success: boolean }> {
    return this.request(
      `/organizations/${encodeURIComponent(organizationId)}/federation/connections/${encodeURIComponent(
        connectionId
      )}/domains/${encodeURIComponent(domainId)}`,
      { method: "DELETE" }
    );
  }

  async verifyOrgFederationDomain(
    organizationId: string,
    connectionId: string,
    domainId: string
  ): Promise<OrgFederationDomain> {
    const data = await this.request<{ domain: OrgFederationDomain } | OrgFederationDomain>(
      `/organizations/${encodeURIComponent(organizationId)}/federation/connections/${encodeURIComponent(
        connectionId
      )}/domains/${encodeURIComponent(domainId)}/verify`,
      { method: "POST" }
    );
    const wrapped = data as { domain?: OrgFederationDomain };
    return wrapped.domain && typeof wrapped.domain === "object"
      ? wrapped.domain
      : (data as OrgFederationDomain);
  }

  async getOrgScimConnections(organizationId: string): Promise<OrgScimConnection[]> {
    const data = await this.request<{ connections?: OrgScimConnection[] } | OrgScimConnection[]>(
      `/organizations/${encodeURIComponent(organizationId)}/scim/connections`
    );
    return Array.isArray(data) ? data : data.connections || [];
  }

  async getOrgScimConnection(
    organizationId: string,
    connectionId: string
  ): Promise<OrgScimConnection> {
    const data = await this.request<{ connection?: OrgScimConnection } | OrgScimConnection>(
      `/organizations/${encodeURIComponent(organizationId)}/scim/connections/${encodeURIComponent(
        connectionId
      )}`
    );
    return "connection" in data && data.connection ? data.connection : (data as OrgScimConnection);
  }

  async createOrgScimConnection(organizationId: string, name: string): Promise<OrgScimConnection> {
    const data = await this.request<{ connection?: OrgScimConnection } | OrgScimConnection>(
      `/organizations/${encodeURIComponent(organizationId)}/scim/connections`,
      {
        method: "POST",
        body: JSON.stringify({ name }),
      }
    );
    return "connection" in data && data.connection ? data.connection : (data as OrgScimConnection);
  }

  async updateOrgScimConnection(
    organizationId: string,
    connectionId: string,
    input: { name?: string; enabled?: boolean; deprovisionAction?: string }
  ): Promise<OrgScimConnection> {
    const data = await this.request<{ connection?: OrgScimConnection } | OrgScimConnection>(
      `/organizations/${encodeURIComponent(organizationId)}/scim/connections/${encodeURIComponent(
        connectionId
      )}`,
      {
        method: "PUT",
        body: JSON.stringify(input),
      }
    );
    return "connection" in data && data.connection ? data.connection : (data as OrgScimConnection);
  }

  async deleteOrgScimConnection(
    organizationId: string,
    connectionId: string
  ): Promise<{ success: boolean }> {
    return this.request(
      `/organizations/${encodeURIComponent(organizationId)}/scim/connections/${encodeURIComponent(
        connectionId
      )}`,
      { method: "DELETE" }
    );
  }

  async getOrgScimTokens(organizationId: string, connectionId: string): Promise<OrgScimToken[]> {
    const data = await this.request<{ tokens?: OrgScimToken[] } | OrgScimToken[]>(
      `/organizations/${encodeURIComponent(organizationId)}/scim/connections/${encodeURIComponent(
        connectionId
      )}/tokens`
    );
    return Array.isArray(data) ? data : data.tokens || [];
  }

  async createOrgScimToken(organizationId: string, connectionId: string): Promise<OrgScimToken> {
    const data = await this.request<{ token: OrgScimToken } | OrgScimToken>(
      `/organizations/${encodeURIComponent(organizationId)}/scim/connections/${encodeURIComponent(
        connectionId
      )}/tokens`,
      { method: "POST" }
    );
    const wrapped = data as { token?: OrgScimToken | string };
    return wrapped.token && typeof wrapped.token === "object"
      ? wrapped.token
      : (data as OrgScimToken);
  }

  async deleteOrgScimToken(
    organizationId: string,
    connectionId: string,
    tokenId: string
  ): Promise<{ success: boolean }> {
    return this.request(
      `/organizations/${encodeURIComponent(organizationId)}/scim/connections/${encodeURIComponent(
        connectionId
      )}/tokens/${encodeURIComponent(tokenId)}`,
      { method: "DELETE" }
    );
  }

  async getUserApps(): Promise<{
    apps: Array<{
      id: string;
      name: string;
      description?: string;
      url?: string;
      logoUrl?: string;
      iconMode?: "letter" | "emoji" | "upload";
      iconEmoji?: string;
      iconLetter?: string;
      iconUrl?: string;
    }>;
  }> {
    try {
      return await this.request("/apps", {
        method: "GET",
      });
    } catch (error) {
      // Return empty array if endpoint doesn't exist yet
      logger.warn(error, "Failed to fetch user apps");
      return { apps: [] };
    }
  }
}

export const apiService = new ApiService();
export default apiService;
