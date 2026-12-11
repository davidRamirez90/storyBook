import test from 'node:test';
import assert from 'node:assert/strict';
import { localPlan, fromGenerated, questionsFor, sampleChapter, validPlan } from '../src/editionPlan.js';

test('the reviewed plan controls chapter order, visual criteria and emphasis', () => {
  const chapters = localPlan('day', 'Make a chapter for our guests');
  const before = questionsFor(chapters);
  const guests = chapters.find((c) => c.id === 'guests');
  assert.match(guests.origin, /guests/);
  const after = questionsFor(
    [{ ...guests, title: 'The party', cues: 'Look for sparklers.' }, chapters[0]],
    ['Is it dark?', ''],
  );
  assert.deepEqual(Object.keys(after.story_chapter.criteria), ['guests', 'morning', 'other']);
  assert.equal(after.story_chapter.criteria.guests, 'The party. Look for sparklers.');
  assert.match(after.story_importance.instructions, /sparklers/);
  assert.doesNotMatch(before.story_importance.instructions, /sparklers/);
  assert.equal(after.visual_check_1.instructions, 'Is it dark?');
  assert.ok(!after.visual_check_2);
});

test('custom chapters can match known wedding samples', () => {
  const chapters = localPlan('people', '');
  chapters.push({ id: 'custom_1', title: 'Our rings', cues: 'Wedding rings in close-up', weight: 2 });
  assert.equal(
    sampleChapter({ sampleHint: { sampleUrl: '/samples/w13_ringe_detail.jpg' } }, 2, 16, chapters),
    'custom_1',
  );
  assert.equal(sampleChapter({}, 0, 1, chapters), chapters[0].id);
});

test('generated titles never become object keys and duplicate titles block classification', () => {
  const chapters = fromGenerated({
    chapters: [{ key: '__proto__', title: 'First', description: 'Preparation', reason: 'The opening' }],
  });
  assert.equal(chapters[0].id, 'chapter_1');
  assert.ok(validPlan(chapters));
  assert.ok(!validPlan([...chapters, { ...chapters[0], title: ' first ' }]));
  assert.ok(!validPlan([{ ...chapters[0], cues: ' ' }]));
});
