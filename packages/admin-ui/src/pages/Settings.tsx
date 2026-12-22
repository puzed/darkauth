import {
  ActionBar,
  Alert,
  Button,
  Checkbox,
  DetailList,
  Field,
  FieldGrid,
  Form,
  Input,
  Page,
  PageHeader,
  PasswordInput,
  Section,
  SectionNav,
  Select,
  Textarea,
  toast,
} from "@DarkAuth/ui";
import { type FormEvent, type ReactNode, useCallback, useState } from "react";
import { useSearchParams } from "react-router";
import PageStatus from "@/components/PageStatus";
import { useResource } from "@/hooks/useResource";
import { attempt, errorMessage } from "@/lib/attempt";
import { formatDuration } from "@/lib/format";
import adminApiService from "@/services/api";
import styles from "./Settings.module.css";
import {
  isReadOnlySetting,
  otherSettings,
  type SettingField,
  type SettingGroup,
  settingSections,
} from "./settingsCatalog";

type Values = Map<string, unknown>;
type Draft = Record<string, string | boolean>;

const unitSeconds: Record<string, number> = { minutes: 60, seconds: 1 };

function draftValue(field: SettingField, values: Values): string | boolean {
  const value = values.get(field.key) ?? field.fallback;
  if (field.kind === "boolean") return value === true;
  if (field.kind === "json") return JSON.stringify(value ?? {}, null, 2);
  return String(value ?? "");
}

function parseValue(field: SettingField, value: string | boolean): unknown {
  if (typeof value === "boolean") return value;
  if (field.kind === "json") {
    try {
      return JSON.parse(value);
    } catch {
      throw new Error(`${field.label} is not valid JSON.`);
    }
  }
  if (field.kind !== "number") return value;
  const number = Number(value);
  const { min = 0, max = Number.MAX_SAFE_INTEGER } = field;
  if (!value.trim() || !Number.isInteger(number) || number < min || number > max) {
    throw new Error(
      field.max
        ? `${field.label} must be a whole number from ${min} to ${max}.`
        : `${field.label} must be a whole number.`
    );
  }
  return number;
}

function groupNumbers(fields: SettingField[]): SettingField[][] {
  const groups: SettingField[][] = [];
  for (const field of fields) {
    const last = groups.at(-1);
    if (field.kind === "number" && last?.[0].kind === "number") last.push(field);
    else groups.push([field]);
  }
  return groups;
}

function numberHint(field: SettingField, value: string): string | undefined {
  const seconds = Number(value) * (unitSeconds[field.unit ?? ""] ?? 0);
  if (seconds < 7200) return field.hint;
  return [formatDuration(seconds), field.hint].filter(Boolean).join(". ");
}

function SettingControl({
  field,
  value,
  onChange,
  disabled,
}: {
  field: SettingField;
  value: string | boolean;
  onChange: (value: string | boolean) => void;
  disabled: boolean;
}) {
  if (field.kind === "boolean") {
    return (
      <Checkbox
        label={field.label}
        hint={field.hint}
        checked={value === true}
        disabled={disabled}
        onCheckedChange={onChange}
      />
    );
  }
  const text = String(value);
  if (field.kind === "number") {
    return (
      <Field
        label={field.unit ? `${field.label} (${field.unit})` : field.label}
        hint={numberHint(field, text)}
        className={styles.number}
      >
        <Input
          type="number"
          min={field.min}
          max={field.max}
          value={text}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
        />
      </Field>
    );
  }
  if (field.kind === "choice") {
    const options = field.options ?? [];
    return (
      <Field label={field.label} hint={field.hint}>
        <Select
          value={text}
          onValueChange={onChange}
          disabled={disabled}
          options={
            text && !options.some((option) => option.value === text)
              ? [...options, { value: text, label: text }]
              : options
          }
        />
      </Field>
    );
  }
  if (field.kind === "json") {
    return (
      <Field label={field.label} hint={field.hint}>
        <Textarea
          rows={Math.min(16, text.split("\n").length + 1)}
          value={text}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          spellCheck={false}
          className={styles.code}
        />
      </Field>
    );
  }
  return (
    <Field label={field.label} hint={field.hint}>
      {field.kind === "password" ? (
        <PasswordInput
          value={text}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          autoComplete="new-password"
        />
      ) : (
        <Input
          value={text}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
        />
      )}
    </Field>
  );
}

