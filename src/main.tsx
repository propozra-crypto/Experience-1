import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Capacitor } from "@capacitor/core";
import { StatusBar } from "@capacitor/status-bar";
import "./index.css";
import App from "./App";

if (Capacitor.isNativePlatform()) {
  void StatusBar.hide().catch(() => { /* Full-screen mode is optional on older Android WebViews. */ });
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
