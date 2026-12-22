import {
  type BrandingColors,
  brandingCssVariables,
  getSemanticBrandingColorDefaults,
} from "@DarkAuth/branding";
import { KeyRound, Laptop, LayoutGrid, Pencil, Plus, Shield, Trash2, User } from "lucide-react";
import { useEffect, useState } from "react";
import {
  AccountMenu,
  ActionBar,
  Alert,
  AppShell,
  AuthShell,
  Badge,
  Button,
  CellText,
  Checkbox,
  CodeInput,
  ColorInput,
  type Column,
  Combobox,
  ConfirmProvider,
  Copyable,
  DataTable,
  DetailList,
  Dialog,
  Disclosure,
  EmptyState,
  Field,
  FieldGrid,
  FileInput,
  Form,
  Input,
  LoadingState,
  Page,
  PageHeader,
  Pagination,
  PasswordInput,
  RadioCards,
  RowMenu,
  Section,
  SegmentedControl,
  Select,
  type SortOrder,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  ThemeSwitch,
  Toaster,
  Toolbar,
  toast,
  useConfirm,
  useTheme,
} from "../src";
import styles from "./Gallery.module.css";

const brand = { title: "DarkAuth", logoUrl: "./logo.svg", tagline: "UI kit" };
const pages = [
  { key: "foundations", label: "Foundations", icon: <LayoutGrid aria-hidden="true" /> },
  { key: "actions", label: "Actions", icon: <Plus aria-hidden="true" /> },
  { key: "forms", label: "Forms", icon: <Pencil aria-hidden="true" /> },
  { key: "feedback", label: "Feedback", icon: <Shield aria-hidden="true" /> },
  { key: "data", label: "Data", icon: <Laptop aria-hidden="true" /> },
  { key: "sign-in", label: "Sign-in frame", icon: <KeyRound aria-hidden="true" /> },
];
const colors = [
  "page",
  "surface",
  "surface-raised",
  "border",
  "input-border",
  "text",
  "text-muted",
  "action",
  "selection-bg",
  "success",
  "success-bg",
  "warning",
  "warning-bg",
  "danger",
  "danger-bg",
];
const sizes = ["2xl", "xl", "lg", "md", "sm", "xs"];
const tones = ["neutral", "info", "success", "warning", "danger"] as const;

