import { ConfirmProvider, Toaster } from "@DarkAuth/ui";
import "@DarkAuth/ui/styles.css";
import { initTheme } from "@DarkAuth/ui/theme";
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.tsx";

initTheme();
ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <ConfirmProvider>
      <App />
    </ConfirmProvider>
    <Toaster />
  </React.StrictMode>
);
