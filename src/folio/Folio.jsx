import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowLeft,
  Plus,
  Star,
  Settings2,
  Trash2,
  BookOpen,
  ChevronRight,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';
import Editor from './Editor';
import { Dialog, PhotoGrid } from './Dialog';
import { Cover, Spread } from './Spread';
import { collect, compose, directions, newBrief, personalDirections, propose } from './compose';
import { library } from './storage';
import { number, cloths } from './book';
import { validPlan } from '../editionPlan';
import './folio.css';

const demoPhotos = new Map(
  [
    'w04_portrait_oliven',
    'w10_umarmung_fenster',
    'w01_brautstrauss_ringe',
    'w07_abendlicht_huegel',
    'w08_tanz_lichterketten',
  ].map((name, i) => [i, { dataUrl: '/samples/' + name + '.jpg' }]),
);
const example = {
  title: 'Under the olive trees',
  positions: {},
  plan: {
    chapters: [
      { id: 'one', title: 'The two of us' },
      { id: 'two', title: 'Before the vows' },
      { id: 'three', title: 'After sunset' },
    ],
  },
  pages: [
    {
      ids: [0],
      chapter: 'one',
      design: { cut: 1, left: 'bleed', right: 'blank' },
      caption: 'For a minute, we forgot everyone was watching.',
    },
    { ids: [1, 2], chapter: 'two', design: { cut: 1, left: 'matted', right: 'quietSolo' } },
    { ids: [3], chapter: 'three', design: { panorama: true } },
  ],
};

