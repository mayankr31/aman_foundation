"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/useAuth";
import { useToast } from "@/context/ToastContext";

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export default function PushNotificationsToggle() {
  const { token } = useAuth();
  const toast = useToast();
  const [supported, setSupported] = useState(null);
  const [configured, setConfigured] = useState(null);
  const [permission, setPermission] = useState("default");
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);

  const refreshSubscription = useCallback(async () => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      setSubscribed(false);
      return;
    }
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = registration ? await registration.pushManager.getSubscription() : null;
      setSubscribed(Boolean(subscription) && Notification.permission === "granted");
    } catch {
      setSubscribed(false);
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;

    const init = async () => {
      const ok =
        typeof window !== "undefined" &&
        window.isSecureContext &&
        "serviceWorker" in navigator &&
        "PushManager" in window &&
        "Notification" in window;
      if (!cancelled) setSupported(ok);
      if (!ok) return;

      if (!cancelled) setPermission(Notification.permission);
      try {
        const res = await fetch("/api/push/public-key", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const json = await res.json().catch(() => ({}));
        if (!cancelled) setConfigured(res.ok && Boolean(json.publicKey));
      } catch {
        if (!cancelled) setConfigured(false);
      }
      if (!cancelled) await refreshSubscription();
    };

    init();
    return () => {
      cancelled = true;
    };
  }, [token, refreshSubscription]);

  const enable = async () => {
    if (busy || !token) return;
    setBusy(true);
    try {
      if (Notification.permission === "denied") {
        toast.error("Notifications are blocked. Allow them for this site in Chrome settings.");
        return;
      }
      const result =
        Notification.permission === "granted"
          ? "granted"
          : await Notification.requestPermission();
      setPermission(result);
      if (result !== "granted") {
        toast.error("Notification permission was not granted.");
        return;
      }

      const keyRes = await fetch("/api/push/public-key", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const keyJson = await keyRes.json().catch(() => ({}));
      if (!keyRes.ok || !keyJson.publicKey) {
        throw new Error(keyJson.error || "Phone notifications are not configured.");
      }

      const registration = await navigator.serviceWorker.register("/sw.js", {
        scope: "/",
        updateViaCache: "none",
      });
      await navigator.serviceWorker.ready;
      const applicationServerKey = urlBase64ToUint8Array(keyJson.publicKey);

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey,
        });
      }

      const subJson = subscription.toJSON();
      const saveRes = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          endpoint: subJson.endpoint,
          keys: subJson.keys,
          userAgent: navigator.userAgent,
        }),
      });

      if (!saveRes.ok) {
        const saveJson = await saveRes.json().catch(() => ({}));
        throw new Error(saveJson.error || "Could not save the notification subscription.");
      }

      setSubscribed(true);
      toast.success("Phone notifications enabled on this device.");
    } catch (error) {
      console.error("Enable push notifications error:", error);
      toast.error(error.message || "Could not enable phone notifications.");
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    if (busy || !token) return;
    setBusy(true);
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = registration ? await registration.pushManager.getSubscription() : null;
      const endpoint = subscription?.endpoint;
      if (subscription) await subscription.unsubscribe();
      await fetch("/api/push/subscribe", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ endpoint }),
      });
      setSubscribed(false);
      toast.success("Phone notifications disabled on this device.");
    } catch (error) {
      console.error("Disable push notifications error:", error);
      toast.error(error.message || "Could not disable phone notifications.");
    } finally {
      setBusy(false);
    }
  };

  if (!token || supported !== true || configured !== true) return null;

  const blocked = permission === "denied";

  return (
    <button
      type="button"
      role="menuitem"
      disabled={busy}
      onClick={subscribed ? disable : enable}
      className="flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-60 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
    >
      <span className="material-symbols-outlined text-[20px] text-slate-400">
        {busy
          ? "progress_activity"
          : subscribed
            ? "notifications_active"
            : blocked
              ? "notifications_paused"
              : "notifications"}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block">
          {subscribed ? "Phone notifications on" : blocked ? "Notifications blocked" : "Enable phone notifications"}
        </span>
        <span className="mt-0.5 block text-[10px] font-medium leading-snug text-slate-400 normal-case">
          {subscribed
            ? "Tap to turn off alerts on this device"
            : blocked
              ? "Allow notifications for this site in Chrome settings"
              : "Get check-in and check-out alerts in Chrome"}
        </span>
      </span>
    </button>
  );
}
