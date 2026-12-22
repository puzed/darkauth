import { setThemePreference, useTheme } from "@DarkAuth/ui/theme";
import { Moon, Sun } from "lucide-react";
import { getBrandLogoUrl, getBrandTitle } from "@/lib/branding";
import styles from "../Login.module.css";

interface AuthFrameProps {
  title: string;
  description: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export default function AuthFrame({ title, description, children, footer }: AuthFrameProps) {
  const mode = useTheme();

  return (
    <div className={styles.container}>
      <div className={styles.card}>
        <div className={styles.themeToggle}>
          <button
            type="button"
            aria-label="Toggle theme"
            className={styles.themeToggleBtn}
            onClick={() => setThemePreference(mode === "dark" ? "light" : "dark")}
            title={mode === "dark" ? "Dark" : "Light"}
          >
            {mode === "dark" ? <Moon size={16} /> : <Sun size={16} />}
          </button>
        </div>
        <div className={styles.header}>
          <div className={styles.brandWrap}>
            <div className={styles.brand}>
              <img src={getBrandLogoUrl()} alt={getBrandTitle()} />
            </div>
          </div>
          <div className={styles.title}>{title}</div>
          <p className={styles.description}>{description}</p>
        </div>
        <div className={styles.content}>{children}</div>
        {footer && <div className={styles.footer}>{footer}</div>}
      </div>
    </div>
  );
}
