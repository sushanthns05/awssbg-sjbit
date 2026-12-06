import { describe, expect, it } from "vitest";
import { teamMemberSchema } from "@/lib/validation";

const base = { name: "Sriram", team: "TECHNICAL", tier: "MEMBER", title: "Member", photo: "", github: "", email: "", vacant: false, order: 0 };

describe("team member links", () => {
  it("accepts a LinkedIn link pasted without https://", () => {
    expect(teamMemberSchema.parse({ ...base, linkedin: " www.linkedin.com/in/sriram " }).linkedin).toBe("https://www.linkedin.com/in/sriram");
    expect(teamMemberSchema.parse({ ...base, linkedin: "https://linkedin.com/in/sriram" }).linkedin).toBe("https://linkedin.com/in/sriram");
  });

  it("leaves an empty link and email empty", () => {
    expect(teamMemberSchema.parse({ ...base, linkedin: "" })).toMatchObject({ linkedin: null, email: null });
  });

  it("refuses links that aren't web pages", () => {
    expect(() => teamMemberSchema.parse({ ...base, linkedin: "javascript://alert(1)" })).toThrow();
  });
});
