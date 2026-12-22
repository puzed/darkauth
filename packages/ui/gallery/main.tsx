import "../src/styles/index.css";
import { createRoot } from "react-dom/client";
import { initTheme } from "../src/theme";
import Gallery from "./Gallery";

initTheme();
const root = document.getElementById("root");
if (root) createRoot(root).render(<Gallery />);
