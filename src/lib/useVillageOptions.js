"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Loads canonical village names saved through Village Assessments.
 * Refreshes whenever the form becomes active or the browser tab regains focus
 * (for example after adding an assessment in another tab).
 */
export default function useVillageOptions(token, active = true) {
  const [villages, setVillages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");

  const reload = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch("/api/village-assessments/villages", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setVillages(Array.isArray(json.data) ? json.data : []);
        setLoadError("");
      } else {
        setLoadError(json.error || "Could not load villages.");
      }
    } catch (err) {
      console.error("Failed to load village options:", err);
      setLoadError("Could not load villages.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!active || !token) return undefined;
    // Initial load when the form opens; state updates happen from the request.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload();
    const handleFocus = () => reload();
    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, [active, token, reload]);

  return { villages, loading, loadError, reload };
}
