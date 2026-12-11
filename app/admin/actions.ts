"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { isStatus, type Status } from "@/lib/domain/status";
import { fromIstInputValue } from "@/lib/format";
import { agendaItemSchema, eventSchema, eventSettingsSchema, faqSchema, projectSchema, speakerSchema, teamMemberSchema, VOLUNTEER_STATUSES } from "@/lib/validation";
import * as volunteerService from "@/lib/services/volunteers";
import * as faqService from "@/lib/services/faq";
import * as plannedEventService from "@/lib/services/planned-events";
import * as agendaService from "@/lib/services/agenda";
import * as speakerService from "@/lib/services/speakers";
import * as formService from "@/lib/services/forms";
import { FORM_KINDS, FORM_TITLES } from "@/lib/forms/config";
import {
  bulkApproveFirstN,
  promoteNextFromWaitlist,
  bulkChange,
  changeStatus,
  clearMeetupVerification,
  editRegistrationDetails,
  eraseRegistration,
  markMeetupVerified,
  resendStatusEmail,
  runScheduledJobs,
  setNotes,
  setRegistrationOpen,
  updateEventSettings,
} from "@/lib/services/registrations";
import { cancelOffer, extendOffer, fillOpenSeats, offerSeatTo, processWaitlist, requeue } from "@/lib/services/waitlist";
import { CsvMeetupVerifier, type VerificationReport } from "@/lib/meetup/verifier";
import { reconcileSeatCounters } from "@/lib/repo/registrations";
import * as content from "@/lib/repo/content";
import * as events from "@/lib/repo/events";
import { audit } from "@/lib/repo/audit";
import { requestSitePublish } from "@/lib/publish";
import { store } from "@/lib/data";
import { disableCheckinLogin, setCheckinLogin, signOutCheckinDevices } from "@/lib/checkin-auth";
import { countRegistrations } from "@/lib/repo/registrations";

export type ActionResult<T = undefined> = { ok: true; message?: string; data?: T } | { ok: false; error: string };

async function run<T>(fn: () => Promise<T>, message?: string | ((r: T) => string)): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    revalidatePath("/", "layout");
    // The public site is a static copy on Firebase: ask for a rebuild (skipped there if public content didn't change).
    requestSitePublish();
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

export async function promoteNextAction(eventId: string) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    return promoteNextFromWaitlist(z.string().max(64).parse(eventId), admin.email);
  }, (r) => (r.promoted ? `Offered a seat to ${r.promoted} (emailed)` : r.full ? "No seats left to offer" : "Nobody on the waitlist can take a seat"));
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

/** Corrects what an applicant submitted (Edit details on the application page). */
export async function editRegistrationAction(id: string, input: unknown) {
  return run(
    async () => {
      const admin = await requireAdmin("SUPERADMIN");
      return (await editRegistrationDetails(z.string().max(64).parse(id), input, admin.email)).changed.length;
    },
    (n) => (n ? `Saved ${n} change${n === 1 ? "" : "s"}` : "Nothing changed"),
  );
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

/* ----------------------------- Smart waitlist ----------------------------- */

const idSchema = z.string().min(1).max(64);

export async function offerSeatAction(id: string) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    return offerSeatTo(idSchema.parse(id), admin.email);
  }, (r) => `Seat offered to ${r.fullName} (emailed a claim link)`);
}

export async function fillSeatsAction(eventId: string) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    return fillOpenSeats(idSchema.parse(eventId), admin.email, { manual: true });
  }, (r) => (r.offered.length ? `Offered ${r.offered.length} seat(s): ${r.offered.join(", ")}` : r.full ? "No free seats to offer" : "Nobody to offer a seat to (or too close to the start)"));
}

export async function extendOfferAction(id: string, minutes: number) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    return extendOffer(idSchema.parse(id), z.number().int().min(5).max(24 * 60).parse(minutes), admin.email);
  }, (until) => `Offer extended until ${until.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })} IST`);
}

export async function cancelOfferAction(id: string) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    await cancelOffer(idSchema.parse(id), admin.email);
  }, "Offer withdrawn; the seat goes to the next person if auto-promote is on");
}

export async function requeueAction(id: string) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    await requeue(idSchema.parse(id), admin.email);
  }, "Back on the waitlist");
}

export async function runWaitlistJobAction() {
  return run(async () => {
    await requireAdmin("SUPERADMIN");
    return processWaitlist();
  }, (r) => `Expired ${r.expired} offer(s), sent ${r.reminded} reminder(s), released ${r.noShows} no-show(s), offered ${r.offered} seat(s)`);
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
      autoPromote: bool(fd, "autoPromote"),
      claimWindowMinutes: str(fd, "claimWindowMinutes") || 120,
      selfRelease: bool(fd, "selfRelease"),
      noShowRelease: bool(fd, "noShowRelease"),
      noShowReleaseAt: fromIstInputValue(str(fd, "noShowReleaseAt")),
      overrideCapacity: bool(fd, "overrideCapacity"),
    });
    await updateEventSettings(eventId, s, admin.email);
  }, "Registration settings saved");
}