function Foundations() {
  return (
    <Page>
      <PageHeader title="Foundations" description="Colour, type and spacing shared by both apps." />
      <Section title="Colour">
        <ul className={styles.swatches}>
          {colors.map((name) => (
            <li key={name}>
              <span style={{ background: `var(--da-color-${name})` }} />
              {name}
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Type">
        {sizes.map((size) => (
          <div key={size} style={{ fontSize: `var(--da-font-${size})` }}>
            Sign in with your passkey ({size})
          </div>
        ))}
      </Section>
    </Page>
  );
}

function Actions() {
  const [open, setOpen] = useState(false);
  const confirm = useConfirm();
  const remove = async () => {
    const confirmed = await confirm({
      title: "Remove this passkey?",
      description: "You will no longer be able to sign in with it.",
      confirmLabel: "Remove passkey",
      danger: true,
    });
    if (confirmed) toast({ title: "Passkey removed" });
  };
  return (
    <Page>
      <PageHeader
        title="Actions"
        description="Buttons, menus and dialogs."
        actions={<Button icon={<Plus aria-hidden="true" />}>Add user</Button>}
      />
      <Section title="Buttons">
        <div className={styles.row}>
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Button variant="authorize">Authorize</Button>
        </div>
        <div className={styles.row}>
          <Button size="compact">Compact</Button>
          <Button loading>Saving</Button>
          <Button disabled>Disabled</Button>
          <RowMenu
            label="Actions for Ada"
            items={[
              {
                key: "edit",
                label: "Edit",
                icon: <Pencil aria-hidden="true" />,
                onSelect: () => toast({ title: "Edit chosen" }),
              },
              {
                key: "delete",
                label: "Delete",
                icon: <Trash2 aria-hidden="true" />,
                danger: true,
                separated: true,
                onSelect: remove,
              },
            ]}
          />
        </div>
      </Section>
      <Section title="Dialogs">
        <div className={styles.row}>
          <Button variant="secondary" onClick={() => setOpen(true)}>
            Open dialog
          </Button>
          <Button variant="secondary" onClick={remove}>
            Ask to confirm
          </Button>
        </div>
      </Section>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Invite a member"
        description="They will get an email with a link to join."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => setOpen(false)}>Send invite</Button>
          </>
        }
      >
        <Field label="Email">
          <Input type="email" />
        </Field>
      </Dialog>
    </Page>
  );
}

function Forms() {
  const [role, setRole] = useState("member");
  const [checked, setChecked] = useState(true);
  const [organization, setOrganization] = useState("acme");
  const [kind, setKind] = useState("web");
  const [color, setColor] = useState("#6600cc");
  const [person, setPerson] = useState("");
  return (
    <Page>
      <PageHeader
        title="Forms"
        description="Every control gets its label, hint and error from Field."
      />
      <Section title="Fields">
        <Form onSubmit={(event) => event.preventDefault()}>
          <FieldGrid>
            <Field label="Name" hint="Shown to other members">
              <Input defaultValue="Ada Lovelace" />
            </Field>
            <Field label="Email" error="Enter an email address, like name@example.com" required>
              <Input type="email" defaultValue="ada@" />
            </Field>
            <Field label="Password">
              <PasswordInput autoComplete="new-password" />
            </Field>
            <Field label="Role">
              <Select
                value={role}
                onValueChange={setRole}
                options={[
                  { value: "member", label: "Member" },
                  { value: "admin", label: "Administrator" },
                ]}
              />
            </Field>
            <Field label="Verification code">
              <CodeInput />
            </Field>
            <Field label="Client ID" hint="Cannot be changed">
              <Input readOnly value="demo-client" />
            </Field>
          </FieldGrid>
          <Field label="Owner">
            <Combobox
              value={person}
              onValueChange={setPerson}
              placeholder="Choose a person"
              searchLabel="Search people"
              emptyLabel="No people match"
              options={people.map(({ id, name, email }) => ({
                value: id,
                label: name,
                detail: email,
              }))}
            />
          </Field>
          <div className={styles.row}>
            <ColorInput label="Brand color" value={color} onValueChange={setColor} />
            <FileInput accept="image/*" onFile={(file) => toast({ title: file.name })}>
              Choose logo
            </FileInput>
          </div>
          <Disclosure title="Advanced" description="Settings most people never change">
            Hidden until someone asks for it.
          </Disclosure>
          <Field label="Notes" optional>
            <Textarea />
          </Field>
          <Checkbox
            label="Require two-factor authentication"
            hint="Members set it up the next time they sign in"
            checked={checked}
            onCheckedChange={setChecked}
          />
          <ActionBar>
            <Button variant="secondary">Cancel</Button>
            <Button type="submit">Save changes</Button>
          </ActionBar>
        </Form>
      </Section>
      <Section title="Choices">
        <RadioCards
          label="Organization"
          value={organization}
          onValueChange={setOrganization}
          options={[
            { value: "acme", label: "Acme Ltd", hint: "Administrator" },
            { value: "personal", label: "Personal", hint: "Owner" },
          ]}
        />
        <div>
          <SegmentedControl
            label="Client type"
            value={kind}
            onValueChange={setKind}
            options={[
              { value: "web", label: "Web" },
              { value: "native", label: "Native" },
              { value: "server", label: "Server" },
            ]}
          />
        </div>
      </Section>
    </Page>
  );
}

function Feedback() {
  return (
    <Page>
      <PageHeader title="Feedback" description="Messages, status and waiting." />
      <Section title="Alerts">
        {tones.map((tone) => (
          <Alert key={tone} tone={tone} title={`A ${tone} message`}>
            Says what happened and what to do next.
          </Alert>
        ))}
      </Section>
      <Section title="Badges">
        <div className={styles.row}>
          {tones.map((tone) => (
            <Badge key={tone} tone={tone}>
              {tone}
            </Badge>
          ))}
        </div>
      </Section>
      <Section title="Toasts">
        <div className={styles.row}>
          <Button variant="secondary" onClick={() => toast({ title: "Changes saved" })}>
            Show success
          </Button>
          <Button
            variant="secondary"
            onClick={() =>
              toast({ title: "Could not save", description: "Try again.", tone: "danger" })
            }
          >
            Show error
          </Button>
        </div>
      </Section>
      <Section title="Empty and loading">
        <EmptyState
          icon={<Laptop aria-hidden="true" />}
          title="No trusted browsers"
          action={<Button variant="secondary">Trust this browser</Button>}
        >
          Trusted browsers can unlock your encrypted apps.
        </EmptyState>
        <LoadingState label="Loading browsers" />
      </Section>
    </Page>
  );
}

type Person = { id: string; name: string; email: string; status: "Active" | "Invited" };
const people: Person[] = [
  { id: "1", name: "Ada Lovelace", email: "ada@example.com", status: "Active" },
  { id: "2", name: "Alan Turing", email: "alan@example.com", status: "Active" },
  { id: "3", name: "Grace Hopper", email: "grace@example.com", status: "Invited" },
];
const personColumns: Array<Column<Person>> = [
  {
    key: "name",
    header: "Name",
    sortable: true,
    cell: (person) => <CellText title={person.name} detail={person.email} />,
  },
  {
    key: "status",
    header: "Status",
    cell: (person) => (
      <Badge tone={person.status === "Active" ? "success" : "neutral"}>{person.status}</Badge>
    ),
  },
];

function Data() {
  const [search, setSearch] = useState("");
  const [order, setOrder] = useState<SortOrder>("asc");
  const [page, setPage] = useState(1);
  const rows = people
    .filter((person) => person.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name) * (order === "asc" ? 1 : -1));
  return (
    <Page>
      <PageHeader title="Data" count={people.length} description="Lists, details and tabs." />
      <Toolbar search={search} onSearchChange={setSearch} searchLabel="Search people" />
      <Section title="People" flush>
        <DataTable
          label="People"
          columns={personColumns}
          rows={rows}
          rowKey={(person) => person.id}
          sortBy="name"
          sortOrder={order}
          onSort={() => setOrder(order === "asc" ? "desc" : "asc")}
          actions={(person) => (
            <RowMenu
              label={`Actions for ${person.name}`}
              items={[
                { key: "edit", label: "Edit", onSelect: () => toast({ title: person.name }) },
              ]}
            />
          )}
          empty={<EmptyState title="No people match your search" />}
        />
      </Section>
      <Pagination page={page} totalPages={3} total={42} onPageChange={setPage} />
      <Section title="Loading list" flush>
        <DataTable
          label="Loading people"
          columns={personColumns}
          rows={[]}
          rowKey={(p) => p.id}
          loading
        />
      </Section>
      <Section title="Details">
        <DetailList
          items={[
            { label: "Name", value: "Demo client" },
            {
              label: "Client ID",
              value: <Copyable label="client ID" value="demo-public-client" />,
            },
          ]}
        />
      </Section>
      <Section title="Tabs">
        <Tabs defaultValue="members">
          <TabsList aria-label="Organization">
            <TabsTrigger value="members">Members</TabsTrigger>
            <TabsTrigger value="invites">Invites</TabsTrigger>
          </TabsList>
          <TabsContent value="members">Three members.</TabsContent>
          <TabsContent value="invites">One invite.</TabsContent>
        </Tabs>
      </Section>
    </Page>
  );
}

