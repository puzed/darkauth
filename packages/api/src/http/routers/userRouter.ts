import {
  brandingCssVariables,
  defaultBrandingFont,
  normalizeBrandingColors,
} from "@DarkAuth/branding";
import type { IncomingMessage, ServerResponse } from "node:http";
import { isSafeDashboardIcon } from "../../controllers/admin/clientCreate.ts";
import { handleScimRateLimited } from "../../controllers/scim.ts";
import { getAuthorize } from "../../controllers/user/authorize.ts";
import { postAuthorizeFinalize } from "../../controllers/user/authorizeFinalize.ts";
import { postAuthorizeRestart } from "../../controllers/user/authorizeRestart.ts";
import { deleteUserConsent, getUserConsents } from "../../controllers/user/consents.ts";
import { postEmailVerificationResend } from "../../controllers/user/emailVerificationResend.ts";
import { postEmailVerificationVerify } from "../../controllers/user/emailVerificationVerify.ts";
import { getEncPublicJwk } from "../../controllers/user/encPublicGet.ts";
import { putEncPublicJwk } from "../../controllers/user/encPublicPut.ts";
import {
  deleteOrganizationFederationConnection,
  deleteOrganizationFederationDomain,
  deleteOrganizationScimConnection,
  deleteOrganizationScimToken,
  getOrganizationFederationConnection,
  getOrganizationFederationConnections,
  getOrganizationFederationDomains,
  getOrganizationScimConnection,
  getOrganizationScimConnections,
  getOrganizationScimTokens,
  postOrganizationFederationConnection,
  postOrganizationFederationDomain,
  postOrganizationFederationDomainVerify,
  postOrganizationScimConnection,
  postOrganizationScimToken,
  putOrganizationFederationConnection,
  putOrganizationScimConnection,
} from "../../controllers/user/enterpriseConnections.ts";
import { getFederationIdentities } from "../../controllers/user/federationIdentities.ts";
import {
  getFederationCallback,
  getFederationStart,
} from "../../controllers/user/federationOidc.ts";
import { getFederationRoute } from "../../controllers/user/federationRoute.ts";
import { getUserApps } from "../../controllers/user/getUserApps.ts";
import { postIntrospect } from "../../controllers/user/introspect.ts";
import {
  deleteKeyEnvelope,
  getKeybag,
  getKeyEnvelopes,
  postAccountKey,
  postKeyEnvelope,
  postPasswordKeySetup,
  postRotateAccountKey,
} from "../../controllers/user/keybag.ts";
import { getLogout, postLogout } from "../../controllers/user/logout.ts";
import { postOpaqueLoginFinish } from "../../controllers/user/opaqueLoginFinish.ts";
import { postOpaqueLoginStart } from "../../controllers/user/opaqueLoginStart.ts";
import { postOpaqueRegisterFinish } from "../../controllers/user/opaqueRegisterFinish.ts";
import { postOpaqueRegisterStart } from "../../controllers/user/opaqueRegisterStart.ts";
import {
  deleteOrganizationController,
  deleteOrganizationMember,
  deleteOrganizationMemberRole,
  getOrganization,
  getOrganizationAssignableRoles,
  getOrganizationMembers,
  getOrganizations,
  postOrganizationInvites,
  postOrganizationLeave,
  postOrganizationMemberRoles,
  postOrganizations,
} from "../../controllers/user/organizations.ts";
import { postOtpReauth } from "../../controllers/user/otpReauth.ts";
import { postOtpSetupInit } from "../../controllers/user/otpSetupInit.ts";
import { postOtpSetupVerify } from "../../controllers/user/otpSetupVerify.ts";
import { getOtpStatus } from "../../controllers/user/otpStatus.ts";
import { postOtpVerify } from "../../controllers/user/otpVerify.ts";
import { postUserPasswordChangeFinish } from "../../controllers/user/passwordChangeFinish.ts";
import { postUserPasswordChangeStart } from "../../controllers/user/passwordChangeStart.ts";
import { postUserPasswordVerifyFinish } from "../../controllers/user/passwordChangeVerifyFinish.ts";
import { postUserPasswordVerifyStart } from "../../controllers/user/passwordChangeVerifyStart.ts";
import { postUserPasswordRecoveryVerifyFinish } from "../../controllers/user/passwordRecoveryVerifyFinish.ts";
import { postUserPasswordRecoveryVerifyStart } from "../../controllers/user/passwordRecoveryVerifyStart.ts";
import { postPasswordResetFinish } from "../../controllers/user/passwordResetFinish.ts";
import { postPasswordResetRequest } from "../../controllers/user/passwordResetRequest.ts";
import { postPasswordResetStart } from "../../controllers/user/passwordResetStart.ts";
import { getPasswordResetToken } from "../../controllers/user/passwordResetToken.ts";
import {
  deleteUserProfilePendingEmail,
  getUserProfileController,
  postUserProfileEmailResend,
  putUserProfile,
} from "../../controllers/user/profile.ts";
import { putUserProfileEmail } from "../../controllers/user/profileEmailUpdate.ts";
import {
  getRecoveryKeys,
  postRecoveryKey,
  postRecoveryKeyRevoke,
  postRecoveryKeyUse,
} from "../../controllers/user/recoveryKeys.ts";
import { postRevoke } from "../../controllers/user/revoke.ts";
import { getScopeDescriptions } from "../../controllers/user/scopeDescriptions.ts";
import { getSession, postSessionOrganization } from "../../controllers/user/session.ts";
import {
  deleteSessionUnlockKeyController,
  postSessionUnlockKey,
} from "../../controllers/user/sessionUnlockKey.ts";
import { postToken, postTokenOrganization } from "../../controllers/user/token.ts";
import {
  getDeviceApprovalRequests,
  getTrustedDevices,
  postDeviceApprovalApprove,
  postDeviceApprovalConsume,
  postDeviceApprovalDeny,
  postDeviceApprovalRequest,
  postTrustedDevice,
  postTrustedDeviceRevoke,
} from "../../controllers/user/trustedDevices.ts";
import { getUnlockPolicy } from "../../controllers/user/unlockPolicy.ts";
import { handleUserinfo } from "../../controllers/user/userinfo.ts";
import {
  getUserSessions,
  postUserSessionRevoke,
  postUserSessionsRevokeOthers,
} from "../../controllers/user/userSessions.ts";
import {
  getUserDirectoryEntry,
  searchUserDirectory,
} from "../../controllers/user/usersDirectory.ts";
import {
  getWebAuthnCredentials,
  postPasskeyPrfEnvelope,
  postWebAuthnCredentialRevoke,
  postWebAuthnLoginFinish,
  postWebAuthnLoginStart,
  postWebAuthnPrfFinish,
  postWebAuthnPrfStart,
  postWebAuthnRegisterFinish,
  postWebAuthnRegisterStart,
} from "../../controllers/user/webauthn.ts";
import { patchWebAuthnCredential } from "../../controllers/user/webauthnRename.ts";
import { getWellKnownJwks } from "../../controllers/user/wellKnownJwks.ts";
import { getWellKnownOpenidConfiguration } from "../../controllers/user/wellKnownOpenid.ts";
import { getWrappedDrk } from "../../controllers/user/wrappedDrk.ts";
import { putWrappedDrk } from "../../controllers/user/wrappedDrkPut.ts";
import { getWrappedEncPrivateJwk } from "../../controllers/user/wrappedEncPrivGet.ts";
import { putWrappedEncPrivateJwk } from "../../controllers/user/wrappedEncPrivPut.ts";
import { NotFoundError } from "../../errors.ts";
import { getClientDashboardIcon } from "../../models/clients.ts";
import { sanitizeAuditPath, sanitizeLoggedError } from "../../services/audit.ts";
import { sanitizeCSS } from "../../services/branding.ts";
import { getSetting } from "../../services/settings.ts";
import type { Context } from "../../types.ts";
import { assertCsrf, assertSameOrigin } from "../../utils/csrf.ts";
import { sendError } from "../../utils/http.ts";

