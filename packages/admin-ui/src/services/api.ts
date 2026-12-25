// API Service Layer for Admin UI
import authService from "./auth";

export interface ApiError {
  error: string;
  message?: string;
  details?: unknown;
}

export type SortOrder = "asc" | "desc";

export class AdminApiRequestError extends Error {
  code?: string;
  status: number;
  details?: unknown;

  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.name = "AdminApiRequestError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface ListQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  sortBy?: string;
  sortOrder?: SortOrder;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext?: boolean;
  hasPrev?: boolean;
}

// Admin Authentication
export interface AdminOpaqueLoginStartRequest {
  email: string;
  request: string; // base64url encoded
}

export interface AdminOpaqueLoginStartResponse {
  message: string;
  sessionId: string;
  // Note: adminId removed for security - identity is bound server-side
}

export interface AdminOpaqueLoginFinishRequest {
  finish: string;
  sessionId: string;
  // Note: adminId removed for security - identity is derived from server session
}

export interface AdminOpaqueLoginFinishResponse {
  success: boolean;
  sessionKey: string;
  otpRequired?: boolean;
  otpVerified?: boolean;
  admin: {
    id: string;
    email: string;
    name: string;
    role: "read" | "write";
  };
}

export interface AdminSessionResponse {
  authenticated: boolean;
  adminId?: string;
  name?: string;
  email?: string;
  role?: "read" | "write";
  passwordResetRequired?: boolean;
  otpRequired?: boolean;
  otpVerified?: boolean;
}

// Users Management
export interface User {
  sub: string;
  email: string;
  name?: string;
  createdAt: string;
  lastActivityAt?: string | null;
  emailVerifiedAt?: string | null;
  passwordResetRequired?: boolean;
  permissions?: string[];
}

export interface UserKeyStatus {
  keyState: "none" | "locked" | "unlocked" | "setup_required" | "recovery_required";
  accountKeys: Array<{
    keyId: string;
    version: string;
    createdAt: string;
    rotatedAt?: string | null;
    revokedAt?: string | null;
  }>;
  envelopes: Array<{
    envelopeId: string;
    keyId: string;
    type: "password" | "passkey_prf" | "trusted_device" | "recovery" | string;
    version: string;
    wrappingAlg?: string | null;
    createdAt: string;
    lastUsedAt?: string | null;
    revokedAt?: string | null;
  }>;
  trustedDevices: Array<{
    deviceId: string;
    name?: string | null;
    envelopeId?: string | null;
    createdAt: string;
    lastUsedAt?: string | null;
    revokedAt?: string | null;
  }>;
}

// Admin Users Management
export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: "read" | "write";
  createdAt: string;
  passwordResetRequired?: boolean;
}

export interface AdminUsersResponse {
  adminUsers: AdminUser[];
  pagination: PaginationMeta;
}

export interface UsersResponse {
  users: User[];
  pagination: PaginationMeta;
}

export type AuthenticationPolicy = "default" | "otp" | "mfa" | "phishing_resistant";

export function resolveAuthenticationPolicy(
  policy: AuthenticationPolicy | undefined,
  legacyOtp?: boolean
): AuthenticationPolicy {
  return legacyOtp && (!policy || policy === "default") ? "otp" : (policy ?? "default");
}

