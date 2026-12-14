// Small line icons drawn for Korkai (stroke uses currentColor).
import type { SVGProps } from 'react';

const base = (p: SVGProps<SVGSVGElement>) => ({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, ...p });

export const IHome = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /><path d="M10 21v-6h4v6" /></svg>;
export const IBook = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" /><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" /></svg>;
export const IPath = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><circle cx="6" cy="5" r="2" /><circle cx="18" cy="12" r="2" /><circle cx="6" cy="19" r="2" /><path d="M8 5h6a4 4 0 0 1 0 8H10a4 4 0 0 0 0 8" /></svg>;
export const ICode = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="m8 7-5 5 5 5" /><path d="m16 7 5 5-5 5" /><path d="m14 4-4 16" /></svg>;
export const ICalendar = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><rect x="3" y="4.5" width="18" height="16.5" rx="2.5" /><path d="M3 9.5h18M8 2.5v4M16 2.5v4" /></svg>;
export const IChart = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>;
export const ITrophy = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4" /></svg>;
export const ISettings = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1A2 2 0 1 1 4.3 17l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1A2 2 0 1 1 7 4.3l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1A2 2 0 1 1 19.7 7l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>;
export const ISun = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>;
export const IMoon = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>;
export const IMenu = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M4 6h16M4 12h16M4 18h16" /></svg>;
export const IChevron = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="m9 6 6 6-6 6" /></svg>;
export const IPlay = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M7 4.5v15l12-7.5z" fill="currentColor" /></svg>;
export const IPause = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M8 5v14M16 5v14" strokeWidth={3} /></svg>;
export const IExternal = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" /></svg>;
export const IFlame = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M12 22c4 0 7-2.7 7-6.8 0-4.5-4-6.7-4-11.2-3 1.6-4.5 4.3-4.3 7.3C9.4 10.4 8.6 9.2 8.5 7.6 6.3 9.6 5 12.1 5 15.2 5 19.3 8 22 12 22z" fill="currentColor" fillOpacity={0.25} /></svg>;
export const IStar = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" fill="currentColor" fillOpacity={0.25} /></svg>;
export const IVideo = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><rect x="2.5" y="5.5" width="14" height="13" rx="2.5" /><path d="m16.5 10 5-3v10l-5-3" /></svg>;
export const IUser = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>;
export const IDownload = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M12 3v12M7 10l5 5 5-5M4 21h16" /></svg>;
export const ICheck = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>;
export const ICopy = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><rect x="8" y="8" width="13" height="13" rx="2.5" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></svg>;
export const IGrid = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><rect x="3" y="3" width="7.5" height="7.5" rx="2" /><rect x="13.5" y="3" width="7.5" height="7.5" rx="2" /><rect x="3" y="13.5" width="7.5" height="7.5" rx="2" /><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2" /></svg>;

export const ISearch = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>;
export const IBuilding = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16" /><path d="M16 9h2a2 2 0 0 1 2 2v10M2 21h20M8 7h4M8 11h4M8 15h4" /></svg>;
export const IMic = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><rect x="9" y="2.5" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5M8.5 21.5h7" /></svg>;
export const IFile = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M14 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8z" /><path d="M14 2.5V8h5.5M8.5 13h7M8.5 17h5" /></svg>;
export const IShield = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M12 2.5 4 5.5v6c0 5 3.4 8.6 8 10 4.6-1.4 8-5 8-10v-6z" /><path d="m8.5 12 2.5 2.5 4.5-5" /></svg>;
export const IFlag = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></svg>;
export const IBell = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8.5 3 8.5H3S6 15 6 8" /><path d="M10 20.5a2.2 2.2 0 0 0 4 0" /></svg>;
export const IShare = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" /><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4" /></svg>;
export const IEdit = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" /><path d="m13.5 6.5 4 4" /></svg>;
export const ITrash = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5" /></svg>;
export const IMessage = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M4 5h16v11H9l-5 4z" /></svg>;
export const IClock = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
export const ISend = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M21 3 10 14M21 3l-7 18-4-7-7-4z" /></svg>;
export const IMore = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><circle cx="5" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="19" cy="12" r="1.4" /></svg>;
export const ITerminal = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><rect x="2.5" y="4" width="19" height="16" rx="2.5" /><path d="m7 9.5 3 2.5-3 2.5M12.5 15H17" /></svg>;
export const IPrinter = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M6 9V3h12v6M6 18H4a1.5 1.5 0 0 1-1.5-1.5v-6A1.5 1.5 0 0 1 4 9h16a1.5 1.5 0 0 1 1.5 1.5v6A1.5 1.5 0 0 1 20 18h-2" /><path d="M6 14h12v7H6z" /></svg>;

export function Logo({ size = 30 }: { size?: number }) {
  // Korkai's mark: an olai chuvadi (palm-leaf manuscript) being written on with an ezhuthani,
  // the way Tamil was kept and taught.
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="logo">
      <rect width="64" height="64" rx="14" fill="#0f766e" />
      <path d="M7 41 C7 35 12 35 18 35 L46 35 C52 35 57 37.4 57 41 C57 44.6 52 47 46 47 L18 47 C12 47 7 47 7 41 Z" fill="#ffffff" stroke="#0f766e" strokeWidth="2.6" paintOrder="stroke" />
      <path d="M7 32 C7 23.5 12 23.5 18 23.5 L46 23.5 C52 23.5 57 26.9 57 32 C57 37.1 52 40.5 46 40.5 L18 40.5 C12 40.5 7 40.5 7 32 Z" fill="#ffffff" stroke="#0f766e" strokeWidth="2.6" paintOrder="stroke" />
      <circle cx="14" cy="32" r="2.2" fill="#0f766e" />
      <path d="M21 28.6 L49 28.6" stroke="#0f766e" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M21 35.4 L36 35.4" stroke="#0f766e" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M53 11 L41.5 35" stroke="#0f766e" strokeWidth="7.4" strokeLinecap="round" />
      <path d="M53 11 L44 30" stroke="#ffffff" strokeWidth="3.4" strokeLinecap="round" />
      <path d="M42.3 29.2 L45.7 30.8 L41.2 35.6 Z" fill="#ffffff" stroke="#ffffff" strokeWidth="0.8" strokeLinejoin="round" />
      <circle cx="53.6" cy="9.8" r="3" fill="#ffffff" stroke="#0f766e" strokeWidth="2" paintOrder="stroke" />
      <path d="M14 47 C14 51 16 53 17 56" fill="none" stroke="#ffffff" strokeWidth="2.3" strokeLinecap="round" />
      <circle cx="17.4" cy="56.6" r="2.5" fill="#ffffff" />
    </svg>
  );
}
export const ISign = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M12 3v18" /><path d="M5 6h11l3 2.5L16 11H5z" /><path d="M19 14H8l-3 2.5L8 19h11z" /></svg>;
export const IPuzzle = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M10 3.5a2 2 0 0 1 4 0V5h4a1 1 0 0 1 1 1v4h-1.5a2 2 0 0 0 0 4H19v4a1 1 0 0 1-1 1h-4v-1.5a2 2 0 0 0-4 0V19H6a1 1 0 0 1-1-1v-4h1.5a2 2 0 0 0 0-4H5V6a1 1 0 0 1 1-1h4z" /></svg>;