export function createUserRouter(context: Context) {
  return async function router(request: IncomingMessage, response: ServerResponse) {
    const method = request.method || "GET";
    const url = new URL(request.url || "", `http://${request.headers.host}`);
    const pathname = url.pathname;

    try {
      const isPublicAuthPost =
        method === "POST" &&
        [
          "/opaque/login/start",
          "/opaque/login/finish",
          "/password/reset/request",
          "/password/reset/start",
          "/password/reset/finish",
          "/webauthn/login/start",
          "/webauthn/login/finish",
        ].includes(pathname);
      const isOAuthPost =
        method === "POST" &&
        ["/token", "/token/organization", "/userinfo", "/introspect", "/revoke"].includes(pathname);
      const isScimRequest = pathname.startsWith("/scim/v2/");
      const needsCsrf =
        !["GET", "HEAD", "OPTIONS"].includes(method) &&
        !isOAuthPost &&
        !isPublicAuthPost &&
        !isScimRequest;
      if (isPublicAuthPost) assertSameOrigin(request);
      if (needsCsrf) assertCsrf(request, false);
      if (isScimRequest) {
        await handleScimRateLimited(context, request, response);
        return;
      }
      if (method === "GET" && pathname === "/branding/logo") {
        const url = new URL(request.url || "", `http://${request.headers.host}`);
        const useDark = url.searchParams.get("dark") === "1";
        const key = useDark ? "branding.logo_dark" : "branding.logo";
        const logo = (await getSetting(context, key)) as
          | { data?: string | null; mimeType?: string | null }
          | undefined;
        if (!logo?.data || !logo.mimeType) {
          const [colors, colorsDark] = await Promise.all([
            getSetting(context, "branding.colors"),
            getSetting(context, "branding.colors_dark"),
          ]);
          const color = useDark
            ? normalizeBrandingColors(colorsDark as Record<string, string>, "dark").brandColor
            : normalizeBrandingColors(colors as Record<string, string>, "light").brandColor;
          const svg = getDefaultLogoSvg(color);
          response.statusCode = 200;
          response.setHeader("Content-Type", "image/svg+xml");
          response.setHeader("Cache-Control", "public, max-age=86400");
          response.end(svg);
          return;
        }
        const buf = Buffer.from(logo.data, "base64");
        response.statusCode = 200;
        response.setHeader("Content-Type", logo.mimeType);
        response.setHeader("Cache-Control", "public, max-age=86400");
        response.end(buf);
        return;
      }

      if (method === "GET" && pathname === "/branding/favicon") {
        const url = new URL(request.url || "", `http://${request.headers.host}`);
        const useDark = url.searchParams.get("dark") === "1";
        const key = useDark ? "branding.favicon_dark" : "branding.favicon";
        const fav = (await getSetting(context, key)) as
          | { data?: string | null; mimeType?: string | null }
          | undefined;
        if (!fav?.data || !fav.mimeType) {
          response.statusCode = 302;
          response.setHeader("Location", "/favicon.svg");
          response.end();
          return;
        }
        const buf = Buffer.from(fav.data, "base64");
        response.statusCode = 200;
        response.setHeader("Content-Type", fav.mimeType);
        response.setHeader("Cache-Control", "public, max-age=86400");
        response.end(buf);
        return;
      }

      if (method === "GET" && pathname === "/federation/route") {
        return await getFederationRoute(context, request, response);
      }

      if (method === "GET" && pathname === "/federation/identities") {
        return await getFederationIdentities(context, request, response);
      }

      if (
        method === "GET" &&
        (pathname === "/federation/start" || pathname === "/federation/oidc/start")
      ) {
        return await getFederationStart(context, request, response);
      }

      if (
        method === "GET" &&
        (pathname === "/federation/callback" || pathname === "/federation/oidc/callback")
      ) {
        return await getFederationCallback(context, request, response);
      }

      if (method === "GET" && pathname === "/branding/custom.css") {
        const [colors, colorsDark, font, custom] = await Promise.all([
          getSetting(context, "branding.colors"),
          getSetting(context, "branding.colors_dark"),
          getSetting(context, "branding.font"),
          getSetting(context, "branding.custom_css"),
        ]);
        const c: Record<string, string> = normalizeBrandingColors(
          (colors as Record<string, string>) || {},
          "light"
        );
        const cd: Record<string, string> = normalizeBrandingColors(
          (colorsDark as Record<string, string>) || {},
          "dark"
        );
        const f =
          (font as { family?: string; size?: string; weight?: Record<string, string> }) || {};
        const family = String(f.family || defaultBrandingFont.family);
        const fontVariables = {
          "--da-font-family": family,
          "--font-sans": family,
          "--da-font-size": String(f.size || defaultBrandingFont.size),
          "--da-font-weight-normal": String(f.weight?.normal || "400"),
          "--da-font-weight-medium": String(f.weight?.medium || "500"),
          "--da-font-weight-bold": String(f.weight?.bold || "600"),
        };
        const cssVarsLight = { ...brandingCssVariables(c, "light"), ...fontVariables };
        const cssVarsDark = { ...brandingCssVariables(cd, "dark"), ...fontVariables };
        const varBlock = `:root{${Object.entries(cssVarsLight)
          .map(([k, v]) => `${k}:${v}`)
          .join(";")}}\n:root[data-da-theme='light']{${Object.entries(cssVarsLight)
          .map(([k, v]) => `${k}:${v}`)
          .join(";")}}\n:root[data-da-theme='dark']{${Object.entries(cssVarsDark)
          .map(([k, v]) => `${k}:${v}`)
          .join(
            ";"
          )}}\n@media (prefers-color-scheme: dark){:root:not([data-da-theme]){${Object.entries(
          cssVarsDark
        )
          .map(([k, v]) => `${k}:${v}`)
          .join(";")}}\n`;
        const bodyBlock =
          "body{background:var(--da-page-bg);color:var(--da-text);font-family:var(--da-font-family);font-size:var(--da-font-size)}\n";
        const sanitized = sanitizeCSS((custom as string) || "");
        const out = varBlock + bodyBlock + sanitized;
        response.statusCode = 200;
        response.setHeader("Content-Type", "text/css; charset=utf-8");
        response.setHeader("Cache-Control", "no-store");
        response.end(out);
        return;
      }

      if (method === "GET" && pathname === "/.well-known/openid-configuration") {
        return await getWellKnownOpenidConfiguration(context, request, response);
      }

      if (method === "GET" && pathname === "/.well-known/jwks.json") {
        return await getWellKnownJwks(context, request, response);
      }

      if (method === "GET" && pathname === "/authorize") {
        return await getAuthorize(context, request, response);
      }

      if (method === "POST" && pathname === "/authorize/restart") {
        return await postAuthorizeRestart(context, request, response);
      }
      if (method === "POST" && pathname === "/authorize/finalize") {
        return await postAuthorizeFinalize(context, request, response);
      }

      if (method === "POST" && pathname === "/token") {
        return await postToken(context, request, response);
      }

      if (method === "POST" && pathname === "/token/organization") {
        return await postTokenOrganization(context, request, response);
      }

      if ((method === "GET" || method === "POST") && pathname === "/userinfo") {
        return await handleUserinfo(context, request, response);
      }

      if (method === "POST" && pathname === "/introspect") {
        return await postIntrospect(context, request, response);
      }

      if (method === "POST" && pathname === "/revoke") {
        return await postRevoke(context, request, response);
      }

      if (method === "POST" && pathname === "/opaque/register/start") {
        return await postOpaqueRegisterStart(context, request, response);
      }

      if (method === "POST" && pathname === "/opaque/register/finish") {
        return await postOpaqueRegisterFinish(context, request, response);
      }
      if (method === "POST" && pathname === "/email/verification/resend") {
        return await postEmailVerificationResend(context, request, response);
      }
      if (method === "POST" && pathname === "/email/verification/verify") {
        return await postEmailVerificationVerify(context, request, response);
      }
      if (method === "PUT" && pathname === "/profile/email") {
        return await putUserProfileEmail(context, request, response);
      }
      if (method === "POST" && pathname === "/profile/email/resend") {
        return await postUserProfileEmailResend(context, request, response);
      }
      if (method === "DELETE" && pathname === "/profile/email/pending") {
        return await deleteUserProfilePendingEmail(context, request, response);
      }
      if (method === "GET" && pathname === "/profile") {
        return await getUserProfileController(context, request, response);
      }
      if (method === "PUT" && pathname === "/profile") {
        return await putUserProfile(context, request, response);
      }

      if (method === "POST" && pathname === "/password/change/start") {
        return await postUserPasswordChangeStart(context, request, response);
      }

      if (method === "POST" && pathname === "/password/change/finish") {
        return await postUserPasswordChangeFinish(context, request, response);
      }

      if (method === "POST" && pathname === "/password/change/verify/start") {
        return await postUserPasswordVerifyStart(context, request, response);
      }

      if (method === "POST" && pathname === "/password/change/verify/finish") {
        return await postUserPasswordVerifyFinish(context, request, response);
      }

      if (method === "POST" && pathname === "/password/recovery/verify/start") {
        return await postUserPasswordRecoveryVerifyStart(context, request, response);
      }

      if (method === "POST" && pathname === "/password/recovery/verify/finish") {
        return await postUserPasswordRecoveryVerifyFinish(context, request, response);
      }

      if (method === "POST" && pathname === "/password/reset/request") {
        return await postPasswordResetRequest(context, request, response);
      }

      if (method === "GET" && pathname === "/password/reset/token") {
        return await getPasswordResetToken(context, request, response);
      }

      if (method === "POST" && pathname === "/password/reset/start") {
        return await postPasswordResetStart(context, request, response);
      }

      if (method === "POST" && pathname === "/password/reset/finish") {
        return await postPasswordResetFinish(context, request, response);
      }

      if (method === "POST" && pathname === "/opaque/login/start") {
        return await postOpaqueLoginStart(context, request, response);
      }

      if (method === "POST" && pathname === "/opaque/login/finish") {
        return await postOpaqueLoginFinish(context, request, response);
      }

      if (method === "POST" && pathname === "/webauthn/register/start") {
        return await postWebAuthnRegisterStart(context, request, response);
      }

      if (method === "POST" && pathname === "/webauthn/register/finish") {
        return await postWebAuthnRegisterFinish(context, request, response);
      }

      if (method === "POST" && pathname === "/webauthn/login/start") {
        return await postWebAuthnLoginStart(context, request, response);
      }

      if (method === "POST" && pathname === "/webauthn/login/finish") {
        return await postWebAuthnLoginFinish(context, request, response);
      }

      if (method === "POST" && pathname === "/webauthn/prf/start") {
        return await postWebAuthnPrfStart(context, request, response);
      }

      if (method === "POST" && pathname === "/webauthn/prf/finish") {
        return await postWebAuthnPrfFinish(context, request, response);
      }

      if (method === "POST" && pathname === "/webauthn/prf-envelope") {
        return await postPasskeyPrfEnvelope(context, request, response);
      }

      if (method === "GET" && pathname === "/webauthn/credentials") {
        return await getWebAuthnCredentials(context, request, response);
      }

      const webAuthnCredentialMatch = pathname.match(/^\/webauthn\/credentials\/([^/]+)$/);
      if (method === "PATCH" && webAuthnCredentialMatch) {
        return await patchWebAuthnCredential(
          context,
          request,
          response,
          decodeURIComponent(webAuthnCredentialMatch[1] || "")
        );
      }

      const webAuthnCredentialRevokeMatch = pathname.match(
        /^\/webauthn\/credentials\/([^/]+)\/revoke$/
      );
      if (method === "POST" && webAuthnCredentialRevokeMatch) {
        return await postWebAuthnCredentialRevoke(
          context,
          request,
          response,
          decodeURIComponent(webAuthnCredentialRevokeMatch[1] || "")
        );
      }

      if (method === "GET" && pathname === "/crypto/wrapped-drk") {
        return await getWrappedDrk(context, request, response);
      }

      if (method === "PUT" && pathname === "/crypto/wrapped-drk") {
        return await putWrappedDrk(context, request, response);
      }

      if (method === "POST" && pathname === "/crypto/keybag/setup") {
        return await postPasswordKeySetup(context, request, response);
      }

      if (method === "GET" && pathname === "/crypto/keybag") {
        return await getKeybag(context, request, response);
      }

      if (method === "GET" && pathname === "/crypto/unlock-policy") {
        return await getUnlockPolicy(context, request, response);
      }

      if (method === "POST" && pathname === "/crypto/session-unlock-key") {
        return await postSessionUnlockKey(context, request, response);
      }

      if (method === "DELETE" && pathname === "/crypto/session-unlock-key") {
        return await deleteSessionUnlockKeyController(context, request, response);
      }

      if (method === "GET" && pathname === "/sessions") {
        return await getUserSessions(context, request, response);
      }

      if (method === "POST" && pathname === "/sessions/revoke-others") {
        return await postUserSessionsRevokeOthers(context, request, response);
      }

      const signInRevokeMatch = pathname.match(/^\/sessions\/([^/]+)\/revoke$/);
      if (method === "POST" && signInRevokeMatch) {
        return await postUserSessionRevoke(
          context,
          request,
          response,
          decodeURIComponent(signInRevokeMatch[1] as string)
        );
      }

      if (method === "GET" && pathname === "/consents") {
        return await getUserConsents(context, request, response);
      }

      const consentMatch = pathname.match(/^\/consents\/([^/]+)$/);
      if (method === "DELETE" && consentMatch) {
        return await deleteUserConsent(
          context,
          request,
          response,
          decodeURIComponent(consentMatch[1] as string)
        );
      }

      if (method === "POST" && pathname === "/crypto/keybag/account-key") {
        return await postAccountKey(context, request, response);
      }

      if (method === "GET" && pathname === "/crypto/keybag/envelopes") {
        return await getKeyEnvelopes(context, request, response);
      }

      if (method === "POST" && pathname === "/crypto/keybag/envelopes") {
        return await postKeyEnvelope(context, request, response);
      }

      if (method === "POST" && pathname === "/crypto/keybag/rotate") {
        return await postRotateAccountKey(context, request, response);
      }

      if (method === "POST" && pathname === "/crypto/keybag/recovery") {
        return await postRecoveryKey(context, request, response);
      }

      if (method === "GET" && pathname === "/crypto/recovery-keys") {
        return await getRecoveryKeys(context, request, response);
      }

      if (method === "POST" && pathname === "/crypto/recovery-keys") {
        return await postRecoveryKey(context, request, response);
      }

      const recoveryKeyMatch = pathname.match(/^\/crypto\/recovery-keys\/([^/]+)\/([^/]+)$/);
      if (method === "POST" && recoveryKeyMatch) {
        const recoveryKeyId = decodeURIComponent(recoveryKeyMatch[1] as string);
        const action = recoveryKeyMatch[2];
        if (action === "revoke") {
          return await postRecoveryKeyRevoke(context, request, response, recoveryKeyId);
        }
        if (action === "use") {
          return await postRecoveryKeyUse(context, request, response, recoveryKeyId);
        }
      }

      if (method === "GET" && pathname === "/crypto/devices") {
        return await getTrustedDevices(context, request, response);
      }

      if (method === "POST" && pathname === "/crypto/devices") {
        return await postTrustedDevice(context, request, response);
      }

      const trustedDeviceRevokeMatch = pathname.match(/^\/crypto\/devices\/([^/]+)\/revoke$/);
      if (method === "POST" && trustedDeviceRevokeMatch) {
        return await postTrustedDeviceRevoke(
          context,
          request,
          response,
          decodeURIComponent(trustedDeviceRevokeMatch[1] as string)
        );
      }

      if (method === "POST" && pathname === "/crypto/device-approvals") {
        return await postDeviceApprovalRequest(context, request, response);
      }

      if (method === "GET" && pathname === "/crypto/device-approvals") {
        return await getDeviceApprovalRequests(context, request, response);
      }

      const deviceApprovalMatch = pathname.match(/^\/crypto\/device-approvals\/([^/]+)\/([^/]+)$/);
      if (method === "POST" && deviceApprovalMatch) {
        const requestId = decodeURIComponent(deviceApprovalMatch[1] as string);
        const action = deviceApprovalMatch[2];
        if (action === "approve") {
          return await postDeviceApprovalApprove(context, request, response, requestId);
        }
        if (action === "consume") {
          return await postDeviceApprovalConsume(context, request, response, requestId);
        }
        if (action === "deny") {
          return await postDeviceApprovalDeny(context, request, response, requestId);
        }
      }

      const keyEnvelopeMatch = pathname.match(/^\/crypto\/keybag\/envelopes\/([^/]+)$/);
      if (method === "DELETE" && keyEnvelopeMatch) {
        return await deleteKeyEnvelope(
          context,
          request,
          response,
          decodeURIComponent(keyEnvelopeMatch[1] as string)
        );
      }

      if (method === "GET" && pathname === "/crypto/user-enc-pub") {
        return await getEncPublicJwk(context, request, response);
      }

      if (method === "PUT" && pathname === "/crypto/enc-pub") {
        return await putEncPublicJwk(context, request, response);
      }

      if (method === "GET" && pathname === "/crypto/wrapped-enc-priv") {
        return await getWrappedEncPrivateJwk(context, request, response);
      }

      if (method === "PUT" && pathname === "/crypto/wrapped-enc-priv") {
        return await putWrappedEncPrivateJwk(context, request, response);
      }

      if (method === "GET" && pathname === "/session") {
        return await getSession(context, request, response);
      }

      if (method === "POST" && pathname === "/session/organization") {
        return await postSessionOrganization(context, request, response);
      }

      if (method === "GET" && pathname === "/scope-descriptions") {
        return await getScopeDescriptions(context, request, response);
      }

      if (method === "GET" && pathname === "/otp/status") {
        return await getOtpStatus(context, request, response);
      }

      if (method === "POST" && pathname === "/otp/verify") {
        return await postOtpVerify(context, request, response);
      }
      if (method === "POST" && pathname === "/otp/reauth") {
        return await postOtpReauth(context, request, response);
      }

      if (method === "POST" && pathname === "/otp/setup/init") {
        return await postOtpSetupInit(context, request, response);
      }

      if (method === "POST" && pathname === "/otp/setup/verify") {
        return await postOtpSetupVerify(context, request, response);
      }

      if (method === "GET" && pathname === "/apps") {
        return await getUserApps(context, request, response);
      }

      const clientIconMatch = pathname.match(/^\/client-icons\/([^/]+)$/);
      if (method === "GET" && clientIconMatch) {
        const icon = await getClientDashboardIcon(
          context,
          decodeURIComponent(clientIconMatch[1] as string)
        );
        if (
          icon?.dashboardIconMode !== "upload" ||
          !icon.dashboardIconData ||
          !icon.dashboardIconMimeType ||
          !isSafeDashboardIcon(icon.dashboardIconData, icon.dashboardIconMimeType)
        ) {
          throw new NotFoundError("Icon not found");
        }
        response.statusCode = 200;
        response.setHeader("Content-Type", icon.dashboardIconMimeType);
        response.setHeader("Cache-Control", "public, max-age=86400");
        response.setHeader("X-Content-Type-Options", "nosniff");
        response.end(icon.dashboardIconData);
        return;
      }

      if (method === "GET" && pathname === "/logout") {
        return await getLogout(context, request, response);
      }

      if (method === "POST" && pathname === "/logout") {
        return await postLogout(context, request, response);
      }

      if (method === "GET" && pathname === "/organizations") {
        return await getOrganizations(context, request, response);
      }

      if (method === "POST" && pathname === "/organizations") {
        return await postOrganizations(context, request, response);
      }

      const orgMatch = pathname.match(/^\/organizations\/([^/]+)$/);
      if (method === "GET" && orgMatch) {
        return await getOrganization(context, request, response, orgMatch[1] as string);
      }
      if (method === "DELETE" && orgMatch) {
        return await deleteOrganizationController(
          context,
          request,
          response,
          orgMatch[1] as string
        );
      }

      const orgLeaveMatch = pathname.match(/^\/organizations\/([^/]+)\/leave$/);
      if (method === "POST" && orgLeaveMatch) {
        return await postOrganizationLeave(context, request, response, orgLeaveMatch[1] as string);
      }

      const orgMembersMatch = pathname.match(/^\/organizations\/([^/]+)\/members$/);
      if (method === "GET" && orgMembersMatch) {
        return await getOrganizationMembers(
          context,
          request,
          response,
          orgMembersMatch[1] as string
        );
      }

      const orgAssignableRolesMatch = pathname.match(
        /^\/organizations\/([^/]+)\/roles\/assignable$/
      );
      if (method === "GET" && orgAssignableRolesMatch) {
        return await getOrganizationAssignableRoles(
          context,
          request,
          response,
          orgAssignableRolesMatch[1] as string
        );
      }

      const orgInvitesMatch = pathname.match(/^\/organizations\/([^/]+)\/invites$/);
      if (method === "POST" && orgInvitesMatch) {
        return await postOrganizationInvites(
          context,
          request,
          response,
          orgInvitesMatch[1] as string
        );
      }

      const orgMemberRolesMatch = pathname.match(
        /^\/organizations\/([^/]+)\/members\/([^/]+)\/roles$/
      );
      if (method === "POST" && orgMemberRolesMatch) {
        return await postOrganizationMemberRoles(
          context,
          request,
          response,
          orgMemberRolesMatch[1] as string,
          orgMemberRolesMatch[2] as string
        );
      }

      const orgMemberDeleteMatch = pathname.match(/^\/organizations\/([^/]+)\/members\/([^/]+)$/);
      if (method === "DELETE" && orgMemberDeleteMatch) {
        return await deleteOrganizationMember(
          context,
          request,
          response,
          orgMemberDeleteMatch[1] as string,
          orgMemberDeleteMatch[2] as string
        );
      }

      const orgMemberRoleDeleteMatch = pathname.match(
        /^\/organizations\/([^/]+)\/members\/([^/]+)\/roles\/([^/]+)$/
      );
      if (method === "DELETE" && orgMemberRoleDeleteMatch) {
        return await deleteOrganizationMemberRole(
          context,
          request,
          response,
          orgMemberRoleDeleteMatch[1] as string,
          orgMemberRoleDeleteMatch[2] as string,
          orgMemberRoleDeleteMatch[3] as string
        );
      }

      const orgFederationConnectionsMatch = pathname.match(
        /^\/organizations\/([^/]+)\/federation\/connections$/
      );
      if (orgFederationConnectionsMatch) {
        const orgId = orgFederationConnectionsMatch[1] as string;
        if (method === "GET") {
          return await getOrganizationFederationConnections(context, request, response, orgId);
        }
        if (method === "POST") {
          return await postOrganizationFederationConnection(context, request, response, orgId);
        }
      }

      const orgFederationDomainVerifyMatch = pathname.match(
        /^\/organizations\/([^/]+)\/federation\/connections\/([^/]+)\/domains\/([^/]+)\/verify$/
      );
      if (orgFederationDomainVerifyMatch && method === "POST") {
        return await postOrganizationFederationDomainVerify(
          context,
          request,
          response,
          orgFederationDomainVerifyMatch[1] as string,
          orgFederationDomainVerifyMatch[2] as string,
          orgFederationDomainVerifyMatch[3] as string
        );
      }

      const orgFederationDomainItemMatch = pathname.match(
        /^\/organizations\/([^/]+)\/federation\/connections\/([^/]+)\/domains\/([^/]+)$/
      );
      if (orgFederationDomainItemMatch && method === "DELETE") {
        return await deleteOrganizationFederationDomain(
          context,
          request,
          response,
          orgFederationDomainItemMatch[1] as string,
          orgFederationDomainItemMatch[2] as string,
          orgFederationDomainItemMatch[3] as string
        );
      }

      const orgFederationDomainsMatch = pathname.match(
        /^\/organizations\/([^/]+)\/federation\/connections\/([^/]+)\/domains$/
      );
      if (orgFederationDomainsMatch) {
        const orgId = orgFederationDomainsMatch[1] as string;
        const connectionId = orgFederationDomainsMatch[2] as string;
        if (method === "GET") {
          return await getOrganizationFederationDomains(
            context,
            request,
            response,
            orgId,
            connectionId
          );
        }
        if (method === "POST") {
          return await postOrganizationFederationDomain(
            context,
            request,
            response,
            orgId,
            connectionId
          );
        }
      }

      const orgFederationConnectionItemMatch = pathname.match(
        /^\/organizations\/([^/]+)\/federation\/connections\/([^/]+)$/
      );
      if (orgFederationConnectionItemMatch) {
        const orgId = orgFederationConnectionItemMatch[1] as string;
        const connectionId = orgFederationConnectionItemMatch[2] as string;
        if (method === "GET") {
          return await getOrganizationFederationConnection(
            context,
            request,
            response,
            orgId,
            connectionId
          );
        }
        if (method === "PUT") {
          return await putOrganizationFederationConnection(
            context,
            request,
            response,
            orgId,
            connectionId
          );
        }
        if (method === "DELETE") {
          return await deleteOrganizationFederationConnection(
            context,
            request,
            response,
            orgId,
            connectionId
          );
        }
      }

      const orgScimConnectionsMatch = pathname.match(
        /^\/organizations\/([^/]+)\/scim\/connections$/
      );
      if (orgScimConnectionsMatch) {
        const orgId = orgScimConnectionsMatch[1] as string;
        if (method === "GET") {
          return await getOrganizationScimConnections(context, request, response, orgId);
        }
        if (method === "POST") {
          return await postOrganizationScimConnection(context, request, response, orgId);
        }
      }

      const orgScimTokenItemMatch = pathname.match(
        /^\/organizations\/([^/]+)\/scim\/connections\/([^/]+)\/tokens\/([^/]+)$/
      );
      if (orgScimTokenItemMatch && method === "DELETE") {
        return await deleteOrganizationScimToken(
          context,
          request,
          response,
          orgScimTokenItemMatch[1] as string,
          orgScimTokenItemMatch[2] as string,
          orgScimTokenItemMatch[3] as string
        );
      }

      const orgScimTokensMatch = pathname.match(
        /^\/organizations\/([^/]+)\/scim\/connections\/([^/]+)\/tokens$/
      );
      if (orgScimTokensMatch) {
        const orgId = orgScimTokensMatch[1] as string;
        const connectionId = orgScimTokensMatch[2] as string;
        if (method === "GET") {
          return await getOrganizationScimTokens(context, request, response, orgId, connectionId);
        }
        if (method === "POST") {
          return await postOrganizationScimToken(context, request, response, orgId, connectionId);
        }
      }

      const orgScimConnectionItemMatch = pathname.match(
        /^\/organizations\/([^/]+)\/scim\/connections\/([^/]+)$/
      );
      if (orgScimConnectionItemMatch) {
        const orgId = orgScimConnectionItemMatch[1] as string;
        const connectionId = orgScimConnectionItemMatch[2] as string;
        if (method === "GET") {
          return await getOrganizationScimConnection(
            context,
            request,
            response,
            orgId,
            connectionId
          );
        }
        if (method === "PUT") {
          return await putOrganizationScimConnection(
            context,
            request,
            response,
            orgId,
            connectionId
          );
        }
        if (method === "DELETE") {
          return await deleteOrganizationScimConnection(
            context,
            request,
            response,
            orgId,
            connectionId
          );
        }
      }

      if (method === "GET" && pathname === "/users") {
        return await searchUserDirectory(context, request, response);
      }

      const userMatch = pathname.match(/^\/users\/([^/]+)$/);
      if (method === "GET" && userMatch) {
        const sid = userMatch[1] as string;
        return await getUserDirectoryEntry(context, request, response, sid);
      }

      throw new NotFoundError("Endpoint not found");
    } catch (error) {
      context.logger.error(
        { err: sanitizeLoggedError(error), method, pathname, url: sanitizeAuditPath(request.url) },
        "user router request failed"
      );
      sendError(response, error as Error);
    }
  };
}