export interface Organization {
  organizationId: string;
  slug: string;
  name: string;
  forceOtp: boolean;
  authenticationPolicy: AuthenticationPolicy;
  memberCount?: number;
  roleCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface OrganizationsResponse {
  organizations: Organization[];
  pagination: PaginationMeta;
}

export interface Role {
  id: string;
  key: string;
  name: string;
  description?: string | null;
  system?: boolean;
  assignable?: boolean;
  defaultMember?: boolean;
  default_member?: boolean;
  defaultCreator?: boolean;
  default_creator?: boolean;
  permissions?: Array<{ key: string; description?: string }>;
  permissionKeys?: string[];
  permissionCount?: number;
}

export interface RolesResponse {
  roles: Role[];
  pagination: PaginationMeta;
}

export interface OrganizationMember {
  membershipId: string;
  userSub: string;
  status: string;
  email?: string | null;
  name?: string | null;
  roles: Array<{ id: string; key: string; name: string }>;
}

export interface OrganizationMemberWithOrganizationId extends OrganizationMember {
  organizationId: string;
}

export interface Permission {
  key: string;
  description: string;
  roleCount?: number;
  directUserCount?: number;
}

export interface ClientScope {
  key: string;
  description?: string;
}

export interface PermissionsResponse {
  permissions: Permission[];
  pagination: PaginationMeta;
}

// OAuth Clients
export interface Client {
  clientId: string;
  name: string;
  showOnUserDashboard?: boolean;
  dashboardAutoLogin?: boolean;
  dashboardPosition?: number;
  appUrl?: string | null;
  dashboardIconMode?: "letter" | "emoji" | "upload";
  dashboardIconEmoji?: string | null;
  dashboardIconLetter?: string | null;
  type: "public" | "confidential";
  tokenEndpointAuthMethod: "none" | "client_secret_basic";
  requirePkce: boolean;
  zkDelivery: "none" | "fragment-jwe";
  zkRequired: boolean;
  keyDeliveryVersion: "v1-drk" | "v2";
  deliveredKeyKind: "root_key" | "client_app_key";
  clientKeyScope: "account" | "organization";
  requireOrganizationSelection: boolean;
  rememberConsent: boolean;
  requireTwoFactor: boolean;
  authenticationPolicy: AuthenticationPolicy;
  allowedJweAlgs: string[];
  allowedJweEncs: string[];
  redirectUris: string[];
  postLogoutRedirectUris: string[];
  grantTypes: string[];
  responseTypes: string[];
  scopes: ClientScope[];
  allowedZkOrigins: string[];
  createdAt: string;
  updatedAt: string;
  clientSecret?: string;
  idTokenLifetimeSeconds?: number;
  accessTokenLifetimeSeconds?: number;
  refreshTokenLifetimeSeconds?: number;
}

export interface ClientsResponse {
  clients: Client[];
  pagination: PaginationMeta;
}

export interface CreateClientRequest {
  clientId: string;
  name: string;
  type: "public" | "confidential";
  tokenEndpointAuthMethod: "none" | "client_secret_basic";
  showOnUserDashboard?: boolean;
  dashboardAutoLogin?: boolean;
  dashboardPosition?: number;
  appUrl?: string;
  dashboardIconMode?: "letter" | "emoji" | "upload";
  dashboardIconEmoji?: string | null;
  dashboardIconLetter?: string | null;
  dashboardIconUpload?: { data: string; mimeType: string } | null;
  requirePkce?: boolean;
  zkDelivery?: "none" | "fragment-jwe";
  zkRequired?: boolean;
  keyDeliveryVersion?: "v1-drk" | "v2";
  deliveredKeyKind?: "root_key" | "client_app_key";
  clientKeyScope?: "account" | "organization";
  requireOrganizationSelection?: boolean;
  rememberConsent?: boolean;
  requireTwoFactor?: boolean;
  authenticationPolicy?: AuthenticationPolicy;
  allowedJweAlgs?: string[];
  allowedJweEncs?: string[];
  redirectUris: string[];
  postLogoutRedirectUris?: string[];
  grantTypes?: string[];
  responseTypes?: string[];
  scopes?: Array<string | ClientScope>;
  allowedZkOrigins?: string[];
  idTokenLifetimeSeconds?: number;
  accessTokenLifetimeSeconds?: number;
  refreshTokenLifetimeSeconds?: number;
}

export interface UpdateClientRequest extends Partial<CreateClientRequest> {}

export interface ClientSecretResponse {
  clientId: string;
  clientSecret: string | null;
}

// System Settings
export interface SystemSettings {
  issuer: string;
  publicOrigin: string;
  rpId?: string;
  sessionDuration?: number;
  maxLoginAttempts?: number;
  [key: string]: unknown;
}

export interface JwksInfo {
  keys: Array<{
    kid: string;
    alg: string;
    use: string;
    kty: string;
    crv?: string;
    x?: string;
    y?: string;
    createdAt: string;
    rotatedAt?: string;
  }>;
  activeKid?: string;
  pagination?: PaginationMeta;
}

// Audit Logs
export interface AuditLog {
  id: string;
  timestamp: string;
  eventType: string;
  userId?: string;
  adminId?: string;
  resource?: string;
  resourceId?: string;
  ipAddress?: string;
  userAgent?: string;
  success: boolean;
  details?: Record<string, unknown>;
  errorMessage?: string;
  method?: string;
  path?: string;
  statusCode?: number;
  action?: string;
  responseTime?: number;
  actorType?: "Admin" | "User" | "System";
  actorId?: string;
  actorEmail?: string;
  actorName?: string;
}

export interface AuditLogsResponse {
  auditLogs: AuditLog[];
  pagination: PaginationMeta;
}

export interface AuditLogFilters extends ListQueryParams {
  eventType?: string;
  success?: boolean;
  startDate?: string;
  endDate?: string;
  organizationId?: string;
}

export interface AdminSetting {
  key: string;
  name?: string | null;
  type?: string | null;
  category?: string | null;
  description?: string | null;
  tags?: string[] | null;
  defaultValue?: unknown | null;
  value: unknown;
  secure: boolean;
  updatedAt: string;
}

export interface FederationPolicyControls {
  jitProvisioning: boolean;
  requireScimPreProvisioning: boolean;
  requirePasswordForZk: boolean;
  allowPasskeyPrf: boolean;
  allowTrustedDeviceApproval: boolean;
  allowNonZkKeySetupBypass: boolean;
}

export interface FederationConnection {
  id: string;
  type: "oidc";
  name: string;
  organizationId?: string | null;
  organizationName?: string | null;
  organizationSlug?: string | null;
  issuer: string;
  clientId: string;
  discoveryUrl: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  jwksUri: string;
  userinfoEndpoint: string | null;
  scopes: string[];
  claimMapping: Record<string, unknown>;
  accountLinkingPolicy: "disabled" | "email_verified" | "email";
  domains: string[];
  enabled: boolean;
  metadata: Record<string, unknown> & { darkauth_policy?: Partial<FederationPolicyControls> };
  createdAt: string;
  updatedAt: string;
  hasClientSecret: boolean;
}

export interface FederationConnectionsResponse {
  connections: FederationConnection[];
  pagination: PaginationMeta;
}

export interface OidcDiscoveryMetadata {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri: string;
  userinfo_endpoint?: string;
  scopes_supported?: string[];
  claims_supported?: string[];
  [key: string]: unknown;
}

export interface FederationConnectionRequest {
  name: string;
  organizationId?: string;
  issuer: string;
  clientId: string;
  clientSecret?: string | null;
  discoveryUrl?: string;
  metadata?: OidcDiscoveryMetadata & { darkauth_policy?: Partial<FederationPolicyControls> };
  authorizationEndpoint?: string;
  tokenEndpoint?: string;
  jwksUri?: string;
  userinfoEndpoint?: string | null;
  scopes?: string[];
  claimMapping?: Record<string, string>;
  accountLinkingPolicy?: "disabled" | "email_verified";
  domains?: string[];
  enabled?: boolean;
}

export type FederationDomainVerificationStatus = "pending" | "verified" | "failed" | string;

export interface FederationConnectionDomain {
  id: string;
  domain: string;
  verificationStatus: FederationDomainVerificationStatus;
  recordName?: string | null;
  recordValue?: string | null;
  verifiedAt?: string | null;
  lastCheckedAt?: string | null;
  enabled?: boolean;
}

export interface ScimBearerToken {
  id: string;
  name: string;
  organizationId?: string | null;
  organizationName?: string | null;
  organizationSlug?: string | null;
  tokenPrefix: string;
  createdByAdminId?: string | null;
  createdAt: string;
  lastUsedAt?: string | null;
  expiresAt?: string | null;
  revokedAt?: string | null;
  token?: string;
}

export type EmailTemplateKey =
  | "signup_verification"
  | "signup_existing_account_notice"
  | "verification_resend_confirmation"
  | "email_change_verification"
  | "password_recovery"
  | "admin_test_email";

export interface EmailTemplate {
  subject: string;
  text: string;
  html: string;
}

class AdminApiService {
  private baseUrl: string;
  private onSessionExpired?: () => void;
  private onServerError?: () => void;

