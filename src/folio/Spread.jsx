import React from 'react';
import { chapterTitle, cloths, number } from './book.js';

export function Cover({ book, photos }) {
  return (
    <div className="fb-cover" style={{ backgroundColor: cloths[book.cloth] }}>
      <div>{book.title}</div>
      <img alt="" src={photos.get(book.cover)?.dataUrl} />
      <em>{book.plan.recipient ? 'For ' + book.plan.recipient : 'Folio.'}</em>
    </div>
  );
}

export function Spread({ book, page, index = 0, photos, edit, write, mini = false }) {
  const d = page.design;
  const chapter = chapterTitle(book, page.chapter);
  function photo(id) {
    const data = photos.get(id);
    const image = (
      <img
        src={data?.dataUrl}
        alt=""
        draggable="false"
        style={{
          objectPosition: book.fit?.[id] ? 'center' : book.positions[id],
          objectFit: book.fit?.[id] ? 'contain' : undefined,
        }}
      />
    );
    return edit ? (
      <button
        key={id}
        className="fb-photo"
        onClick={() => edit(id)}
        aria-label={'Change photo ' + data?.name}
      >
        {image}
      </button>
    ) : (
      <div className="fb-photo" key={id}>
        {image}
      </div>
    );
  }
  function leaf(side) {
    const left = side === 'left';
    const ids = left ? page.ids.slice(0, d.cut) : page.ids.slice(d.cut);
    const style = d[side];
    const full = style === 'bleed' || style === 'tight';
    const words = (
      <>
        <em>{chapter}</em>
        {page.caption && <p>{page.caption}</p>}
      </>
    );
    return (
      <div className={'fb-leaf ' + (full ? 'fb-full' : '')}>
        {!full && (
          <div className="fb-run">
            <span>{left ? book.title : ids.length ? chapter : 'Folio'}</span>
          </div>
        )}
        {ids.length ? (
          <div className={'fb-cells ' + style}>{ids.map(photo)}</div>
        ) : write ? (
          <button className="fb-words" onClick={write}>
            {words}
          </button>
        ) : (
          <div className="fb-words">{words}</div>
        )}
        {!full && (
          <div className="fb-folio">
            <span>{number(2 * index + (left ? 1 : 2))}</span>
            {left && ids.length > 0 && <em>{chapter}</em>}
          </div>
        )}
      </div>
    );
  }
  return (
    <div className={'fb-paper' + (mini ? ' fb-mini' : '')}>
      {d.panorama ? (
        photo(page.ids[0])
      ) : (
        <>
          {leaf('left')}
          {leaf('right')}
        </>
      )}
      {page.caption && d.left !== 'blank' && d.right !== 'blank' && !mini && (
        <div className="fb-note">{page.caption}</div>
      )}
    </div>
  );
}
