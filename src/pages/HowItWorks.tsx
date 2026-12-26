import {
  AlertTriangle, BadgeCheck, BellRing, Clock, Flag, HandHeart, Handshake, IdCard, KeyRound, Link2, MessageCircle,
  PackageSearch, QrCode, ScanLine, Search, ShieldCheck, Sparkles, Ticket, UserCog, WifiOff, Wrench,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { LinkButton } from '@/components/ui/Button';
import { BUILDER } from '@/lib/config';
import { usePublicConfig } from '@/lib/config-context';
import { useDocumentTitle } from '@/lib/hooks';

const a = 'font-semibold text-brand hover:underline';
type Icon = typeof Sparkles;

/** The journey of an item, shown as a diagram. */
const JOURNEY: { Icon: Icon; t: string; d: string }[] = [
  { Icon: PackageSearch, t: 'Reported', d: 'Lost or found post, no account' },
  { Icon: BadgeCheck, t: 'Checked', d: 'A moderator approves it' },
  { Icon: Sparkles, t: 'Matched', d: 'Similar posts are linked' },
  { Icon: HandHeart, t: 'Claimed', d: 'The owner answers a secret question' },
  { Icon: KeyRound, t: 'Verified', d: 'The answer is checked' },
  { Icon: Handshake, t: 'Returned', d: 'In person, in public, with ID' },
];

interface Path { id: string; Icon: Icon; who: string; steps: ReactNode[]; cta?: { to: string; label: string }; issues?: boolean }
const PATHS: Path[] = [
  { id: 'lost', Icon: PackageSearch, who: 'If you lost something', cta: { to: '/report/lost', label: 'Start a report' }, steps: [
    'Search the found items first. It may already be here.',
    <>Start a <Link to="/report/lost" className={a}>lost-item report</Link>: five short steps. Matching found items appear while you type.</>,
    'Add private identifying marks. Only moderators see them.',
    'Leave your email and keep match alerts on. We email you the moment a similar found item is posted.',
    'Keep your private link to edit, close or renew the post.',
  ] },
  { id: 'found', Icon: HandHeart, who: 'If you found something', cta: { to: '/report/found', label: 'Help return an item' }, steps: [
    'Keep the item safe. Do not post photos of ID or bank card numbers anywhere.',
    <>Post it as <Link to="/report/found" className={a}>found</Link> with a general description and a photo.</>,
    'Write one hidden detail only the owner would know. It is never shown publicly.',
    'If someone is already looking for it, they are emailed when your post goes live.',
    'Once the owner is confirmed, hand it over in a busy public place after they show ID.',
  ] },
  { id: 'scanned', Icon: ScanLine, who: 'If you scanned a QR tag', steps: [
    'You found something with a hub sticker. Thank you for scanning.',
    'You see the item’s name and the owner’s note, never their email or number.',
    'Say where you found it and leave a short message. A contact is optional.',
    'The owner gets an email straight away. You can also post the item as found.',
  ] },
  { id: 'claim', Icon: KeyRound, who: 'If you want to claim an item', steps: [
    'Open the found item and tap “This is mine”.',
    'Describe the item in detail and answer the secret question about it.',
    'A moderator compares your answer with what the finder told us. Vague answers get a follow-up question.',
    'Once confirmed, you and the finder are put in touch, with the safe handover places.',
    'Bring your student or staff ID to the handover.',
  ] },
  { id: 'issue', Icon: Wrench, who: 'If you want to report a campus issue', issues: true, cta: { to: '/report/issue', label: 'Report a campus issue' }, steps: [
    'If anyone is in danger, move away and call for help first.',
    'Choose the kind of issue, where it is and how urgent it is. Photos or a short video help.',
    'Stay anonymous, or leave an email to get progress updates.',
    'The maintenance team reviews, assigns and fixes it, and the public timeline shows each step.',
  ] },
  { id: 'offline', Icon: WifiOff, who: 'If you are offline', cta: { to: '/offline', label: 'What works offline' }, steps: [
    'Open the hub from your home screen. It works after your first visit.',
    'Read this guide and the safety page, and see items you opened before.',
    'Start or continue a report, or prepare a claim. It is saved on your phone.',
    'When you reconnect, the hub tells you your draft is ready, and you tap send.',
  ] },
  { id: 'moderator', Icon: UserCog, who: 'If you are on the team', steps: [
    'Sign in at Team sign-in with the account the main administrator created for you.',
    'Review new posts and claims daily. Approve, ask for more detail, or reject with a reason.',
    'Check possible matches and flagged posts. Record every handover with the type of ID seen.',
    'Each role sees only what it needs: moderators, maintenance managers and read-only analysts.',
  ] },
];

interface Topic { id: string; Icon: Icon; title: string; body: ReactNode; issues?: boolean }
const TOPICS: Topic[] = [
  { id: 'matching', Icon: Sparkles, title: 'How automatic matching works', body: <>
    <p>The hub compares lost and found posts by category, place, date, colour, brand and the words used to describe them, and gives each pair points. Close pairs are marked “Strong match”, looser ones “Possible match”.</p>
    <p>You see matches while you type a report, on your confirmation page, on every item page, and by email later if you asked for alerts. Only public details are used. Hidden details and contact details are never used to match.</p>
  </> },
  { id: 'hidden', Icon: KeyRound, title: 'How hidden details protect owners', body: <>
    <p>Whoever posts a found item writes one detail only the real owner would know, like the lock-screen picture or what is inside. It is stored privately and never shown. Anyone who claims the item must describe it in their own words, and a moderator compares the two.</p>
  </> },
  { id: 'review', Icon: BadgeCheck, title: 'How posts and claims are reviewed', body: <>
    <p>Every new post waits for a moderator. They check it is a real campus item, that the public text has no phone numbers, ID numbers or other people’s names, and that photos show nothing personal. They approve it, fix small mistakes, or reject it with a reason you receive by email.</p>
    <p>Claims are reviewed the same way: the moderator checks the answer, asks for more detail if needed, and approves only one claimant. If two people claim the same item, both are asked for more.</p>
  </> },
  { id: 'handover', Icon: Handshake, title: 'How safe handovers work', body: <ul>
    <li>Once a claim is approved, both people get each other’s preferred contact and a list of safe public places.</li>
    <li>Meet in daylight in a busy place. The owner shows a student or staff ID, and the name must match.</li>
    <li>The team records that a handover happened and the type of ID seen. ID numbers are never written down.</li>
    <li>Nobody pays or is paid. Ever.</li>
  </ul> },
  { id: 'sensitive', Icon: IdCard, title: 'ID cards and bank cards', body: <>
    <p>Posts about ID cards and bank cards never show photos publicly, and their descriptions must leave out names and numbers. Hand such items to the team if you can. Bank cards should be cancelled by their owner, whatever happens.</p>
  </> },
  { id: 'qr', Icon: QrCode, title: 'How QR tags work', body: <>
    <p><Link to="/tags" className={a}>Make a free tag</Link> with an item name and your email, then download the PDF sticker sheet and print it at any business centre. Whoever finds the item scans the sticker with their camera, says where it is, and you get an email. Your private tag page shows every scan, lets you change the note, print again, mark the item as recovered, or switch the tag off.</p>
  </> },
  { id: 'whatsapp', Icon: MessageCircle, title: 'How WhatsApp sharing works', body: <>
    <p>Every item page has “Share on WhatsApp”, which sends a short message with the link, and “Status card”, which makes a picture sized for your status with a QR code that opens the post. On most phones it shares straight to WhatsApp. Your contact details are never on the card.</p>
  </> },
  { id: 'tickets', Icon: Ticket, title: 'Claim tickets and the returned stamp', body: <>
    <p>After posting you get a claim ticket, styled like a boarding pass, with your reference code and a QR code that opens your post. When an item gets back to its owner, it is stamped “Returned” across the site.</p>
  </> },
  { id: 'links', Icon: Link2, title: 'Private management links', body: <>
    <p>After you post, you get a private link (also emailed if you gave an email). It lets you edit the post, close it when the item is found, or renew it before it expires. Only a scrambled copy is stored, so the team cannot see your link and nobody can guess it. Anyone who has the link can change your post, so don’t share it. Posts you made are also listed under <Link to="/saved" className={a}>On this phone</Link>.</p>
  </> },
  { id: 'expiry', Icon: Clock, title: 'How long posts stay up', body: <>
    <p>Posts close automatically after 60 days. We email a reminder a few days before, and you can renew from your private link. Returned items show “Returned” and leave the search results. Personal details are deleted automatically some months after a post ends.</p>
  </> },
  { id: 'abuse', Icon: Flag, title: 'Reporting abuse', body: <>
    <p>Every post has “Report this post”. If several different people report the same post, it is hidden automatically until a moderator checks it. Fake posts, scams and false claims are rejected, and the team can block a phone or email address that keeps sending them. Daily limits per phone stop anyone flooding the hub.</p>
  </> },
  { id: 'issues', Icon: Wrench, title: 'How campus maintenance reporting works', issues: true, body: <>
    <p>Report broken lights, leaks, damaged paths, unsafe areas and more, with an urgency level and optional photos or a short video. The maintenance team reviews each report, assigns it, and updates its status (under review, assigned, in progress, waiting for parts, resolved). The public timeline shows each step; internal notes and your contact details are never public.</p>
  </> },
  { id: 'offline', Icon: WifiOff, title: 'What works offline, and what needs a connection', body: <>
    <p><strong>Works offline:</strong> opening the installed app, this guide, the safety page, items you opened before (with photos), your posts and QR tags, starting or continuing a report, and preparing a claim.</p>
    <p><strong>Needs a connection:</strong> sending a report or claim, uploading photos, email alerts, new matches and the latest posts. A report saved offline is never shown as sent until it really is.</p>
  </> },
  { id: 'privacy', Icon: ShieldCheck, title: 'How personal data is protected', body: <>
    <p>No account, no password. Phone numbers and emails are never shown publicly, and are shared only with the other person once a claim is confirmed. The team sees only what their role needs. Every team action is recorded in an audit log. Read the full <Link to="/safety" className={a}>safety and privacy notice</Link>.</p>
  </> },
  { id: 'suspicious', Icon: AlertTriangle, title: 'If you get a suspicious message', body: <ul>
    <li>The hub and its team never ask for money, passwords, PINs, bank details or one-time codes.</li>
    <li>Anyone asking you to pay a “finder’s fee” or a “delivery fee” is running a scam. Stop replying.</li>
    <li>Report the post, and tell the team through the <Link to="/contact" className={a}>contact page</Link>.</li>
  </ul> },
];

const FAQ: { q: string; a: ReactNode; issues?: boolean }[] = [
  { q: 'Do I need an account?', a: 'No. Anyone can post, claim or make a QR tag without signing up. Only the team signs in.' },
  { q: 'Can I report anonymously?', a: 'Lost and found posts need a name and one way to reach you, but those details are never shown publicly. Campus issues can be fully anonymous.' },
  { q: 'What if I don’t have a photo?', a: 'That is fine. Your post shows a drawing of its category, clearly labelled, and a good description works well. For lost items, a photo of a similar item also helps.' },
  { q: 'What if I don’t know the exact location?', a: 'Choose the most likely place and describe what you remember, such as “between the library and the cafeteria”. Matching still works on category, date and description.' },
  { q: 'How do I prove an item belongs to me?', a: 'Describe it in detail and answer the secret question set by the finder, such as the lock-screen picture or what is inside. Then show your ID at the handover.' },
  { q: 'Can I edit my report?', a: 'Yes, with the private link you got after posting. Edits to the public text are checked again before they go live.' },
  { q: 'How long will my report stay active?', a: '60 days. We email you before it closes, and you can renew it from your private link.' },
  { q: 'How are false claims handled?', a: 'A moderator checks every claim against the hidden detail. Wrong or vague claims are rejected, and an item is only handed over after an ID check, so a false claim gets nowhere. Moderators can see when the same phone keeps making claims, and can block it.' },
  { q: 'What happens to an ID card?', a: 'Its photos are never published. Hand it to the team; the owner is contacted and collects it after proving who they are.' },
  { q: 'What if I have no internet?', a: 'Start your report anyway. It is saved on your phone and the hub tells you when you can send it. You can also read this guide and see items you opened before.' },
  { q: 'Can I delete my information?', a: <>Close your post with your private link, or ask the team through the <Link to="/contact" className={a}>contact page</Link> and we will remove your details within 7 days. Personal details are also deleted automatically after a while.</> },
  { q: 'How do I create a QR tag?', a: <>Go to <Link to="/tags" className={a}>QR tags</Link>, give the item a name and your email, then download the PDF sheet and print it. It takes about a minute.</> },
  { q: 'Can I share an item on WhatsApp?', a: 'Yes. Every item page has “Share on WhatsApp” and a “Status card” picture for your status or class groups.' },
  { q: 'How do I report a dangerous or urgent issue?', a: 'If anyone is in danger, call campus security or emergency services first. Then report it here with “Critical” urgency so the maintenance team sees it at the top.' },
  { q: 'Is this an official AFIT system?', a: `No. It is a student project designed and built by ${BUILDER.name}, and not an official AFIT administrative system unless formally approved.` },
];

export function HowItWorks() {
  useDocumentTitle('How it works');
  const { config } = usePublicConfig();
  const issues = config?.settings.issues_enabled === true;
  const paths = PATHS.filter((p) => !p.issues || issues);
  const topics = TOPICS.filter((t) => !t.issues || issues);
  const faq = FAQ.filter((f) => !f.issues || issues);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-10">
      <header className="max-w-3xl">
        <h1 className="text-[36px] font-extrabold leading-[1.05] tracking-tight sm:text-[48px]">How the hub works</h1>
        <p className="mt-4 text-[17px] leading-relaxed text-ink-soft">
          No account and no password. Pick what brings you here, or read on for everything the hub does to get things home safely.
        </p>
      </header>

      <nav aria-label="Pick your situation" className="mt-8">
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {paths.map((p) => (
            <li key={p.id}>
              <a href={`#path-${p.id}`} className="flex h-full items-center gap-3 rounded-2xl border border-line bg-surface p-4 font-semibold hover:border-brand">
                <p.Icon className="h-5 w-5 shrink-0 text-brand" aria-hidden="true" />{p.who}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <section aria-labelledby="journey" className="mt-14">
        <h2 id="journey" className="text-[26px] font-extrabold tracking-tight">From lost to returned</h2>
        <p className="mt-1 text-[15px] text-muted">The journey of every item, start to finish.</p>
        <ol className="mt-6 grid gap-0 sm:grid-cols-3 lg:grid-cols-6">
          {JOURNEY.map(({ Icon, t, d }, i) => (
            <li key={t} className="relative flex gap-4 pb-6 sm:block sm:pb-0 sm:pr-4">
              {i < JOURNEY.length - 1 && <span className="absolute left-6 top-12 h-full w-0.5 bg-line sm:left-12 sm:top-6 sm:h-0.5 sm:w-[calc(100%-3rem)]" aria-hidden="true" />}
              <span className={`relative z-10 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${i === JOURNEY.length - 1 ? 'bg-found text-on-solid' : 'border border-line bg-surface text-brand'}`}>
                <Icon className="h-6 w-6" aria-hidden="true" />
              </span>
              <span className="sm:mt-3 sm:block">
                <span className="block font-mono text-[12px] font-semibold text-muted">Step {i + 1}</span>
                <span className="block font-bold">{t}</span>
                <span className="block text-sm text-ink-soft">{d}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="paths" className="mt-14">
        <h2 id="paths" className="text-[26px] font-extrabold tracking-tight">Step by step, for your situation</h2>
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          {paths.map((p) => (
            <article key={p.id} id={`path-${p.id}`} className="scroll-mt-24 rounded-2xl border border-line bg-surface p-5 sm:p-6">
              <h3 className="flex items-center gap-3 text-lg font-extrabold"><p.Icon className="h-6 w-6 text-brand" aria-hidden="true" />{p.who}</h3>
              <ol className="mt-4 space-y-3">
                {p.steps.map((s, i) => (
                  <li key={i} className="flex gap-3 text-[15px] leading-relaxed text-ink-soft">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[13px] font-bold text-brand-dark">{i + 1}</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ol>
              {p.cta && <Link to={p.cta.to} className="mt-4 inline-block font-semibold text-brand hover:underline">{p.cta.label}</Link>}
            </article>
          ))}
        </div>
      </section>

      <div className="mt-14 grid gap-10 lg:grid-cols-[230px_1fr]">
        <nav aria-label="Topics" className="hidden lg:block">
          <p className="mb-2 text-sm font-bold">Topics</p>
          <ul className="sticky top-24 space-y-0.5 border-l border-line">
            {topics.map((t) => (
              <li key={t.id}><a href={`#${t.id}`} className="-ml-px block border-l-2 border-transparent py-1.5 pl-4 text-[14px] text-ink-soft hover:border-brand hover:text-ink">{t.title}</a></li>
            ))}
            <li><a href="#faq" className="-ml-px block border-l-2 border-transparent py-1.5 pl-4 text-[14px] text-ink-soft hover:border-brand hover:text-ink">Questions people ask</a></li>
          </ul>
        </nav>
        <div className="max-w-[44rem]">
          <h2 className="text-[26px] font-extrabold tracking-tight">Everything in detail</h2>
          <div className="mt-2 divide-y divide-line">
            {topics.map(({ id, Icon, title, body }) => (
              <section key={id} id={id} aria-labelledby={`${id}-h`} className="scroll-mt-24 py-7">
                <h3 id={`${id}-h`} className="flex items-center gap-3 text-[20px] font-extrabold tracking-tight">
                  <Icon className="h-5 w-5 shrink-0 text-brand" aria-hidden="true" />{title}
                </h3>
                <div className="guide mt-3 text-[16px] leading-relaxed text-ink-soft">{body}</div>
              </section>
            ))}
          </div>

          <section id="faq" aria-labelledby="faq-h" className="scroll-mt-24 pt-10">
            <h2 id="faq-h" className="text-[26px] font-extrabold tracking-tight">Questions people ask</h2>
            <div className="mt-4 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
              {faq.map((f) => (
                <details key={f.q} className="group p-4 sm:p-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-bold">
                    {f.q}<span className="text-xl text-brand transition-transform group-open:rotate-45" aria-hidden="true">+</span>
                  </summary>
                  <div className="mt-2 text-[15px] leading-relaxed text-ink-soft">{f.a}</div>
                </details>
              ))}
            </div>
          </section>

          <section className="py-10">
            <h2 className="text-[22px] font-extrabold tracking-tight">Ready?</h2>
            <div className="mt-4 flex flex-wrap gap-3">
              <LinkButton to="/report/lost" variant="lost" icon={<PackageSearch className="h-5 w-5" />}>Start a report</LinkButton>
              <LinkButton to="/report/found" variant="found" icon={<HandHeart className="h-5 w-5" />}>Help return an item</LinkButton>
              <LinkButton to="/tags" variant="secondary" icon={<QrCode className="h-5 w-5" />}>Create a free QR tag</LinkButton>
              <LinkButton to="/browse" variant="secondary" icon={<Search className="h-5 w-5" />}>Browse items</LinkButton>
            </div>
            <p className="mt-6 flex items-center gap-2 text-sm text-muted">
              <BellRing className="h-4 w-4" aria-hidden="true" />
              Designed and built by <a href={BUILDER.url} target="_blank" rel="noopener noreferrer" className={a}>{BUILDER.name}</a>.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
