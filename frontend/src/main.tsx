import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./styles.css";

const voqalizeKey = (
  import.meta.env.VITE_VOQALIZE_PUBLISHABLE_KEY as string | undefined
)?.trim();

if (voqalizeKey && !document.querySelector('script[src="https://cdn.voqalize.com/sites/site.js"]')) {
  const script = document.createElement("script");
  script.async = true;
  script.src = "https://cdn.voqalize.com/sites/site.js";
  script.dataset.key = voqalizeKey;
  document.head.appendChild(script);
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
