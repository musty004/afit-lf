import {
  BellRing, HandHeart, IdCard, KeyRound, MonitorSmartphone, Moon, PackageSearch, QrCode, ScanLine,
  ShieldCheck, Sparkles, Ticket, WifiOff,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { LinkButton } from '@/components/ui/Button';
import { BUILDER } from '@/lib/config';
import { useDocumentTitle } from '@/lib/hooks';

interface Part { id: string; title: string; Icon: typeof Sparkles; body: ReactNode }

const a = 'font-semibold text-brand hover:underline';

const parts: Part[] = [
  {
    id: 'lost', title: 'If you lost something', Icon: PackageSearch,
    body: (
      <ol>
        <li><Link to="/report/lost" className={a}>Start a lost-item report</Link>. As you fill in what it is and where you lost it, the hub checks every found item and shows you any that look like yours, before you even post.</li>
        <li>Add private identifying marks, like a sticker, a scratch or what was inside. Only moderators see them.</li>
        <li>A moderator approves your post. Anyone can then see it and tap “I found this”.</li>
        <li>Leave your email and tick “Email me if a matching found item is posted”. The moment one appears, you get an email with a link to it.</li>
      </ol>
    ),
  },
  {
    id: 'found', title: 'If you found something', Icon: HandHeart,
    body: (
      <ol>
        <li><Link to="/report/found" className={a}>Post the found item</Link> with a general description and a photo.</li>
        <li>Add one hidden detail only the owner would know, such as the lock-screen picture. It is never shown publicly.</li>
        <li>If someone is already looking for it, the form tells you. Once your post is approved, they are emailed straight away.</li>
        <li>When someone claims it, a moderator compares their answer with your hidden detail before anyone is put in touch.</li>
        <li>Found an ID card or a bank card? Their photos are never shown publicly. Hand it to the team and the owner collects it from us.</li>
      </ol>
    ),
  },
  {
    id: 'matches', title: 'Instant matches', Icon: Sparkles,
    body: (
      <>
        <p>The hub compares lost and found posts by category, place, date, colour, brand and the words used to describe them. Close matches are labelled “Strong match”, looser ones “Possible match”.</p>
        <ul>
          <li><strong>While you type:</strong> the report form shows matching posts as soon as you choose a category.</li>
          <li><strong>After you post:</strong> your confirmation page lists possible matches.</li>
          <li><strong>Later:</strong> if you asked for alerts, we email you once for each new found item that looks like yours.</li>
          <li><strong>On every post:</strong> a “People who may have lost this” or “Found items that may be this one” list.</li>
        </ul>
        <p>Matching only uses what is already public. Hidden details and contact details are never used to match or shown to anyone.</p>
      </>
    ),
  },
  {
    id: 'tags', title: 'QR tags for your things', Icon: QrCode,
    body: (
      <>
        <p><Link to="/tags" className={a}>Make a free QR tag</Link> for your calculator, ID holder, laptop, keys or bag. You give it a name and your email, then print the sticker sheet, here or at any business centre.</p>
        <ul>
          <li>Whoever finds the item scans the sticker with their phone camera. No app is needed.</li>
          <li>They see the item’s name and your note, then tell you where they found it.</li>
          <li>You get an email straight away. The finder never sees your email or number, and only shares theirs if they choose to.</li>
          <li>Your private tag link shows every scan, lets you change the note, print again, or switch the tag off if you give the item away.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'posters', title: 'Drop-point posters', Icon: ScanLine,
    body: (
      <p>Posters at busy places like the library and the cafeteria say “Found something? Scan here”. Scanning opens the found-item form with that place already filled in, so reporting takes less than two minutes. The team prints them from the dashboard.</p>
    ),
  },
  {
    id: 'share', title: 'Claim tickets and status cards', Icon: Ticket,
    body: (
      <ul>
        <li><strong>Claim ticket:</strong> after you post, you get a ticket in the style of a boarding pass, with your reference code and a QR code that opens your post. Save it to your gallery. It does not contain your private link.</li>
        <li><strong>Status card:</strong> every post has a “Status card” button that makes a picture sized for a WhatsApp status, with a QR code. On phones that support it, it shares straight to WhatsApp.</li>
        <li><strong>Returned stamp:</strong> when an item gets back to its owner, its picture is stamped “Returned” across the site.</li>
      </ul>
    ),
  },
  {
    id: 'board', title: 'The claim board', Icon: MonitorSmartphone,
    body: (
      <p>The board on the home page shows the newest posts the way an airport shows arrivals: reference code, item, place and status. “Found”, “Lost”, “Claimed” and “Returned” tell you at a glance where each item stands. Tap any row to open it.</p>
    ),
  },
  {
    id: 'checks', title: 'How owners are checked', Icon: IdCard,
    body: (
      <ul>
        <li>Every post and every claim is checked by a moderator before anything is shared.</li>
        <li>Claimants must describe the hidden detail. Vague answers get a follow-up question.</li>
        <li>Handovers happen in person, in a busy public place, after the owner shows a student or staff ID. ID numbers are never written down.</li>
        <li>Posts that look fake, abusive or like a scam can be reported by anyone, and are hidden automatically after several reports.</li>
      </ul>
    ),
  },
  {
    id: 'privacy', title: 'Your privacy', Icon: ShieldCheck,
    body: (
      <p>No account and no password. Your phone number and email are never shown publicly; they are shared only with the other person once a claim is confirmed. After you post you get a private link to edit, close or renew your post, so keep it safe. Personal details are deleted automatically some months after a post ends. Read the full <Link to="/safety" className={a}>safety and privacy notice</Link>.</p>
    ),
  },
  {
    id: 'offline', title: 'Works offline, installs like an app', Icon: WifiOff,
    body: (
      <ul>
        <li>After your first visit, the hub is saved on your phone. With no data, you can still open it and see every item you have already viewed, with photos.</li>
        <li>Posting and claiming need a connection. A banner tells you when you are offline.</li>
        <li>On Android, open the menu and tap “Install the app on this phone” to add it to your home screen. On iPhone, use Share, then Add to Home Screen.</li>
      </ul>
    ),
  },
  {
    id: 'theme', title: 'Dark and light mode', Icon: Moon,
    body: <p>The hub opens in dark mode, which is easy on the eyes at night and saves battery on many phones. Tap the sun or moon button at the top to switch. Your choice is remembered on that phone.</p>,
  },
  {
    id: 'expiry', title: 'How long posts stay up', Icon: BellRing,
    body: <p>Posts close after 60 days. We email you a reminder before that, and you can renew from your private link. Once an item is returned, its post shows “Returned” and leaves the search results.</p>,
  },
];

export function HowItWorks() {
  useDocumentTitle('How it works');
  return (
    <div className="mx-auto max-w-6xl px-4 pt-10">
      <header className="max-w-3xl">
        <h1 className="text-[34px] font-extrabold leading-[1.08] tracking-tight sm:text-[44px]">Everything the hub does</h1>
        <p className="mt-4 text-[17px] leading-relaxed text-ink-soft">
          No account and no password. Here is what happens from the moment you post, and every tool that helps lost things find their way back.
        </p>
      </header>

      <nav aria-label="On this page" className="-mx-4 mt-8 overflow-x-auto px-4 lg:hidden">
        <ul className="flex gap-2 pb-2">
          {parts.map((p) => (
            <li key={p.id}><a href={`#${p.id}`} className="block whitespace-nowrap rounded-full border border-line bg-surface px-3.5 py-1.5 text-sm font-semibold text-ink-soft hover:border-brand">{p.title}</a></li>
          ))}
        </ul>
      </nav>

      <div className="mt-8 grid gap-10 lg:grid-cols-[230px_1fr]">
        <nav aria-label="On this page" className="hidden lg:block">
          <ul className="sticky top-24 space-y-0.5 border-l border-line">
            {parts.map((p) => (
              <li key={p.id}><a href={`#${p.id}`} className="-ml-px block border-l-2 border-transparent py-1.5 pl-4 text-[15px] text-ink-soft hover:border-brand hover:text-ink">{p.title}</a></li>
            ))}
          </ul>
        </nav>

        <div className="max-w-[44rem] divide-y divide-line">
          {parts.map(({ id, title, Icon, body }) => (
            <section key={id} id={id} aria-labelledby={`${id}-h`} className="scroll-mt-24 py-8 first:pt-0">
              <h2 id={`${id}-h`} className="flex items-center gap-3 text-[24px] font-extrabold tracking-tight">
                <Icon className="h-6 w-6 shrink-0 text-brand" aria-hidden="true" />{title}
              </h2>
              <div className="guide mt-4 text-[16px] leading-relaxed text-ink-soft">{body}</div>
            </section>
          ))}

          <section className="py-8">
            <h2 className="text-[24px] font-extrabold tracking-tight">Ready?</h2>
            <div className="mt-4 flex flex-wrap gap-3">
              <LinkButton to="/report/lost" variant="lost" icon={<PackageSearch className="h-5 w-5" />}>I lost something</LinkButton>
              <LinkButton to="/report/found" variant="found" icon={<HandHeart className="h-5 w-5" />}>I found something</LinkButton>
              <LinkButton to="/tags" variant="secondary" icon={<QrCode className="h-5 w-5" />}>Make a QR tag</LinkButton>
            </div>
            <p className="mt-6 flex items-center gap-2 text-sm text-muted">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              Designed and built by <a href={BUILDER.url} target="_blank" rel="noopener noreferrer" className={a}>{BUILDER.name}</a>.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
