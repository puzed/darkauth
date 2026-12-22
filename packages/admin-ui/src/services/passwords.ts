import adminApiService from "./api";
import { sha256Base64Url } from "./hash";
import adminOpaqueService from "./opaque-cloudflare";

export function generatePassword(length = 20): string {
  const characters = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*";
  const bytes = crypto.getRandomValues(new Uint32Array(length));
  return Array.from(bytes, (byte) => characters[byte % characters.length]).join("");
}

export async function setUserPassword(sub: string, password: string): Promise<void> {
  const start = await adminOpaqueService.startRegistration(password);
  const response = await adminApiService.userPasswordSetStart(sub, start.request);
  const finish = await adminOpaqueService.finishRegistration(
    response.message,
    response.serverPublicKey,
    start.state,
    response.identityU
  );
  await adminApiService.userPasswordSetFinish(
    sub,
    finish.request,
    await sha256Base64Url(finish.passwordKey)
  );
}

export async function setAdminPassword(adminId: string, password: string): Promise<void> {
  const start = await adminOpaqueService.startRegistration(password);
  const response = await adminApiService.adminUserPasswordSetStart(adminId, start.request);
  const finish = await adminOpaqueService.finishRegistration(
    response.message,
    response.serverPublicKey,
    start.state,
    adminId
  );
  await adminApiService.adminUserPasswordSetFinish(
    adminId,
    finish.request,
    await sha256Base64Url(finish.passwordKey)
  );
}
