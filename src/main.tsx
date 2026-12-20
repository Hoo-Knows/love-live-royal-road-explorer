import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import catalog from "explorer-catalog";
import "./styles.css";

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("The application root element is missing.");
}

createRoot(rootElement).render(
  <StrictMode>
    <App catalog={catalog} />
  </StrictMode>,
);
