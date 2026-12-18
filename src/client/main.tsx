// SPDX-License-Identifier: Apache-2.0
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { applyTheme } from "@graalsystems/theme/dom";

import { App } from "./App";
import "./styles.css";

// The design system's theme, in the mode the person's system prefers.
applyTheme("graal", window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");

const root = document.getElementById("root");
if (root === null) throw new Error("index.html has no #root");
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
