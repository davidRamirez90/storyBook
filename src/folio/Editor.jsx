import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Undo2,
  Redo2,
  BookOpen,
  LayoutPanelTop,
  Images,
  PenLine,
  MoreHorizontal,
  X,
  Check,
  Plus,
  ChevronLeft,
  ChevronRight,
  Printer,
  Copy,
  BookMarked,
  ImagePlus,
  Trash2,
} from 'lucide-react';
import { resizeImageFile } from '../photoBook.js';
import { Spread, Cover } from './Spread';
import { Dialog, PhotoGrid } from './Dialog';
import { changePage, chapterTitle, cloths, exchange, groupPages, layouts, number, resizePage } from './book';

function Words({ book, page, save, close }) {
  const [chapter, setChapter] = useState(chapterTitle(book, page.chapter));
  const [text, setText] = useState(page.caption);
  return (
    <Dialog title="In your words" close={close}>
      <label>
        Chapter name
        <input maxLength={54} value={chapter} onChange={(e) => setChapter(e.target.value)} />
      </label>
      <label>
        A memory for these pages
        <textarea
          value={text}
          maxLength={140}
          rows={4}
          placeholder="Something only you remember…"
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <button
        className="fb-main"
        disabled={!chapter.trim()}
        onClick={() => save(chapter.trim(), text.trim())}
      >
        Save changes
      </button>
    </Dialog>
  );
}

function CoverPanel({ book, photos, close, save }) {
  const [draft, set] = useState(book);
  const [pick, show] = useState(false);
  const update = (patch) => set({ ...draft, ...patch });
  const plan = (patch) => update({ plan: { ...draft.plan, ...patch } });
  return (
    <Dialog title="The cover" close={close} wide>
      <div className="fb-coverform">
        <section>
          <div className="fb-coverbox">
            <Cover book={draft} photos={photos} />
          </div>
          <button className="fb-link" onClick={() => show(!pick)}>
            {pick ? 'Back to title' : 'Change cover photo'}
          </button>
        </section>
        {pick ? (
          <PhotoGrid
            items={[...photos.values()]}
            selected={[draft.cover]}
            onPick={(cover) => {
              update({ cover });
              show(false);
            }}
          />
        ) : (
          <section>
            <label>
              Book title
              <input value={draft.title} maxLength={42} onChange={(e) => update({ title: e.target.value })} />
            </label>
            <label>
              For <span>Optional</span>
              <input
                value={draft.plan.recipient}
                maxLength={32}
                onChange={(e) => plan({ recipient: e.target.value })}
              />
            </label>
            <label>
              Dedication
              <textarea
                rows={3}
                value={draft.plan.dedication}
                maxLength={180}
                onChange={(e) => plan({ dedication: e.target.value })}
              />
            </label>
            <div className="fb-palette">
              {Object.entries(cloths).map(([name, value]) => (
                <button
                  key={name}
                  aria-label={name}
                  title={name}
                  aria-pressed={draft.cloth === name}
                  style={{ background: value }}
                  onClick={() => update({ cloth: name })}
                >
                  {name === draft.cloth && <Check />}
                </button>
              ))}
            </div>
            <button
              className="fb-main"
              disabled={!draft.title.trim()}
              onClick={() => save({ ...draft, title: draft.title.trim() })}
            >
              Save cover
            </button>
          </section>
        )}
      </div>
    </Dialog>
  );
}

function LayoutPanel({ book, photos, index, close, apply, add }) {
  const page = book.pages[index];
  const [design, set] = useState(page.design);
  const options = layouts(page);
  const same = (d) => JSON.stringify(d) === JSON.stringify(design);
  return (
    <Dialog title="Choose a layout" wide close={close}>
      <p>Only these two pages will change.</p>
      <div className="fb-layouts">
        {options.map(([name, d]) => (
          <button key={name} onClick={() => set(d)} aria-pressed={same(d)}>
            <Spread book={book} photos={photos} page={{ ...page, design: d }} index={index} mini />
            <span>
              {name}
              {same(d) && <Check size={16} />}
            </span>
          </button>
        ))}
      </div>
      <div className="fb-actions">
        {add && (
          <button onClick={add}>
            <ImagePlus />
            Add a photo
          </button>
        )}
        <button className="fb-main" onClick={() => apply(design)}>
          Use this layout
        </button>
      </div>
    </Dialog>
  );
}

