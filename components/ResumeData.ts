// Resume builder data: the resume shape, starter templates (original sample content, all
// people and companies fictional) and the ATS checklist. Everything stays in this browser.

export type SectionId = 'summary' | 'skills' | 'experience' | 'projects' | 'education' | 'extras';

export interface Job { title: string; org: string; location: string; dates: string; bullets: string }
export interface Project { name: string; tech: string; link: string; dates: string; bullets: string }
export interface School { degree: string; school: string; location: string; dates: string; details: string }
export interface Group { label: string; items: string }

export interface Resume {
  template: string;
  name: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  links: string;
  summary: string;
  skills: Group[];
  experience: Job[];
  experienceTitle: string;
  projects: Project[];
  education: School[];
  extras: Group[];
  extrasTitle: string;
  order: SectionId[];
}

export const SECTION_TITLES: Record<SectionId, string> = {
  summary: 'Summary',
  skills: 'Skills',
  experience: 'Experience',
  projects: 'Projects',
  education: 'Education',
  extras: 'Achievements',
};

export interface Template { id: string; name: string; who: string; resume: Resume }

const contact = { email: 'your.name@example.com', phone: '+91 90000 00000', location: 'Bengaluru, India' };

export const TEMPLATES: Template[] = [
  {
    id: 'fresher-sde',
    name: 'Fresher SDE',
    who: 'Final-year students and new graduates applying for software roles.',
    resume: {
      template: 'fresher-sde',
      name: 'Ananya Rao',
      headline: 'Software Engineer (New Graduate)',
      ...contact,
      links: 'github.com/your-handle\nlinkedin.com/in/your-handle',
      summary: 'Computer science graduate who enjoys turning slow, manual processes into small, reliable tools. Solved 400+ DSA problems, built two full-stack projects used by real students and interned on a payments backend team.',
      skills: [
        { label: 'Languages', items: 'Java, Python, C++, JavaScript, SQL' },
        { label: 'Frameworks', items: 'Spring Boot, React, Node.js, Express' },
        { label: 'Tools', items: 'Git, Docker, PostgreSQL, Redis, Linux, Postman' },
        { label: 'Core CS', items: 'Data structures and algorithms, OOP, DBMS, operating systems, computer networks' },
      ],
      experienceTitle: 'Internships',
      experience: [
        {
          title: 'Software Engineering Intern', org: 'Finlytics Payments (fictional)', location: 'Remote', dates: 'May 2025 – Jul 2025',
          bullets: 'Built a retry queue for failed refund webhooks in Spring Boot, cutting manual refund tickets by about 30%\nWrote 45 unit and integration tests, raising coverage of the refunds module from 52% to 81%\nAdded request tracing IDs to logs, which shortened on-call debugging for the team',
        },
      ],
      projects: [
        {
          name: 'CampusSwap', tech: 'React, Node.js, PostgreSQL', link: 'github.com/your-handle/campusswap', dates: '2025',
          bullets: 'Marketplace for students to trade used books; 600+ listings from 3 colleges in the first semester\nDesigned the schema and search with trigram indexes, keeping searches under 80 ms at 20k rows\nAdded email sign-in and rate limiting to stop spam listings',
        },
        {
          name: 'Visual Pathfinder', tech: 'TypeScript, Canvas', link: 'your-handle.github.io/pathfinder', dates: '2024',
          bullets: 'Interactive visualiser for BFS, Dijkstra and A* on a grid with adjustable walls and weights\nUsed by juniors in our DSA club to prepare for placement tests',
        },
      ],
      education: [
        { degree: 'B.Tech in Computer Science and Engineering', school: 'Your College of Engineering', location: 'Pune', dates: '2022 – 2026', details: 'CGPA 8.6/10 · Coursework: algorithms, databases, operating systems, networks' },
      ],
      extrasTitle: 'Achievements',
      extras: [
        { label: '', items: 'Rated 1750 on Codeforces (Expert); top 3% in a national coding contest' },
        { label: '', items: 'Led the college coding club; ran 12 workshops for 200+ students' },
      ],
      order: ['summary', 'education', 'skills', 'experience', 'projects', 'extras'],
    },
  },
  {
    id: 'experienced-sde',
    name: 'Experienced SDE / backend',
    who: 'Engineers with 2+ years of work experience, especially backend.',
    resume: {
      template: 'experienced-sde',
      name: 'Rohan Iyer',
      headline: 'Senior Backend Engineer',
      ...contact,
      links: 'github.com/your-handle\nlinkedin.com/in/your-handle',
      summary: 'Backend engineer with 5 years of experience building high-traffic APIs and data pipelines in Java and Go. Known for owning services end to end, from design reviews to on-call, and for making systems cheaper and easier to run.',
      skills: [
        { label: 'Languages', items: 'Java, Go, Python, SQL' },
        { label: 'Backend', items: 'Spring Boot, gRPC, REST, Kafka, Redis, PostgreSQL, DynamoDB' },
        { label: 'Cloud & ops', items: 'AWS (ECS, Lambda, S3, RDS), Docker, Kubernetes, Terraform, Grafana, Prometheus' },
        { label: 'Practices', items: 'System design, event-driven architecture, observability, code review, mentoring' },
      ],
      experienceTitle: 'Experience',
      experience: [
        {
          title: 'Senior Software Engineer', org: 'QuickCart (fictional)', location: 'Bengaluru', dates: 'Mar 2023 – Present',
          bullets: 'Led the redesign of order checkout into three services, handling 4x festive-sale peak traffic with p99 latency under 250 ms\nIntroduced idempotency keys and an outbox pattern, removing duplicate order charges that cost about ₹12 lakh a quarter\nCut AWS spend for the platform team by 22% by right-sizing clusters and moving cold data to S3\nMentored 4 engineers; two were promoted within a year',
        },
        {
          title: 'Software Engineer', org: 'LedgerLoop (fictional)', location: 'Hyderabad', dates: 'Jul 2021 – Feb 2023',
          bullets: 'Built a Kafka-based reconciliation pipeline processing 8M transactions a day with exactly-once results\nOwned the payouts API; reduced failed payouts from 1.8% to 0.4% with smarter retries and alerting\nWrote the team’s on-call runbook, lowering mean time to recovery from 50 to 18 minutes',
        },
      ],
      projects: [
        {
          name: 'tinylimiter', tech: 'Go, Redis', link: 'github.com/your-handle/tinylimiter', dates: '2024',
          bullets: 'Open-source sliding-window rate limiter library with 300+ GitHub stars and 6 outside contributors',
        },
      ],
      education: [
        { degree: 'B.E. in Information Technology', school: 'Your University', location: 'Chennai', dates: '2017 – 2021', details: '' },
      ],
      extrasTitle: 'Certifications',
      extras: [
        { label: '', items: 'AWS Certified Solutions Architect – Associate (2024)' },
      ],
      order: ['summary', 'experience', 'skills', 'projects', 'education', 'extras'],
    },
  },
  {
    id: 'data-ml',
    name: 'Data / ML',
    who: 'Data analysts, data scientists, data engineers and ML engineers.',
    resume: {
      template: 'data-ml',
      name: 'Meera Kulkarni',
      headline: 'Data Scientist',
      ...contact,
      links: 'github.com/your-handle\nkaggle.com/your-handle\nlinkedin.com/in/your-handle',
      summary: 'Data scientist with 3 years of experience shipping models that move business metrics, from churn prediction to demand forecasting. Comfortable across the stack: SQL and pipelines, experimentation, modelling and putting models into production.',
      skills: [
        { label: 'Languages', items: 'Python, SQL, R' },
        { label: 'ML', items: 'scikit-learn, XGBoost, PyTorch, time-series forecasting, NLP, A/B testing' },
        { label: 'Data', items: 'pandas, Spark, Airflow, dbt, BigQuery, Snowflake' },
        { label: 'Deployment', items: 'FastAPI, Docker, MLflow, AWS SageMaker' },
        { label: 'Analysis', items: 'Statistics, experiment design, Tableau, Looker' },
      ],
      experienceTitle: 'Experience',
      experience: [
        {
          title: 'Data Scientist', org: 'StreamNest (fictional)', location: 'Mumbai', dates: 'Jan 2023 – Present',
          bullets: 'Built a churn model (AUC 0.86) that drove a retention campaign, saving an estimated 9,000 subscribers a quarter\nDesigned and analysed 15 A/B tests; introduced CUPED, cutting required sample sizes by about 35%\nMoved batch scoring to Airflow and MLflow, reducing model refresh time from 2 days to 3 hours',
        },
        {
          title: 'Data Analyst', org: 'Freshbasket (fictional)', location: 'Pune', dates: 'Jul 2021 – Dec 2022',
          bullets: 'Created a store-level demand forecast that reduced vegetable waste by 11% across 40 stores\nAutomated weekly business reviews in SQL and Looker, saving the ops team 10 hours a week',
        },
      ],
      projects: [
        {
          name: 'Clinic queue predictor', tech: 'Python, LightGBM, FastAPI', link: 'github.com/your-handle/queue-predictor', dates: '2024',
          bullets: 'Predicts outpatient waiting times from historical visits; mean absolute error of 6 minutes on held-out data',
        },
      ],
      education: [
        { degree: 'M.Sc. in Statistics', school: 'Your University', location: 'Pune', dates: '2019 – 2021', details: '' },
        { degree: 'B.Sc. in Mathematics', school: 'Your College', location: 'Nagpur', dates: '2016 – 2019', details: '' },
      ],
      extrasTitle: 'Certifications and publications',
      extras: [
        { label: '', items: 'Top 5% finish in a Kaggle tabular competition (2023)' },
      ],
      order: ['summary', 'skills', 'experience', 'projects', 'education', 'extras'],
    },
  },
  {
    id: 'switcher',
    name: 'Career switcher (non-CS)',
    who: 'People moving into tech from mechanical, civil, electrical, commerce, teaching and other fields.',
    resume: {
      template: 'switcher',
      name: 'Karthik Menon',
      headline: 'Junior Full Stack Developer',
      ...contact,
      links: 'github.com/your-handle\nyour-portfolio.example.com\nlinkedin.com/in/your-handle',
      summary: 'Mechanical engineer turned developer. After 3 years running production planning at a manufacturing plant, I taught myself JavaScript and Python and have built 4 deployed projects. I bring strong problem solving, data skills and experience working with operations teams and deadlines.',
      skills: [
        { label: 'Languages', items: 'JavaScript, TypeScript, Python, SQL, HTML, CSS' },
        { label: 'Frameworks', items: 'React, Next.js, Node.js, Express, Django' },
        { label: 'Tools', items: 'Git, PostgreSQL, MongoDB, Vercel, Docker basics' },
        { label: 'Transferable', items: 'Process improvement, Excel modelling, stakeholder communication, planning under deadlines' },
      ],
      experienceTitle: 'Experience',
      experience: [
        {
          title: 'Production Planning Engineer', org: 'Precision Castings (fictional)', location: 'Coimbatore', dates: 'Jun 2021 – Jun 2024',
          bullets: 'Built Excel and Python scripts that automated daily production scheduling, saving 6 hours of manual work a week\nReduced machine idle time by 14% by analysing downtime logs and changing shift handovers\nWorked daily with sales, quality and maintenance teams to deliver orders on time',
        },
      ],
      projects: [
        {
          name: 'ShopFloor Tracker', tech: 'Next.js, PostgreSQL', link: 'github.com/your-handle/shopfloor', dates: '2025',
          bullets: 'Web app for small workshops to track jobs, machines and delays; used by 2 local workshops\nBuilt role-based access, CSV export and a dashboard of on-time delivery',
        },
        {
          name: 'Expense Splitter', tech: 'React, Node.js, MongoDB', link: 'github.com/your-handle/splitter', dates: '2024',
          bullets: 'Splits group expenses with the fewest settle-up payments using a greedy algorithm',
        },
      ],
      education: [
        { degree: 'B.E. in Mechanical Engineering', school: 'Your College', location: 'Coimbatore', dates: '2017 – 2021', details: '' },
      ],
      extrasTitle: 'Training and certificates',
      extras: [
        { label: '', items: 'Full stack web development course, 6 months, 30+ graded assignments (2024)' },
        { label: '', items: 'Korkai: DSA path and DBMS module completed' },
      ],
      order: ['summary', 'skills', 'projects', 'experience', 'education', 'extras'],
    },
  },
];