export async function setRegistrationOpenAction(eventId: string, open: boolean) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    await setRegistrationOpen(eventId, z.boolean().parse(open), admin.email);
  }, open ? "Registration is open" : "Registration is closed");
}

function parseEventForm(fd: FormData) {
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
    featured: bool(fd, "featured"),
    published: bool(fd, "published"),
    hasRegistration: bool(fd, "hasRegistration"),
  });
}

export async function saveEventAction(id: string | null, fd: FormData) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    const d = parseEventForm(fd);
    const { agenda: _legacy, ...rest } = d;
    void _legacy;
    const data = { ...rest, venueDetail: d.venueDetail ?? null, tags: JSON.stringify(d.tags) };
    const saved = id ? await events.updateEvent(id, data) : await events.createEvent(data);
    await audit(admin.email, id ? "event.update" : "event.create", "Event", saved.id, { slug: saved.slug });
    return { id: saved.id };
  }, "Event saved");
}

export async function deleteEventAction(id: string) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    const count = await countRegistrations(id);
    if (count > 0) throw new AppError("CONFLICT", `This event has ${count} registrations. Unpublish it instead of deleting.`);
    await events.deleteEvent(id);
    await audit(admin.email, "event.delete", "Event", id);
  }, "Event deleted");
}

/* -------------------------------- Content -------------------------------- */

export async function saveTeamMemberAction(id: string | null, fd: FormData) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    const existing = id ? (await content.listTeamMembers()).find((m) => m.id === id) : undefined;
    const d = teamMemberSchema.parse({
      name: str(fd, "name"),
      team: str(fd, "team"),
      tier: str(fd, "tier"),
      title: str(fd, "title"),
      photo: "",
      linkedin: str(fd, "linkedin"),
      github: str(fd, "github"),
      // The form only shows the email field for a member who already has a public email (the Student Leader).
      email: fd.has("email") ? str(fd, "email") : existing?.email ?? "",
      vacant: bool(fd, "vacant"),
      order: str(fd, "order") || 0,
    });
    // Photo: a new upload wins, "remove" clears it, otherwise the current photo is kept.
    const file = fd.get("photoFile");
    const uploaded = file instanceof File && file.size > 0 ? await speakerService.processSpeakerPhoto(file) : null;
    const current = existing?.photo ?? null;
    const photo = uploaded ?? (bool(fd, "removePhoto") ? null : current);
    const data = { ...d, photo };
    const saved = id ? await content.updateTeamMember(id, data) : await content.createTeamMember(data);
    await audit(admin.email, id ? "team.update" : "team.create", "TeamMember", saved.id, { name: saved.name, photo: uploaded ? "uploaded" : undefined });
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
    await store().upsertAdmin({ email: d.email, name: d.name, passwordHash });
    await audit(admin.email, "admin.upsert", "AdminUser", d.email);
  }, "Account saved");
}

/** Door check-in login (Admin → Settings): one shared login ID and password that only opens /checkin. */
export async function setCheckinLoginAction(fd: FormData) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    if (str(fd, "password") !== str(fd, "confirm")) throw new AppError("VALIDATION", "The two passwords don't match.");
    await setCheckinLogin({ username: str(fd, "username"), password: str(fd, "password") }, admin.email);
  }, "Door check-in login saved. Devices signed in with the old one are signed out.");
}

export async function signOutCheckinDevicesAction() {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    await signOutCheckinDevices(admin.email);
  }, "All door check-in devices are signed out");
}

export async function disableCheckinLoginAction() {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    await disableCheckinLogin(admin.email);
  }, "Door check-in login turned off");
}

export async function setAdminActiveAction(email: string, active: boolean) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    if (email === admin.email && !active) throw new AppError("VALIDATION", "You can't deactivate your own account");
    await store().setAdminActive(email, active);
    await audit(admin.email, active ? "admin.activate" : "admin.deactivate", "AdminUser", email);
  }, active ? "Account activated" : "Account deactivated");
}

/* --------------------------------- Agenda -------------------------------- */

function parseAgendaForm(fd: FormData) {
  return agendaItemSchema.parse({
    eventId: str(fd, "eventId"),
    start: str(fd, "start"),
    end: str(fd, "end"),
    title: str(fd, "title"),
    description: str(fd, "description"),
    type: str(fd, "type"),
    speakerId: str(fd, "speakerId"),
    location: str(fd, "location"),
    published: bool(fd, "published"),
  });
}

export async function saveAgendaItemAction(id: string | null, fd: FormData) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    await agendaService.saveAgendaItem(id, parseAgendaForm(fd), admin.email);
  }, "Agenda item saved");
}

export async function deleteAgendaItemAction(id: string) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    await agendaService.deleteAgendaItem(z.string().max(64).parse(id), admin.email);
  }, "Agenda item removed");
}