function ExchangePanel({ book, photos, page, id, close, pick, remove, toggleFit }) {
  const ids = new Map(book.pages.flatMap((s, i) => s.ids.map((n) => [n, i])));
  const fixed = book.plan.pins.includes(id);
  const unused = [...photos.values()].filter((p) => !ids.has(p.id));
  const [swap, setSwap] = useState(Boolean(id) && (fixed || !unused.length));
  const [selected, select] = useState(null);
  const [extra, setExtra] = useState(null);
  const [message, setMessage] = useState('');
  const files = useRef(null);
  async function importPhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setMessage('Opening photo…');
    try {
      const p = await resizeImageFile(file, 1440, 0.87);
      setExtra(p);
      select(p.id);
      setSwap(false);
      setMessage('');
    } catch {
      setMessage('Could not open this photo. Try a JPEG or PNG.');
    }
  }
  const items = swap
    ? [...ids.keys()].filter((n) => n !== id).map((n) => photos.get(n))
    : extra
      ? [extra, ...unused]
      : unused;
  return (
    <Dialog title={id ? 'Change photo' : 'Add to these pages'} close={close} wide>
      {id && (
        <div className="fb-replacing">
          <img src={photos.get(id).dataUrl} alt="Current photo" />
          <div>
            <button className="fb-link" onClick={toggleFit}>
              {book.fit?.[id] ? 'Fill the frame' : 'Show whole photo'}
            </button>
            <p>
              {fixed
                ? 'You marked this photo to keep. You can move it to another spot.'
                : swap
                  ? 'The two photos will trade places.'
                  : 'The original stays in your collection.'}
            </p>
          </div>
        </div>
      )}
      {!fixed && (
        <div className="fb-tabs">
          <input type="file" accept="image/*" hidden ref={files} onChange={importPhoto} />
          <button onClick={() => files.current.click()}>
            <ImagePlus />
            From device
          </button>
          {id && (
            <>
              <button
                aria-pressed={!swap}
                disabled={!unused.length && !extra}
                onClick={() => {
                  setSwap(false);
                  select(null);
                }}
              >
                Unused photos
              </button>
              <button
                aria-pressed={swap}
                onClick={() => {
                  setSwap(true);
                  select(null);
                }}
              >
                Swap in book
              </button>
            </>
          )}
        </div>
      )}
      {message && <p role="status">{message}</p>}
      {!items.length && !message && (
        <p>{fixed ? 'This is the only photo in your book.' : 'Choose a new photo from your device.'}</p>
      )}
      <PhotoGrid items={items} selected={[selected]} pins={book.plan.pins} onPick={select} />
      {selected && swap && (
        <p>
          Swap with the photo on pages {ids.get(selected) * 2 + 1}–{ids.get(selected) * 2 + 2}.
        </p>
      )}
      <div className="fb-actions">
        {id && !fixed && page.ids.length > 1 && (
          <button onClick={remove}>
            <Trash2 />
            Remove from page
          </button>
        )}
        <button
          className="fb-main"
          disabled={!selected}
          onClick={() => pick(selected, extra?.id === selected ? extra : null)}
        >
          {!id ? 'Add photo' : swap ? 'Swap photos' : 'Replace photo'}
        </button>
      </div>
    </Dialog>
  );
}

function Dedication({ book }) {
  return (
    <div className="fb-paper fb-inside">
      <div>{book.title}</div>
      <div>
        {book.plan.recipient && <em>For {book.plan.recipient}</em>}
        <p>{book.plan.dedication}</p>
      </div>
    </div>
  );
}

