import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COURSE_GROUPS, MODULES } from '../lib/catalog';
import { VIDEOS, FREE_COURSES, YT_ID } from '../lib/resources';
import { moduleArticle, hasContent } from '../lib/modules';

test('every course sits in exactly one group', () => {
  const ids = COURSE_GROUPS.flatMap(g => g.courses);
  assert.equal(new Set(ids).size, ids.length, 'a course is in two groups');
  assert.deepEqual([...ids].sort(), MODULES.map(m => m.id).sort());
});

const PLACES = new Set([...MODULES.map(m => m.id), 'python']);

test('videos have real-looking ids and point at real courses and lessons', () => {
  const seen = new Set<string>();
  for (const v of VIDEOS) {
    assert.match(v.id, YT_ID, v.id);
    assert.ok(!seen.has(v.id), `duplicate video ${v.id}`);
    seen.add(v.id);
    assert.ok(v.title && v.channel, v.id);
    assert.ok(v.in.length > 0, `${v.id} is not placed anywhere`);
    for (const p of v.in) {
      const [c, l] = p.split('/');
      assert.ok(PLACES.has(c), `${v.id}: unknown course ${c}`);
      if (l) assert.ok(c === 'dsa' || (hasContent(c) && moduleArticle(c, l)), `${v.id}: unknown lesson ${p}`);
    }
  }
});

test('free courses are https links placed on real courses', () => {
  for (const c of FREE_COURSES) {
    assert.match(c.url, /^https:\/\//, c.title);
    for (const p of c.in) assert.ok(PLACES.has(p), `${c.title}: unknown course ${p}`);
  }
});
