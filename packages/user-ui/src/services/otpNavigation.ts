export function otpSetupPath(search: string): string {
  const params = new URLSearchParams(search);
  params.set("forced", "1");
  return `/otp/setup?${params}`;
}

export function otpVerifyPath(search: string): string {
  return `/otp/verify${search}`;
}

export function afterOtpPath(search: string): string {
  const params = new URLSearchParams(search);
  params.delete("forced");
  return params.size > 0 ? `/apps?${params}` : "/apps";
}
