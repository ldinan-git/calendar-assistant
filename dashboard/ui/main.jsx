import React from "react";
import { createRoot } from "react-dom/client";
import DashboardApp from "./DashboardApp.jsx";
import "../../src/styles.css";
import "./dashboard.css";

createRoot(document.getElementById("root")).render(<DashboardApp />);
