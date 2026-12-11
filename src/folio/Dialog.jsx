import React, { useEffect, useRef } from 'react';
import { X, Check, Star } from 'lucide-react';

export function Dialog({ title, close, children, wide = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      className={'fb-dialog' + (wide ? ' wide' : '')}
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div>
        <div className="fb-dialoghead">
          <h2>{title}</h2>
          <button onClick={close} aria-label="Close">
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function PhotoGrid({ items, selected = [], pins = [], onPick, label = 'Select' }) {
  return (
    <div className="fb-picks">
      {items.map((p) => (
        <button
          key={p.id}
          onClick={() => onPick(p.id)}
          aria-label={label + ' ' + p.name}
          aria-pressed={selected.includes(p.id)}
        >
          <img src={p.dataUrl} alt="" loading="lazy" />
          {selected.includes(p.id) ? <Check /> : pins.includes(p.id) && <Star />}
        </button>
      ))}
    </div>
  );
}
