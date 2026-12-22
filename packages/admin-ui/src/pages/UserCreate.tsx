import {
  ActionBar,
  Alert,
  Button,
  Disclosure,
  Field,
  Form,
  IconButton,
  Input,
  ItemList,
  Page,
  PageHeader,
  RadioCards,
  Section,
  toast,
} from "@DarkAuth/ui";
import { X } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router";
import BackLink from "@/components/BackLink";
import OrganizationCombobox from "@/components/OrganizationCombobox";
import TemporaryPasswordDialog, {
  type TemporaryPasswordTarget,
} from "@/components/TemporaryPasswordDialog";
import { errorMessage } from "@/lib/attempt";
import adminApiService, { type Organization } from "@/services/api";
import { generatePassword, setUserPassword } from "@/services/passwords";

export default function UserCreate() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [sub, setSub] = useState("");
  const [assignmentMode, setAssignmentMode] = useState<"existing" | "personal">("existing");
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<TemporaryPasswordTarget | null>(null);

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!email.trim()) {
      setError("Enter their email address.");
      return;
    }
    if (assignmentMode === "existing" && organizations.length === 0) {
      setError("Choose at least one organization.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const user = await adminApiService.createUser({
        email: email.trim(),
        name: name.trim(),
        sub: sub.trim() || undefined,
        organizationIds:
          assignmentMode === "existing"
            ? organizations.map((organization) => organization.organizationId)
            : [],
        createPersonalOrganization: assignmentMode === "personal",
      });
      try {
        const password = generatePassword();
        await setUserPassword(user.sub, password);
        setCreated({ name: user.email, password });
      } catch {
        toast({
          title: "User added without a password",
          description: "Set a temporary password from their page.",
          tone: "warning",
        });
        navigate(`/users/${encodeURIComponent(user.sub)}`);
      }
    } catch (createError) {
      setError(errorMessage(createError));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Page narrow>
      <PageHeader
        back={<BackLink to="/users">Users</BackLink>}
        title="Add user"
        description="You get a temporary password to share with them."
      />
      <Form onSubmit={create}>
        {error && <Alert tone="danger">{error}</Alert>}
        <Section title="Person">
          <Field label="Email" required>
            <Input
              name="email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={submitting}
              placeholder="jane@example.com"
              autoComplete="off"
            />
          </Field>
          <Field label="Name" optional>
            <Input
              name="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={submitting}
              placeholder="Jane Doe"
              autoComplete="off"
            />
          </Field>
        </Section>
        <Section title="Organizations">
          <RadioCards
            label="Where they belong"
            hideLabel
            value={assignmentMode}
            onValueChange={setAssignmentMode}
            options={[
              {
                value: "existing",
                label: "Add to organizations",
                hint: "They get the default member roles in each one.",
              },
              {
                value: "personal",
                label: "Create a personal organization",
                hint: "They get a new organization of their own.",
              },
            ]}
          />
          {assignmentMode === "existing" && (
            <>
              <Field label="Organizations" required>
                <OrganizationCombobox
                  value=""
                  placeholder="Add an organization"
                  exclude={organizations.map((organization) => organization.organizationId)}
                  disabled={submitting}
                  onValueChange={(_id, organization) => {
                    if (organization) setOrganizations((current) => [...current, organization]);
                  }}
                />
              </Field>
              {organizations.length > 0 && (
                <ItemList
                  label="Selected organizations"
                  items={organizations.map((organization) => ({
                    key: organization.organizationId,
                    title: organization.name,
                    description: organization.slug,
                    action: (
                      <IconButton
                        label={`Remove ${organization.name}`}
                        onClick={() =>
                          setOrganizations((current) =>
                            current.filter((item) => item !== organization)
                          )
                        }
                      >
                        <X aria-hidden="true" />
                      </IconButton>
                    ),
                  }))}
                />
              )}
            </>
          )}
        </Section>
        <Disclosure title="Advanced">
          <Field
            label="User ID"
            hint="Only needed when moving people from another system. Left empty, one is made for you."
            optional
          >
            <Input
              name="sub"
              value={sub}
              onChange={(event) => setSub(event.target.value)}
              disabled={submitting}
            />
          </Field>
        </Disclosure>
        <ActionBar>
          <Button variant="secondary" asChild>
            <Link to="/users">Cancel</Link>
          </Button>
          <Button type="submit" loading={submitting}>
            Add user
          </Button>
        </ActionBar>
      </Form>
      <TemporaryPasswordDialog target={created} onClose={() => navigate("/users")} />
    </Page>
  );
}
