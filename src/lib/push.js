import { sendNotification, setVapidDetails } from "web-push";
import { prisma } from "@/lib/prisma";

function configureWebPush() {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || "mailto:admin@amanfoundation.org";
  if (!publicKey || !privateKey) return false;
  setVapidDetails(subject, publicKey, privateKey);
  return true;
}

export function isPushConfigured() {
  return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

/**
 * Sends a Chrome/Web Push notification to every registered device of a user.
 * Expired or unregistered endpoints are removed automatically.
 */
export async function sendPushToUser(userId, payload) {
  if (!userId || !configureWebPush()) return { sent: 0, failed: 0, skipped: true };

  const subscriptions = await prisma.pushSubscription.findMany({ where: { userId } });
  if (!subscriptions.length) return { sent: 0, failed: 0 };

  const body = JSON.stringify({
    title: payload.title || "Aman Portal",
    body: payload.body || "",
    url: payload.url || "/",
    tag: payload.tag,
  });

  let sent = 0;
  let failed = 0;
  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          body,
          { TTL: 60 * 60 * 24 }
        );
        sent += 1;
      } catch (error) {
        failed += 1;
        const statusCode = error?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          await prisma.pushSubscription.deleteMany({ where: { id: sub.id } }).catch(() => {});
        } else {
          console.warn("Web push failed:", statusCode || error?.message || error);
        }
      }
    })
  );

  return { sent, failed };
}

/** Sends a push notification to multiple users (deduplicated). */
export async function sendPushToUsers(userIds, payload) {
  const uniqueIds = [...new Set((userIds || []).filter(Boolean))];
  if (!uniqueIds.length) return { sent: 0, failed: 0 };
  const results = await Promise.all(uniqueIds.map((id) => sendPushToUser(id, payload)));
  return results.reduce(
    (acc, result) => ({
      sent: acc.sent + (result.sent || 0),
      failed: acc.failed + (result.failed || 0),
    }),
    { sent: 0, failed: 0 }
  );
}