export function blankResume(): Resume {
  return {
    template: 'blank', name: '', headline: '', email: '', phone: '', location: '', links: '', summary: '',
    skills: [{ label: 'Languages', items: '' }], experience: [], experienceTitle: 'Experience', projects: [], education: [],
    extras: [], extrasTitle: 'Achievements', order: ['summary', 'skills', 'experience', 'projects', 'education', 'extras'],
  };
}

export function cloneTemplate(id: string): Resume {
  const t = TEMPLATES.find(x => x.id === id) ?? TEMPLATES[0];
  return JSON.parse(JSON.stringify(t.resume)) as Resume;
}

export const lines = (s: string) => s.split('\n').map(x => x.trim()).filter(Boolean);

export function sectionTitle(r: Resume, id: SectionId) {
  if (id === 'experience') return r.experienceTitle || SECTION_TITLES.experience;
  if (id === 'extras') return r.extrasTitle || SECTION_TITLES.extras;
  return SECTION_TITLES[id];
}

function hasSection(r: Resume, id: SectionId) {
  switch (id) {
    case 'summary': return !!r.summary.trim();
    case 'skills': return r.skills.some(g => g.items.trim());
    case 'experience': return r.experience.length > 0;
    case 'projects': return r.projects.length > 0;
    case 'education': return r.education.length > 0;
    case 'extras': return r.extras.some(g => g.items.trim());
  }
}
export const visibleSections = (r: Resume) => r.order.filter(id => hasSection(r, id));

