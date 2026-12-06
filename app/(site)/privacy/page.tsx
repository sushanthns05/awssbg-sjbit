import type { Metadata } from "next";
import { PageHero, Section } from "@/components/ui/section";
import { site } from "@/content/site";

export const metadata: Metadata = { alternates: { canonical: "/privacy/" }, title: "Privacy Policy", description: "How AWS SBG SJBIT collects and uses your data." };

export default function PrivacyPage() {
  return (
    <>
      <PageHero eyebrow="Privacy" title="Privacy Policy" lead="Plain language: what we collect, why, and how to have it deleted." />
      <Section className="max-w-3xl">
        <div className="space-y-8 text-[15px] leading-relaxed text-muted [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-fg">
          <div>
            <h2>Who we are</h2>
            <p>{site.name} at {site.college}, {site.city} is a student-run community. This policy covers this website and its event registration system.</p>
          </div>
          <div>
            <h2>What we collect</h2>
            <p>
              When you register for an event: your name, email, phone/WhatsApp number, USN, college, department, year of study,
              how you heard about us, AWS experience, interests, your Meetup name or email, and any accessibility or dietary needs you choose to share.
              When you use the contact form: your name, email and message.
              When you apply to volunteer: your name, email, phone, USN, college, branch, year, preferred team and role, availability,
              skills, an optional link and why you want to volunteer.
              When you open the site from one of our tagged links or posters, we count the visit by its source (for example
              &ldquo;qr&rdquo;); nothing personal is stored for that.
            </p>
          </div>
          <div>
            <h2>Why we collect it</h2>
            <ul className="list-disc space-y-1 pl-5">
              <li>To review applications and manage limited seats fairly.</li>
              <li>To match your application with your Meetup RSVP (required for entry).</li>
              <li>To email you about your application status, your ticket and event changes.</li>
              <li>To check you in at the venue and keep the event safe.</li>
              <li>To review volunteer applications and contact applicants about them.</li>
              <li>To understand, in aggregate, who our events reach (for example, by college and year).</li>
            </ul>
          </div>
          <div>
            <h2>Who can see it</h2>
            <p>Only the organising team&apos;s admins and check-in volunteers. We never sell your data or share it for advertising. Emails are delivered by{" "}
              <a href="https://www.brevo.com/legal/privacypolicy/" className="text-accent underline underline-offset-2" rel="noopener noreferrer" target="_blank">Brevo</a> (an email service based in France), which receives
              your name and email address only to send the email. If an email bounces or is reported as spam, Brevo tells us and we stop emailing that address.</p>
          </div>
          <div>
            <h2>How long we keep it</h2>
            <p>Registration data is kept for up to 12 months after the event for attendance records, then deleted. TODO: confirm the retention period with the faculty coordinator.
              Copies of the emails we send you are kept for 30 days, so we can resend one if it goes missing, then deleted.</p>
          </div>
          <div>
            <h2>Your rights</h2>
            <p>You can ask us to show, correct or delete your data at any time using the contact form. Admins can permanently delete a person&apos;s registration from the dashboard.</p>
          </div>
          <div>
            <h2>Cookies</h2>
            <p>The public site uses no tracking cookies. A single sign-in cookie is used for the admin dashboard, and your theme choice is stored in your browser.</p>
          </div>
          <div>
            <h2>Visit counts</h2>
            <p>
              When you open the site from one of our own tagged links (for example the poster QR code, which adds <code>?utm_source=qr</code> to the
              address), we add one to a running count for that source, at most once per browser session. Only the source name and the total are
              stored: no IP address, device details or anything that identifies you. There are no third-party analytics or advertising scripts.
            </p>
          </div>
          <p className="text-xs">Last updated: December 2026.</p>
        </div>
      </Section>
    </>
  );
}
