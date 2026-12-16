import { planning, origin } from './decisions-forwarder.mjs';

export function fakeUpstream(key, mode) {
  let index = 0;
  return async (request) => {
    if (request.headers.get('x-goog-api-key') !== key || request.redirect !== 'error')
      return new Response(null, { status: 403 });
    const { questions } = await request.json();
    if (request.url === origin + planning) {
      const chapters = ['Details', 'Vows', 'Portraits', 'Toasts', 'Dancing'].map((title) => ({
        title,
        key: title.toLowerCase(),
        description: 'Wedding ' + title,
        reason: 'Follow the wedding day.',
      }));
      const text = JSON.stringify({
        title: 'Wedding', chapters, featured_chapter: 'vows', noul_checks: [],
        favorite_moment_question: 'Does the frame show the vows?',
        story_importance_question: 'How important is this moment?',
        rubric_0: 'Unrelated', rubric_1: 'Background', rubric_2: 'Relevant', rubric_3: 'Defining',
      });
      return Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
    }
    if (mode === 'malformed') return new Response('{');
    if (mode === 'missing') return Response.json({});
    if (mode === 'echo') return Response.json({ key });
    if (mode === '500' || (mode === 'burst-fallback' && questions.best_frame) ||
        (mode === 'proof-fallback' && questions.sheet_coherence_score))
      return new Response(null, { status: 500 });
    const answers = {};
    for (const [name, q] of Object.entries(questions)) {
      if (q.type === 'choice') answers[name] = { choice: Object.keys(q.criteria)[0] };
      if (q.type === 'score') answers[name] = { score: 3 };
      if (q.type === 'noul') answers[name] = { noul: name === 'are_near_duplicates' ? 1 : 0 };
    }
    if (questions.story_chapter) {
      answers.story_chapter.choice =
        mode === 'unknown'
          ? 'unknown'
          : 'chapter_' + [1, 1, 1, 2, 2, 2, 2, 3, 3, 4, 4, 4, 4, 3, 5, 5, 5, 5][index++];
    }
    return Response.json({ answers });
  };
}