function Welcome({ choose, demo }) {
  const [shot, set] = useState(0);
  return (
    <section className="fb-welcome">
      <article>
        <small>Personal photo books</small>
        <h1>
          One day.
          <br />
          <i>Many stories.</i>
        </h1>
        <p>
          Bring your photos. Folio picks the moments, puts them in order and lays out your book. You get the
          last word.
        </p>
        <button className="fb-main" onClick={choose}>
          <Plus />
          Choose photos
        </button>
        <button className="fb-link" onClick={demo}>
          Try a wedding book <ArrowRight />
        </button>
      </article>
      <div>
        <button className="fb-example" aria-label="Preview next spread" onClick={() => set((shot + 1) % 3)}>
          <Spread key={shot} page={example.pages[shot]} index={shot} book={example} photos={demoPhotos} />
        </button>
        <div className="fb-dots">
          {example.pages.map((p, i) => (
            <button
              key={i}
              aria-label={'Preview ' + (i + 1)}
              aria-pressed={i === shot}
              onClick={() => set(i)}
            >
              <span />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

function Settings({ apiKey, change, close }) {
  const [text, set] = useState(apiKey);
  return (
    <Dialog title="Photo selection" close={close}>
      <p>Folio can arrange photos by time, light and composition right on this device.</p>
      <h3>Personalize with Gemini</h3>
      <p>
        Optional. Use your own Google API key for visual storytelling. Your note goes to Google first. You’ll
        confirm before any photos are sent. Charges may apply.
      </p>
      <label>
        Gemini API key
        <input
          type="password"
          autoComplete="off"
          placeholder="Leave blank for on-device books"
          value={text}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <p>The key is forgotten when you reload or close this tab.</p>
      <button
        className="fb-main"
        onClick={() => {
          change(text.trim());
          close();
        }}
      >
        Done
      </button>
    </Dialog>
  );
}

function Outline({ items, close, apply }) {
  const [chapters, set] = useState(items);
  const [selected, select] = useState(null);
  const row = chapters.find((c) => c.id === selected);
  const patch = (changes) => set(chapters.map((c) => (c === row ? { ...c, ...changes, edited: true } : c)));
  function move(i, delta) {
    const next = [...chapters];
    next.splice(i + delta, 0, next.splice(i, 1)[0]);
    set(next);
  }
  return (
    <Dialog title="Shape the story" close={close}>
      <p>Tap a name to change the chapter. Use the arrows to move it.</p>
      {chapters.map((c, i) => (
        <React.Fragment key={c.id}>
          <div className="fb-chapter">
            <button aria-expanded={row === c} onClick={() => select(row === c ? null : c.id)}>
              <small>{number(i + 1)}</small>
              {c.title || 'New chapter'}
              {c.weight === 3 && <Star size={15} />}
            </button>
            <button disabled={!i} aria-label="Earlier" onClick={() => move(i, -1)}>
              <ChevronUp />
            </button>
            <button disabled={i === chapters.length - 1} aria-label="Later" onClick={() => move(i, 1)}>
              <ChevronDown />
            </button>
          </div>
          {row === c && (
            <div className="fb-inset">
              <label>
                Chapter name
                <input maxLength={54} value={row.title} onChange={(e) => patch({ title: e.target.value })} />
              </label>
              <label>
                What should be here?
                <textarea
                  maxLength={280}
                  rows={2}
                  placeholder="The speeches and everyone laughing at our table"
                  value={row.cues}
                  onChange={(e) => patch({ cues: e.target.value })}
                />
              </label>
              <div className="fb-actions">
                <button
                  aria-pressed={row.weight === 3}
                  onClick={() => patch({ weight: row.weight === 3 ? 2 : 3 })}
                >
                  <Star />
                  Give more space
                </button>
                <button disabled={chapters.length === 1} onClick={() => set(chapters.filter((x) => x !== c))}>
                  Remove
                </button>
              </div>
            </div>
          )}
        </React.Fragment>
      ))}
      <div className="fb-actions">
        <button
          disabled={chapters.length >= 8}
          onClick={() => {
            const id = 'custom_' + uid();
            set([...chapters, { id, title: '', cues: '', weight: 2, edited: true }]);
            select(id);
          }}
        >
          <Plus />
          Add chapter
        </button>
        <button className="fb-main" disabled={!validPlan(chapters)} onClick={() => apply(chapters)}>
          Done
        </button>
      </div>
      {!validPlan(chapters) && <p>Give each chapter a different name and a short description.</p>}
    </Dialog>
  );
}

function Brief({ draft, update, photos, skipped, preview, begin, modal, open, apiKey, addPhotos }) {
  const { chapters, pins, sample } = draft;
  const suggestions = sample ? directions : personalDirections;
  const hero = sample
    ? ({ day: 7, people: 0, objects: 1, free: 9 }[draft.theme] ?? 0)
    : Math.floor(photos.length / 2);
  const featured = pins.length ? photos.find((p) => p.id === pins[0]) : photos[hero];
  const close = () => open('');
  const reviewed = chapters.length > 0;
  return (
    <section className="fb-brief">
      <figure>
        <div className="fb-stack">
          {[...new Set([featured, photos[0], photos[photos.length - 1]])].reverse().map((p, i) => (
            <img key={i + '-' + p.id} src={p.dataUrl} alt="" />
          ))}
        </div>
        <figcaption>
          {photos.length} {photos.length === 1 ? 'photo' : 'photos'}
          {!sample && (
            <button className="fb-link" onClick={addPhotos}>
              Add more
            </button>
          )}
        </figcaption>
        {skipped > 0 && <p>{skipped} files couldn’t be opened.</p>}
      </figure>
      <article>
        <small>{reviewed ? 'Your story' : 'A little about your book'}</small>
        <h1>
          {reviewed ? (
            <>
              Ready to <i>open?</i>
            </>
          ) : (
            <>
              What <i>matters most?</i>
            </>
          )}
        </h1>
        {reviewed ? (
          <>
            <p>Here’s the shape of your book. You can still change the order and names later.</p>
            <button className="fb-list" aria-label="Edit chapters" onClick={() => open('outline')}>
              {chapters.map((c, i) => (
                <span key={c.id}>
                  <small>{number(i + 1)}</small>
                  {c.title}
                  {c.weight === 3 && <Star />}
                </span>
              ))}
              <strong>
                <span>Edit chapters</span>
                <ChevronRight />
              </strong>
            </button>
            {draft.live && (
              <p>Making the book sends your photos and layouts to Google for review. Charges may apply.</p>
            )}
            <button className="fb-main" onClick={begin}>
              {draft.live ? 'Send photos & make book' : 'Make my book'} <ArrowRight />
            </button>
            <button className="fb-link" onClick={() => update({ chapters: [], checks: [] })}>
              Back to my story
            </button>
          </>
        ) : (
          <>
            <div className="fb-fields">
              <label>
                Book title
                <input
                  value={draft.title}
                  placeholder="Our story"
                  maxLength={42}
                  onChange={(e) => update({ title: e.target.value })}
                />
              </label>
              <label>
                For <span>Optional</span>
                <input
                  value={draft.recipient}
                  maxLength={32}
                  placeholder="Mum"
                  onChange={(e) => update({ recipient: e.target.value })}
                />
              </label>
            </div>
            <div className="fb-tags">
              {suggestions.map(([theme, label]) => (
                <button key={theme} aria-pressed={draft.theme === theme} onClick={() => update({ theme })}>
                  {label}
                </button>
              ))}
            </div>
            <label>
              Anything to remember? <span>Optional</span>
              <textarea
                maxLength={1000}
                rows={3}
                value={draft.prompt}
                placeholder={
                  sample
                    ? 'Start with the flowers. Give our friends a chapter of their own.'
                    : 'The train ride, long dinners and those early mornings by the sea.'
                }
                onChange={(e) => update({ prompt: e.target.value })}
              />
            </label>
            <p className="fb-fine">
              {draft.live
                ? 'For Folio only. This won’t be printed.'
                : 'Try words like “flowers”, “guests” or “dancing” to suggest chapters.'}
            </p>
            <button className="fb-link" onClick={() => open('pins')}>
              <Star />
              {pins.length ? pins.length + ' chosen to keep' : 'Choose photos I can’t leave out'}
            </button>
            <div className="fb-actions">
              <button className="fb-main" onClick={draft.live ? preview : begin}>
                {draft.live ? 'See my story' : 'Make my book'}
                <ArrowRight />
              </button>
              {!draft.live && (
                <button className="fb-link" onClick={preview}>
                  Shape chapters first
                </button>
              )}
            </div>
            {apiKey ? (
              <label className="fb-live">
                <input
                  type="checkbox"
                  checked={draft.live}
                  onChange={(e) => update({ live: e.target.checked })}
                />
                Use Gemini {draft.live ? '· sends your note first, photos after review' : ''}
              </label>
            ) : (
              <p className="fb-fine">
                {sample
                  ? 'Wedding example · works on this device.'
                  : 'On this device, Folio follows photo order and simple themes.'}{' '}
                <button className="fb-link" onClick={() => open('settings')}>
                  Photo selection
                </button>
              </p>
            )}
          </>
        )}
      </article>
      {modal === 'outline' && (
        <Outline
          items={chapters}
          close={close}
          apply={(next) => {
            update({ chapters: next });
            close();
          }}
        />
      )}
      {modal === 'pins' && (
        <Dialog title="The ones to keep" wide close={close}>
          <p>Tap any photo you want in this book. Leave the rest to Folio.</p>
          <PhotoGrid
            items={photos}
            selected={pins}
            onPick={(id) =>
              update({ pins: pins.includes(id) ? pins.filter((x) => x !== id) : [...pins, id] })
            }
          />
          <div className="fb-actions">
            <span>{pins.length} selected</span>
            <button className="fb-main" onClick={close}>
              Done
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}

export default function Folio() {
  const [view, setView] = useState('home');
  const [books, setBooks] = useState([]);
  const [unavailable, setUnavailable] = useState(false);
  const [collection, setCollection] = useState(null);
  const [draft, setDraft] = useState(newBrief(false));
  const [book, setBook] = useState(null);
  const [apiKey, setKey] = useState('');
  const [modal, open] = useState('');
  const [error, warn] = useState('');
  const [busy, work] = useState(null);
  const [status, setStatus] = useState('');
  const [deleting, trash] = useState(null);
  const picker = useRef(null);
  const saved = useRef(new Set());
  const revision = useRef(0);
  const photos = useMemo(() => new Map(collection?.photos.map((p) => [p.id, p])), [collection]);
  useEffect(() => {
    let current = true;
    library
      .list()
      .then((items) => {
        if (!current) return;
        items.forEach((item) => saved.current.add(item.collection));
        setBooks((old) =>
          [...old, ...items.filter((x) => !old.some((y) => y.id === x.id))].sort(
            (a, b) => b.updated - a.updated,
          ),
        );
      })
      .catch(() => setUnavailable(true));
    return () => {
      current = false;
    };
  }, []);
  const go = (next) => {
    setView(next);
    open('');
    warn('');
  };
  const shelf = () => {
    go('home');
    requestAnimationFrame(() => document.getElementById('library')?.scrollIntoView());
  };
  const update = (patch) => setDraft((old) => ({ ...old, ...patch }));
  async function run(label, fn) {
    if (busy) return;
    work({ label, percent: 0 });
    warn('');
    try {
      await fn((percent) => work((old) => ({ label, percent: Math.max(old?.percent || 0, percent) })));
    } catch (e) {
      console.error(e.message);
      warn(
        e.status
          ? 'Google couldn’t finish the request. Check your key or try again later.'
          : e.message || 'Something went wrong. Please try again.',
      );
    } finally {
      work(null);
    }
  }
  function load(files, append = false) {
    run('Gathering your photos', async (report) => {
      const group = await collect(files, report);
      if (append) group.photos = [...collection.photos, ...group.photos];
      setCollection(group);
      if (!append) setDraft({ ...newBrief(!files), live: !!apiKey });
      go('brief');
    });
  }
  function save(next, extra) {
    const images = extra ? [...collection.photos, extra] : collection.photos;
    if (extra) {
      saved.current.delete(next.collection);
      setCollection({ ...collection, photos: images });
    }
    const current = { ...next, updated: Date.now() };
    const id = ++revision.current;
    setBook(current);
    setBooks((items) => [current, ...items.filter((b) => b.id !== current.id)]);
    setStatus('Saving…');
    library
      .save(current, saved.current.has(current.collection) ? undefined : images)
      .then(() => {
        saved.current.add(current.collection);
        if (revision.current === id) setStatus('Saved');
      })
      .catch(() => {
        if (revision.current === id) setStatus('Not saved');
      });
  }
  function resume(item) {
    run('Opening your book', async () => {
      if (collection?.id !== item.collection) {
        const photos = await library.load(item.collection);
        if (!photos) throw Error('This collection is unavailable in this browser.');
        setCollection({ photos, id: item.collection });
      }
      setBook(item);
      setStatus(saved.current.has(item.collection) ? 'Saved' : 'Not saved');
      go('edit');
    });
  }
  function another(current) {
    setDraft({ ...newBrief(current.plan.sample), title: current.title, live: !!apiKey });
    go('brief');
  }
  function begin() {
    run('Making your book', async (report) => {
      const ready = draft.chapters.length ? draft : await propose(draft, apiKey);
      const next = await compose(collection, ready, apiKey, report);
      save(next);
      go('edit');
    });
  }
  function preview() {
    run('Finding your story', async () => setDraft(await propose(draft, apiKey)));
  }
  const editing = view === 'edit' && !busy;
  return (
    <div className="fb" key={view + (busy ? 'busy' : '')}>
      <input
        ref={picker}
        type="file"
        accept="image/*"
        hidden
        multiple
        onChange={(e) => {
          const files = Array.from(e.target.files);
          e.target.value = '';
          if (files.length) load(files, view === 'brief');
        }}
      />
      {editing ? (
        <Editor book={book} photos={photos} save={save} state={status} home={shelf} another={another} />
      ) : (
        <>
          <header>
            <button
              className="fb-logo"
              disabled={!!busy}
              onClick={() => {
                go('home');
                document.querySelector('.fb')?.scrollTo(0, 0);
              }}
            >
              Folio<i>.</i>
            </button>
            {!busy && (
              <>
                {view === 'brief' ? (
                  <button className="fb-push" onClick={() => go('home')}>
                    <ArrowLeft />
                    Home
                  </button>
                ) : (
                  books.length > 0 && (
                    <button
                      className="fb-push"
                      onClick={() => document.getElementById('library').scrollIntoView()}
                    >
                      <BookOpen />
                      My books
                    </button>
                  )
                )}
                <button
                  aria-label="Photo selection settings"
                  className={view === 'home' && !books.length ? 'fb-push' : ''}
                  onClick={() => open('settings')}
                >
                  <Settings2 />
                </button>
              </>
            )}
          </header>
          {unavailable && (
            <p className="fb-error">Saving is unavailable. You can still make a book in this tab.</p>
          )}
          {error && (
            <p className="fb-error" role="alert">
              {error}
            </p>
          )}
          {busy ? (
            <div className="fb-wait" role="status">
              <div className="fb-sheets">
                <span />
                <span />
                <span />
              </div>
              <h2>{busy.label}…</h2>
              <progress max={1} value={busy.percent || undefined} />
            </div>
          ) : view === 'home' ? (
            <>
              <Welcome choose={() => picker.current.click()} demo={() => load(null)} />
              {books.length > 0 && (
                <section id="library">
                  <div className="fb-actions">
                    <h2>My books</h2>
                    <button className="fb-main" onClick={() => picker.current.click()}>
                      <Plus />
                      New book
                    </button>
                  </div>
                  <p>Saved in this browser on this device.</p>
                  <div className="fb-shelf">
                    {books.map((item) => (
                      <div key={item.id}>
                        <button onClick={() => resume(item)}>
                          <div style={{ background: cloths[item.cloth] }}>{item.title}</div>
                          <span>{item.title}</span>
                          <small>
                            {item.plan.recipient ? 'For ' + item.plan.recipient + ' · ' : ''}
                            {item.pages.length} spreads
                          </small>
                        </button>
                        <button aria-label={'Delete ' + item.title} onClick={() => trash(item)}>
                          <Trash2 />
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          ) : (
            <Brief
              draft={draft}
              update={update}
              photos={collection.photos}
              skipped={collection.skipped}
              preview={preview}
              begin={begin}
              modal={modal}
              open={open}
              apiKey={apiKey}
              addPhotos={() => picker.current.click()}
            />
          )}
        </>
      )}
      {modal === 'settings' && (
        <Settings
          apiKey={apiKey}
          close={() => open('')}
          change={(value) => {
            setKey(value);
            update({ live: !!value, chapters: [], checks: [] });
          }}
        />
      )}
      {deleting && (
        <Dialog title="Delete this book?" close={() => trash(null)}>
          <p>“{deleting.title}” will be removed from this device. Your original photos won’t change.</p>
          <button
            className="fb-main"
            onClick={async () => {
              try {
                if (saved.current.has(deleting.collection)) await library.remove(deleting);
                setBooks((items) => items.filter((b) => b.id !== deleting.id));
                if (!books.some((b) => b.id !== deleting.id && b.collection === deleting.collection)) {
                  saved.current.delete(deleting.collection);
                  if (collection?.id === deleting.collection) setCollection(null);
                }
                if (book?.id === deleting.id) setBook(null);
              } catch {
                warn('Could not remove this book.');
              }
              trash(null);
            }}
          >
            Delete book
          </button>
        </Dialog>
      )}
    </div>
  );
}
