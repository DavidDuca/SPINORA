import { ReactNode } from 'react';
import { Logo } from '../../components/Logo';
export default function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
      <div className="mb-6 flex justify-center"><Logo /></div>
      <div className="card p-4 sm:p-8"><h1 className="text-2xl font-bold">{title}</h1>{subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}<div className="mt-6">{children}</div></div>
    </div>
  );
}
