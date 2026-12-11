import React from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Image as ImageIcon,
  Layers,
  Maximize2,
  Minus,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { BOOK_BINDINGS, FOIL_FINISHES } from '../scene/sceneConfig';

export default function BuilderStepCard({
  activeStage,
  readerPhase,
  bindingCraft,
  storyTitle,
  setStoryTitle,
  dedicationText,
  setDedicationText,
  triggerTypingPulse,
  layer2Presets,
  activePresetId,
  handleSelectPreset,
  storyPrompt,
  setStoryPrompt,
  handleGenerateLayer2,
  isGeneratingSchema,
  storyChaptersList,
  chaptersExpanded,
  setChaptersExpanded,
  chapterWeights,
  cycleChapterWeight,
  photos,
  uploadProgress,
  culledCount,
  fileInputRef,
  handleLoadSamples,
  setPrintTrayOpen,
  onClearPhotos,
  isClassifying,
  handleRunClassification,
  activeBinding,
  bookBindingId,
  setBookBindingId,
  foilFinishId,
  setFoilFinishId,
  bookConfig,
  setBookConfig,
  updateTargetSpreads,
  renderLayoutGlyph,
  compiledBook,
  enterFullScreen,
  handleExportJSON,
  glideToStage,
  setGateHint,
  formatChapterLabel,
}) {
  const stepBadge = `${String(activeStage + 1).padStart(2, '0')} / 06`;
  const hasCurated = compiledBook.spreads.length > 0;
  const keptCount = Math.max(0, photos.length - culledCount);
  const uploadPct =
    uploadProgress?.active && uploadProgress.total > 0
      ? Math.min(100, Math.max(4, Math.round((uploadProgress.done / uploadProgress.total) * 100)))
      : 0;

  return (
    <aside
      className={`fixed left-4 right-4 sm:right-auto sm:left-5 lg:left-7 bottom-4 sm:bottom-5 lg:bottom-7 z-30 sm:w-[316px] lg:w-[356px] p-4 lg:p-5 bg-[#FAF8F4]/84 backdrop-blur-xl border border-white/60 ring-1 ring-black/8 rounded-2xl shadow-[0_20px_48px_rgba(28,22,16,0.18),inset_0_1px_0_rgba(255,255,255,0.78)] transition-all duration-400 space-y-3 ${
        readerPhase !== 'closed' ? 'opacity-0 pointer-events-none translate-y-3' : 'opacity-100'
      }`}
    >
      {bindingCraft.active ? (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#9E4732] flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#9E4732] animate-pulse" />
              <span>
                Atelier ·{' '}
                {{
                  gathering: 'Sammeln',
                  curating: 'Kuratieren',
                  folding: 'Falten',
                  composing: 'Gestalten',
                  binding: 'Binden',
                  wrapping: 'Einschlagen',
                  embossing: 'Prägen',
                  idle: 'Bereit',
                }[bindingCraft.phase] || bindingCraft.phase}
              </span>
            </span>
            <span className="font-mono text-[10px] text-[#6E685F]">
              {Math.min(100, Math.max(3, bindingCraft.progressPct || 3))}%
            </span>
          </div>

          <div className="space-y-0.5">
            <h2 className="font-serif italic text-base lg:text-lg leading-snug text-[#23201D]">
              {bindingCraft.statusText || 'Deine Geschichte wird kuratiert…'}
            </h2>
            <p className="text-[11px] text-[#5E5850]">{bindingCraft.subText}</p>
          </div>

          <div className="w-full h-1.5 bg-black/10 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500 ease-out"
              style={{
                backgroundColor: activeBinding.buttonBg || activeBinding.coverBg,
                width: `${Math.min(100, Math.max(4, bindingCraft.progressPct || 4))}%`,
              }}
            />
          </div>

          <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-[#6E685F]">
            <div className="flex items-center gap-1 flex-wrap min-w-0">
              {bindingCraft.recentChapters.length > 0 ? (
                bindingCraft.recentChapters.map((ch) => (
                  <span
                    key={ch}
                    className="px-2 py-0.5 rounded-full bg-white/70 text-[#3F3A35] truncate max-w-[105px]"
                  >
                    {formatChapterLabel ? formatChapterLabel(ch) : ch}
                  </span>
                ))
              ) : (
                <span>Analysiere Fotos &amp; Kapitel…</span>
              )}
            </div>
            <span className="shrink-0">
              {bindingCraft.keptCount} gewählt
              {bindingCraft.culledCount > 0 ? ` · ${bindingCraft.culledCount} beiseite` : ''}
            </span>
          </div>
        </div>
      ) : (
        <>
          {/* ZONE 1 — WIDMUNG & TITEL */}
          {activeStage === 0 && (
            <>
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] tracking-[0.18em] uppercase text-[#6B645B]">
                  Schritt 01 · Widmung &amp; Titel
                </span>
                <span className="font-mono text-[10px] text-[#7A7369]">{stepBadge}</span>
              </div>

              <div className="space-y-2.5">
                <div className="space-y-1">
                  <label className="block font-mono text-[10px] uppercase tracking-[0.15em] text-[#6B645B]">
                    Buchtitel
                  </label>
                  <input
                    type="text"
                    value={storyTitle}
                    onChange={(e) => {
                      setStoryTitle(e.target.value);
                      triggerTypingPulse();
                    }}
                    aria-label="Buchtitel"
                    placeholder="z. B. Unsere Geschichte"
                    className="w-full bg-white/60 border border-black/10 focus:border-[#23201D] rounded-xl px-3 py-1.5 font-serif text-base text-[#23201D] focus:outline-none transition-colors"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block font-mono text-[10px] uppercase tracking-[0.15em] text-[#6B645B]">
                    Widmung auf der ersten Seite
                  </label>
                  <textarea
                    rows={2}
                    value={dedicationText}
                    onChange={(e) => {
                      setDedicationText(e.target.value);
                      triggerTypingPulse();
                    }}
                    aria-label="Widmung"
                    placeholder="In Erinnerung an…"
                    className="w-full resize-none bg-white/60 border border-black/10 focus:border-[#23201D] rounded-xl px-3 py-1.5 font-serif italic text-xs text-[#23201D] focus:outline-none transition-colors"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={!storyTitle.trim()}
                onClick={() => {
                  setGateHint('Wähle eine Vorlage oder beschreibe deine Kapitel');
                  glideToStage(1, 2, 'Die Buchseite wird aufgeschlagen…');
                }}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-full bg-[#23201D] hover:bg-[#38332E] disabled:opacity-35 text-[#FAF8F4] text-xs font-medium tracking-wide transition-colors"
              >
                <span>Weiter: Geschichte &amp; Kapitel</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          {/* ZONE 2 — GESCHICHTE & MOMENTE */}
          {activeStage === 1 && (
            <>
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] tracking-[0.18em] uppercase text-[#6B645B]">
                  Schritt 02 · Geschichte &amp; Kapitel
                </span>
                <span className="font-mono text-[10px] text-[#7A7369]">{stepBadge}</span>
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {Object.values(layer2Presets).map((preset) => {
                    const active = activePresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          handleSelectPreset(preset.id);
                          triggerTypingPulse();
                        }}
                        className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                          active
                            ? 'bg-[#23201D] text-[#FAF8F4] border-[#23201D]'
                            : 'bg-white/65 text-[#4E4942] border-black/12 hover:border-[#23201D]'
                        }`}
                      >
                        {preset.id === 'everyday' ? 'Alltagswoche' : preset.name}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5 bg-white/60 border border-black/10 focus-within:border-[#23201D] rounded-xl px-2.5 py-1">
                  <input
                    type="text"
                    value={storyPrompt}
                    onChange={(e) => {
                      setStoryPrompt(e.target.value);
                      triggerTypingPulse();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && storyPrompt.trim()) handleGenerateLayer2();
                    }}
                    placeholder="Anlass beschreiben (z. B. Kyoto)…"
                    className="flex-1 min-w-0 bg-transparent text-xs text-[#23201D] placeholder:text-[#8E877D] focus:outline-none py-0.5"
                  />
                  <button
                    type="button"
                    onClick={handleGenerateLayer2}
                    disabled={isGeneratingSchema || !storyPrompt.trim()}
                    className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#23201D] disabled:opacity-25 text-white text-[10px] font-mono uppercase tracking-wider"
                  >
                    {isGeneratingSchema ? (
                      <RefreshCw className="w-3 h-3 animate-spin" />
                    ) : (
                      <Sparkles className="w-3 h-3" />
                    )}
                    <span>Erstellen</span>
                  </button>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => setChaptersExpanded((v) => !v)}
                    className="w-full flex items-center justify-between text-[11px] text-[#6A635B] hover:text-[#23201D] py-0.5"
                  >
                    <span className="truncate">
                      {storyChaptersList.map((c) => c.label).join(' · ')}
                    </span>
                    <span className="shrink-0 inline-flex items-center gap-0.5 font-mono text-[10px] ml-2">
                      {storyChaptersList.length}
                      {chaptersExpanded ? (
                        <ChevronUp className="w-3 h-3" />
                      ) : (
                        <ChevronDown className="w-3 h-3" />
                      )}
                    </span>
                  </button>

                  {chaptersExpanded && (
                    <div
                      data-scrollable="true"
                      className="mt-1 max-h-24 overflow-y-auto pr-1 space-y-1 border-t border-black/8 pt-1"
                    >
                      {storyChaptersList.map((ch, idx) => {
                        const level = chapterWeights[ch.key] ?? 2;
                        return (
                          <button
                            key={ch.key}
                            type="button"
                            onClick={() => cycleChapterWeight(ch.key)}
                            title="Tippen, um die Gewichtung anzupassen"
                            className="w-full flex items-center justify-between py-0.5 text-xs"
                          >
                            <span className="flex items-baseline gap-2 min-w-0">
                              <span className="font-mono text-[10px] text-[#9E978D]">
                                {String(idx + 1).padStart(2, '0')}
                              </span>
                              <span className="font-serif truncate text-[#2C2824]">{ch.label}</span>
                            </span>
                            <span className="inline-flex items-center gap-1 shrink-0">
                              {[1, 2, 3].map((dot) => (
                                <span
                                  key={dot}
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    dot <= level
                                      ? level === 3
                                        ? 'bg-[#B4563F]'
                                        : 'bg-[#5E5850]'
                                      : 'bg-[#D6D0C5]'
                                  }`}
                                />
                              ))}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => glideToStage(0)}
                  className="w-9 h-9 rounded-full bg-white/70 hover:bg-white border border-black/10 flex items-center justify-center text-[#23201D]"
                  aria-label="Zurück zur Widmung"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGateHint('Ziehe Fotos auf den Tisch oder lade 16 Beispielfotos');
                    glideToStage(2, 2, 'Kamera schwenkt zum Fotostapel…');
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-full bg-[#23201D] hover:bg-[#38332E] text-[#FAF8F4] text-xs font-medium tracking-wide transition-colors"
                >
                  <span>Weiter: Fotos hinzufügen</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          )}

          {/* ZONE 3 — FOTOS HOCHLADEN (WITH STREAMING UPLOAD PROGRESS) */}
          {activeStage === 2 && (
            <>
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] tracking-[0.18em] uppercase text-[#6B645B]">
                  Schritt 03 · Fotos sammeln
                </span>
                <span className="font-mono text-[10px] text-[#7A7369]">{stepBadge}</span>
              </div>

              <div className="space-y-1">
                <h2 className="font-serif text-lg lg:text-xl font-normal leading-tight text-[#23201D]">
                  {uploadProgress?.active
                    ? `Lege Fotos auf den Stapel…`
                    : photos.length === 0
                    ? 'Lege deine Fotos auf den Stapel.'
                    : `${photos.length} Fotos liegen bereit.`}
                </h2>
                <p className="text-[11px] text-[#5E5850] leading-relaxed">
                  {uploadProgress?.active
                    ? `${uploadProgress.done} von ${uploadProgress.total} Fotos werden vorbereitet und auf dem Tisch gestapelt.`
                    : 'Ziehe Bilder direkt auf den Tisch – die obersten Abzüge zeigen sofort deine Aufnahmen.'}
                </p>
              </div>

              {/* Live Streaming Upload Progress Bar for Large Batches (e.g. 250+ photos) */}
              {uploadProgress?.active && (
                <div className="space-y-1.5 py-1">
                  <div className="flex items-center justify-between font-mono text-[10px] text-[#9E4732]">
                    <span className="inline-flex items-center gap-1.5">
                      <RefreshCw className="w-3 h-3 animate-spin" />
                      <span>Verarbeite Fotos…</span>
                    </span>
                    <span>
                      {uploadProgress.done} / {uploadProgress.total} ({uploadPct}%)
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-black/10 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#B4563F] rounded-full transition-all duration-200"
                      style={{ width: `${uploadPct}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  disabled={uploadProgress?.active}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-full bg-[#23201D] hover:bg-[#38332E] disabled:opacity-40 text-white text-xs font-medium transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{photos.length === 0 ? 'Fotos auswählen' : 'Weitere'}</span>
                </button>

                {photos.length === 0 ? (
                  <button
                    type="button"
                    disabled={uploadProgress?.active}
                    onClick={handleLoadSamples}
                    className="inline-flex items-center gap-1.5 py-2 px-3 rounded-full bg-white/75 hover:bg-white border border-black/10 text-[#23201D] text-xs font-medium transition-colors"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-[#B4563F]" />
                    <span>Beispiele</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setPrintTrayOpen(true)}
                      className="inline-flex items-center gap-1.5 py-2 px-2.5 rounded-full bg-white/75 hover:bg-white border border-black/10 text-[#23201D] text-xs font-medium transition-colors"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>{photos.length}</span>
                    </button>
                    <button
                      type="button"
                      disabled={uploadProgress?.active}
                      onClick={onClearPhotos}
                      title="Fotos entfernen"
                      className="w-8 h-8 rounded-full bg-white/75 hover:bg-red-50 hover:text-red-600 border border-black/10 flex items-center justify-center text-[#5E5850]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => glideToStage(1)}
                  className="w-9 h-9 rounded-full bg-white/70 hover:bg-white border border-black/10 flex items-center justify-center text-[#23201D]"
                  aria-label="Zurück zur Geschichte"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={photos.length === 0 || uploadProgress?.active}
                  onClick={() => {
                    setGateHint('Starte die Kuratierung, um deine stärksten Aufnahmen auszuwählen');
                    glideToStage(3, 3, 'Abzüge werden über den Tisch ausgebreitet…');
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-full bg-[#B4563F] hover:bg-[#9E4732] disabled:opacity-35 text-white text-xs font-medium transition-colors"
                >
                  <span>Weiter: Fotos kuratieren</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          )}

          {/* ZONE 4 — FOTO-KURATIERUNG & TRIAGE (SINGLE CLEAR LINEAR ACTION) */}
          {activeStage === 3 && (
            <>
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] tracking-[0.18em] uppercase text-[#6B645B]">
                  Schritt 04 · Kuratierung &amp; Triage
                </span>
                <span className="font-mono text-[10px] text-[#7A7369]">{stepBadge}</span>
              </div>

              <div className="space-y-1">
                <h2 className="font-serif text-lg lg:text-xl font-normal leading-tight text-[#23201D]">
                  {hasCurated
                    ? `${keptCount} starke Momente gewählt.`
                    : `${photos.length} Aufnahmen bereit zur Analyse.`}
                </h2>
                <p className="text-[11px] text-[#5E5850] leading-relaxed">
                  {hasCurated
                    ? `${
                        culledCount === 1
                          ? '1 verworfenes Bild tritt sanft zurück.'
                          : `${culledCount} verworfene Bilder treten sanft zurück.`
                      } Passe die Strenge an oder wähle deinen Einband.`
                    : 'Folio erkennt Serien, Schärfe und Kapitel – ausgewählte Bilder heben sich hervor.'}
                </p>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between font-mono text-[10px] text-[#6E685F]">
                  <span>Auswahl-Strenge</span>
                  <span>{Math.round(bookConfig.cullThreshold * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.35}
                  max={0.85}
                  step={0.05}
                  value={bookConfig.cullThreshold}
                  onChange={(e) =>
                    setBookConfig((c) => ({ ...c, cullThreshold: parseFloat(e.target.value) }))
                  }
                  className="w-full accent-[#23201D] cursor-pointer"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => glideToStage(2)}
                  className="w-9 h-9 rounded-full bg-white/70 hover:bg-white border border-black/10 flex items-center justify-center text-[#23201D]"
                  aria-label="Zurück zu den Fotos"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                {!hasCurated ? (
                  <button
                    type="button"
                    disabled={isClassifying || photos.length === 0}
                    onClick={handleRunClassification}
                    className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-full bg-[#23201D] hover:bg-[#38332E] disabled:opacity-35 text-[#FAF8F4] text-xs font-medium transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Auswahl starten ({photos.length})</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={isClassifying}
                      onClick={handleRunClassification}
                      title="Auswahl erneut analysieren"
                      className="w-9 h-9 rounded-full bg-white/75 hover:bg-white border border-black/10 flex items-center justify-center text-[#23201D]"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setGateHint('Wähle Leinen, Format & Prägung – der 3D-Einband aktualisiert live');
                        glideToStage(4, 4, 'Kamera neigt sich zum Einband & Leinen…');
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-full bg-[#23201D] hover:bg-[#38332E] text-[#FAF8F4] text-xs font-medium transition-colors"
                    >
                      <span>Weiter: Einband &amp; Prägung</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </>
          )}

          {/* ZONE 5 — EINBAND, FORMAT & PRÄGUNG */}
          {activeStage === 4 && (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] tracking-[0.18em] uppercase text-[#6B645B]">
                  Schritt 05 · Einband &amp; Prägung
                </span>
                <span className="font-mono text-[10px] px-2.5 py-0.5 rounded-full bg-white/85 border border-black/8 text-[#3E3934] whitespace-nowrap shrink-0">
                  {activeBinding.formatLabel}
                </span>
              </div>

              <div className="space-y-0.5">
                <h2 className="font-serif text-lg lg:text-xl font-normal leading-tight text-[#23201D]">
                  {activeBinding.name}
                </h2>
                <p className="text-[11px] text-[#5E5850]">{activeBinding.subtitle}</p>
              </div>

              {/* Tactile Cloth Binding Swatches (synced 1:1 with 3D book & swatches) */}
              <div className="flex items-center gap-2 flex-wrap">
                {BOOK_BINDINGS.map((b) => {
                  const selected = b.id === bookBindingId;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setBookBindingId(b.id)}
                      title={`${b.name} (${b.formatLabel})`}
                      className={`w-6 h-6 lg:w-7 lg:h-7 rounded-full border transition-all ${
                        selected
                          ? 'ring-2 ring-[#23201D] ring-offset-2 ring-offset-[#FAF8F4] scale-105 border-black/20'
                          : 'border-black/15 hover:scale-105'
                      }`}
                      style={{ backgroundColor: b.coverBg }}
                    />
                  );
                })}
              </div>

              {/* Foil & Finish Selector (Gold / Silber / Blind / Druck) */}
              <div className="flex items-center gap-1">
                {FOIL_FINISHES.map((foil) => {
                  const active = foil.id === foilFinishId;
                  const shortLabel = foil.id === 'ink' ? 'Druck' : foil.label.replace('prägung', '');
                  return (
                    <button
                      key={foil.id}
                      type="button"
                      onClick={() => setFoilFinishId(foil.id)}
                      title={foil.label}
                      className={`flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-full text-[10.5px] font-medium border transition-colors ${
                        active
                          ? 'bg-[#23201D] text-[#FAF8F4] border-[#23201D]'
                          : 'bg-white/65 text-[#4E4942] border-black/10 hover:border-[#23201D]'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                        style={{ background: foil.swatchBg }}
                      />
                      <span className="truncate">{shortLabel}</span>
                    </button>
                  );
                })}
              </div>

              {/* Compact Spread Count + Layout Glyphs */}
              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-black/8">
                <div className="inline-flex items-center rounded-full bg-white/75 border border-black/8 p-0.5">
                  <button
                    type="button"
                    onClick={() => updateTargetSpreads(bookConfig.targetSpreads - 2)}
                    className="w-6 h-6 rounded-full hover:bg-white flex items-center justify-center text-[#23201D]"
                    aria-label="Weniger Doppelseiten"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="px-1.5 font-mono text-[10px]">{bookConfig.targetSpreads} DS</span>
                  <button
                    type="button"
                    onClick={() => updateTargetSpreads(bookConfig.targetSpreads + 2)}
                    className="w-6 h-6 rounded-full hover:bg-white flex items-center justify-center text-[#23201D]"
                    aria-label="Mehr Doppelseiten"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  {[
                    { key: 'twoPageSpread', label: 'Panorama' },
                    { key: 'fullPage', label: 'Vollseite' },
                    { key: 'twoUp', label: 'Diptychon' },
                    { key: 'threeUp', label: '3er-Trio' },
                    { key: 'fourUp', label: '4er-Raster' },
                  ].map((tpl) => {
                    const active = bookConfig.templates[tpl.key];
                    return (
                      <button
                        key={tpl.key}
                        type="button"
                        onClick={() =>
                          setBookConfig((c) => ({
                            ...c,
                            templates: { ...c.templates, [tpl.key]: !c.templates[tpl.key] },
                          }))
                        }
                        title={tpl.label}
                        className={`h-6 px-1.5 rounded-full border flex items-center justify-center transition-all ${
                          active
                            ? 'bg-[#23201D] text-[#FAF8F4] border-[#23201D]'
                            : 'bg-transparent text-[#8F887E] border-black/12 hover:text-[#23201D]'
                        }`}
                      >
                        {renderLayoutGlyph(tpl.key)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => glideToStage(3)}
                  className="w-9 h-9 rounded-full bg-white/70 hover:bg-white border border-black/10 flex items-center justify-center text-[#23201D]"
                  aria-label="Zurück zur Auswahl"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGateHint('Alle 6 Stationen freigeschaltet · Klicke das Buch zum Öffnen');
                    glideToStage(5, 5, 'Dein gebundenes Buch ruht auf dem Tisch…');
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-full text-xs font-medium transition-colors shadow-xs"
                  style={{
                    backgroundColor: activeBinding.buttonBg || activeBinding.coverBg,
                    color: activeBinding.buttonText || '#FAF8F4',
                  }}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Buch fertigstellen</span>
                </button>
              </div>
            </>
          )}

          {/* ZONE 6 — FERTIGES GEBUNDENES BUCH */}
          {activeStage === 5 && (
            <>
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] tracking-[0.18em] uppercase text-[#6B645B]">
                  Schritt 06 · Fertige Ausgabe
                </span>
                <span className="font-mono text-[10px] text-[#7A7369]">{stepBadge}</span>
              </div>

              <div className="space-y-1">
                <h2 className="font-serif text-lg lg:text-xl font-normal leading-tight text-[#23201D]">
                  {storyTitle || 'Ohne Titel'}
                </h2>
                <p className="text-[11px] text-[#5E5850] leading-relaxed">
                  {compiledBook.spreads.length} Doppelseiten · {compiledBook.stats.placed} kuratierte Tafeln · {activeBinding.name}. Klicke auf das Buch, um darin zu blättern.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => glideToStage(4)}
                  className="w-9 h-9 rounded-full bg-white/70 hover:bg-white border border-black/10 flex items-center justify-center text-[#23201D]"
                  aria-label="Zurück zum Einband"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => enterFullScreen(0)}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-full text-xs font-medium shadow-xs transition-transform hover:-translate-y-0.5"
                  style={{
                    backgroundColor: activeBinding.buttonBg || activeBinding.coverBg,
                    color: activeBinding.buttonText || '#FAF8F4',
                  }}
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Buch im Vollbild öffnen</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportJSON}
                  title="JSON exportieren"
                  className="w-9 h-9 rounded-full bg-white/75 hover:bg-white border border-black/10 text-[#23201D] flex items-center justify-center transition-colors"
                >
                  <Download className="w-4 h-4" />
                </button>
              </div>
            </>
          )}
        </>
      )}
    </aside>
  );
}