/** Plain text (for pasting into application forms) or Markdown. */
export function resumeText(r: Resume, md: boolean): string {
  const out: string[] = [];
  const h = (t: string) => (md ? `## ${t}` : t.toUpperCase());
  const b = (t: string) => (md ? `- ${t}` : `• ${t}`);
  const c = [r.email, r.phone, r.location, ...lines(r.links)].filter(Boolean).join(' | ');
  out.push(md ? `# ${r.name || 'Your name'}` : (r.name || 'Your name'));
  if (r.headline) out.push(md ? `**${r.headline}**${c ? '  ' : ''}` : r.headline);
  if (c) out.push(c);
  for (const id of visibleSections(r)) {
    out.push('', h(sectionTitle(r, id)));
    if (id === 'summary') out.push(r.summary.trim());
    if (id === 'skills') for (const g of r.skills) if (g.items.trim()) {
      const line = g.label ? `${md ? `**${g.label}:**` : `${g.label}:`} ${g.items.trim()}` : g.items.trim();
      out.push(md ? `- ${line}` : line);
    }
    if (id === 'experience') for (const j of r.experience) {
      out.push(md ? `**${j.title}**, ${j.org}${j.location ? `, ${j.location}` : ''} (${j.dates})` : `${j.title}, ${j.org}${j.location ? `, ${j.location}` : ''} (${j.dates})`);
      for (const x of lines(j.bullets)) out.push(b(x));
      out.push('');
    }
    if (id === 'projects') for (const p of r.projects) {
      out.push(`${md ? `**${p.name}**` : p.name}${p.tech ? ` (${p.tech})` : ''}${p.dates ? `, ${p.dates}` : ''}${p.link ? ` | ${p.link}` : ''}`);
      for (const x of lines(p.bullets)) out.push(b(x));
      out.push('');
    }
    if (id === 'education') for (const e of r.education) {
      out.push(`${md ? `**${e.degree}**` : e.degree}, ${e.school}${e.location ? `, ${e.location}` : ''} (${e.dates})${md && e.details.trim() ? '  ' : ''}`);
      if (e.details.trim()) out.push(e.details.trim());
    }
    if (id === 'extras') for (const g of r.extras) if (g.items.trim()) out.push(b(g.label ? `${g.label}: ${g.items.trim()}` : g.items.trim()));
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

export interface CheckGroup { title: string; items: { id: string; text: string }[] }

export const CHECKLIST: CheckGroup[] = [
  {
    title: 'Format and ATS',
    items: [
      { id: 'one-column', text: 'One column, no tables, text boxes, icons or images that hold text.' },
      { id: 'one-page', text: 'One page if you have under 5 years of experience; two at most otherwise.' },
      { id: 'pdf', text: 'Saved as a text-based PDF (you can select and copy the text), unless the job asks for .docx.' },
      { id: 'fonts', text: 'A standard font at 10–12 pt, with consistent spacing and margins.' },
      { id: 'headings', text: 'Plain section headings an ATS knows: Summary, Experience, Projects, Education, Skills.' },
      { id: 'filename', text: 'File named like FirstName-LastName-Resume.pdf, not resume_final_v3.pdf.' },
      { id: 'no-photo', text: 'No photo, date of birth, marital status or full address (unless the country expects them).' },
    ],
  },
  {
    title: 'Header',
    items: [
      { id: 'contact', text: 'Professional email and a phone number with the country code.' },
      { id: 'links', text: 'GitHub, LinkedIn or portfolio links that work and show your best work first.' },
      { id: 'headline', text: 'A headline that matches the role you are applying for.' },
    ],
  },
  {
    title: 'Content',
    items: [
      { id: 'summary', text: 'Summary is 2–3 lines: who you are, your strongest skills and what you want next.' },
      { id: 'verbs', text: 'Every bullet starts with a strong past-tense verb (Built, Led, Reduced, Designed).' },
      { id: 'numbers', text: 'Most bullets show impact with a number: time saved, users, latency, money, percentage.' },
      { id: 'xyz', text: 'Bullets follow "did X, measured by Y, by doing Z", not a list of duties.' },
      { id: 'bullets-count', text: '3–5 bullets for recent roles, fewer for older ones; each bullet one or two lines.' },
      { id: 'reverse', text: 'Experience and education are in reverse chronological order.' },
      { id: 'dates', text: 'Dates use one format everywhere (for example Jan 2024 – Mar 2025).' },
      { id: 'projects', text: 'Projects say what problem they solve, the stack and a result, with a link.' },
      { id: 'skills-real', text: 'Skills list only things you can answer interview questions on.' },
      { id: 'no-ratings', text: 'No skill bars or self-ratings like "Java 4/5".' },
      { id: 'gaps', text: 'Any gap or career change is explained briefly and honestly (for example in the summary).' },
    ],
  },
  {
    title: 'Tailoring',
    items: [
      { id: 'keywords', text: 'Uses the exact keywords from the job description where they are true for you.' },
      { id: 'order', text: 'Most relevant section first: projects for freshers, experience for experienced people.' },
      { id: 'per-job', text: 'Saved a tailored copy for each kind of role you apply to.' },
    ],
  },
  {
    title: 'Final checks',
    items: [
      { id: 'spelling', text: 'Spell-checked and read aloud once; no typos in company or technology names.' },
      { id: 'tense', text: 'Present tense for your current role, past tense for everything else.' },
      { id: 'consistent', text: 'Consistent punctuation: all bullets end with a full stop, or none do.' },
      { id: 'reviewed', text: 'Someone else (a senior, friend or mentor) has reviewed it.' },
      { id: 'ats-test', text: 'Pasted the PDF text into a plain editor and checked nothing came out jumbled.' },
      { id: 'truthful', text: 'Everything is true and you can talk about every line for two minutes.' },
    ],
  },
];

export const CHECK_TOTAL = CHECKLIST.reduce((n, g) => n + g.items.length, 0);
