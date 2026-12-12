// Free learning resources attached to courses and lessons:
// - videos: YouTube videos from well-known teachers (each id checked before it was added),
// - courses: free courses, books and guides,
// - reading: the blogs and docs each lesson lists under "Further reading" (built from the articles),
// - creator: LearnD's own YouTube and Instagram, shown once its links are filled in.
import videoData from '@/content/resources/videos.json';
import courseData from '@/content/resources/courses.json';
import creatorData from '@/content/creator.json';
import readingData from '@/content/generated/reading.json';

export interface Video { id: string; title: string; channel: string; in: string[]; ours?: boolean }
export interface FreeCourse { title: string; by: string; url: string; in: string[] }
export interface ReadingLink { title: string; url: string; note: string; lesson: string }
export interface Creator { name: string; youtube: string; instagram: string; videos: { id: string; title: string; in: string[] }[] }

export const CREATOR: Creator = creatorData as Creator;
const OURS: Video[] = (CREATOR.videos || []).map(v => ({ ...v, channel: CREATOR.name || 'LearnD', ours: true }));
export const VIDEOS: Video[] = [...OURS, ...(videoData.videos as Video[])];
export const FREE_COURSES: FreeCourse[] = courseData.courses as FreeCourse[];
const READING = (readingData as { reading: Record<string, ReadingLink[]> }).reading;

/** "course" or "course/lesson" placements. */
function placed(v: { in: string[] }, course: string, lesson?: string) {
  return v.in.some(p => {
    const [c, l] = p.split('/');
    return c === course && (lesson === undefined || l === lesson);
  });
}

/** Videos for a course (all of them, lesson ones included) or for one lesson. Our own come first. */
export function videosFor(course: string, lesson?: string): Video[] {
  return VIDEOS.filter(v => placed(v, course, lesson));
}

export function freeCoursesFor(course: string): FreeCourse[] {
  return FREE_COURSES.filter(c => c.in.includes(course));
}

export function readingFor(course: string): ReadingLink[] {
  return READING[course] || [];
}

/** Channels with the number of their videos on LearnD, most first. */
export function channels(): { name: string; count: number }[] {
  const m = new Map<string, number>();
  for (const v of VIDEOS) m.set(v.channel, (m.get(v.channel) || 0) + 1);
  return [...m.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export function hasCreatorLinks() {
  return /^https:\/\//.test(CREATOR.youtube || '') || /^https:\/\//.test(CREATOR.instagram || '');
}

export const YT_ID = /^[A-Za-z0-9_-]{11}$/;
export const thumb = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
export const watchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;
export const embedUrl = (id: string) => `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`;
