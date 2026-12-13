// A small coloured tile with a course's initial, coloured by its course group, so each
// subject is easy to tell apart on the course list and course pages.
import { courseGroup, moduleInfo } from '@/lib/catalog';

export function subjectTone(id: string): string {
  return courseGroup(id)?.id ?? (id === 'dsa' ? 'core' : 'other');
}

export function SubjectMark({ id, size = 44 }: { id: string; size?: number }) {
  const info = moduleInfo(id);
  const letter = (info.name || info.short).replace(/[^A-Za-z0-9]/g, '').charAt(0).toUpperCase();
  return (
    <span className={`subject-mark tone-${subjectTone(id)}`} style={{ width: size, height: size, fontSize: Math.round(size * 0.42), fontFamily: 'var(--heading)' }} aria-hidden="true">
      {letter}
    </span>
  );
}
