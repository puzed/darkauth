import { setThemePreference, useTheme } from "../src/theme";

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

export default function Gallery() {
  const next = useTheme() === "light" ? "dark" : "light";

  return (
    <main
      style={{ width: "var(--da-page-rail)", margin: "0 auto", padding: "var(--da-space-8) 0" }}
    >
      <h1>DarkAuth UI kit</h1>
      <button type="button" onClick={() => setThemePreference(next)}>
        Switch to {next} mode
      </button>
      <h2>Colour</h2>
      <ul style={{ display: "flex", flexWrap: "wrap", gap: "1rem", padding: 0, listStyle: "none" }}>
        {colors.map((name) => (
          <li key={name} style={{ width: 140, fontSize: "var(--da-font-xs)" }}>
            <div
              style={{
                height: 56,
                border: "1px solid var(--da-color-border)",
                borderRadius: "var(--da-radius-md)",
                background: `var(--da-color-${name})`,
              }}
            />
            {name}
          </li>
        ))}
      </ul>
      <h2>Type</h2>
      {sizes.map((size) => (
        <p key={size} style={{ fontSize: `var(--da-font-${size})`, margin: "0 0 0.5rem" }}>
          Sign in with your passkey ({size})
        </p>
      ))}
    </main>
  );
}
