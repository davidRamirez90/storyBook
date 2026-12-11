import React from 'react';

// Offsets in units of one print, followed by rotation in degrees.
const pile = [
  [-.82,-.24,-12], [.85,-.37,10], [-.46,.4,6], [.66,.45,13],
  [-.2,-.44,-5], [-.77,.35,-9], [.55,-.24,6], [0,0,-4],
];

export function ContactSheet({stage, photos, samples, title, dedication, culled, craft,
  onInspect, binding, cover, spread, onRead}) {
  const demo = !photos.length;
  const source = demo ? samples : photos;
  const count = Math.min(16, source.length);
  const columns = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / columns);
  const current = craft.currentCard;
  const composing = craft.active && !current && craft.progressPct >= 64;
  const showingSpread = (stage === 5 || composing) && spread;
  const inspect = !demo && !craft.active && stage < 4;
  return (
    <figure className="art" data-stage={stage}>
      {stage < 4 && !showingSpread ? (
        <div className="prints" style={{'--columns': columns}}>
          {Array.from({ length: count }, (_, i) => {
            const index = Math.floor(i * source.length / count);
            const photo = source[index];
            const [x,y,angle] = count === 1 ? [0,0,-4] : pile[i % pile.length];
            const lead = i === Math.min(7,count-1);
            return <img key={photo.id ?? photo.sampleUrl} alt="" draggable="false"
              src={photo.dataUrl || photo.sampleUrl}
              style={{
                '--x': x, '--y': y, '--angle': angle,
                '--col': i % columns - (columns-1)/2, '--row': Math.floor(i/columns) - (rows-1)/2,
                '--lead': lead ? 1 : 0, zIndex: lead ? 18 : i,
                opacity: stage === 3 && culled.has(photo.id) ? .22 : 1,
              }} />;
          })}
          {inspect && <button className="inspect" onClick={onInspect} aria-label="Alle Fotos ansehen" />}
          {current?.dataUrl && craft.active && <img className="studying" src={current.dataUrl} alt={current.name}/>}
        </div>
      ) : showingSpread ? (
        <div className="proof">
          <div inert>{spread}</div>
          {!composing && <button onClick={onRead} aria-label="Buch lesen"/>}
        </div>
      ) : (
        <div className="jacket" style={{aspectRatio: binding.closedW / binding.closedH}}>
          {cover}
        </div>
      )}
      <figcaption>
        {stage === 0 && <><em>{title}</em>{dedication && <p>{dedication}</p>}</>}
        {stage < 4 && !showingSpread && <small>{demo ? 'Beispielserie' : inspect ? 'Alle Fotos ansehen' : 'Auswahl'} &nbsp; / &nbsp; {source.length} Fotos</small>}
        {stage === 4 && <small>{binding.name} &nbsp; / &nbsp; {binding.formatLabel}</small>}
        {showingSpread && <small>{composing ? 'Erster Entwurf' : 'Erste Doppelseite → Buch öffnen'}</small>}
        {stage === 3 && !craft.active && spread && <button className="read-preview" onClick={onRead}>Seiten ansehen →</button>}
      </figcaption>
    </figure>
  );
}

export function Cover({title, photo, binding, foil, onOpen}) {
  return (
    <button className="folio-cover" onClick={onOpen} aria-label="Buch aufschlagen"
      style={{backgroundColor: binding.coverBg, color: foil.color || binding.coverText,
        textShadow: foil.isBlind ? '0 1px 1px #fff6, 0 -1px 1px #0006' : '0 1px 2px #0002'}}>
      <span>{title}</span>
      {photo && <img src={photo.dataUrl} style={{objectPosition:photo.meta?.objectPosition}} alt=""/>}
      <small>Folio.</small>
    </button>
  );
}
