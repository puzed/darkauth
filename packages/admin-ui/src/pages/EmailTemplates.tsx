import {
  ActionBar,
  Button,
  Field,
  Form,
  Input,
  Page,
  PageHeader,
  Section,
  SectionNav,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
} from "@DarkAuth/ui";
import { type FormEvent, useCallback, useState } from "react";
import { useSearchParams } from "react-router";
import PageStatus from "@/components/PageStatus";
import { useResource } from "@/hooks/useResource";
import { attempt } from "@/lib/attempt";
import adminApiService, { type EmailTemplate, type EmailTemplateKey } from "@/services/api";
import styles from "./EmailTemplates.module.css";
import { fillSample, templateDefinitions } from "./emailTemplateDefinitions";

export default function EmailTemplates() {
  const [searchParams, setSearchParams] = useSearchParams();
  const load = useCallback(async () => (await adminApiService.getEmailTemplates()).templates, []);
  const { data: templates, error, reload } = useResource(load);
  const [edits, setEdits] = useState<Partial<Record<EmailTemplateKey, EmailTemplate>>>({});
  const [saving, setSaving] = useState(false);

  if (!templates) return <PageStatus title="Email templates" error={error} onRetry={reload} />;

  const definition =
    templateDefinitions.find(({ key }) => key === searchParams.get("tab")) ??
    templateDefinitions[0];
  const saved = templates[definition.key];
  const template = edits[definition.key] ?? saved;
  const changed = (["subject", "text", "html"] as const).some(
    (part) => template[part] !== saved[part]
  );
  const change = (values: Partial<EmailTemplate>) =>
    setEdits((current) => ({ ...current, [definition.key]: { ...template, ...values } }));
  const discard = () => setEdits((current) => ({ ...current, [definition.key]: undefined }));

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { subject, text, html } = template;
    setSaving(true);
    const succeeded = await attempt(
      () => adminApiService.updateEmailTemplate(definition.key, { subject, text, html }),
      { success: `${definition.label} saved`, failure: "Unable to save the email" }
    );
    if (succeeded) {
      await reload();
      discard();
    }
    setSaving(false);
  };

  return (
    <Page>
      <PageHeader title="Email templates" description="The emails DarkAuth sends to people." />
      <SectionNav
        label="Emails"
        value={definition.key}
        onValueChange={(tab) => setSearchParams({ tab }, { replace: true })}
        items={templateDefinitions.map(({ key, label }) => ({ value: key, label }))}
      >
        <Section title={definition.label} description={definition.description}>
          <Form onSubmit={save}>
            <Field label="Subject" required>
              <Input
                value={template.subject}
                onChange={(event) => change({ subject: event.target.value })}
                disabled={saving}
              />
            </Field>
            <Tabs key={definition.key} defaultValue="html">
              <TabsList aria-label="Message format">
                <TabsTrigger value="html">HTML</TabsTrigger>
                <TabsTrigger value="text">Plain text</TabsTrigger>
              </TabsList>
              <TabsContent value="html">
                <Field label="HTML message">
                  <Textarea
                    rows={10}
                    value={template.html}
                    onChange={(event) => change({ html: event.target.value })}
                    disabled={saving}
                    spellCheck={false}
                    className={styles.code}
                  />
                </Field>
                <h3 className={styles.heading}>Preview</h3>
                <iframe
                  title={`${definition.label} preview`}
                  sandbox=""
                  srcDoc={fillSample(template.html)}
                  className={styles.preview}
                />
              </TabsContent>
              <TabsContent value="text">
                <Field label="Plain text message" hint="For email apps that do not show HTML">
                  <Textarea
                    rows={10}
                    value={template.text}
                    onChange={(event) => change({ text: event.target.value })}
                    disabled={saving}
                    className={styles.code}
                  />
                </Field>
                <h3 className={styles.heading}>Preview</h3>
                <pre className={styles.textPreview}>{fillSample(template.text)}</pre>
              </TabsContent>
            </Tabs>
            <div className={styles.variables}>
              <span>Filled in for you:</span>
              {definition.variables.map((variable) => (
                <code key={variable}>{`{{${variable}}}`}</code>
              ))}
            </div>
            <ActionBar>
              <Button variant="secondary" onClick={discard} disabled={!changed || saving}>
                Discard changes
              </Button>
              <Button type="submit" loading={saving} disabled={!changed}>
                Save changes
              </Button>
            </ActionBar>
          </Form>
        </Section>
      </SectionNav>
    </Page>
  );
}
