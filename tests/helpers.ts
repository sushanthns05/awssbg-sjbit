import { store, type EventPatch } from "@/lib/data";

/** Test helpers that work against whichever store is active (SQLite, or the Firestore emulator). */
export const SLUG = "test-event";

/** Empties the test database. Only ever touches the throwaway SQLite test file or the local emulator. */
export async function wipe() {
  if (process.env.DATA_BACKEND === "firestore") {
    const host = process.env.FIRESTORE_EMULATOR_HOST;
    if (!host) throw new Error("Refusing to wipe Firestore: FIRESTORE_EMULATOR_HOST is not set");
    const project = process.env.FIREBASE_PROJECT_ID ?? "demo-awssbg";
    const res = await fetch(`http://${host}/emulator/v1/projects/${project}/databases/(default)/documents`, { method: "DELETE" });
    if (!res.ok) throw new Error(`Emulator wipe failed: ${res.status}`);
    return;
  }
  const { prisma } = await import("@/lib/db");
  await prisma.emailOutbox.deleteMany();
  await prisma.emailSuppression.deleteMany();
  await prisma.emailDay.deleteMany();
  await prisma.registration.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.rateLimitHit.deleteMany();
  await prisma.agendaItem.deleteMany();
  await prisma.speaker.deleteMany();
  await prisma.faq.deleteMany();
  await prisma.volunteerApplication.deleteMany();
  await prisma.counter.deleteMany();
  await prisma.siteSetting.deleteMany();
  await prisma.event.deleteMany();
}

export async function testEvent() {
  const e = await store().getEventBySlug(SLUG);
  if (!e) throw new Error("test event missing");
  return e;
}

export async function patchEvent(data: EventPatch) {
  return store().updateEvent((await testEvent()).id, data);
}

export async function registrations(status?: string) {
  const all = await store().listRegistrations((await testEvent()).id);
  return status ? all.filter((r) => r.status === status) : all;
}

export async function reg(id: string) {
  const r = await store().findRegistration(id);
  if (!r) throw new Error(`registration ${id} missing`);
  return r;
}
