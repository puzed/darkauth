import { Badge, Button, CellText, type Column, EmptyState, useConfirm } from "@DarkAuth/ui";
import { KeySquare, RefreshCw } from "lucide-react";
import { useState } from "react";
import ListPage from "@/components/ListPage";
import { type ListQuery, usePagedList } from "@/hooks/usePagedList";
import { attempt } from "@/lib/attempt";
import { downloadFile } from "@/lib/download";
import { formatDate } from "@/lib/format";
import adminApiService, { type JwksInfo } from "@/services/api";

type SigningKey = JwksInfo["keys"][number];

async function loadKeys({ page, limit, search, sortBy, sortOrder }: ListQuery) {
  const { keys } = await adminApiService.getJwks();
  const term = search?.toLowerCase() ?? "";
  const direction = sortOrder === "asc" ? 1 : -1;
  const value = (key: SigningKey) => String(key[sortBy as keyof SigningKey] ?? "").toLowerCase();
  const matching = keys
    .filter((key) =>
      [key.kid, key.alg, key.kty, key.use].some((part) => part.toLowerCase().includes(term))
    )
    .sort((a, b) => value(a).localeCompare(value(b)) * direction);
  return {
    rows: matching.slice((page - 1) * limit, page * limit),
    pagination: {
      page,
      total: matching.length,
      totalPages: Math.max(1, Math.ceil(matching.length / limit)),
    },
  };
}

function exportKey({ kid, alg, use, kty, crv, x, y }: SigningKey) {
  downloadFile(
    new Blob([JSON.stringify({ kid, alg, use, kty, crv, x, y }, null, 2)], {
      type: "application/json",
    }),
    `darkauth-jwk-${kid}.json`
  );
}

const columns: Array<Column<SigningKey>> = [
  {
    key: "kid",
    header: "Key ID",
    sortable: true,
    cell: (key) => <CellText title={<code>{key.kid}</code>} />,
  },
  {
    key: "status",
    header: "Status",
    cell: (key) =>
      key.rotatedAt ? <Badge>Retired</Badge> : <Badge tone="success">Signing now</Badge>,
  },
  {
    key: "alg",
    header: "Algorithm",
    sortable: true,
    cell: (key) => [key.alg, key.crv].filter(Boolean).join(" / "),
  },
  {
    key: "createdAt",
    header: "Created",
    sortable: true,
    secondary: true,
    cell: (key) => formatDate(key.createdAt),
  },
];

export default function Keys() {
  const confirm = useConfirm();
  const list = usePagedList(loadKeys, { sortBy: "createdAt", sortOrder: "desc" });
  const [rotating, setRotating] = useState(false);

  const rotate = async () => {
    const confirmed = await confirm({
      title: "Rotate the signing key?",
      description:
        "New tokens are signed with a new key straight away. Apps that keep their own copy of the old key reject new tokens until they fetch the keys again.",
      confirmLabel: "Rotate key",
    });
    if (!confirmed) return;
    setRotating(true);
    const rotated = await attempt(() => adminApiService.rotateJwks(), {
      success: "Signing key rotated",
      failure: "Unable to rotate the signing key",
    });
    setRotating(false);
    if (rotated) list.reload();
  };

  return (
    <ListPage
      title="Signing keys"
      description="Apps use these keys to check that a token really came from this server."
      noun="signing keys"
      actions={
        <Button
          variant="secondary"
          icon={<RefreshCw aria-hidden="true" />}
          onClick={rotate}
          loading={rotating}
        >
          Rotate key
        </Button>
      }
      list={list}
      columns={columns}
      rowKey={(key) => key.kid}
      rowLabel={(key) => key.kid}
      rowActions={(key) => [
        { key: "export", label: "Download public key", onSelect: () => exportKey(key) },
        {
          key: "copy",
          label: "Copy key ID",
          onSelect: () =>
            void attempt(() => navigator.clipboard.writeText(key.kid), {
              success: "Key ID copied",
              failure: "Unable to copy",
            }),
        },
      ]}
      empty={<EmptyState icon={<KeySquare />} title="No signing keys" />}
    />
  );
}
