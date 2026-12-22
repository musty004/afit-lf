import { Mail, MessageCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { LinkButton } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/Misc';
import { SITE_NOTICE } from '@/lib/config';
import { settingString, usePublicConfig } from '@/lib/config-context';
import { useDocumentTitle } from '@/lib/hooks';

function Page({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  useDocumentTitle(title);
  return (
    <div className="mx-auto max-w-3xl px-4 pt-8">
      <PageHeader title={title} intro={intro} />
      <div className="space-y-6 text-[16px] leading-relaxed text-ink-soft [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-ink [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_ul]:space-y-1.5">
        {children}
      </div>
    </div>
  );
}

export function About() {
  return (
    <Page title="About the hub" intro="One place for everything lost and found at AFIT, instead of messages that get buried in group chats.">
      <section>
        <h2>Why it exists</h2>
        <p>Right now, lost items on campus are announced in group chats and by word of mouth. Posts get buried, replies take time, and nobody can search what has already been found. The hub puts every report in one searchable place, checked before it goes live, with a safe way to return items.</p>
      </section>
      <section>
        <h2>Who runs it</h2>
        <p>I’m Muhammadmustapha Yusuf, an Aerospace Engineering student at AFIT. I designed and built the hub, and I run it. Every post and every claim is checked by the hub’s moderators before anything is shared.</p>
        <p className="mt-3 rounded-xl border border-line bg-surface p-4 text-[15px]">{SITE_NOTICE}</p>
      </section>
      <section>
        <h2>What it costs</h2>
        <p>Nothing. The hub is free for everyone, and nobody should ever ask you to pay to get an item back.</p>
      </section>
    </Page>
  );
}

export function HowItWorks() {
  return (
    <Page title="How it works" intro="No account and no password. Here is what happens from the moment you post.">
      <section>
        <h2>If you lost something</h2>
        <ul>
          <li>Search the found items first. Someone may already have handed it in.</li>
          <li>If it isn’t there, <Link to="/report/lost" className="font-semibold text-brand">post a lost item</Link>. Describe it, say where you lost it, and add private identifying marks.</li>
          <li>A moderator approves your post, then anyone can see it and tap “I found this”.</li>
          <li>When a finder responds, we check it and put you in touch.</li>
        </ul>
      </section>
      <section>
        <h2>If you found something</h2>
        <ul>
          <li><Link to="/report/found" className="font-semibold text-brand">Post the found item</Link> with a general description and a photo.</li>
          <li>Add one hidden detail only the owner would know. It is never shown publicly.</li>
          <li>When someone claims it, a moderator compares their answer with your hidden detail.</li>
          <li>If it matches, we put you in touch. Hand it over in a public place after seeing their student or staff ID.</li>
          <li>Found an ID card or bank card? We never show these publicly. Hand it to the team and the owner collects it from us.</li>
        </ul>
      </section>
      <section>
        <h2>Your private link</h2>
        <p>After you post, you get a reference code (like LF-4821) and a private link. Use the link to edit, close or renew your post. If you gave an email, we send the link there too. Keep it safe, because anyone with the link can change your post.</p>
      </section>
      <section>
        <h2>How long posts stay up</h2>
        <p>Posts close after 60 days. You can renew from your private link. Once an item is returned, the post shows “Returned” and leaves the search results.</p>
      </section>
      <div className="flex flex-wrap gap-3 pt-2">
        <LinkButton to="/report/lost" variant="lost">I lost something</LinkButton>
        <LinkButton to="/report/found" variant="found">I found something</LinkButton>
      </div>
    </Page>
  );
}

export function Safety() {
  const { config } = usePublicConfig();
  const email = settingString(config, 'contact_email');
  const retention = Number(config?.settings.retention_days ?? 180);
  return (
    <Page title="Safety and privacy" intro="How we keep you safe, and what we do with your information.">
      <section>
        <h2>Staying safe</h2>
        <ul>
          <li>Never pay anyone to get your item back. The hub is free.</li>
          <li>Meet in a busy public place on campus, in daylight if you can.</li>
          <li>Owners must show a student or staff ID at handover. Never show or send anyone your ID number, bank card number or PIN.</li>
          <li>If a post or message looks like a scam, use “Report this post”.</li>
        </ul>
      </section>
      <section id="privacy">
        <h2>Privacy notice</h2>
        <p><strong className="text-ink">What we collect.</strong> The item details you give us, any photos, your name, and your email and/or phone number. We also keep a scrambled code made from your device and network, so we can stop spam. We never store your IP address itself.</p>
        <p className="mt-3"><strong className="text-ink">Why.</strong> To show your post, to check claims, to connect owners and finders, and to prevent fraud and spam.</p>
        <p className="mt-3"><strong className="text-ink">Who can see it.</strong> The public sees only the item description, the general place and date, and photos (never photos of ID or bank cards). Your contact details, hidden detail and private notes are seen only by the moderators. When a claim is confirmed, we share your name and preferred contact with the other person so you can arrange the handover.</p>
        <p className="mt-3"><strong className="text-ink">How long we keep it.</strong> About {Math.round(retention / 30)} months after a post ends (returned, closed, expired or rejected), we delete your contact details, hidden details and photos. We keep a basic record that an item was reported or returned, without your personal details.</p>
        <p className="mt-3"><strong className="text-ink">Your rights.</strong> You can see and change your details from your private link at any time, or close your post. To ask us to correct or delete your information, contact {email ? <a className="font-semibold text-brand" href={`mailto:${email}`}>{email}</a> : 'the team'} with your reference code.</p>
        <p className="mt-3"><strong className="text-ink">Who we are.</strong> {SITE_NOTICE}</p>
      </section>
    </Page>
  );
}

export function Terms() {
  return (
    <Page title="Terms of use" intro="Simple rules so the hub stays useful and safe for everyone.">
      <section>
        <h2>Using the hub</h2>
        <ul>
          <li>Only post real items you have lost or found on or around campus.</li>
          <li>Be truthful. False claims, fake posts and attempts to collect items that aren’t yours may be reported to the school authorities.</li>
          <li>Don’t put phone numbers, emails, ID numbers or other personal information in public descriptions.</li>
          <li>Don’t post anything offensive, or anything that is not a lost or found item.</li>
          <li>Moderators may edit, reject, hide or remove any post.</li>
        </ul>
      </section>
      <section>
        <h2>Handovers</h2>
        <p>The hub connects people but does not hold or guarantee items, except ID and bank cards handed to the team. Arrange handovers in public, check identity, and use your judgement. The team is not responsible for items lost, damaged or wrongly returned.</p>
      </section>
      <section>
        <h2>About the platform</h2>
        <p>{SITE_NOTICE} The AFIT name is used only to say which campus the hub serves.</p>
      </section>
    </Page>
  );
}

export function Contact() {
  const { config } = usePublicConfig();
  const email = settingString(config, 'contact_email');
  const wa = settingString(config, 'contact_whatsapp').replace(/[^\d]/g, '');
  return (
    <Page title="Contact the team" intro="Lost your private link, need to hand in an ID card, or have a question? Get in touch. Include your reference code if you have one.">
      <div className="grid gap-3 sm:grid-cols-2">
        {email && (
          <a href={`mailto:${email}`} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-5 hover:border-brand/40">
            <Mail className="h-6 w-6 text-brand" /><span><span className="block font-bold text-ink">Email</span><span className="text-[15px]">{email}</span></span>
          </a>
        )}
        {wa && (
          <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-5 hover:border-brand/40">
            <MessageCircle className="h-6 w-6 text-found" /><span><span className="block font-bold text-ink">WhatsApp</span><span className="text-[15px]">Message the team</span></span>
          </a>
        )}
      </div>
      <p>The team never asks for money, passwords, or bank details.</p>
    </Page>
  );
}
