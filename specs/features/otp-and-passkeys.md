# OTP and passkeys

## TOTP Contract

- DarkAuth supports TOTP for both `user` and `admin` cohorts. OTP records are cohort-bound; an admin OTP cannot satisfy a user session and vice versa.
- Setup generates a secret and provisioning URI, then requires a valid TOTP before activation. The secret is encrypted at rest with the server KEK.
- Setup completion returns one-time backup codes. Backup codes are stored as Argon2 hashes, can each be consumed once, and are never recoverable from storage.
- Replacing an authenticator keeps the active secret and backup codes working until a code from the new authenticator is verified. An abandoned replacement changes nothing.
- When an authenticator is active, setup and replacement require a session that has already completed OTP, for both cohorts. A password-only session cannot replace the second factor.
- Verification applies configured timestep skew, rejects replay of an already-used timestep, counts failures, and enforces temporary lockout and endpoint rate limits.
- A completed MFA session is represented in issued identity claims with password and OTP authentication methods and an MFA `acr`.

## OTP Policy

- Global OTP enablement gates OTP behavior.
- Admin OTP requirement is controlled by the admin OTP policy.
- The server combines every active organization policy with the requesting client policy at authorization, token exchange, refresh and organization grants. Portal requests apply organization and user requirements independently of clients. The decision lives in `models/authenticationPolicy.ts`.
- `default` preserves existing user requirements, including active OTP enrollment. `otp` always requires an OTP or a valid backup code, including after verified passkey sign-in.
- `mfa` accepts a password plus completed OTP or a WebAuthn sign-in with user verification. An upstream identity alone or an assertion without user verification does not establish MFA. `phishing_resistant` always requires a WebAuthn sign-in with user verification.
- Organizations choosing MFA or phishing-resistant authentication accept a verified passkey in place of an enrolled authenticator unless another policy mandates OTP. Client policy alone never relaxes portal requirements. An OTP mandate and a verified-passkey mandate together require both.
- Only a verified sign-in assertion establishes passkey user verification for the sign-in. Registration flags, PRF, encryption unlock, browser trust and client-provided hints cannot establish this evidence. A missing assertion flag counts as unverified.
- The server re-evaluates policy on protected requests. Existing access tokens retain their original expiry.
- An authenticator that was never verified does not create a requirement.
- The requirement applies equally to password, passkey, and federated login, and is evaluated on every request, so it also covers sessions created before the authenticator was enabled.
- `organizations.force_otp` defaults to `false`, including for the default organization. It can be changed through organization administration.
- If OTP is required and no verified OTP configuration exists, the user must complete setup. If one exists, the login session remains partial until `/api/user/otp/verify` succeeds.
- Changing the selected organization does not erase an OTP requirement or a completed OTP verification.
- Client refresh sessions inherit OTP completion from the sign-in that authorized them. Refresh fails with `invalid_grant` when OTP is required and that sign-in never completed it.
- The OTP step preserves a pending authorization request and returns the user to it.

## Per-Client Requirement

- `clients.require_two_factor` (`requireTwoFactor`, default `false`) requires OTP for one client. Users who never open that client are not asked to set up OTP.
- The server enforces it. `POST /authorize/finalize` issues no authorization code to a session without completed OTP and returns `two_factor_required` with status 403. Denying the request stays possible.
- `GET /authorize` marks the request with `require_two_factor=1` so the user UI runs OTP setup or verification before the approval screen, then returns to the same request. The marker is a display hint, not a control.
- The requirement applies to password, passkey, and federated sign-in, and to remembered consent. An existing portal session steps up instead of signing in again.
- With `prompt=none`, a session without completed OTP returns `login_required`.
- Refresh grants, including first-party cookie refresh for the client, and `POST /token/organization` return `invalid_grant` when the sign-in never completed OTP. Turning the setting on therefore ends existing single-factor app sessions at their next refresh; access tokens already issued last until they expire.
- Client-credentials grants have no user and are unaffected.
- Pending authorization requests for these clients last 15 minutes instead of 5, so a first-time user can install an authenticator and save backup codes.
- `authentication_policy` conveys the client policy to the sign-in UI. The server resolves its own policy from storage. Missing verified passkey evidence results in `passkey_required` at interactive approval and `login_required` during silent authorization.

## Passkey Authentication

- Passkey registration requires an authenticated user session. Login is discoverable and does not require an email or username before the WebAuthn ceremony.
- Challenges are short-lived, server-stored, and consumed only by the matching registration, login, or scoped PRF ceremony.
- Registration and authentication validate expected origin, RP ID, challenge, credential public key, and signature counter.
- Ordinary sign-in prefers user verification. A verified sign-in request sets user verification to `required` and records that requirement on the server challenge. The verifier checks the assertion against that challenge.
- Credentials record transports, counters, backup eligibility/state, observed user verification, PRF support, label, use time, and revocation state. A revoked credential cannot sign in.
- Successful passkey login creates normal user session and refresh cookies and evaluates email/account, OTP, and SCIM policy just like password login.

## Passkey PRF and Key Unlock

- A passkey can be authentication-only or authentication plus encryption-key unlock.
- Registration requests the WebAuthn PRF extension when available. Capability alone does not make the credential an unlock method.
- A PRF passkey becomes an unlock method only after the browser confirms a real PRF result and stores a client-created envelope wrapping the account key. The server stores the encrypted envelope, salt, AAD, and metadata, never the PRF output or plaintext key.
- Discoverable login does not disclose passkey IDs or PRF salts. After authentication, the browser can request a separate assertion for the selected credential and evaluate its stored salt. That assertion belongs to the current session and does not create or replace a session.
- When login requires OTP, the browser keeps the selected credential in memory and requests the PRF assertion only after OTP completes for the same subject.
- The browser unwraps the envelope locally. A verified assertion and client confirmation of successful unwrap allow the current session key state to become unlocked.
- If PRF is absent, unsupported, inconsistent on another device, or has no envelope, passkey authentication can still succeed with `keyState: "locked"`. ZK authorization then requires another unlock method.
- Credential revocation also removes that credential as a future authentication and PRF-unlock path; users must retain another recovery or unlock method before relying on ZK data.
