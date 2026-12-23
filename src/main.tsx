import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import HousekeepingApp from "./HousekeepingApp";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <HousekeepingApp />
  </StrictMode>,
);