function SignIn() {
  return (
    <AuthShell
      brand={brand}
      title="Welcome back"
      description="Sign in to continue"
      footer={
        <>
          No account?{" "}
          <Button variant="link" asChild>
            <a href="#foundations">Leave this frame</a>
          </Button>
        </>
      }
    >
      <Form onSubmit={(event) => event.preventDefault()}>
        <Field label="Email">
          <Input type="email" autoComplete="email" />
        </Field>
        <Field label="Password">
          <PasswordInput autoComplete="current-password" />
        </Field>
        <Button type="submit" fullWidth>
          Continue
        </Button>
        <Button variant="secondary" fullWidth icon={<KeyRound aria-hidden="true" />}>
          Sign in with passkey
        </Button>
      </Form>
    </AuthShell>
  );
}

function BrandControl() {
  const theme = useTheme();
  const [colorsByUser, setColorsByUser] = useState<BrandingColors>({});
  useEffect(() => {
    const variables = brandingCssVariables(colorsByUser, theme);
    for (const [name, value] of Object.entries(variables)) {
      document.documentElement.style.setProperty(name, value);
    }
  }, [colorsByUser, theme]);
  return (
    <label className={styles.brandControl}>
      Brand colour
      <input
        type="color"
        value={colorsByUser.brandColor ?? getSemanticBrandingColorDefaults(theme).brandColor}
        onChange={(event) => setColorsByUser({ brandColor: event.target.value })}
      />
    </label>
  );
}

const screens: Record<string, () => React.JSX.Element> = {
  foundations: Foundations,
  actions: Actions,
  forms: Forms,
  feedback: Feedback,
  data: Data,
};

export default function Gallery() {
  const [current, setCurrent] = useState(() => window.location.hash.slice(1) || "foundations");
  useEffect(() => {
    const update = () => setCurrent(window.location.hash.slice(1) || "foundations");
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  if (current === "sign-in") return <SignIn />;
  const Screen = screens[current] ?? Foundations;

  return (
    <ConfirmProvider>
      <AppShell
        layout="sidebar"
        brand={brand}
        groups={[
          {
            label: "Components",
            items: pages.map((page) => ({ ...page, active: page.key === current })),
          },
        ]}
        renderLink={(item, { children, ...props }) => (
          <a href={`#${item.key}`} {...props}>
            {children}
          </a>
        )}
        controls={
          <>
            <BrandControl />
            <ThemeSwitch />
          </>
        }
        account={
          <AccountMenu
            name="Ada Lovelace"
            detail="ada@example.com"
            items={[
              {
                key: "profile",
                label: "Profile",
                icon: <User aria-hidden="true" />,
                onSelect: () => toast({ title: "Profile chosen" }),
              },
            ]}
          />
        }
      >
        <Screen />
      </AppShell>
      <Toaster />
    </ConfirmProvider>
  );
}
