import fs from 'node:fs';
import path from 'node:path';
import type { Metadata } from 'next';
import { ARTICLES } from '@/lib/dsa';
import { allModuleArticles, COMPANY_GUIDES } from '@/lib/modules';
import { moduleInfo, COMPANY_GROUPS } from '@/lib/catalog';
import { SearchView, type SearchEntry } from '@/components/SearchView';

export const metadata: Metadata = { title: 'Search', description: 'Search every Korkai article and company guide.' };

// Company guides link to their pages only once those pages exist (they are built separately).
const companyPages = fs.existsSync(path.join(process.cwd(), 'app/companies/[id]'));

function entries(): SearchEntry[] {
  const out: SearchEntry[] = ARTICLES.map(a => ({ group: 'Data structures and algorithms', title: a.title, summary: a.summary, href: `/learn/dsa/${a.slug}/`, meta: `${a.minutes} min` }));
  for (const a of allModuleArticles)
    out.push({ group: moduleInfo(a.module).name, title: a.title, summary: a.summary, href: `/learn/${a.module}/${a.slug}/`, meta: `${a.sectionTitle} · ${a.minutes} min` });
  for (const c of COMPANY_GUIDES)
    out.push({
      group: 'Companies',
      title: c.name,
      summary: c.summary,
      href: companyPages ? `/companies/${c.id}/` : null,
      meta: [COMPANY_GROUPS[c.group as keyof typeof COMPANY_GROUPS], c.roles.join(', ')].filter(Boolean).join(' · '),
    });
  return out;
}

export default function Page() {
  return <SearchView entries={entries()} />;
}