  constructor() {
    this.baseUrl = "/api/admin";
  }

  clearLegacyTokens(): void {
    localStorage.removeItem("adminAccessToken");
    localStorage.removeItem("adminRefreshToken");
  }

  setSessionExpiredCallback(callback: () => void): void {
    this.onSessionExpired = callback;
  }

  setServerErrorCallback(callback: () => void): void {
    this.onServerError = callback;
  }

  private normalizeListParams(
    pageOrParams?: number | ListQueryParams,
    limit?: number,
    search?: string
  ): ListQueryParams {
    if (typeof pageOrParams === "object" && pageOrParams !== null) {
      return pageOrParams;
    }

    return {
      page: pageOrParams,
      limit,
      search,
    };
  }

  private createListSearchParams(params?: ListQueryParams): URLSearchParams {
    const query = new URLSearchParams();

    if (params?.page) query.append("page", params.page.toString());
    if (params?.limit) query.append("limit", params.limit.toString());
    if (params?.search) query.append("search", params.search);
    if (params?.sortBy) query.append("sortBy", params.sortBy);
    if (params?.sortOrder) query.append("sortOrder", params.sortOrder);

    return query;
  }

  private getPagedEndpoint(base: string, params?: ListQueryParams): string {
    const query = this.createListSearchParams(params).toString();
    return query ? `${base}?${query}` : base;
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
        .find((part) => part.startsWith("__Host-DarkAuth-Admin-Csrf="))
        ?.slice("__Host-DarkAuth-Admin-Csrf=".length);
      if (csrf) {
        headers.set("x-csrf-token", decodeURIComponent(csrf));
      }
    }

    const config: RequestInit = {
      headers,
      ...options,
      credentials: "include",
    };

    try {
      const response = await fetch(url, config);
      const data = await response.json();

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          this.clearLegacyTokens();
          // Clear stored session
          authService.clearSession();

          // Call the callback if set (to update UI)
          if (this.onSessionExpired) {
            this.onSessionExpired();
          }
        }

        if (response.status >= 500) {
          if (this.onServerError) {
            this.onServerError();
          }
        }

        const message =
          (typeof data?.message === "string" && data.message) ||
          (typeof data?.error === "string" && data.error) ||
          `HTTP ${response.status}: ${response.statusText}`;
        const code = typeof data?.code === "string" ? data.code : undefined;
        throw new AdminApiRequestError(message, response.status, code, data?.details);
      }

