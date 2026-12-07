import { Notice } from '../components/ui';

const DOCS: Record<string, { title: string; body: string[] }> = {
  terms: { title: 'Terms of use', body: [
    'SPINORA is a licensed gaming platform. Deposits, wagers and withdrawals are subject to account verification and the operator rules.',
    'You must be at least 18 years old to register. You are responsible for keeping your login details private.',
    'Game results are generated on the server. Results and balances shown in your browser are display copies and cannot be changed by you or by administrators for individual players.',
    'A deposit request is a request for review. It is not a payment confirmation and is not credited until an administrator has approved it.',
    'Withdrawal requests include the payout provider and account details you submit. The requested balance is reserved while pending. This prototype records administrator decisions but does not transfer funds.',
    'We may suspend accounts that break these terms or the law.'] },
  privacy: { title: 'Privacy policy', body: [
    'We collect the details you give when you register (name, username, email, mobile number, date of birth) and the activity on your account (wallet entries, deposit and withdrawal requests, game sessions). Withdrawal payout details are visible to administrators for request review.',
    'Receipt screenshots you upload are stored privately. Only you and platform administrators can open them.',
    'Passwords are stored as one-way hashes. We do not sell your information.',
    'Contact the operator to ask for a copy of your data or to correct it.'] },
  'responsible-gaming': { title: 'Responsible gaming', body: [
    'Play for entertainment. Only people aged 18 and over may use SPINORA.',
    'Set limits on the time you spend playing. Take regular breaks.',
    'Never play to recover losses, and never play when you are upset or under pressure.',
    'If gaming is causing you stress or affecting your relationships, work or money, stop playing and talk to someone you trust or a qualified support service in your area.',
    "Use the operator's approved self-exclusion, limit and support tools when needed."] },
};
export default function Policy({ doc }: { doc: keyof typeof DOCS }) {
  const d = DOCS[doc];
  return (
    <article className="mx-auto max-w-2xl space-y-4 px-4 py-12">
      <h1 className="text-3xl font-bold">{d.title}</h1>
      <Notice tone="warn">Platform policies are approved by the licensed operator.</Notice>
      {d.body.map((p, i) => <p key={i} className="leading-relaxed text-muted">{p}</p>)}
    </article>
  );
}
