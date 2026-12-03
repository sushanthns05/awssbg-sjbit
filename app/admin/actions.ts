"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { isStatus, type Status } from "@/lib/domain/status";
import { fromIstInputValue } from "@/lib/format";
import { eventSchema, eventSettingsSchema, projectSchema, teamMemberSchema } from "@/lib/validation";
import {
  bulkApproveFirstN,
  bulkChange,
  changeStatus,
  clearMeetupVerification,
  eraseRegistration,
  markMeetupVerified,
  resendStatusEmail,
  runScheduledJobs,
  setNotes,
  updateEventSettings,
} from "@/lib/services/registrations";
import { CsvMeetupVerifier, type VerificationReport } from "@/lib/meetup/verifier";
import { reconcileSeatCounters } from "@/lib/repo/registrations";
import * as content from "@/lib/repo/content";
import * as events from "@/lib/repo/events";
import { audit } from "@/lib/repo/audit";
import { prisma } from "@/lib/db";

export type ActionResult<T = undefined> = { ok: true; message?: string; data?: T } | { ok: false; error: string };

async function run<T>(fn: () => Promise<T>, message?: string | ((r: T) => string)): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    revalidatePath("/", "layout");
    return { ok: true, data, message: typeof message === "function" ? message(data) : message };
  } catch (e) {
    if (e instanceof AppError) return { ok: false, error: e.message };
    if (e instanceof z.ZodError) return { ok: false, error: e.issues.map((i) => `${i.path.join(".") || "form"}: ${i.message}`).join("; ") };
    console.error(e);
    return { ok: false, error: "Something went wrong." };
  }
}

const bool = (fd: FormData, k: string) => fd.get(k) === "on" || fd.get(k) === "true";
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "");
const optInt = (fd: FormData, k: string) => (str(fd, k).trim() === "" ? null : Number(str(fd, k)));

/* ----------------------------- Registrations ----------------------------- */

export async function setStatusAction(id: string, to: string, reason?: string) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    if (!isStatus(to)) throw new AppError("VALIDATION", "Unknown status");
    await changeStatus(id, to, admin.email, reason?.slice(0, 300));
  }, "Status updated");
}

export async function bulkStatusAction(ids: string[], to: string) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    if (!isStatus(to)) throw new AppError("VALIDATION", "Unknown status");
    const list = z.array(z.string().max(40)).max(500).parse(ids);
    return bulkChange(list, to as Status, admin.email);
  }, (r) => `${r.ok} updated${r.failed.length ? `, ${r.failed.length} skipped (${r.failed[0]!.reason})` : ""}`);
}

export async function bulkApproveFirstNAction(eventId: string, n: number, includeWaitlist: boolean) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    const count = z.number().int().min(1).max(5000).parse(n);
    return bulkApproveFirstN(eventId, count, admin.email, includeWaitlist);
  }, (r) => `Approved ${r.approved}${r.stoppedFull ? " — stopped: no seats left" : ""}`);
}

export async function meetupVerifiedAction(id: string, verified: boolean) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    if (verified) await markMeetupVerified(id, admin.email);
    else await clearMeetupVerification(id, admin.email);
  }, verified ? "Meetup RSVP marked verified" : "Meetup verification removed");
}

export async function bulkMeetupVerifiedAction(ids: string[]) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    for (const id of z.array(z.string().max(40)).max(500).parse(ids)) await markMeetupVerified(id, admin.email, "bulk");
  }, "Marked as Meetup-verified");
}

export async function resendEmailAction(id: string) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    await resendStatusEmail(id, admin.email);
  }, "Email re-sent");
}

export async function notesAction(id: string, notes: string) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    await setNotes(id, notes, admin.email);
  }, "Notes saved");
}

export type DeletedPerson = { name: string; meetup: string; meetupVerified: boolean };

