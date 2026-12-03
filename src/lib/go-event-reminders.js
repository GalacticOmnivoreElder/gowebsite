import "server-only";

import { Timestamp } from "firebase-admin/firestore";

import { getEffectiveMembership } from "@/lib/auth-utils";
import { adminDb } from "@/lib/firebase-admin";
import { getGoEventsForToday } from "@/lib/go-events-server";
import {
  buildGoEventReminderNotification,
  goEventReminderDocumentId,
} from "@/lib/go-event-reminders-core.mjs";
import { getProductConfig } from "@/lib/product-config";
import { cleanProductNotification } from "@/lib/product-notifications";

const MAX_BATCH_WRITES = 400;

async function getActiveMemberSnapshots(db, now) {
  const users = db.collection("users");
  const [activeMembers, manualMembers, legacySubscribers, whopMembers, whopSubscribers] = await Promise.all([
    users.where("activeMember", "==", true).get(),
    users.where("manualMembership.tier", "in", ["member", "mentor", "company"]).get(),
    users.where("subscriptionEndsAt", ">", Timestamp.fromDate(now)).get(),
    users.where("whopMembership.activeMember", "==", true).get(),
    users.where("whopMembership.paidThrough", ">", Timestamp.fromDate(now)).get(),
  ]);

  const unique = new Map();
  for (const snapshot of [activeMembers, manualMembers, legacySubscribers, whopMembers, whopSubscribers]) {
    for (const doc of snapshot.docs) unique.set(doc.id, doc);
  }

  return [...unique.values()].filter((doc) =>
    getEffectiveMembership(doc.data(), { admin: false, now }).activeMember
  );
}

export async function processGoEventReminders({ db = adminDb, now = new Date() } = {}) {
  if (!getProductConfig().featureFlags.userNotifications) {
    return { skipped: "notifications_disabled", events: 0, recipients: 0, created: 0 };
  }

  const { events } = await getGoEventsForToday({ now });
  const upcomingEvents = events.filter((event) => new Date(event.start).getTime() > now.getTime());
  if (!upcomingEvents.length) {
    return { events: 0, recipients: 0, created: 0 };
  }

  const recipients = await getActiveMemberSnapshots(db, now);
  if (!recipients.length) {
    return { events: upcomingEvents.length, recipients: 0, created: 0 };
  }

  const notifications = db.collection("product_notifications");
  let created = 0;
  for (const event of upcomingEvents) {
    const existingSnapshot = await notifications.where("sourceId", "==", event.id).get();
    const alreadyNotified = new Set(
      existingSnapshot.docs.map((doc) => doc.data().recipientUserId).filter(Boolean)
    );
    const missingRecipients = recipients.filter((user) => !alreadyNotified.has(user.id));

    for (let offset = 0; offset < missingRecipients.length; offset += MAX_BATCH_WRITES) {
      const batch = db.batch();
      const chunk = missingRecipients.slice(offset, offset + MAX_BATCH_WRITES);
      for (const user of chunk) {
        const notification = cleanProductNotification(
          buildGoEventReminderNotification(user.id, event),
          now
        );
        batch.create(
          notifications.doc(goEventReminderDocumentId(user.id, event.id)),
          notification
        );
      }
      await batch.commit();
      created += chunk.length;
    }
  }

  return { events: upcomingEvents.length, recipients: recipients.length, created };
}
