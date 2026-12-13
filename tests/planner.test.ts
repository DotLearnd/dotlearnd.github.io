import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, markDone, type State } from '../lib/progress';
import { buildPlan, remainingWork } from '../lib/planner';

function learner(p: Partial<State['profile']>): State {
  const s = emptyState();
  s.profile = { ...s.profile, onboarded: true, level: 'beginner', ...p };
  return s;
}

test('days never exceed the daily hours unless one item is longer', () => {
  const plan = buildPlan(learner({ dailyHours: 2, interviewDate: '2028-06-01' }), '2026-12-11');
  assert.ok(plan.days.length > 0);
  for (const d of plan.days) assert.ok(d.minutes <= 120 || d.entries.length === 1);
  assert.equal(plan.days[0].day, '2026-12-11');
  assert.equal(plan.focused, false);
});

test('short time keeps only the must-do items', () => {
  const plan = buildPlan(learner({ dailyHours: 1, interviewDate: '2026-12-17', companies: ['amazon'] }), '2026-12-11');
  assert.equal(plan.focused, true);
  assert.ok(plan.dropped > 0);
  assert.ok(plan.days.length <= 6);
});

test('a higher level starts later in the path', () => {
  const b = remainingWork(learner({ level: 'beginner' })).length;
  const a = remainingWork(learner({ level: 'advanced' })).length;
  assert.ok(a < b);
});

test('re-plans after a missed day and reports being behind', () => {
  const s = learner({ dailyHours: 2, interviewDate: '2027-01-30' });
  const first = buildPlan(s, '2026-12-11');
  s.profile.planStart = { day: '2026-12-11', minutes: first.totalMinutes };
  const later = buildPlan(s, '2026-12-20'); // nine days with nothing done
  assert.equal(later.days[0].day, '2026-12-20');
  assert.equal(later.pace, 'behind');
  assert.ok((later.neededHoursPerDay ?? 0) > (first.neededHoursPerDay ?? 0));
});

test('done work leaves the plan', () => {
  const s = learner({ dailyHours: 2 });
  const first = buildPlan(s, '2026-12-11').days[0].entries[0];
  const s2 = markDone(s, first.key, new Date('2026-12-11T10:00:00'));
  assert.notEqual(buildPlan(s2, '2026-12-11').days[0].entries[0].key, first.key);
});