export default function Editor({ book, photos, save, state, home, another }) {
  const [index, turn] = useState(0);
  const [dialog, open] = useState('');
  const [chosen, select] = useState(null);
  const [reading, read] = useState(false);
  const [history, record] = useState({ past: [], future: [] });
  const [print, prepare] = useState(false);
  const touch = useRef(null);
  const strip = useRef(null);
  const close = () => open('');
  const page = book.pages[index];
  const intro = !!(book.plan.recipient || book.plan.dedication);
  const first = intro ? -2 : -1;
  const canAdd = page && page.ids.length < 8;
  const move = (delta) =>
    turn((i) => Math.max(reading ? first : 0, Math.min(book.pages.length - 1, i + delta)));
  const edit = (id) => {
    select(id);
    open('photo');
  };
  function commit(next, extra) {
    record({ past: [...history.past.slice(-24), book], future: [] });
    save(next, extra);
    close();
  }
  function undo() {
    if (!history.past.length) return;
    record({ past: history.past.slice(0, -1), future: [book, ...history.future] });
    save(history.past.at(-1));
  }
  function redo() {
    if (!history.future.length) return;
    record({ past: [...history.past, book], future: history.future.slice(1) });
    save(history.future[0]);
  }
  function toggleRead() {
    if (!reading) turn(first);
    else if (index < 0) turn(0);
    read(!reading);
  }
  useEffect(() => {
    function key(e) {
      if (dialog) return;
      if (e.key === 'ArrowRight') move(1);
      if (e.key === 'ArrowLeft') move(-1);
      if (e.key === 'Escape' && reading) toggleRead();
      if (!reading && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  useEffect(() => {
    const row = strip.current;
    const active = row?.querySelector('[aria-current]');
    if (row && active)
      row.scrollLeft +=
        active.getBoundingClientRect().left -
        row.getBoundingClientRect().left -
        (row.clientWidth - active.clientWidth) / 2;
  }, [index, reading]);
  useEffect(() => {
    if (!print) return;
    let cancelled = false;
    const reset = () => prepare(false);
    window.addEventListener('afterprint', reset);
    Promise.all(
      [...document.querySelectorAll('.fb-print img')].map((img) => img.decode().catch(() => {})),
    ).then(() => {
      if (!cancelled) window.print();
    });
    return () => {
      cancelled = true;
      window.removeEventListener('afterprint', reset);
    };
  }, [print]);
  const isCover = index === first;
  const onTouchStart = (e) => {
    touch.current = e.touches[0];
  };
  const onTouchEnd = (e) => {
    if (!touch.current) return;
    const end = e.changedTouches[0],
      dx = end.clientX - touch.current.clientX;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(end.clientY - touch.current.clientY))
      move(dx < 0 ? 1 : -1);
    touch.current = null;
  };
  return (
    <div className={'fb-editor' + (reading ? ' fb-reading' : '')}>
      <header>
        <button onClick={home} aria-label="My books">
          <BookMarked />
          <span className="fb-hide">My books</span>
        </button>
        <button className="fb-title" onClick={() => open('cover')} disabled={reading}>
          {book.title}
        </button>
        {!reading && (
          <>
            <small className="fb-hide" role="status">
              {state}
            </small>
            <button className="fb-push" aria-label="Undo" onClick={undo} disabled={!history.past.length}>
              <Undo2 />
            </button>
            <button aria-label="Redo" onClick={redo} disabled={!history.future.length}>
              <Redo2 />
            </button>
            <button aria-label="More options" onClick={() => open('more')}>
              <MoreHorizontal />
            </button>
          </>
        )}
        <button className={'fb-main' + (reading ? ' fb-push' : '')} onClick={toggleRead}>
          {reading ? (
            <>
              <X />
              Edit
            </>
          ) : (
            <>
              <BookOpen />
              Read
            </>
          )}
        </button>
      </header>
      {!reading && (
        <nav>
          <button onClick={() => open('cover')}>Cover</button>
          <button onClick={() => open('chapters')}>Chapters</button>
          <span className="fb-divider" />
          <button onClick={() => open('layout')}>
            <LayoutPanelTop />
            Layout
          </button>
          <button onClick={() => open('which')}>
            <Images />
            Photos
          </button>
          <button onClick={() => open('words')}>
            <PenLine />
            Text
          </button>
        </nav>
      )}
      {state === 'Not saved' && (
        <div className="fb-warning">Can’t save on this device. Keep this tab open and print a copy.</div>
      )}
      <main onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <button
          className="fb-turn"
          aria-label="Previous pages"
          disabled={index === (reading ? first : 0)}
          onClick={() => move(-1)}
        >
          <ChevronLeft />
        </button>
        <div className="fb-stage" key={index}>
          {isCover ? (
            <div className="fb-coverbox">
              <Cover book={book} photos={photos} />
            </div>
          ) : index < 0 ? (
            <Dedication book={book} />
          ) : (
            <Spread
              book={book}
              page={page}
              index={index}
              photos={photos}
              edit={reading ? null : edit}
              write={reading ? null : () => open('words')}
            />
          )}
        </div>
        <button
          className="fb-turn"
          aria-label="Next pages"
          disabled={index === book.pages.length - 1}
          onClick={() => move(1)}
        >
          <ChevronRight />
        </button>
      </main>
      <footer>
        <div className="fb-arrows">
          <button
            aria-label="Back one spread"
            disabled={index === (reading ? first : 0)}
            onClick={() => move(-1)}
          >
            <ArrowLeft />
          </button>
          <span aria-live="polite">
            {index < 0
              ? isCover
                ? 'Cover'
                : 'Dedication'
              : number(index * 2 + 1) + ' – ' + number(index * 2 + 2)}
          </span>
          <button
            aria-label="Forward one spread"
            disabled={index === book.pages.length - 1}
            onClick={() => move(1)}
          >
            <ArrowRight />
          </button>
        </div>
        {!reading && (
          <div className="fb-strip" ref={strip}>
            {book.pages.map((p, i) => (
              <button
                key={i}
                aria-label={'Spread ' + (i + 1)}
                aria-current={i === index ? 'page' : undefined}
                onClick={() => turn(i)}
              >
                <Spread page={p} index={i} book={book} photos={photos} mini />
              </button>
            ))}
          </div>
        )}
        {!reading && <small>Tap a photo to change it</small>}
      </footer>
      {dialog === 'cover' && <CoverPanel book={book} photos={photos} close={close} save={commit} />}
      {dialog === 'layout' && (
        <LayoutPanel
          book={book}
          photos={photos}
          index={index}
          close={close}
          apply={(design) => commit(changePage(book, index, { design }))}
          add={canAdd ? () => edit(null) : null}
        />
      )}
      {dialog === 'which' && (
        <Dialog title="Which photo?" close={close}>
          <PhotoGrid items={page.ids.map((id) => photos.get(id))} onPick={edit} />
          {canAdd && (
            <button onClick={() => edit(null)}>
              <Plus />
              Add a photo
            </button>
          )}
        </Dialog>
      )}
      {dialog === 'photo' && (
        <ExchangePanel
          book={book}
          page={page}
          photos={photos}
          id={chosen}
          close={close}
          toggleFit={() => commit({ ...book, fit: { ...book.fit, [chosen]: !book.fit?.[chosen] } })}
          pick={(id, extra) =>
            commit(chosen ? exchange(book, chosen, id) : resizePage(book, index, id), extra)
          }
          remove={() => commit(resizePage(book, index, chosen))}
        />
      )}
      {dialog === 'words' && (
        <Words
          book={book}
          page={page}
          close={close}
          save={(title, caption) => {
            const chapters = book.plan.chapters.filter((c) => c.id !== page.chapter);
            chapters.push({
              ...book.plan.chapters.find((c) => c.id === page.chapter),
              id: page.chapter,
              title,
            });
            commit({ ...changePage(book, index, { caption }), plan: { ...book.plan, chapters } });
          }}
        />
      )}
      {dialog === 'chapters' && (
        <Dialog title="Chapters" close={close}>
          {groupPages(book).map((g, i) => (
            <div className="fb-chapter" key={g.id}>
              <button
                onClick={() => {
                  turn(g.index);
                  close();
                }}
              >
                <small>{number(i + 1)}</small>
                {g.title}
              </button>
              {[-1, 1].map((delta) => (
                <button
                  key={delta}
                  aria-label={delta < 0 ? 'Move earlier' : 'Move later'}
                  disabled={!groupPages(book)[i + delta]}
                  onClick={() => {
                    const groups = groupPages(book);
                    groups.splice(i, 1);
                    groups.splice(i + delta, 0, g);
                    const pages = groups.flatMap((item) => item.pages);
                    turn(pages.indexOf(page));
                    commit({ ...book, pages });
                  }}
                >
                  {delta < 0 ? '↑' : '↓'}
                </button>
              ))}
            </div>
          ))}
          <p>Choose a chapter, then tap Text to rename it.</p>
        </Dialog>
      )}
      {dialog === 'more' && (
        <Dialog title="Your book" close={close}>
          <button className="fb-menu" onClick={() => another(book)}>
            <Copy />
            Make another edition
          </button>
          <button
            className="fb-menu"
            onClick={() => {
              close();
              prepare(false);
              requestAnimationFrame(() => prepare(true));
            }}
          >
            <Printer />
            Print or save as PDF
          </button>
          <p>
            Print a reading copy from this browser. Use landscape orientation and turn on background graphics.
          </p>
          <p>{state === 'Saved' ? 'Saved in this browser on this device.' : state}</p>
        </Dialog>
      )}
      {print && (
        <div className="fb-print">
          <section>
            <div className="fb-coverbox">
              <Cover book={book} photos={photos} />
            </div>
          </section>
          {intro && (
            <section>
              <Dedication book={book} />
            </section>
          )}
          {book.pages.map((p, i) => (
            <section key={i}>
              <Spread book={book} page={p} index={i} photos={photos} />
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
