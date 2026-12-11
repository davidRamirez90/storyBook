// Device-only composition uses the photograph's pixels, order and shape.
// It does not invent face positions, identities or quality rejections.
export function localAnswers(photo, i, total, chapters) {
  const hint = photo.sampleHint;
  const { luma = 0.5, warmth = 0, vec = [] } = photo.fingerprint || {};
  let contrast = 0;
  for (let j = 0; j < vec.length; j += 3) {
    const value = 0.299 * vec[j] + 0.587 * vec[j + 1] + 0.114 * vec[j + 2];
    contrast += Math.abs(value - luma);
  }
  contrast = contrast / Math.max(1, vec.length / 3);
  const exposure = 1 - Math.abs(0.5 - luma) * 2;
  const score = Math.min(3, 1 + exposure + Math.min(1, contrast * 4));
  const choice = (value) => ({ type: 'choice', choice: value });
  return {
    story_chapter: choice(chapters[Math.floor((i * chapters.length) / total)].id),
    visual_composition_score: { type: 'score', score: hint?.comp ?? score },
    story_importance: { type: 'score', score: hint?.imp ?? 2 },
    is_unintentionally_blurry: { noul: hint?.blurry ?? 0 },
    has_eyes_closed_or_awkward: { noul: hint?.awkward ?? 0 },
    shot_scale: choice(
      hint?.scale ||
        (photo.aspect === 'portrait'
          ? 'portrait'
          : photo.width / photo.height > 1.55
            ? 'establishing_wide'
            : 'medium_action'),
    ),
    subject_position: choice(hint?.pos || 'center'),
    vertical_focal_zone: choice(hint?.scale === 'portrait' ? 'upper_third' : 'middle_third'),
    lighting_temp: choice(
      hint?.light || (luma < 0.29 ? 'moody_night' : warmth > 0.13 ? 'warm_golden' : 'neutral_indoor'),
    ),
    moment_energy: choice(hint?.energy || 'medium'),
  };
}