/** Permanently deletes registrations (one or many). Returns the people so admins can clean up Meetup too. */
export async function deleteRegistrationsAction(ids: string[]) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    const list = z.array(z.string().max(40)).min(1).max(500).parse(ids);
    const deleted: DeletedPerson[] = [];
    for (const id of list) {
      try {
        deleted.push(await eraseRegistration(id, admin.email));
      } catch (e) {
        if (!(e instanceof AppError && e.code === "NOT_FOUND")) throw e;
      }
    }
    return deleted;
  }, (d) => `Deleted ${d.length} registration${d.length === 1 ? "" : "s"}. Remember to remove ${d.length === 1 ? "them" : "these people"} on Meetup too.`);
}

export async function meetupImportAction(eventId: string, csv: string, apply: boolean): Promise<ActionResult<VerificationReport>> {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    if (csv.length > 2_000_000) throw new AppError("VALIDATION", "CSV is too large (2 MB max)");
    return new CsvMeetupVerifier(csv, { dryRun: !apply }).verify(eventId, admin.email);
  });
}

export async function runJobsAction() {
  return run(async () => {
    await requireAdmin("SUPERADMIN");
    return runScheduledJobs();
  }, (r) => `Sent ${r.reminded} reminder(s), released ${r.expired} expired approval(s)`);
}

export async function reconcileSeatsAction(eventId: string) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    await reconcileSeatCounters(eventId);
    await audit(admin.email, "event.reconcile_seats", "Event", eventId);
  }, "Seat counters recalculated");
}

/* --------------------------------- Events -------------------------------- */

export async function eventSettingsAction(eventId: string, fd: FormData) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    const s = eventSettingsSchema.parse({
      capacity: str(fd, "capacity"),
      sjbitQuota: optInt(fd, "sjbitQuota"),
      externalQuota: optInt(fd, "externalQuota"),
      registrationOpen: bool(fd, "registrationOpen"),
      registrationOpensAt: fromIstInputValue(str(fd, "registrationOpensAt")),
      registrationClosesAt: fromIstInputValue(str(fd, "registrationClosesAt")),
      waitlistEnabled: bool(fd, "waitlistEnabled"),
      meetupConfirmHours: optInt(fd, "meetupConfirmHours"),
      reminderHours: str(fd, "reminderHours") || 48,
      overrideCapacity: bool(fd, "overrideCapacity"),
    });
    await updateEventSettings(eventId, s, admin.email);
  }, "Registration settings saved");
}

function parseEventForm(fd: FormData) {
  const agenda = str(fd, "agenda")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [time = "", title = "", detail] = l.split("|").map((s) => s.trim());
      return { time, title, ...(detail ? { detail } : {}) };
    });
  const startsAt = fromIstInputValue(str(fd, "startsAt"));
  const endsAt = fromIstInputValue(str(fd, "endsAt"));
  if (!startsAt || !endsAt || endsAt <= startsAt) throw new AppError("VALIDATION", "Enter a start and an end time (end after start)");
  return eventSchema.parse({
    slug: str(fd, "slug"),
    title: str(fd, "title"),
    tagline: str(fd, "tagline"),
    description: str(fd, "description"),
    startsAt,
    endsAt,
    venue: str(fd, "venue"),
    venueDetail: str(fd, "venueDetail"),
    meetupUrl: str(fd, "meetupUrl"),
    tags: str(fd, "tags"),
    agenda,
    featured: bool(fd, "featured"),
    published: bool(fd, "published"),
    hasRegistration: bool(fd, "hasRegistration"),
  });
}

export async function saveEventAction(id: string | null, fd: FormData) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    const d = parseEventForm(fd);
    const data = { ...d, venueDetail: d.venueDetail ?? null, tags: JSON.stringify(d.tags), agenda: JSON.stringify(d.agenda) };
    const saved = id ? await events.updateEvent(id, data) : await events.createEvent(data);
    await audit(admin.email, id ? "event.update" : "event.create", "Event", saved.id, { slug: saved.slug });
    return { id: saved.id };
  }, "Event saved");
}