export function getDefaultLogoSvg(color: string): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">
<svg width="100%" height="100%" viewBox="0 0 874 874" version="1.1" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xml:space="preserve" xmlns:serif="http://www.serif.com/" style="fill-rule:evenodd;clip-rule:evenodd;stroke-linejoin:round;stroke-miterlimit:2;">
  <g id="_-f2aa4eff" serif:id="#f2aa4eff" transform="matrix(1,0,0,1,91,0)">
    <path d="M271.82,117.74C319.37,98.76 374.07,98.81 421.82,117.11C457.72,131.19 489.81,155.16 513.12,185.9C535.81,215.21 549.33,251.2 552.63,288.04C553.81,310.01 552.3,332.03 553.09,354.02C552.82,357.63 557.88,357.45 560,358.12C581.67,362.57 602.58,374.3 614.92,393.05C626.53,408.44 630.61,428.07 630.99,446.98C631.25,472.55 630.95,498.13 630.51,523.71C621.99,517.55 616.01,508.7 608.7,501.3C606.1,498.29 602.69,495.55 601.61,491.56C599.69,471.66 602.38,451.59 600.18,431.71C597.1,414.47 585.32,398.75 569.19,391.68C559.07,387.34 547.83,387.09 537.01,386.98C410.34,387 283.66,387.04 156.99,386.96C146.46,387.32 135.22,386.51 125.5,391.36C111.82,397.13 100.96,409.06 96.11,423.03C90.21,442.77 94.17,463.8 93.07,484.05C94.48,491.01 89.22,496.27 85.03,501.02C77.73,508.15 70.9,515.76 63.38,522.67C62.64,497.45 63.12,472.22 62.93,446.99C62.15,426.67 68.08,405.88 80.83,389.86C95.13,370.94 117.76,360.23 140.76,356.53C140.14,332.69 139.4,308.81 141.31,285C149.31,210.73 202.72,144.76 271.82,117.74M247.01,164.03C226.02,177.98 208.69,196.93 195.17,218.11C176.56,247.71 167.88,283.11 169.38,317.96C170.04,330.62 170.06,343.31 170.05,355.99C187.04,356.02 204.02,356.02 221.01,355.99C221.06,339.33 220.6,322.67 221.36,306.03C223.06,275.06 235.92,244.85 257.48,222.49C274.26,206.14 295.08,193.49 318.03,188.16C332.71,184.5 348.02,184.99 362.96,186.37C388.84,188.39 413.13,200.53 432.25,217.75C451.66,235.46 464.79,259.59 470.82,285.05C475.19,308.3 473.4,332.17 473.46,355.71C490.63,356.17 507.81,356.03 524.99,355.99C524.87,338.32 525.31,320.64 524.96,302.98C523.85,266.77 510.73,231.16 488.3,202.72C454.33,157.93 398.34,130.7 342.06,132.52C308.31,134.13 274.61,144.22 247.01,164.03M298.83,227.83C280.28,238.63 265.77,255.9 257.87,275.81C247.34,301.17 251.96,329.34 251.01,355.99C315.24,355.81 379.48,356.41 443.71,355.69C444.07,337.15 445.9,318.47 442.91,300.03C439.96,275.06 426.71,251.59 406.95,236.06C390.24,221.57 367.94,214.57 346.03,214.55C329.75,215.98 312.76,218.65 298.83,227.83Z" style="fill:${color};fill-rule:nonzero;"/>
    <path d="M285.55,415.47C290.99,413.09 297.7,410.58 303.46,413.39C310.84,416.36 314.57,424.42 316.3,431.7C318.07,437.5 316.32,444.62 310.88,447.83C280,470.73 251.16,496.19 221.14,520.17C214.72,526.03 206.08,530.91 204.09,540.15C208.42,542.47 213.93,543.66 217.92,539.94C249.05,514.41 280,488.63 311.31,463.32C316.33,459.63 323.03,459.62 328.98,460.03C339.71,463.68 347.97,475.21 344.62,486.8C342.29,494.74 336.12,500.75 329.99,505.99C316.17,517.16 302.14,528.07 288.63,539.62C271.79,553.25 254.32,566.17 238.56,581.07C240.16,583.66 241.8,586.23 243.43,588.8C255.26,585.7 263.67,576.26 273.02,569.02C287.41,557.47 300.91,544.86 315.3,533.31C320.37,528.82 327.29,527.13 333.99,527.96C341.44,529.86 345.97,537.82 344.14,545.19C341.25,557.17 331.05,565.37 322.74,573.73C304.17,589.85 285.33,605.66 266.64,621.64C249.65,636.58 232.5,652.21 211.53,661.37C196.48,667.38 178.746,665.629 164.57,673.38C148.287,682.283 119.1,705.3 113.83,714.79C110.69,721.54 109.83,729.96 113.34,736.73C119.88,750.82 133.23,759.9 146.98,766.05C159.56,771.5 173.24,774.4 186.98,774.02C291.99,774.03 397,773.9 502.01,774.08C524.26,774.84 546.87,768.13 564.58,754.53C570.66,749.93 575.86,744.01 579.23,737.15C583.49,726.9 580.09,714.41 572.97,707.03C562.565,696.245 535.06,676.55 516.8,672.44C491.15,667.69 467.41,655.22 447.59,638.43C419.75,614.98 390.82,592.7 364.72,567.28C357.04,559.19 347.12,549.77 349.47,537.48C353.65,526.51 368.72,524.77 376.9,532.15C390.7,542.52 403.37,554.35 416.65,565.38C426.3,573.11 435.16,582 446.23,587.79C450.7,588.71 452.97,584.64 455.65,582.09C446.01,571.05 433.74,562.85 422.71,553.32C408.62,541.71 394.47,530.17 380.31,518.66C369.28,509.6 355.59,502.02 349.88,488.19C343.94,473.9 358.01,457.14 373.01,459.9C378.31,459.79 382.52,463.55 386.53,466.48C415.48,489.43 443.39,513.65 471.85,537.19C475.25,539.79 479.4,544.19 484.17,542.31C487.52,541.48 488.64,536.89 486.81,534.21C483.9,529.54 479.33,526.29 475.24,522.75C444.24,497.34 413.95,471.02 381.56,447.37C373.3,440.85 375.57,428.56 381.2,421.13C384.54,414.99 391.73,411.57 398.62,412.56C405.35,413.79 411.32,417.36 416.99,421.01C432.94,432.15 447.06,445.58 462.06,457.92C478.32,471.32 494.34,484.99 510.43,498.59C516.83,504.08 523.07,510.23 531.21,513.09C532.43,510.14 534.75,507.49 535.01,504.22C529.58,496.95 522.41,491.27 515.62,485.35C501.7,472.57 487.46,460.13 473.01,447.96C467.47,443.38 461.5,435.99 464.13,428.3C465.23,423.17 468.95,418.2 474.43,417.46C485.98,414.97 495.42,423.71 503.92,430.1C533.78,453.99 562.68,479.2 589.14,506.85C608.63,528.37 627.18,551.67 638.07,578.84C645.92,598.24 650.84,619.01 651.02,640C650.68,687.89 628.25,734.85 591.97,765.96C567.93,785.59 537.61,799.51 506.01,798.08C399.34,797.95 292.67,797.95 186,798.07C158.06,799.49 130.96,788.24 108.37,772.55C60.26,737.09 33.25,674.23 42.92,614.95C49.05,579.38 68.58,547.74 91.59,520.56C121,486.9 155.24,457.94 189.96,429.95C198.44,423.67 207.93,414.99 219.42,417.45C230.7,420.19 232.55,437.06 224.11,444.11C203.98,461.63 183.81,479.14 163.91,496.94C161.31,500.17 156.49,503 156.96,507.77C158.26,508.85 160.86,511.02 162.16,512.11C166.23,512.03 169.17,508.55 172.39,506.44C196.72,485.71 221.37,465.33 246.25,445.26C258.94,434.82 271.12,423.53 285.55,415.47Z" style="fill:${color};fill-rule:nonzero;"/>
    <path d="M309.14,638.07C320.1,617.56 349.23,609.73 368.94,622.13C386.77,630.88 394.28,654.06 387.24,672.16C382.94,681.97 374.4,689.2 365.07,694.1C365.03,704.35 365.51,714.63 364.65,724.87C361.3,740.09 337.58,743.01 330.39,729.51C325.43,718.77 329.9,706.18 327.86,694.95C319.72,688.15 309.9,682.14 306.35,671.49C303.25,660.65 302.52,647.79 309.14,638.07Z" style="fill:${color};fill-rule:nonzero;"/>
  </g>
</svg>`;
}