function SettingsGroup({
  group,
  values,
  readOnly,
  onSaved,
  children,
}: {
  group: SettingGroup;
  values: Values;
  readOnly: boolean;
  onSaved: () => Promise<void>;
  children?: ReactNode;
}) {
  const [edits, setEdits] = useState<Draft>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const changed = group.fields.filter(
    (field) => field.key in edits && edits[field.key] !== draftValue(field, values)
  );

  const renderField = (field: SettingField) => (
    <SettingControl
      key={field.key}
      field={field}
      value={edits[field.key] ?? draftValue(field, values)}
      onChange={(value) => setEdits((current) => ({ ...current, [field.key]: value }))}
      disabled={readOnly || saving}
    />
  );

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const updates = changed
        .map((field) => ({
          key: field.key,
          value: parseValue(field, edits[field.key] ?? ""),
        }))
        .sort((a, b) => Number(a.value === true) - Number(b.value === true));
      for (const update of updates) {
        await adminApiService.updateSetting(update.key, update.value);
      }
      toast({ title: `${group.title} saved`, tone: "success" });
      await onSaved();
      setEdits({});
    } catch (saveError) {
      setError(errorMessage(saveError));
      await onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Section title={group.title} description={group.description}>
      <Form onSubmit={save}>
        {error && <Alert tone="danger">{error}</Alert>}
        {groupNumbers(group.fields).map((fields) =>
          fields.length > 1 ? (
            <FieldGrid key={fields[0].key}>{fields.map(renderField)}</FieldGrid>
          ) : (
            fields.map(renderField)
          )
        )}
        {!readOnly && (
          <ActionBar>
            {children}
            <Button type="submit" loading={saving} disabled={changed.length === 0}>
              Save changes
            </Button>
          </ActionBar>
        )}
      </Form>
    </Section>
  );
}

export default function Settings() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [sendingTest, setSendingTest] = useState(false);
  const load = useCallback(async () => {
    const [{ settings }, session] = await Promise.all([
      adminApiService.getSettings(),
      adminApiService.getAdminSession(),
    ]);
    return { settings, readOnly: session.role !== "write" };
  }, []);
  const { data, error, reload } = useResource(load);

  if (!data) return <PageStatus title="Settings" error={error} onRetry={reload} />;
  const { settings, readOnly } = data;
  const values: Values = new Map(settings.map((setting) => [setting.key, setting.value]));

  const others = otherSettings(settings);
  const fixed = settings.filter(isReadOnlySetting);
  const sections = [
    ...settingSections.map((section) => ({
      ...section,
      groups: section.groups
        .map((group) => ({
          ...group,
          fields: group.fields.filter(
            (field) => values.has(field.key) || field.fallback !== undefined
          ),
        }))
        .filter((group) => group.fields.length > 0),
    })),
    ...(others.length > 0 || fixed.length > 0
      ? [
          {
            value: "other",
            label: "Other",
            groups: others.length > 0 ? [{ title: "Other settings", fields: others }] : [],
          },
        ]
      : []),
  ].filter((section) => section.groups.length > 0 || section.value === "other");
  const active =
    sections.find((section) => section.value === searchParams.get("section")) ?? sections[0];

  const sendTestEmail = async () => {
    setSendingTest(true);
    await attempt(() => adminApiService.sendSettingsTestEmail(), {
      success: "Test email sent to your admin address",
      failure: "Unable to send the test email",
    });
    setSendingTest(false);
  };

  return (
    <Page>
      <PageHeader title="Settings" description="How this server signs people in." />
      {readOnly && (
        <Alert tone="info">You have read-only access, so you cannot change these.</Alert>
      )}
      <SectionNav
        label="Settings sections"
        value={active?.value ?? "accounts"}
        onValueChange={(section) => setSearchParams({ section }, { replace: true })}
        items={sections.map(({ value, label }) => ({ value, label }))}
      >
        {active?.groups.map((group) => (
          <SettingsGroup
            key={`${active.value}-${group.title}`}
            group={group}
            values={values}
            readOnly={readOnly}
            onSaved={reload}
          >
            {active.value === "email" && (
              <Button
                variant="secondary"
                onClick={sendTestEmail}
                loading={sendingTest}
                disabled={values.get("email.smtp.enabled") !== true}
              >
                Send test email
              </Button>
            )}
          </SettingsGroup>
        ))}
        {active?.value === "other" && fixed.length > 0 && (
          <Section title="Set by the server" description="These cannot be changed here.">
            <DetailList
              items={fixed.map((setting) => ({
                label: setting.name?.trim() || setting.key,
                value: setting.key.endsWith("_seconds")
                  ? formatDuration(Number(setting.value))
                  : typeof setting.value === "boolean"
                    ? setting.value
                      ? "On"
                      : "Off"
                    : String(setting.value),
              }))}
            />
          </Section>
        )}
      </SectionNav>
    </Page>
  );
}
