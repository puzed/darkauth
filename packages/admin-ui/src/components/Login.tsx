import { Alert, Button, Field, Form, Input, PasswordInput } from "@DarkAuth/ui";
import { useEffect, useState } from "react";
import AuthFrame from "@/components/AuthFrame";
import adminApiService from "@/services/api";
import authService from "@/services/auth";
import { logger } from "@/services/logger";
import adminOpaqueService, { type AdminOpaqueLoginState } from "@/services/opaque";

interface AdminLoginProps {
  onLogin: (adminData: {
    adminId: string;
    name?: string;
    email?: string;
    role: "read" | "write";
    sessionKey?: string;
    exportKey?: string;
    passwordResetRequired?: boolean;
    otpRequired?: boolean;
    otpVerified?: boolean;
  }) => void;
}

interface FormData {
  email: string;
  password: string;
}

interface FormErrors {
  email?: string;
  password?: string;
  general?: string;
}

export default function AdminLogin({ onLogin }: AdminLoginProps) {
  const [formData, setFormData] = useState<FormData>({
    email: "",
    password: "",
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [loading, setLoading] = useState(false);
  const [opaqueState, setOpaqueState] = useState<AdminOpaqueLoginState | null>(null);

  useEffect(() => {
    // Pre-fill email from stored login info
    const loginInfo = authService.getStoredLoginInfo();
    if (loginInfo?.email) {
      setFormData((prev) => ({ ...prev, email: loginInfo.email }));
    }
  }, []);

  const validateForm = (): FormErrors => {
    const newErrors: FormErrors = {};

    if (!formData.email) {
      newErrors.email = "Email is required";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = "Please enter a valid email address";
    }

    if (!formData.password) {
      newErrors.password = "Password is required";
    } else if (formData.password.length < 3) {
      newErrors.password = "Password must be at least 3 characters";
    }

    return newErrors;
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));

    // Clear specific field error when user starts typing
    if (errors[name as keyof FormErrors]) {
      setErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const formErrors = validateForm();
    if (Object.keys(formErrors).length > 0) {
      setErrors(formErrors);
      return;
    }

    setLoading(true);
    setErrors({});

    try {
      logger.debug({ email: formData.email }, "[admin-ui] login start");
      // Start OPAQUE admin login
      const loginStart = await adminOpaqueService.startLogin(formData.email, formData.password);
      setOpaqueState(loginStart.state);

      logger.debug({ requestLength: loginStart.request.length }, "[admin-ui] login start request");
      const loginStartResponse = await adminApiService.adminOpaqueLoginStart({
        email: formData.email,
        request: loginStart.request,
      });
      logger.debug(loginStartResponse, "[admin-ui] login start response");

      // Finish OPAQUE login
      const loginFinish = await adminOpaqueService.finishLogin(
        loginStartResponse.message,
        loginStart.state
      );
      logger.debug(
        { requestLength: loginFinish.request.length },
        "[admin-ui] login finish payload"
      );

      // Send login finish request to server
      const loginFinishResponse = await adminApiService.adminOpaqueLoginFinish({
        finish: loginFinish.request,
        sessionId: loginStartResponse.sessionId,
      });
      logger.debug(loginFinishResponse, "[admin-ui] login finish response");

      const name = loginFinishResponse.admin.name;
      const email = loginFinishResponse.admin.email;
      const role = loginFinishResponse.admin.role;
      const passwordResetRequired = false;

      // Save login email for future convenience
      authService.saveLoginInfo(formData.email);

      // Clear sensitive data
      adminOpaqueService.clearState(loginStart.state);
      loginFinish.sessionKey.fill(0);

      // Optimistically update UI
      onLogin({
        adminId: loginFinishResponse.admin.id,
        name,
        email,
        role,
        passwordResetRequired,
        sessionKey: loginFinishResponse.sessionKey,
        exportKey: loginFinish.exportKey,
        otpRequired: !!loginFinishResponse.otpRequired,
        otpVerified: !!loginFinishResponse.otpVerified,
      });

      // Best-effort hydrate session details
      try {
        const sessionData = await adminApiService.getAdminSession();
        onLogin({
          adminId: sessionData.adminId ?? loginFinishResponse.admin.id,
          name: sessionData.name,
          email: sessionData.email,
          role: sessionData.role || ("read" as const),
          passwordResetRequired: !!sessionData.passwordResetRequired,
          sessionKey: loginFinishResponse.sessionKey,
          exportKey: loginFinish.exportKey,
          otpRequired: !!sessionData.otpRequired,
          otpVerified: !!sessionData.otpVerified,
        });
      } catch {}
    } catch (error) {
      logger.error(error, "Admin login failed");

      // Clear sensitive data on error
      if (opaqueState) {
        adminOpaqueService.clearState(opaqueState);
      }

      let errorMessage = "Login failed. Please try again.";
      if (error instanceof Error) {
        if (error.message.includes("not found")) {
          errorMessage = "No admin account found with this email address.";
        } else if (
          error.message.includes("authentication") ||
          error.message.includes("Unauthorized")
        ) {
          errorMessage = "Invalid email or password.";
        } else if (error.message.includes("network") || error.message.includes("fetch")) {
          errorMessage = "Network error. Please check your connection and try again.";
        } else if (error.message.includes("403") || error.message.includes("Forbidden")) {
          errorMessage = "Access denied. Admin privileges required.";
        } else {
          errorMessage = error.message;
        }
      }

      setErrors({ general: errorMessage });
    } finally {
      setLoading(false);
      setOpaqueState(null);
    }
  };

  return (
    <AuthFrame title="Sign in">
      <Form onSubmit={handleSubmit}>
        {errors.general && <Alert tone="danger">{errors.general}</Alert>}
        <Field label="Email" error={errors.email} required>
          <Input
            type="email"
            name="email"
            value={formData.email}
            onChange={handleInputChange}
            placeholder="admin@yourcompany.com"
            disabled={loading}
            autoComplete="email"
          />
        </Field>
        <Field label="Password" error={errors.password} required>
          <PasswordInput
            name="password"
            value={formData.password}
            onChange={handleInputChange}
            placeholder="Enter your password"
            disabled={loading}
            autoComplete="current-password"
          />
        </Field>
        <Button type="submit" fullWidth loading={loading}>
          {loading ? "Signing in..." : "Sign in"}
        </Button>
      </Form>
    </AuthFrame>
  );
}