export async function moveAgendaItemAction(id: string, direction: "up" | "down") {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    await agendaService.moveAgendaItem(z.string().max(64).parse(id), z.enum(["up", "down"]).parse(direction), admin.email);
  }, "Agenda reordered");
}

export async function setAgendaPublishedAction(id: string, published: boolean) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    await agendaService.setAgendaPublished(z.string().max(64).parse(id), z.boolean().parse(published), admin.email);
  }, published ? "Published" : "Moved to drafts");
}

/* -------------------------------- Speakers ------------------------------- */

export async function saveSpeakerAction(id: string | null, fd: FormData) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    const d = speakerSchema.parse({
      name: str(fd, "name"),
      role: str(fd, "role"),
      organization: str(fd, "organization"),
      bio: str(fd, "bio"),
      talkTitle: str(fd, "talkTitle"),
      tags: str(fd, "tags"),
      linkedin: str(fd, "linkedin"),
      github: str(fd, "github"),
      featured: bool(fd, "featured"),
      published: bool(fd, "published"),
      order: str(fd, "order") || 0,
    });
    const file = fd.get("photoFile");
    await speakerService.saveSpeaker(id, d, { file: file instanceof File ? file : null, remove: bool(fd, "removePhoto") }, admin.email);
  }, "Speaker saved");
}

export async function setSpeakerPublishedAction(id: string, published: boolean) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    await speakerService.setSpeakerPublished(z.string().max(64).parse(id), z.boolean().parse(published), admin.email);
  }, published ? "Published" : "Moved to drafts");
}

export async function deleteSpeakerAction(id: string) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    await speakerService.deleteSpeaker(z.string().max(64).parse(id), admin.email);
  }, "Speaker removed");
}

/* ---------------------------------- FAQ ---------------------------------- */

export async function saveFaqAction(id: string | null, fd: FormData) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    const d = faqSchema.parse({
      question: str(fd, "question"),
      answer: str(fd, "answer"),
      category: str(fd, "category"),
      order: str(fd, "order") || 0,
      published: bool(fd, "published"),
    });
    await faqService.saveFaq(id, d, admin.email);
  }, "FAQ saved");
}

export async function setFaqPublishedAction(id: string, published: boolean) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    await faqService.setFaqPublished(z.string().max(64).parse(id), z.boolean().parse(published), admin.email);
  }, published ? "Published" : "Moved to drafts");
}

export async function deleteFaqAction(id: string) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    await faqService.deleteFaq(z.string().max(64).parse(id), admin.email);
  }, "FAQ removed");
}

/* ------------------------------- Volunteers ------------------------------ */

export async function setVolunteeringOpenAction(open: boolean) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    await volunteerService.setVolunteeringOpen(z.boolean().parse(open), admin.email);
  }, open ? "Volunteer applications are open" : "Volunteer applications are closed");
}

export async function updateVolunteerAction(id: string, fd: FormData) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    const d = z
      .object({ status: z.enum(VOLUNTEER_STATUSES), notes: z.string().max(2000).transform((v) => v.trim() || null) })
      .parse({ status: str(fd, "status"), notes: str(fd, "notes") });
    await volunteerService.updateVolunteer(z.string().max(64).parse(id), d, admin.email);
  }, "Saved");
}

export async function editVolunteerAction(id: string, input: unknown) {
  return run(
    async () => {
      const admin = await requireAdmin("SUPERADMIN");
      return (await volunteerService.editVolunteerDetails(z.string().max(64).parse(id), input, admin.email)).changed.length;
    },
    (n) => (n ? `Saved ${n} change${n === 1 ? "" : "s"}` : "Nothing changed"),
  );
}

/* --------------------------------- Forms --------------------------------- */

/** Saves the wording, choices and extra questions of a public form. Takes effect on the live form within a minute. */
export async function saveFormConfigAction(kind: string, input: unknown) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    const k = z.enum(FORM_KINDS).parse(kind);
    await formService.saveFormConfig(k, input, admin.email);
    return FORM_TITLES[k];
  }, (title) => `${title} form saved`);
}

/* ---------------------------- Planned events ----------------------------- */

export async function savePlannedEventAction(id: string | null, fd: FormData) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    const d = plannedEventService.plannedEventSchema.parse({
      title: str(fd, "title"),
      type: str(fd, "type"),
      format: str(fd, "format"),
      when: str(fd, "when"),
      description: str(fd, "description"),
      link: str(fd, "link"),
      confirmed: bool(fd, "confirmed"),
    });
    await plannedEventService.savePlannedEvent(id === null ? null : z.string().max(64).parse(id), d, admin.email);
  }, id ? "Planned event saved" : "Planned event added");
}

export async function deletePlannedEventAction(id: string) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    await plannedEventService.deletePlannedEvent(z.string().max(64).parse(id), admin.email);
  }, "Planned event removed");
}

export async function movePlannedEventAction(id: string, direction: "up" | "down") {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    await plannedEventService.movePlannedEvent(z.string().max(64).parse(id), z.enum(["up", "down"]).parse(direction), admin.email);
  });
}
