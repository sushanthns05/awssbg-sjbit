import type { Metadata } from "next";
import { MapPin, Mail } from "lucide-react";
import { PageHero, Section } from "@/components/ui/section";
import { Reveal } from "@/components/motion/reveal";
import { SocialLinks } from "@/components/site/footer";
import { site } from "@/content/site";
import { isMeetupVisible } from "@/lib/repo/events";
import { ContactForm } from "./contact-form";

export const metadata: Metadata = { title: "Contact", description: "Get in touch with AWS SBG SJBIT." };

export const revalidate = 60;

export default async function ContactPage() {
  const showMeetup = await isMeetupVisible();
  const email = site.contactEmail.startsWith("TODO") ? null : site.contactEmail;
  return (
    <>
      <PageHero eyebrow="Contact" title={<>Say <span className="text-gradient">hello</span></>} lead="Questions about events, partnerships or joining a team? Send us a message." />
      <Section>
        <div className="grid gap-10 lg:grid-cols-[1.2fr_1fr]">
          <Reveal>
            <ContactForm />
          </Reveal>
          <Reveal delay={0.1} className="space-y-6">
            <div className="glass p-6">
              <h2 className="flex items-center gap-2 text-lg font-semibold"><MapPin className="h-5 w-5 text-accent" /> Visit us</h2>
              <address className="mt-3 not-italic text-muted">
                {site.address.lines.map((l) => <span key={l} className="block">{l}</span>)}
              </address>
              {email && (
                <a href={`mailto:${email}`} className="mt-4 flex items-center gap-2 text-sm font-medium text-accent hover:underline">
                  <Mail className="h-4 w-4" /> {email}
                </a>
              )}
            </div>
            <div className="overflow-hidden rounded-2xl border border-line">
              <iframe
                title={`Map showing ${site.college}`}
                src={site.address.mapEmbedUrl}
                className="h-72 w-full grayscale-[30%]"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
            <div>
              <p className="label-mono mb-3">Follow along</p>
              <SocialLinks showMeetup={showMeetup} />
            </div>
          </Reveal>
        </div>
      </Section>
    </>
  );
}