      return data;
    } catch (error) {
      if (error instanceof Error) {
        throw error;
      }
      throw new Error("Network error occurred");
    }
  }

  // Admin Authentication
  async adminOpaqueLoginStart(
    request: AdminOpaqueLoginStartRequest
  ): Promise<AdminOpaqueLoginStartResponse> {
    return this.request("/opaque/login/start", {
      method: "POST",
      body: JSON.stringify(request),
    });
  }

  async adminOpaqueLoginFinish(
    request: AdminOpaqueLoginFinishRequest
  ): Promise<AdminOpaqueLoginFinishResponse> {
    return this.request<AdminOpaqueLoginFinishResponse>("/opaque/login/finish", {
      method: "POST",
      body: JSON.stringify(request),
    });
  }

  // Session Management
  async getAdminSession(): Promise<AdminSessionResponse> {
    return this.request("/session");
  }

  async getOwnOtpStatus(): Promise<{
    enabled: boolean;
    pending: boolean;
    verified: boolean;
    created_at?: string | null;
    last_used_at?: string | null;
  }> {
    return this.request("/otp/status");
  }
  async ownOtpSetupInit(): Promise<{ secret: string; provisioning_uri: string }> {
    return this.request("/otp/setup/init", { method: "POST" });
  }
  async ownOtpSetupVerify(code: string): Promise<{ success: boolean; backup_codes: string[] }> {
    return this.request("/otp/setup/verify", { method: "POST", body: JSON.stringify({ code }) });
  }
  async ownOtpVerify(code: string): Promise<{ success: boolean }> {
    return this.request("/otp/verify", { method: "POST", body: JSON.stringify({ code }) });
  }
  async ownOtpDisable(code: string): Promise<{ success: boolean }> {
    return this.request("/otp/disable", { method: "POST", body: JSON.stringify({ code }) });
  }
  async ownOtpReset(code: string): Promise<{ secret: string; provisioning_uri: string }> {
    return this.request("/otp/reset", { method: "POST", body: JSON.stringify({ code }) });
  }

  async logout(): Promise<void> {
    await this.request("/logout", {
      method: "POST",
    });
    this.clearLegacyTokens();
  }

  // Password change (self)
  async adminPasswordChangeStart(
    requestB64Url: string
  ): Promise<{ message: string; serverPublicKey: string; identityU: string }> {
    return this.request("/password/change/start", {
      method: "POST",
      body: JSON.stringify({ request: requestB64Url }),
    });
  }

  async adminPasswordChangeFinish(
    recordB64Url: string,
    exportKeyHashB64Url: string
  ): Promise<{ success: boolean }> {
    return this.request("/password/change/finish", {
      method: "POST",
      body: JSON.stringify({ record: recordB64Url, export_key_hash: exportKeyHashB64Url }),
    });
  }

  // Force reset flags
  async requireUserPasswordReset(userSub: string): Promise<{ success: boolean }> {
    return this.request(`/users/${userSub}/password/reset`, { method: "POST" });
  }

  async sendUserPasswordResetEmail(userSub: string): Promise<{ success: boolean }> {
    return this.request(`/users/${userSub}/password/reset-email`, { method: "POST" });
  }

  async requireAdminPasswordReset(adminId: string): Promise<{ success: boolean }> {
    return this.request(`/admin-users/${adminId}/password/reset`, { method: "POST" });
  }

  // Set user/admin passwords (admin action)
  async userPasswordSetStart(
    userSub: string,
    requestB64Url: string
  ): Promise<{ message: string; serverPublicKey: string; identityU: string }> {
    return this.request(`/users/${userSub}/password/set/start`, {
      method: "POST",
      body: JSON.stringify({ request: requestB64Url }),
    });
  }

  async userPasswordSetFinish(
    userSub: string,
    recordB64Url: string,
    exportKeyHashB64Url: string
  ): Promise<{ success: boolean }> {
    return this.request(`/users/${userSub}/password/set/finish`, {
      method: "POST",
      body: JSON.stringify({ record: recordB64Url, export_key_hash: exportKeyHashB64Url }),
    });
  }

  async adminUserPasswordSetStart(
    adminId: string,
    requestB64Url: string
  ): Promise<{ message: string; serverPublicKey: string }> {
    return this.request(`/admin-users/${adminId}/password/set/start`, {
      method: "POST",
      body: JSON.stringify({ request: requestB64Url }),
    });
  }

  async adminUserPasswordSetFinish(
    adminId: string,
    recordB64Url: string,
    exportKeyHashB64Url: string
  ): Promise<{ success: boolean }> {
    return this.request(`/admin-users/${adminId}/password/set/finish`, {
      method: "POST",
      body: JSON.stringify({ record: recordB64Url, export_key_hash: exportKeyHashB64Url }),
    });
  }

  // Users Management
  private async loadAll<Page extends { pagination: { totalPages: number } }, Row>(
    loadPage: (params: ListQueryParams) => Promise<Page>,
    rows: (page: Page) => Row[]
  ): Promise<Row[]> {
    const first = await loadPage({ page: 1, limit: 100 });
    const rest = await Promise.all(
      Array.from({ length: Math.max(0, first.pagination.totalPages - 1) }, (_, index) =>
        loadPage({ page: index + 2, limit: 100 })
      )
    );
    return [first, ...rest].flatMap(rows);
  }

  async getUser(userSub: string): Promise<User> {
    return this.request(`/users/${encodeURIComponent(userSub)}`);
  }

  async getUsersPaged(
    pageOrParams?: number | ListQueryParams,
    limit?: number,
    search?: string
  ): Promise<UsersResponse> {
    const params = this.normalizeListParams(pageOrParams, limit, search);
    return this.request(this.getPagedEndpoint("/users", params));
  }

  async createUser(user: {
    email: string;
    name?: string;
    sub?: string;
    organizationIds?: string[];
    createPersonalOrganization?: boolean;
  }): Promise<User> {
    return this.request("/users", {
      method: "POST",
      body: JSON.stringify(user),
    });
  }

  async updateUser(
    userSub: string,
    updates: { email?: string | null; name?: string | null; emailVerified?: boolean }
  ): Promise<User> {
    return this.request(`/users/${userSub}`, {
      method: "PUT",
      body: JSON.stringify(updates),
    });
  }

  async deleteUser(userSub: string): Promise<void> {
    await this.request(`/users/${userSub}`, {
      method: "DELETE",
    });
  }

  async getUserKeyStatus(userSub: string): Promise<UserKeyStatus> {
    return this.request(`/users/${encodeURIComponent(userSub)}/key-status`);
  }

  async revokeUserKeyEnvelope(userSub: string, envelopeId: string): Promise<{ success: boolean }> {
    return this.request(
      `/users/${encodeURIComponent(userSub)}/key-envelopes/${encodeURIComponent(envelopeId)}`,
      { method: "DELETE" }
    );
  }

  async revokeUserTrustedDevice(userSub: string, deviceId: string): Promise<{ success: boolean }> {
    return this.request(
      `/users/${encodeURIComponent(userSub)}/trusted-devices/${encodeURIComponent(deviceId)}`,
      { method: "DELETE" }
    );
  }

  async getUserPermissions(userSub: string): Promise<string[]> {
    const data = await this.request<{
      user: { sub: string; email: string; name?: string };
      directPermissions: Array<{ key: string; description: string }>;
      inheritedPermissions: Array<{
        key: string;
        description: string;
        roles: Array<{ roleId: string; roleKey: string; roleName: string }>;
      }>;
      availablePermissions: Array<{ key: string; description: string }>;
    }>(`/users/${userSub}/permissions`);
    return data.directPermissions.map((p) => p.key);
  }

  async updateUserPermissions(userSub: string, permissions: string[]): Promise<void> {
    await this.request(`/users/${userSub}/permissions`, {
      method: "PUT",
      body: JSON.stringify({ permissions }),
    });
  }

  private normalizeOrganization(organization: unknown): Organization {
    const raw =
      organization && typeof organization === "object"
        ? (organization as Organization & { id?: string })
        : ({} as Organization & { id?: string });
    return {
      ...raw,
      organizationId: raw.organizationId || raw.id || "",
      forceOtp: raw.forceOtp === true,
      authenticationPolicy: resolveAuthenticationPolicy(raw.authenticationPolicy, raw.forceOtp),
    };
  }

  // Organizations Management
  async getOrganizationsPaged(
    pageOrParams?: number | ListQueryParams,
    limit?: number,
    search?: string
  ): Promise<OrganizationsResponse> {
    const params = this.normalizeListParams(pageOrParams, limit, search);
    const endpoint = this.getPagedEndpoint("/organizations", params);
    const data = await this.request<OrganizationsResponse | { organizations: Organization[] }>(
      endpoint
    );
    const organizations = data.organizations.map((organization) =>
      this.normalizeOrganization(organization)
    );

    if ("pagination" in data) {
      return {
        ...data,
        organizations,
      };
    }

    return {
      organizations,
      pagination: {
        page: params.page || 1,
        limit: params.limit || organizations.length || 20,
        total: organizations.length,
        totalPages: 1,
      },
    };
  }

  async getOrganization(organizationId: string): Promise<Organization> {
    const data = await this.request<Organization | { organization: Organization }>(
      `/organizations/${organizationId}`
    );
    return this.normalizeOrganization("organization" in data ? data.organization : data);
  }

  async createOrganization(organization: {
    name: string;
    slug?: string;
    forceOtp?: boolean;
    authenticationPolicy?: AuthenticationPolicy;
  }): Promise<Organization> {
    const data = await this.request<Organization | { organization: Organization }>(
      "/organizations",
      {
        method: "POST",
        body: JSON.stringify(organization),
      }
    );
    return this.normalizeOrganization("organization" in data ? data.organization : data);
  }

  async updateOrganization(
    organizationId: string,
    updates: {
      name?: string;
      slug?: string;
      forceOtp?: boolean;
      authenticationPolicy?: AuthenticationPolicy;
    }
  ): Promise<Organization> {
    const data = await this.request<Organization | { organization: Organization }>(
      `/organizations/${organizationId}`,
      {
        method: "PUT",
        body: JSON.stringify(updates),
      }
    );
    return this.normalizeOrganization("organization" in data ? data.organization : data);
  }

  async deleteOrganization(organizationId: string): Promise<void> {
    await this.request(`/organizations/${organizationId}`, {
      method: "DELETE",
    });
  }

  async getOrganizationMembers(organizationId: string): Promise<{ members: OrganizationMember[] }> {
    return this.request(`/organizations/${organizationId}/members`);
  }

  async addOrganizationMember(
    organizationId: string,
    userSub: string
  ): Promise<OrganizationMemberWithOrganizationId> {
    const data = await this.request<
      OrganizationMemberWithOrganizationId | { member: OrganizationMemberWithOrganizationId }
    >(`/organizations/${organizationId}/members`, {
      method: "POST",
      body: JSON.stringify({ userSub }),
    });
    return "member" in data ? data.member : data;
  }

  async assignOrganizationMemberRoles(
    organizationId: string,
    memberId: string,
    roleIds: string[]
  ): Promise<{ assigned: Array<{ id: string; key: string; name: string }> }> {
    return this.request(`/organizations/${organizationId}/members/${memberId}/roles`, {
      method: "POST",
      body: JSON.stringify({ roleIds }),
    });
  }

  async updateOrganizationMemberRoles(
    organizationId: string,
    memberId: string,
    roleIds: string[]
  ): Promise<{ memberId: string; organizationId: string; roleIds: string[] }> {
    return this.request(`/organizations/${organizationId}/members/${memberId}/roles`, {
      method: "PUT",
      body: JSON.stringify({ roleIds }),
    });
  }

  async removeOrganizationMemberRole(
    organizationId: string,
    memberId: string,
    roleId: string
  ): Promise<{ success: boolean }> {
    return this.request(`/organizations/${organizationId}/members/${memberId}/roles/${roleId}`, {
      method: "DELETE",
    });
  }

  async removeOrganizationMember(organizationId: string, memberId: string): Promise<void> {
    await this.request(`/organizations/${organizationId}/members/${memberId}`, {
      method: "DELETE",
    });
  }

  // Roles Management
  async getRoles(): Promise<Role[]> {
    return this.loadAll(
      (params) => this.getRolesPaged(params),
      (page) => page.roles
    );
  }

  async getRolesPaged(
    pageOrParams?: number | ListQueryParams,
    limit?: number,
    search?: string
  ): Promise<RolesResponse> {
    const params = this.normalizeListParams(pageOrParams, limit, search);
    const endpoint = this.getPagedEndpoint("/roles", params);
    const data = await this.request<RolesResponse | { roles: Role[] } | Role[]>(endpoint);

    if (Array.isArray(data)) {
      return {
        roles: data,
        pagination: {
          page: params.page || 1,
          limit: params.limit || data.length || 20,
          total: data.length,
          totalPages: 1,
        },
      };
    }

    if ("pagination" in data) {
      return data;
    }

    return {
      roles: data.roles,
      pagination: {
        page: params.page || 1,
        limit: params.limit || data.roles.length || 20,
        total: data.roles.length,
        totalPages: 1,
      },
    };
  }

  async getRole(roleId: string): Promise<Role> {
    const data = await this.request<Role | { role: Role }>(`/roles/${roleId}`);
    return "role" in data ? data.role : data;
  }

  async createRole(data: {
    key: string;
    name: string;
    description?: string;
    permissionKeys?: string[];
    assignable?: boolean;
    defaultMember?: boolean;
    defaultCreator?: boolean;
  }): Promise<Role> {
    const response = await this.request<Role | { role: Role }>("/roles", {
      method: "POST",
      body: JSON.stringify(data),
    });
    return "role" in response ? response.role : response;
  }

  async updateRole(
    roleId: string,
    updates: {
      name?: string;
      description?: string;
      assignable?: boolean;
      defaultMember?: boolean;
      defaultCreator?: boolean;
    }
  ): Promise<Role> {
    const response = await this.request<Role | { role: Role }>(`/roles/${roleId}`, {
      method: "PUT",
      body: JSON.stringify(updates),
    });
    return "role" in response ? response.role : response;
  }

  async updateRolePermissions(
    roleId: string,
    permissionKeys: string[]
  ): Promise<{ roleId: string; permissionKeys: string[] }> {
    return this.request(`/roles/${roleId}/permissions`, {
      method: "PUT",
      body: JSON.stringify({ permissionKeys }),
    });
  }

  async deleteRole(roleId: string): Promise<void> {
    await this.request(`/roles/${roleId}`, { method: "DELETE" });
  }

  async getUserOtpStatus(userSub: string): Promise<{
    enabled: boolean;
    pending: boolean;
    verified: boolean;
    created_at?: string | null;
    last_used_at?: string | null;
    failure_count?: number;
    locked_until?: string | null;
  }> {
    return this.request(`/users/${userSub}/otp`);
  }
  async deleteUserOtp(userSub: string): Promise<void> {
    await this.request(`/users/${userSub}/otp`, { method: "DELETE" });
  }
  async unlockUserOtp(userSub: string): Promise<void> {
    await this.request(`/users/${userSub}/otp/unlock`, { method: "POST" });
  }

  // Permissions Management
  async getPermissions(): Promise<Permission[]> {
    return this.loadAll(
      (params) => this.getPermissionsPaged(params),
      (page) => page.permissions
    );
  }

  async getPermissionsPaged(
    pageOrParams?: number | ListQueryParams,
    limit?: number,
    search?: string
  ): Promise<PermissionsResponse> {
    const params = this.normalizeListParams(pageOrParams, limit, search);
    const endpoint = this.getPagedEndpoint("/permissions", params);
    const data = await this.request<PermissionsResponse | { permissions: Permission[] }>(endpoint);

    if ("pagination" in data) {
      return data;
    }

    return {
      permissions: data.permissions,
      pagination: {
        page: params.page || 1,
        limit: params.limit || data.permissions.length || 20,
        total: data.permissions.length,
        totalPages: 1,
      },
    };
  }

  async createPermission(permission: { key: string; description: string }): Promise<Permission> {
    return this.request<Permission>("/permissions", {
      method: "POST",
      body: JSON.stringify(permission),
    });
  }

  async deletePermission(permissionKey: string): Promise<void> {
    await this.request(`/permissions/${permissionKey}`, {
      method: "DELETE",
    });
  }

  // OAuth Clients Management
  async getClients(): Promise<Client[]> {
    return this.loadAll(
      (params) => this.getClientsPaged(params),
      (page) => page.clients
    );
  }

  async getClientsPaged(
    pageOrParams?: number | ListQueryParams,
    limit?: number,
    search?: string
  ): Promise<ClientsResponse> {
    const params = this.normalizeListParams(pageOrParams, limit, search);
    const endpoint = this.getPagedEndpoint("/clients", params);
    const data = await this.request<ClientsResponse | Client[] | { clients: Client[] }>(endpoint);

    if (Array.isArray(data)) {
      return {
        clients: data,
        pagination: {
          page: params.page || 1,
          limit: params.limit || data.length || 20,
          total: data.length,
          totalPages: 1,
        },
      };
    }

    if ("pagination" in data) {
      return data;
    }

    const clients = data.clients || [];
    return {
      clients,
      pagination: {
        page: params.page || 1,
        limit: params.limit || clients.length || 20,
        total: clients.length,
        totalPages: 1,
      },
    };
  }

  async createClient(client: CreateClientRequest): Promise<Client> {
    return this.request("/clients", {
      method: "POST",
      body: JSON.stringify(client),
    });
  }

  async updateClient(clientId: string, updates: UpdateClientRequest): Promise<Client> {
    return this.request(`/clients/${clientId}`, {
      method: "PUT",
      body: JSON.stringify(updates),
    });
  }

  async deleteClient(clientId: string): Promise<void> {
    await this.request(`/clients/${clientId}`, {
      method: "DELETE",
    });
  }

  async getClientSecret(clientId: string): Promise<ClientSecretResponse> {
    return this.request(`/clients/${clientId}/secret`);
  }

  async rotateClientSecret(clientId: string): Promise<ClientSecretResponse> {
    return this.request(`/clients/${clientId}/secret/rotate`, {
      method: "POST",
    });
  }

  async getFederationConnections(
    params?: ListQueryParams & { enabled?: boolean; organizationId?: string }
  ): Promise<FederationConnectionsResponse> {
    const query = this.createListSearchParams(params);
    if (typeof params?.enabled === "boolean") query.append("enabled", String(params.enabled));
    if (params?.organizationId) query.append("organizationId", params.organizationId);
    const endpoint = query.toString()
      ? `/federation/connections?${query.toString()}`
      : "/federation/connections";
    return this.request(endpoint);
  }

  async getFederationConnection(id: string): Promise<FederationConnection> {
    return this.request(`/federation/connections/${encodeURIComponent(id)}`);
  }

  async createFederationConnection(
    data: FederationConnectionRequest
  ): Promise<FederationConnection> {
    return this.request("/federation/connections", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async updateFederationConnection(
    id: string,
    data: Partial<FederationConnectionRequest>
  ): Promise<FederationConnection> {
    return this.request(`/federation/connections/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  }

  async deleteFederationConnection(id: string): Promise<void> {
    await this.request(`/federation/connections/${encodeURIComponent(id)}`, { method: "DELETE" });
  }

  async getFederationConnectionDomains(
    connectionId: string
  ): Promise<{ domains: FederationConnectionDomain[] }> {
    const data = await this.request<
      { domains: FederationConnectionDomain[] } | FederationConnectionDomain[]
    >(`/federation/connections/${encodeURIComponent(connectionId)}/domains`);
    return Array.isArray(data) ? { domains: data } : data;
  }

  async addFederationConnectionDomain(
    connectionId: string,
    domain: string
  ): Promise<FederationConnectionDomain> {
    return this.request(`/federation/connections/${encodeURIComponent(connectionId)}/domains`, {
      method: "POST",
      body: JSON.stringify({ domain }),
    });
  }

  async deleteFederationConnectionDomain(connectionId: string, domainId: string): Promise<void> {
    await this.request(
      `/federation/connections/${encodeURIComponent(connectionId)}/domains/${encodeURIComponent(
        domainId
      )}`,
      { method: "DELETE" }
    );
  }

  async verifyFederationConnectionDomain(
    connectionId: string,
    domainId: string
  ): Promise<FederationConnectionDomain> {
    return this.request(
      `/federation/connections/${encodeURIComponent(connectionId)}/domains/${encodeURIComponent(
        domainId
      )}/verify`,
      { method: "POST" }
    );
  }

  async discoverFederationOidc(issuer: string): Promise<OidcDiscoveryMetadata> {
    return this.request(`/federation/oidc/discovery?issuer=${encodeURIComponent(issuer)}`);
  }

  async previewFederationDomainRoute(email: string): Promise<{
    connection: FederationConnection | null;
  }> {
    return this.request(`/federation/domain-route?email=${encodeURIComponent(email)}`);
  }

  async getScimTokens(): Promise<{ tokens: ScimBearerToken[] }> {
    return this.request("/scim/tokens");
  }

  async createScimToken(data: {
    name: string;
    organizationId?: string;
    expiresAt?: string | null;
  }): Promise<ScimBearerToken> {
    return this.request("/scim/tokens", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async revokeScimToken(id: string): Promise<{ success: boolean }> {
    return this.request(`/scim/tokens/${encodeURIComponent(id)}`, { method: "DELETE" });
  }

  // System Settings
  async getSettings(): Promise<{ settings: AdminSetting[] }> {
    return this.request("/settings");
  }

  async getSystemSettings(): Promise<SystemSettings> {
    const response = await this.request<{ settings: AdminSetting[] }>("/settings");
    // Extract specific settings from the raw response
    const settings = response.settings || [];
    const result: SystemSettings = {
      issuer: "",
      publicOrigin: "",
    };

    settings.forEach((setting: AdminSetting) => {
      result[setting.key] = setting.value;
    });

    return result;
  }

  async updateSetting(key: string, value: unknown): Promise<void> {
    await this.request("/settings", {
      method: "PUT",
      body: JSON.stringify({ key, value }),
    });
  }

  async sendSettingsTestEmail(): Promise<void> {
    await this.request("/settings/email/test", { method: "POST" });
  }

  async getEmailTemplates(): Promise<{ templates: Record<EmailTemplateKey, EmailTemplate> }> {
    return this.request("/email-templates");
  }

  async updateEmailTemplate(key: EmailTemplateKey, template: EmailTemplate): Promise<void> {
    await this.request("/email-templates", {
      method: "PUT",
      body: JSON.stringify({ key, template }),
    });
  }

  // JWKS Management
  async getJwks(params?: ListQueryParams): Promise<JwksInfo> {
    const endpoint = params ? this.getPagedEndpoint("/jwks", params) : "/jwks";
    const data = await this.request<{
      keys: Array<{
        kid: string;
        alg?: string;
        publicJwk?: {
          alg?: string;
          use?: string;
          kty?: string;
          crv?: string;
          x?: string;
          y?: string;
        };
        createdAt: string;
        rotatedAt?: string | null;
      }>;
      pagination?: PaginationMeta;
    }>(endpoint);

    const keys = (data.keys || []).map((key) => ({
      kid: key.kid,
      alg: key.alg || key.publicJwk?.alg || "EdDSA",
      use: key.publicJwk?.use || "sig",
      kty: key.publicJwk?.kty || "OKP",
      crv: key.publicJwk?.crv,
      x: key.publicJwk?.x,
      y: key.publicJwk?.y,
      createdAt: key.createdAt,
      rotatedAt: key.rotatedAt || undefined,
    }));

    const sortedByCreatedDesc = [...keys].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    const active = sortedByCreatedDesc.find((key) => !key.rotatedAt) || sortedByCreatedDesc[0];

    return {
      keys,
      activeKid: active?.kid,
      pagination: data.pagination,
    };
  }

  async rotateJwks(): Promise<{ kid: string; message: string }> {
    return this.request("/jwks", {
      method: "POST",
    });
  }

  // Audit Logs Management
  async getAuditLogs(filters?: AuditLogFilters): Promise<AuditLogsResponse> {
    const params = new URLSearchParams();
    if (filters?.eventType) params.append("eventType", filters.eventType);
    if (filters?.success !== undefined) params.append("success", filters.success.toString());
    if (filters?.startDate) params.append("startDate", filters.startDate);
    if (filters?.endDate) params.append("endDate", filters.endDate);
    if (filters?.organizationId) params.append("organizationId", filters.organizationId);
    if (filters?.search) params.append("search", filters.search);
    if (filters?.page) params.append("page", filters.page.toString());
    if (filters?.limit) params.append("limit", filters.limit.toString());
    if (filters?.sortBy) params.append("sortBy", filters.sortBy);
    if (filters?.sortOrder) params.append("sortOrder", filters.sortOrder);

    const queryString = params.toString();
    const endpoint = queryString ? `/audit-logs?${queryString}` : "/audit-logs";

    return this.request(endpoint);
  }

  async getAuditLog(id: string): Promise<AuditLog> {
    const data = await this.request<{ auditLog: AuditLog }>(`/audit-logs/${id}`);
    return data.auditLog;
  }

  async exportAuditLogs(filters?: AuditLogFilters): Promise<Blob> {
    const params = this.createListSearchParams(filters);
    if (filters?.eventType) params.append("eventType", filters.eventType);
    if (filters?.success !== undefined) params.append("success", filters.success.toString());
    if (filters?.startDate) params.append("startDate", filters.startDate);
    if (filters?.endDate) params.append("endDate", filters.endDate);
    if (filters?.organizationId) params.append("organizationId", filters.organizationId);

    const queryString = params.toString();
    const endpoint = queryString ? `/audit-logs/export?${queryString}` : "/audit-logs/export";

    const url = `${this.baseUrl}${endpoint}`;
    const headers: Record<string, string> = { Accept: "text/csv" };
    const csrf = document.cookie
      .split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith("__Host-DarkAuth-Admin-Csrf="))
      ?.slice("__Host-DarkAuth-Admin-Csrf=".length);
    if (csrf) {
      headers["x-csrf-token"] = decodeURIComponent(csrf);
    }
    const response = await fetch(url, { headers, credentials: "include" });

    if (!response.ok) {
      if (response.status >= 500) {
        if (this.onServerError) {
          this.onServerError();
        }
      }
      throw new Error(`Failed to export audit logs: ${response.statusText}`);
    }

    return response.blob();
  }

  // Admin Users Management
  async getAdminUsers(
    pageOrParams?: number | ListQueryParams,
    limit?: number,
    search?: string
  ): Promise<AdminUsersResponse> {
    const params = this.normalizeListParams(pageOrParams, limit, search);
    return this.request(this.getPagedEndpoint("/admin-users", params));
  }

  async getAdminUser(adminId: string): Promise<AdminUser> {
    return this.request(`/admin-users/${encodeURIComponent(adminId)}`);
  }

  async createAdminUser(data: {
    email: string;
    name: string;
    role: "read" | "write";
  }): Promise<AdminUser> {
    return this.request("/admin-users", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async updateAdminUser(
    adminId: string,
    updates: { email?: string; name?: string; role?: "read" | "write" }
  ): Promise<AdminUser> {
    return this.request(`/admin-users/${adminId}`, {
      method: "PUT",
      body: JSON.stringify(updates),
    });
  }

  async deleteAdminUser(adminId: string): Promise<void> {
    await this.request(`/admin-users/${adminId}`, {
      method: "DELETE",
    });
  }
}

export const adminApiService = new AdminApiService();
export default adminApiService;
