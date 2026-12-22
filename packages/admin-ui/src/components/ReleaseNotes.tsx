import type { ReactNode } from "react";
import type { Release } from "@/lib/releases";
import styles from "./ReleaseNotes.module.css";

type Block = { id: string; kind: "heading" | "text" | "list"; lines: string[] };

function parseBlocks(markdown: string): Block[] {
  const blocks: Block[] = [];
  let open: Block | null = null;
  for (const [index, raw] of markdown.split("\n").entries()) {
    const line = raw.trim();
    const item = line.match(/^[-*•–—]\s+(.*)$/)?.[1];
    if (!line) {
      open = null;
    } else if (item && open?.kind === "list") {
      open.lines.push(item);
    } else if (/^#{1,6}\s/.test(line)) {
      blocks.push({ id: `${index}`, kind: "heading", lines: [line.replace(/^#+\s+/, "")] });
      open = null;
    } else if (!item && open) {
      open.lines[open.lines.length - 1] += ` ${line}`;
    } else {
      open = { id: `${index}`, kind: item ? "list" : "text", lines: [item ?? line] };
      blocks.push(open);
    }
  }
  return blocks;
}

function inline(text: string): ReactNode[] {
  let position = 0;
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((part) => {
    position += part.length;
    if (part.startsWith("**") && part.length > 4)
      return <strong key={position}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("`") && part.length > 2)
      return <code key={position}>{part.slice(1, -1)}</code>;
    return part;
  });
}

export default function ReleaseNotes({ release }: { release: Release }) {
  return (
    <div className={styles.notes}>
      {parseBlocks(release.changes.join("\n\n")).map((block) => {
        if (block.kind === "heading") return <h3 key={block.id}>{inline(block.lines[0])}</h3>;
        if (block.kind === "text") return <p key={block.id}>{inline(block.lines[0])}</p>;
        return (
          <ul key={block.id}>
            {block.lines.map((line) => (
              <li key={line}>{inline(line)}</li>
            ))}
          </ul>
        );
      })}
    </div>
  );
}
