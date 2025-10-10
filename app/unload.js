import * as cfg from "../js/config.js";

export function bindUnloadHandlers(state, resetLocalState) {
  const handler = () => {
    if (!state || !state.gameKey || state.isSpectator) {
      try {
        resetLocalState();
      } catch {}
      return;
    }

    const key = encodeURIComponent(state.gameKey);
    const url = `${cfg.ENDPOINTS.reset}?key=${key}`;

    try {
      if (typeof fetch === "function") {
        fetch(url, { method: "GET", keepalive: true }).catch(() => {});
      }
    } catch {}

    try {
      if (navigator.sendBeacon) {
        const form = new URLSearchParams();
        form.append("key", state.gameKey);
        navigator.sendBeacon(cfg.ENDPOINTS.reset, form.toString());
      }
    } catch {}

    try {
      const xhr = new XMLHttpRequest();
      xhr.open("GET", url, false);
      xhr.send(null);
    } catch {}

    try {
      resetLocalState();
    } catch {}
  };

  window.addEventListener("pagehide", handler);
  window.addEventListener("beforeunload", handler);

  return () => {
    window.removeEventListener("pagehide", handler);
    window.removeEventListener("beforeunload", handler);
  };
}
