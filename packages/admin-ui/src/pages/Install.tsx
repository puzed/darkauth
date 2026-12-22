import {
  Alert,
  Button,
  Checkbox,
  Field,
  FieldGrid,
  Form,
  Input,
  LoadingScreen,
  LoadingState,
  PasswordInput,
  RadioCards,
} from "@DarkAuth/ui";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router";
import AuthFrame from "@/components/AuthFrame";
import adminOpaqueService, { type AdminOpaqueRegistrationState } from "@/services/opaque";
import styles from "./Install.module.css";

interface InstallData {
  adminEmail: string;
  adminName: string;
  adminPassword: string;
  selfRegistrationEnabled: boolean;
}

interface InstallEmailData {
  from: string;
  transport: string;
  smtpHost: string;
  smtpPort: string;
  smtpUser: string;
  smtpPassword: string;
}

export default function Install() {
  const [stage, setStage] = useState<"checking" | "form" | "installing" | "restarting" | "error">(
    "checking"
  );
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const [formData, setFormData] = useState<InstallData>({
    adminEmail: "",
    adminName: "",
    adminPassword: "",
    selfRegistrationEnabled: false,
  });
  const [emailData, setEmailData] = useState<InstallEmailData>({
    from: "",
    transport: "smtp",
    smtpHost: "",
    smtpPort: "587",
    smtpUser: "",
    smtpPassword: "",
  });
  const [opaqueState, setOpaqueState] = useState<AdminOpaqueRegistrationState | null>(null);
  const [dbMode, setDbMode] = useState<"remote" | "pglite">("remote");
  const [postgresUri, setPostgresUri] = useState<string>("");
  const [pgliteDir, setPgliteDir] = useState<string>("./data/pglite");

  const check = useCallback(async () => {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const token = urlParams.get("token");
      if (!token) {
        setError("Installation token is missing from URL");
        setStage("error");
        return;
      }
      const r = await fetch(`/api/install?token=${encodeURIComponent(token)}`);
      if (r.status === 403) {
        setError("Invalid or expired installation token");
        setStage("error");
        return;
      }
      if (r.ok) {
        const data = await r.json();
        const prefillEmail = data?.prefill?.email || {};
        const prefillPort =
          typeof prefillEmail.smtpPort === "number" && prefillEmail.smtpPort > 0
            ? String(prefillEmail.smtpPort)
            : "587";
        setEmailData({
          from: typeof prefillEmail.from === "string" ? prefillEmail.from : "",
          transport: typeof prefillEmail.transport === "string" ? prefillEmail.transport : "smtp",
          smtpHost: typeof prefillEmail.smtpHost === "string" ? prefillEmail.smtpHost : "",
          smtpPort: prefillPort,
          smtpUser: typeof prefillEmail.smtpUser === "string" ? prefillEmail.smtpUser : "",
          smtpPassword:
            typeof prefillEmail.smtpPassword === "string" ? prefillEmail.smtpPassword : "",
        });
        setStage("form");
      } else setStage("error");
    } catch {
      setError("Failed to connect to admin server");
      setStage("error");
    }
  }, []);

  useEffect(() => {
    check();
  }, [check]);

  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const onEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setEmailData((prev) => ({ ...prev, [name]: value }));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const token = urlParams.get("token") || "";
      if (!formData.adminEmail || !formData.adminName || !formData.adminPassword) {
        throw new Error("Name, email and password are required");
      }

      if (dbMode === "remote" && !postgresUri) throw new Error("Enter Postgres URI");
      const regStart = await adminOpaqueService.startRegistration(formData.adminPassword);
      setOpaqueState(regStart.state);

      const startRes = await fetch("/api/install/opaque/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          email: formData.adminEmail,
          name: formData.adminName,
          request: regStart.request,
          dbMode,
          postgresUri: dbMode === "remote" ? postgresUri : undefined,
          pgliteDir: dbMode === "pglite" ? pgliteDir : undefined,
        }),
      });
      const startJson = await startRes.json();
      if (!startRes.ok) throw new Error(startJson.error || `HTTP ${startRes.status}`);

      const regFinish = await adminOpaqueService.finishRegistration(
        startJson.message,
        startJson.serverPublicKey,
        regStart.state,
        formData.adminEmail
      );

      const finRes = await fetch("/api/install/opaque/finish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          email: formData.adminEmail,
          name: formData.adminName,
          record: regFinish.request,
        }),
      });
      const finJson = await finRes.json();
      if (!finRes.ok) throw new Error(finJson.error || `HTTP ${finRes.status}`);

      const r = await fetch("/api/install/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adminEmail: formData.adminEmail,
          adminName: formData.adminName,
          selfRegistrationEnabled: formData.selfRegistrationEnabled,
          email: {
            from: emailData.from.trim(),
            transport: emailData.transport.trim() || "smtp",
            smtpHost: emailData.smtpHost.trim(),
            smtpPort: Number(emailData.smtpPort) || undefined,
            smtpUser: emailData.smtpUser.trim(),
            smtpPassword: emailData.smtpPassword,
          },
          token,
        }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);

      try {
        localStorage.setItem("da_install_success", "1");
      } catch {}

      if (data.serverWillRestart) {
        setStage("restarting");

        setTimeout(() => {
          const checkServer = async () => {
            try {
              const healthRes = await fetch("/api/health", { method: "HEAD" });
              if (healthRes.ok) {
                await new Promise((r) => setTimeout(r, 1000));
                navigate("/");
              } else {
                setTimeout(checkServer, 1000);
              }
            } catch {
              setTimeout(checkServer, 1000);
            }
          };
          checkServer();
        }, 3000);
      } else {
        navigate("/");
      }
      return;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Installation failed");
    } finally {
      if (opaqueState) {
        adminOpaqueService.clearState(opaqueState);
      }
      setLoading(false);
    }
  };

  if (stage === "checking") return <LoadingScreen label="Checking installation status" />;

  if (stage === "restarting") {
    return (
      <AuthFrame title="Installed successfully">
        <LoadingState label="Server is restarting" />
        <Alert>The server is restarting. You will be redirected automatically.</Alert>
      </AuthFrame>
    );
  }

  if (stage === "error") {
    return (
      <AuthFrame title="Install link invalid">
        <Alert tone="danger">{error || "The install link could not be checked."}</Alert>
        <p>Use the link printed in the server console and try again.</p>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame wide title="Install DarkAuth" description="Complete the setup to start your server.">
      <Form onSubmit={submit}>
        <fieldset className={styles.group}>
          <legend>Admin user</legend>
          <Field label="Name" required>
            <Input
              name="adminName"
              value={formData.adminName}
              onChange={onChange}
              disabled={loading}
              placeholder="Your full name"
              autoComplete="section-admin name"
            />
          </Field>
          <Field label="Email" required>
            <Input
              name="adminEmail"
              value={formData.adminEmail}
              onChange={onChange}
              disabled={loading}
              type="email"
              placeholder="admin@yourcompany.com"
              autoComplete="section-admin username"
            />
          </Field>
          <Field label="Password" required>
            <PasswordInput
              name="adminPassword"
              value={formData.adminPassword}
              onChange={onChange}
              disabled={loading}
              placeholder="Choose a strong password"
              autoComplete="section-admin new-password"
            />
          </Field>
        </fieldset>
        <fieldset className={styles.group}>
          <legend>Database</legend>
          <RadioCards
            label="Storage engine"
            name="dbMode"
            value={dbMode}
            onValueChange={setDbMode}
            options={[
              {
                value: "remote",
                label: "Remote Postgres",
                hint: "External PostgreSQL instance",
                disabled: loading,
              },
              {
                value: "pglite",
                label: "Embedded PGLite",
                hint: "Local file-based storage",
                disabled: loading,
              },
            ]}
          />
          {dbMode === "remote" ? (
            <Field label="Postgres URI" required>
              <Input
                value={postgresUri}
                onChange={(event) => setPostgresUri(event.target.value)}
                placeholder="postgresql://user:pass@host:5432/dbname"
                disabled={loading}
              />
            </Field>
          ) : (
            <Field label="PGLite directory">
              <Input
                value={pgliteDir}
                onChange={(event) => setPgliteDir(event.target.value)}
                placeholder="./data/pglite"
                disabled={loading}
              />
            </Field>
          )}
        </fieldset>
        <fieldset className={styles.group}>
          <legend>Email (optional)</legend>
          <Field label="From address">
            <Input
              name="from"
              value={emailData.from}
              onChange={onEmailChange}
              disabled={loading}
              placeholder="no-reply@example.com"
              autoComplete="section-smtp email"
            />
          </Field>
          <FieldGrid>
            <Field label="SMTP host">
              <Input
                name="smtpHost"
                value={emailData.smtpHost}
                onChange={onEmailChange}
                disabled={loading}
                placeholder="smtp.example.com"
                autoComplete="off"
              />
            </Field>
            <Field label="Port">
              <Input
                name="smtpPort"
                value={emailData.smtpPort}
                onChange={onEmailChange}
                disabled={loading}
                inputMode="numeric"
                placeholder="587"
                autoComplete="off"
              />
            </Field>
            <Field label="SMTP user">
              <Input
                name="smtpUser"
                value={emailData.smtpUser}
                onChange={onEmailChange}
                disabled={loading}
                placeholder="smtp-user"
                autoComplete="section-smtp username"
              />
            </Field>
            <Field label="SMTP password">
              <PasswordInput
                name="smtpPassword"
                value={emailData.smtpPassword}
                onChange={onEmailChange}
                disabled={loading}
                placeholder="SMTP password"
                autoComplete="section-smtp current-password"
              />
            </Field>
          </FieldGrid>
        </fieldset>
        <Checkbox
          label="Self-registration"
          hint="Allow people to sign up from the login page"
          checked={formData.selfRegistrationEnabled}
          onCheckedChange={(checked) =>
            setFormData((prev) => ({ ...prev, selfRegistrationEnabled: checked }))
          }
          disabled={loading}
        />
        {error && <Alert tone="danger">{error}</Alert>}
        <Button type="submit" fullWidth loading={loading}>
          {loading ? "Installing..." : "Complete installation"}
        </Button>
      </Form>
    </AuthFrame>
  );
}
