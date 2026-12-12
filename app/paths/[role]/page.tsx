import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ROLES } from '@/lib/catalog';
import { PathView } from '@/components/Paths';

export const dynamicParams = false;
export function generateStaticParams() {
  return ROLES.map(r => ({ role: r.id }));
}
export async function generateMetadata({ params }: { params: Promise<{ role: string }> }): Promise<Metadata> {
  const { role } = await params;
  const r = ROLES.find(x => x.id === role);
  return r ? { title: `${r.name} path`, description: r.blurb } : {};
}
export default async function Page({ params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  if (!ROLES.some(r => r.id === role)) notFound();
  return <PathView roleId={role} />;
}
