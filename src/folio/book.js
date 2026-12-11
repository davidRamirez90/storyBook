import { spreadPhotos } from '../editionPlan.js';

export const cloths = {
  Clay: '#98432f',
  Forest: '#354e43',
  Ocean: '#30445f',
  Plum: '#5c3445',
  Charcoal: '#34322d',
};
export const number = (n) => String(n).padStart(2, '0');
export const uid = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);

function pageStyle(page) {
  if (!page) return 'blank';
  if (page.template === 'fullPage') return page.styleVariant || 'matted';
  return (
    page.layoutDir || { twoUp: 'stacked', threeUp: 'topHero', fourUp: 'grid' }[page.template] || 'matted'
  );
}

export function asBook(edition, collection, photos) {
  const { spreads, answers, ...plan } = edition;
  const positions = {};
  const pages = spreads.map((s) => {
    const images = spreadPhotos(s);
    for (const p of images) positions[p.id] = p.meta?.objectPosition || '50% 50%';
    const ids = images.map((p) => p.id);
    const design =
      s.type === 'twoPageSpread'
        ? { panorama: true }
        : {
            cut: s.left?.photos.length || 0,
            left: pageStyle(s.left),
            right: pageStyle(s.right),
          };
    return { chapter: s.chapter, ids, design, suggested: design, caption: '' };
  });
  const title = plan.title.trim() || 'Our story';
  const cover =
    plan.pins[0] || photos.find((p) => p.sampleHint?.chapter === 'portraits')?.id || pages[0].ids[0];
  return { id: uid(), collection, plan, title, cover, cloth: 'Clay', pages, positions, updated: Date.now() };
}

function styleFor(n) {
  return ['blank', 'matted', 'stacked', 'topHero', 'grid'][n];
}

// Every alternative preserves the current set of photographs.
export function layouts(page) {
  const n = page.ids.length;
  const options = [];
  const add = (name, cut, left = styleFor(cut), right = styleFor(n - cut)) =>
    options.push([name, { cut, left, right }]);
  if (n === 1) {
    options.push(['Panorama', { panorama: true }]);
    add('Full page', 1, 'bleed');
    add('Framed', 1);
    add('Text first', 0);
    add('Small print', 1, 'quietSolo');
  } else if (n === 2) {
    add('Facing pages', 1);
    add('Edge to edge', 1, 'bleed', 'bleed');
    add('Side by side', 2, 'mattedDiptych');
    add('Stacked', 2);
    add('Portrait pair', 2, 'sideBySide');
  } else if (n === 3) {
    add('Lead on left', 1, 'bleed');
    add('Lead on right', 2, 'stacked', 'bleed');
    add('Triptych', 3);
    add('Tall & two', 3, 'leftHero');
  } else if (n === 4) {
    add('Four frames', 2);
    add('Grid', 4);
    add('One & three', 1, 'bleed', 'leftHero');
    add('Three & one', 3, 'topHero', 'bleed');
  } else {
    for (let i = n - 4; i <= 4; i++) add(i + ' & ' + (n - i), i);
    if (n === 8) options.push(['Full grid', { cut: 4, left: 'tight', right: 'tight' }]);
  }
  if (page.suggested) options.unshift(['Original', page.suggested]);
  const seen = new Set();
  return options.filter(([, style]) => {
    const key = JSON.stringify(style);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function changePage(book, index, changes) {
  return { ...book, pages: book.pages.map((p, i) => (i === index ? { ...p, ...changes } : p)) };
}

// A photo already in the book trades places, so it never appears twice by accident.
export function exchange(book, oldId, newId) {
  const used = book.pages.some((p) => p.ids.includes(newId));
  if (!used && book.plan.pins.includes(oldId))
    throw Error('This photo is marked to keep. Choose a swap instead.');
  return {
    ...book,
    pages: book.pages.map((p) => {
      if (!p.ids.includes(oldId) && !p.ids.includes(newId)) return p;
      return { ...p, ids: p.ids.map((id) => (id === oldId ? newId : id === newId ? oldId : id)) };
    }),
  };
}

export function resizePage(book, index, id) {
  const page = book.pages[index];
  const remove = page.ids.includes(id);
  if (remove && (page.ids.length === 1 || book.plan.pins.includes(id))) return book;
  if (!remove && (page.ids.length >= 8 || book.pages.some((p) => p.ids.includes(id)))) return book;
  const ids = remove ? page.ids.filter((x) => x !== id) : [...page.ids, id];
  const design = layouts({ ids })[0][1];
  return changePage(book, index, { ids, design, suggested: null });
}

export function chapterTitle(book, id) {
  return book.plan.chapters.find((c) => c.id === id)?.title || 'In between';
}

export function groupPages(book) {
  return [...new Set(book.pages.map((p) => p.chapter))].map((id) => ({
    id,
    title: chapterTitle(book, id),
    index: book.pages.findIndex((p) => p.chapter === id),
    pages: book.pages.filter((p) => p.chapter === id),
  }));
}
