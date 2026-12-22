import { useEffect, useRef, useState } from "react";
import { Button } from "./Button";
import { Copyable } from "./Data";
import styles from "./TwoFactor.module.css";

export function AuthenticatorSetup({
  provisioningUri,
  secret,
}: {
  provisioningUri: string;
  secret: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [showSecret, setShowSecret] = useState(false);

  useEffect(() => {
    let current = true;
    import("qrcode")
      .then(({ default: QRCode }) => {
        if (current && canvasRef.current) {
          return QRCode.toCanvas(canvasRef.current, provisioningUri, { width: 192, margin: 1 });
        }
      })
      .catch(() => setShowSecret(true));
    return () => {
      current = false;
    };
  }, [provisioningUri]);

  return (
    <div className={styles.setup}>
      <canvas
        ref={canvasRef}
        width={192}
        height={192}
        role="img"
        aria-label="QR code for your authenticator app"
        className={styles.qr}
      />
      <Button variant="link" onClick={() => setShowSecret((value) => !value)}>
        {showSecret ? "Hide secret" : "Can't scan? Show secret"}
      </Button>
      {showSecret && <Copyable value={secret} label="secret" />}
    </div>
  );
}

function downloadCodes(codes: string[]) {
  const url = URL.createObjectURL(new Blob([codes.join("\n")], { type: "text/plain" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "backup-codes.txt";
  document.body.appendChild(link);
  link.click();
  URL.revokeObjectURL(url);
  link.remove();
}

function printCodes(codes: string[]) {
  const printWindow = window.open("", "_blank");
  if (!printWindow) return;
  const list = printWindow.document.createElement("pre");
  list.textContent = codes.join("\n");
  printWindow.document.body.appendChild(list);
  printWindow.focus();
  printWindow.print();
}

export function BackupCodes({ codes }: { codes: string[] }) {
  return (
    <div className={styles.backup}>
      <ul aria-label="Backup codes" className={styles.codes}>
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className={styles.actions}>
        <Button
          variant="secondary"
          size="compact"
          onClick={() => void navigator.clipboard.writeText(codes.join("\n")).catch(() => {})}
        >
          Copy
        </Button>
        <Button variant="secondary" size="compact" onClick={() => downloadCodes(codes)}>
          Download
        </Button>
        <Button variant="secondary" size="compact" onClick={() => printCodes(codes)}>
          Print
        </Button>
      </div>
    </div>
  );
}