export async function deleteEventAction(id: string) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    const count = await prisma.registration.count({ where: { eventId: id } });
    if (count > 0) throw new AppError("CONFLICT", `This event has ${count} registrations. Unpublish it instead of deleting.`);
    await events.deleteEvent(id);
    await audit(admin.email, "event.delete", "Event", id);
  }, "Event deleted");
}

/* -------------------------------- Content -------------------------------- */

export async function saveTeamMemberAction(id: string | null, fd: FormData) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    const d = teamMemberSchema.parse({
      name: str(fd, "name"),
      team: str(fd, "team"),
      tier: str(fd, "tier"),
      title: str(fd, "title"),
      photo: str(fd, "photo"),
      linkedin: str(fd, "linkedin"),
      github: str(fd, "github"),
      email: str(fd, "email"),
      vacant: bool(fd, "vacant"),
      order: str(fd, "order") || 0,
    });
    const saved = id ? await content.updateTeamMember(id, d) : await content.createTeamMember(d);
    await audit(admin.email, id ? "team.update" : "team.create", "TeamMember", saved.id, { name: saved.name });
  }, "Team member saved");
}

export async function deleteTeamMemberAction(id: string) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    const m = await content.deleteTeamMember(id);
    await audit(admin.email, "team.delete", "TeamMember", id, { name: m.name });
  }, "Team member removed");
}

export async function saveProjectAction(id: string | null, fd: FormData) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    const d = projectSchema.parse({
      slug: str(fd, "slug"),
      title: str(fd, "title"),
      description: str(fd, "description"),
      tags: str(fd, "tags"),
      tech: str(fd, "tech"),
      contributors: str(fd, "contributors"),
      githubUrl: str(fd, "githubUrl"),
      demoUrl: str(fd, "demoUrl"),
      featured: bool(fd, "featured"),
      placeholder: bool(fd, "placeholder"),
      order: str(fd, "order") || 0,
    });
    const data = { ...d, tags: JSON.stringify(d.tags), tech: JSON.stringify(d.tech), contributors: JSON.stringify(d.contributors) };
    const saved = id ? await content.updateProject(id, data) : await content.createProject(data);
    await audit(admin.email, id ? "project.update" : "project.create", "Project", saved.id, { slug: saved.slug });
  }, "Project saved");
}

export async function deleteProjectAction(id: string) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    const p = await content.deleteProject(id);
    await audit(admin.email, "project.delete", "Project", id, { slug: p.slug });
  }, "Project deleted");
}

/* -------------------------------- Messages ------------------------------- */

export async function messageReadAction(id: string, read: boolean) {
  return run(async () => {
    await requireAdmin("SUPERADMIN");
    await content.setMessageRead(id, read);
  });
}

export async function deleteMessageAction(id: string) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    await content.deleteContactMessage(id);
    await audit(admin.email, "message.delete", "ContactMessage", id);
  }, "Message deleted");
}

/* ------------------------------ Admin users ------------------------------ */

export async function saveAdminUserAction(fd: FormData) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    const d = z
      .object({ email: z.string().trim().toLowerCase().email(), name: z.string().trim().min(1).max(80), password: z.string().min(10, "Password must be at least 10 characters").max(200) })
      .parse({ email: str(fd, "email"), name: str(fd, "name"), password: str(fd, "password") });
    const passwordHash = await bcrypt.hash(d.password, 12);
    await prisma.adminUser.upsert({ where: { email: d.email }, update: { name: d.name, passwordHash, active: true }, create: { email: d.email, name: d.name, passwordHash } });
    await audit(admin.email, "admin.upsert", "AdminUser", d.email);
  }, "Account saved");
}

export async function setAdminActiveAction(email: string, active: boolean) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    if (email === admin.email && !active) throw new AppError("VALIDATION", "You can't deactivate your own account");
    await prisma.adminUser.update({ where: { email }, data: { active } });
    await audit(admin.email, active ? "admin.activate" : "admin.deactivate", "AdminUser", email);
  }, active ? "Account activated" : "Account deactivated");
}
