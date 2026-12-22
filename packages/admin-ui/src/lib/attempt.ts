import { toast } from "@DarkAuth/ui";

export function errorMessage(error: unknown): string {
  return error instanceof Error && error.message ? error.message : "Something went wrong";
}

export async function attempt(
  action: () => Promise<unknown>,
  messages: { success?: string; failure: string }
): Promise<boolean> {
  try {
    await action();
    if (messages.success) toast({ title: messages.success, tone: "success" });
    return true;
  } catch (error) {
    toast({ title: messages.failure, description: errorMessage(error), tone: "danger" });
    return false;
  }
}
