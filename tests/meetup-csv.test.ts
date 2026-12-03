import { describe, expect, it } from "vitest";
import { matchMeetupRows, normalizeName, parseMeetupCsv, type Applicant } from "@/lib/meetup/csv";

const applicants: Applicant[] = [
  { id: "a1", fullName: "Asha Rao", email: "asha@example.com", meetupIdentifier: "Asha R", status: "APPROVED" },
  { id: "a2", fullName: "Ravi Kumar", email: "ravi@college.edu", meetupIdentifier: "ravi.personal@gmail.com", status: "APPROVED" },
  { id: "a3", fullName: "Neha S", email: "neha@example.com", meetupIdentifier: "Neha Shetty", status: "PENDING_REVIEW" },
  { id: "a4", fullName: "Arjun M", email: "arjun1@example.com", meetupIdentifier: "arjun1", status: "APPROVED" },
  { id: "a5", fullName: "Arjun M", email: "arjun2@example.com", meetupIdentifier: "arjun2", status: "APPROVED" },
];

const csv = `﻿Name,Email,RSVP,Guests
Asha R,,Yes,0
Someone Else,ravi.personal@gmail.com,Yes,0
"Shetty, Neha",,Yes,0
Neha Shetty,,Yes,0
Arjun M,,Yes,0
Not Coming,nc@example.com,No,0
Stranger,stranger@example.com,Yes,0
`;

describe("Meetup CSV", () => {
  it("parses a BOM-prefixed export with quoted commas", () => {
    const { rows } = parseMeetupCsv(csv);
    expect(rows).toHaveLength(7);
    expect(rows[2]!.name).toBe("Shetty, Neha");
    expect(rows[1]!.email).toBe("ravi.personal@gmail.com");
  });

  it("accepts alternative column names", () => {
    const { rows } = parseMeetupCsv("Member name,Email address,Response\nAsha R,ASHA@example.com,yes\n");
    expect(rows[0]).toMatchObject({ name: "Asha R", email: "asha@example.com", rsvp: "yes" });
  });

  it("matches by email, Meetup identifier and name; reports the rest", () => {
    const res = matchMeetupRows(parseMeetupCsv(csv).rows, applicants);
    const byId = Object.fromEntries(res.matched.map((m) => [m.applicant.id, m.by]));
    expect(byId).toEqual({ a1: "meetup-id", a2: "email", a3: "meetup-id" });
    expect(res.skippedNotGoing.map((r) => r.name)).toEqual(["Not Coming"]);
    expect(res.unmatched.map((r) => r.name)).toEqual(["Shetty, Neha", "Stranger"]);
    expect(res.ambiguous).toHaveLength(1);
    expect(res.ambiguous[0]!.candidates.map((c) => c.id).sort()).toEqual(["a4", "a5"]);
  });

  it("never matches the same applicant twice", () => {
    const rows = parseMeetupCsv("Name,Email\nAsha R,asha@example.com\nAsha R,asha@example.com\n").rows;
    const res = matchMeetupRows(rows, applicants);
    expect(res.matched).toHaveLength(1);
    expect(res.unmatched).toHaveLength(1);
  });

  it("normalises names", () => {
    expect(normalizeName("  José   KUMAR! ")).toBe("jose kumar");
  });
});
