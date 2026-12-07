import { describe, expect, it } from "vitest";
import { canTransition, holdsSeat, journeyIndex, seatDelta, STATUSES, TRANSITIONS } from "@/lib/domain/status";

describe("status lifecycle", () => {
  it("follows the happy path PENDING_REVIEW → APPROVED → CONFIRMED → CHECKED_IN", () => {
    expect(canTransition("PENDING_REVIEW", "APPROVED")).toBe(true);
    expect(canTransition("APPROVED", "CONFIRMED")).toBe(true);
    expect(canTransition("CONFIRMED", "CHECKED_IN")).toBe(true);
  });

  it("forbids skipping steps", () => {
    expect(canTransition("PENDING_REVIEW", "CONFIRMED")).toBe(false);
    expect(canTransition("PENDING_REVIEW", "CHECKED_IN")).toBe(false);
    expect(canTransition("APPROVED", "CHECKED_IN")).toBe(false);
    expect(canTransition("WAITLISTED", "CONFIRMED")).toBe(false);
  });

  it("treats CHECKED_IN as final", () => {
    for (const s of STATUSES) expect(canTransition("CHECKED_IN", s)).toBe(false);
  });

  it("only OFFERED, APPROVED, CONFIRMED and CHECKED_IN hold seats", () => {
    // An offered seat is held during its claim window, so it can't be offered to two people.
    expect(STATUSES.filter(holdsSeat)).toEqual(["OFFERED", "APPROVED", "CONFIRMED", "CHECKED_IN"]);
  });

  it("computes seat deltas for every allowed transition", () => {
    expect(seatDelta("PENDING_REVIEW", "APPROVED")).toBe(1);
    expect(seatDelta("APPROVED", "CONFIRMED")).toBe(0);
    expect(seatDelta("CONFIRMED", "CHECKED_IN")).toBe(0);
    expect(seatDelta("APPROVED", "CANCELLED")).toBe(-1);
    expect(seatDelta("CONFIRMED", "NO_SHOW")).toBe(-1);
    expect(seatDelta("WAITLISTED", "REJECTED")).toBe(0);
    for (const [from, tos] of Object.entries(TRANSITIONS)) for (const to of tos) expect([-1, 0, 1]).toContain(seatDelta(from as never, to));
  });

  it("maps statuses to the public timeline", () => {
    expect(journeyIndex("WAITLISTED")).toBe(0);
    expect(journeyIndex("APPROVED")).toBe(1);
    expect(journeyIndex("CHECKED_IN")).toBe(3);
    expect(journeyIndex("REJECTED")).toBe(-1);
  });
});
