import { createRoot } from "react-dom/client";
import { App } from "./WorkflowShell";
import "./styles.css";

export { App } from "./WorkflowShell";

const rootElement = document.getElementById("root");
if (rootElement) {
  createRoot(rootElement).render(<App />);
}
