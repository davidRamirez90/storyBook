import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  computeVisualFingerprintFromCanvas,
  computeVisualSimilarity,
  runStageABurstDedup,
  runStageBProofCritic,
} from './refinementEngine';
import Stage4ParallaxCanvas from './Stage4ParallaxCanvas';
import {
  BookOpen,
  Sparkles,
  Upload,
  Sliders,
  Settings,
  Check,
  X,
  Copy,
  Download,
  ChevronLeft,
  ChevronRight,
  Eye,
  Grid,
  Layers,
  Zap,
  AlertTriangle,
  Plus,
  Trash2,
  RefreshCw,
  Image as ImageIcon,
  Code,
  Info,
  CheckCircle2,
  Clock,
  Layout,
  Sparkle,
  Terminal,
  ChevronDown,
  ChevronUp,
  Wifi,
  DollarSign,
  Maximize2,
  Minimize2,
  Minus,
} from 'lucide-react';

// ============================================================================
// 1. STATIC LAYER 1 SCHEMA (Universal Visual & Layout — Domain-Agnostic)
// ============================================================================
const LAYER_1_QUESTIONS = {
  shot_scale: {
    type: 'choice',
    instructions: 'What is the primary camera framing and shot scale of this photograph?',
    criteria: {
      establishing_wide: 'Wide landscape, venue, or environmental establishing shot with generous negative space.',
      medium_action: 'Medium framing showing people interacting, moving, or engaged in an activity.',
      portrait: 'Close or waist-up portrait focused clearly on one or two faces/subjects.',
      macro_detail: 'Tight close-up of an object, texture, food, rings, flowers, or small atmospheric detail.',
      other: 'Does not clearly fit any of the above shot scales.',
    },
  },
  subject_position: {
    type: 'choice',
    instructions: 'Where is the main focal subject positioned horizontally in the frame (for book gutter safety)?',
    criteria: {
      left: 'Main subject is clearly positioned on the left third of the frame.',
      center: 'Main subject (especially a face or key object) sits directly across the vertical center line.',
      right: 'Main subject is clearly positioned on the right third of the frame.',
      distributed: 'Subjects or scenery are evenly distributed across the frame with no single face on the center line.',
      other: 'Subject position is ambiguous or abstract.',
    },
  },
  vertical_focal_zone: {
    type: 'choice',
    instructions: 'Where is the primary point of interest (especially faces or heads) positioned vertically so cropping never cuts them off?',
    criteria: {
      upper_third: 'Faces, heads, or primary subject sit in the top third of the frame (protect the top edge when cropping).',
      middle_third: 'Main focal subject is centered vertically in the middle of the frame.',
      lower_third: 'Main focal subject sits in the lower third of the frame.',
      full_frame: 'Important subjects span top-to-bottom edge-to-edge and should not be tightly cropped.',
      other: 'Vertical focal point is distributed or ambiguous.',
    },
  },
  lighting_temp: {
    type: 'choice',
    instructions: 'What is the dominant lighting temperature and color mood of this photograph?',
    criteria: {
      warm_golden: 'Warm sunlight, golden hour, tungsten candlelight, or rich amber tones.',
      cool_daylight: 'Crisp natural daylight, overcast sky, shade, or cool blue/green tones.',
      neutral_indoor: 'Balanced, clean indoor ambient or window light with neutral whites.',
      moody_night: 'Low-light, dusk, evening reception, neon, or high-contrast dark atmosphere.',
      other: 'Mixed or unusual lighting that does not fit the above.',
    },
  },
  moment_energy: {
    type: 'choice',
    instructions: 'What is the emotional energy and pacing feel of this moment?',
    criteria: {
      quiet_still: 'Calm, contemplative, serene, or still scene that gives visual breathing room.',
      posed_formal: 'Composed, intentional portrait or structured group photo looking toward the camera.',
      warm_candid: 'Natural, unposed laughter, conversation, or gentle everyday interaction.',
      high_energy: 'Dynamic movement, celebration, dancing, cheering, or peak action.',
      other: 'Neutral energy that does not fit the above.',
    },
  },
  is_unintentionally_blurry: {
    type: 'noul',
    instructions: 'Is the primary subject unintentionally out of focus, severely motion-blurred, or technically ruined?',
  },
  has_eyes_closed_or_awkward: {
    type: 'noul',
    instructions:
      'Does a primary human subject have eyes awkwardly mid-blink, an unflattering accidental expression, an obstructed/half-cut face, a back-of-head walking shot with no visible faces, or is this an accidental wall/floor/ceiling snapshot?',
  },
  visual_composition_score: {
    type: 'score',
    instructions: 'Evaluate the overall photographic composition, framing, exposure, and visual polish.',
    criteria: [
      'Poor framing, accidental wall/ceiling/floor snapshot, back-of-head walking shot, or bad exposure.',
      'Ordinary snapshot with decent clarity, cluttered background, or partially obstructed subjects.',
      'Strong, well-composed photograph with appealing light, clean framing, and clear faces/subject.',
      'Editorial-grade hero photograph with exceptional light, framing, expression, and visual impact.',
    ],
  },
};

// German display names for built-in chapter keys (custom German snake_case keys format cleanly automatically)
const CHAPTER_LABELS_DE = {
  getting_ready: 'Vorbereitung',
  details_and_venue: 'Details & Ort',
  ceremony: 'Trauung',
  portraits: 'Porträts',
  cocktail_and_candid: 'Empfang & Momente',
  speeches: 'Reden',
  party: 'Feier',
  morning_and_coffee: 'Morgen & Kaffee',
  out_and_about: 'Unterwegs',
  food_and_home: 'Küche & Zuhause',
  people_and_moments: 'Menschen & Momente',
  small_details: 'Kleine Details',
  evening_vibes: 'Abendstimmung',
  other: 'Weitere Momente',
};

function formatChapterLabel(key) {
  if (!key) return '';
  if (CHAPTER_LABELS_DE[key]) return CHAPTER_LABELS_DE[key];
  return String(key).replace(/_/g, ' ');
}

// ============================================================================
// 2. LAYER 2 PRESETS (Story-Thread Specific Schemas)
// ============================================================================
const LAYER_2_PRESETS = {
  wedding: {
    id: 'wedding',
    name: 'Hochzeitstag',
    description: 'Ein ganzer Hochzeitstag vom ruhigen Morgen bis zur späten Feier.',
    promptText:
      'Our wedding day photo book: capturing the emotional arc from getting ready and venue details, through the ceremony and portraits, to candid cocktail moments, speeches, and the evening party.',
    questions: {
      story_chapter: {
        type: 'choice',
        instructions: 'Which chapter of the wedding day story does this photograph belong to?',
        criteria: {
          getting_ready: 'Morning preparation, hair and makeup, putting on attire, or quiet pre-ceremony anticipation.',
          details_and_venue: 'Rings, dress, stationery, floral arrangements, table settings, or venue architecture.',
          ceremony: 'Walking down the aisle, vows, ring exchange, first kiss, or ceremony audience reactions.',
          portraits: 'Dedicated couple portraits, wedding party portraits, or formal family photos.',
          cocktail_and_candid: 'Mingling, hugs, laughter, drinks, and unposed guest interactions.',
          speeches: 'Toasts, speeches, cake cutting, or emotional reactions at the dinner tables.',
          party: 'First dance, dance floor energy, sparklers, or late-night celebration.',
          other: 'Does not clearly fit one of the wedding chapters above.',
        },
      },
      contains_primary_couple: {
        type: 'noul',
        instructions: 'Does this photograph prominently feature one or both members of the wedding couple?',
      },
      shows_strong_emotion: {
        type: 'noul',
        instructions: 'Does this photograph capture genuine strong emotion such as tears of joy, big laughter, or a warm embrace?',
      },
      group_of_guests: {
        type: 'noul',
        instructions: 'Does this photograph include a meaningful group of family or friends celebrating together?',
      },
      story_importance: {
        type: 'score',
        instructions: 'How essential is this moment to telling the overarching wedding day story?',
        criteria: [
          'Redundant or minor background frame that can easily be omitted.',
          'Nice atmospheric texture or secondary detail that supports a chapter.',
          'Memorable supporting moment that adds warmth and continuity to the story.',
          'Irreplaceable milestone moment (e.g., vows, first kiss, iconic portrait, peak speech reaction).',
        ],
      },
    },
  },
  everyday: {
    id: 'everyday',
    name: 'Alltag & Momente',
    description: 'Ein persönliches Bildtagebuch aus ruhigen Routinen, Ausflügen, Essen und kleinen Details.',
    promptText:
      'A candid visual diary of a week in our lives: morning coffee rituals, walks around the neighborhood, home-cooked meals, spontaneous moments with people, small textures, and cozy evening light.',
    questions: {
      story_chapter: {
        type: 'choice',
        instructions: 'Which everyday life chapter does this photograph best fit?',
        criteria: {
          morning_and_coffee: 'Morning light, coffee or breakfast rituals, waking up, or starting the day.',
          out_and_about: 'Walks, streets, parks, transit, errands, or exploring the neighborhood.',
          food_and_home: 'Cooking, meals, dining table, interior corners, or cozy domestic life.',
          people_and_moments: 'Candid interactions, portraits of friends/family/pets, or shared laughter.',
          small_details: 'Textures, shadows, objects, books, plants, or quiet still-life observations.',
          evening_vibes: 'Golden hour, sunset, dusk lights, dinner gatherings, or winding down at night.',
          other: 'Does not clearly fit any of the everyday chapters above.',
        },
      },
      cozy_atmosphere: {
        type: 'noul',
        instructions: 'Does this photograph evoke a warm, inviting, or aesthetically cozy everyday mood?',
      },
      candid_human_moment: {
        type: 'noul',
        instructions: 'Does this photograph capture an authentic, unposed human or pet moment?',
      },
      notable_detail: {
        type: 'noul',
        instructions: 'Does this photograph highlight a visually interesting small detail, texture, or composition?',
      },
      story_importance: {
        type: 'score',
        instructions: 'How much lasting memory value and editorial charm does this photo have for a personal photo book?',
        criteria: [
          'Mundane or utilitarian photo with low aesthetic or memory value.',
          'Pleasant supporting frame that works well inside a multi-photo grid.',
          'Charming everyday memory that deserves a dedicated spot in the book.',
          'Standout signature photograph that defines the mood and spirit of the week.',
        ],
      },
    },
  },
};

// ============================================================================
// 3. HELPER UTILITIES (Exponential Backoff, Image Resizing, Score Math)
// ============================================================================
async function copyToClipboard(text) {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback (common on iPad Safari / iframes)
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '0';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

async function fetchWithBackoff(url, options, maxRetries = 3) {
  let delay = 1000;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch(url, options);
      if (response.ok) return response;
      if (response.status === 429 || response.status >= 500) {
        if (attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, delay));
          delay *= 2;
          continue;
        }
      }
      const errText = await response.text().catch(() => response.statusText);
      const apiErr = new Error(`API Error (${response.status}): ${errText.slice(0, 260)}`);
      apiErr.status = response.status;
      apiErr.rawBody = errText;
      throw apiErr;
    } catch (err) {
      if (!err.status) {
        err.status = 'Network / CORS';
        err.rawBody = err.message || 'Fetch failed before receiving an HTTP response.';
      }
      if (attempt < maxRetries && typeof err.status === 'number' && (err.status === 429 || err.status >= 500)) {
        await new Promise((r) => setTimeout(r, delay));
        delay *= 2;
        continue;
      }
      throw err;
    }
  }
}

function getDiagnosticHint(status, rawBody = '') {
  const bodyLower = String(rawBody || '').toLowerCase();
  if (status === 'Network / CORS') {
    return 'Der Browser hat die Anfrage blockiert oder das Netzwerk ist offline. Probiere den Gemini-Vision-Fallback oder prüfe die Verbindung.';
  }
  if (status === 401) {
    return 'Ungültiger oder fehlender API-Schlüssel. Bitte prüfe deinen Google-AI-Studio-Schlüssel in den Einstellungen.';
  }
  if (status === 403) {
    return 'Zugriff verweigert (403). Dein API-Schlüssel hat eventuell keinen Zugriff auf gemini-decision-1 oder es gelten Abrechnungs-/Regionsbeschränkungen.';
  }
  if (status === 400) {
    if (bodyLower.includes('model') || bodyLower.includes('not found')) {
      return 'Ungültige Anfrage (400): Modell oder Parameter abgelehnt. Prüfe, ob gemini-decision-1 aktiviert ist.';
    }
    return 'Schema- oder Payload-Fehler (400). Sieh dir die Rohantwort unten an.';
  }
  if (status === 404) {
    return 'Endpunkt oder Modell nicht gefunden (404). Der Endpunkt v1beta/decisions oder gemini-decision-1 ist für diesen Schlüssel eventuell nicht verfügbar.';
  }
  if (status === 429) {
    return 'Ratenlimit oder Kontingent überschritten (429). Bitte warte kurz oder prüfe dein Google-AI-Studio-Kontingent.';
  }
  return 'Unerwarteter API-Fehler. Weitere Details findest du in der Rohantwort unten.';
}

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// Published list pricing ($ per 1,000,000 tokens)
const MODEL_PRICING = {
  decisions: { label: 'gemini-decision-1', inputPerMillion: 0.1, outputPerMillion: 0 },
  gemini_vision: { label: 'gemini-3-flash-preview', inputPerMillion: 0.5, outputPerMillion: 3.0 },
};

function estimateDecisionsInputTokens(activeQuestions) {
  // resolution: "low" uses ~266 image tokens + ~1 token per 4 chars of question JSON
  const schemaChars = JSON.stringify(activeQuestions || {}).length;
  return 266 + Math.ceil(schemaChars / 4);
}

function calculateTokenCost(engine, inputTokens, outputTokens = 0) {
  const rate = MODEL_PRICING[engine] || MODEL_PRICING.decisions;
  return (inputTokens / 1_000_000) * rate.inputPerMillion + (outputTokens / 1_000_000) * rate.outputPerMillion;
}

function formatUsd(amount) {
  if (!amount || amount <= 0) return '$0.0000';
  if (amount < 0.0001) return '<$0.0001';
  if (amount < 0.1) return `$${amount.toFixed(4)}`;
  if (amount < 1) return `$${amount.toFixed(3)}`;
  return `$${amount.toFixed(2)}`;
}

// Extract EXIF DateTimeOriginal (0x9003) directly from raw JPEG bytes before canvas strips it
function extractExifTimestamp(buffer) {
  try {
    const view = new DataView(buffer);
    if (view.byteLength < 12 || view.getUint16(0, false) !== 0xffd8) return null;
    let offset = 2;
    while (offset + 4 < view.byteLength) {
      const marker = view.getUint16(offset, false);
      offset += 2;
      if (marker === 0xffe1) {
        const segLen = view.getUint16(offset, false);
        const start = offset + 2;
        if (
          start + 14 < view.byteLength &&
          view.getUint32(start, false) === 0x45786966 && // "Exif"
          view.getUint16(start + 4, false) === 0x0000
        ) {
          const tiff = start + 6;
          const little = view.getUint16(tiff, false) === 0x4949;
          const firstIfd = view.getUint32(tiff + 4, little);

          const readAscii = (ifdOffset, targetTags) => {
            if (!ifdOffset || tiff + ifdOffset + 2 > view.byteLength) return null;
            const entries = view.getUint16(tiff + ifdOffset, little);
            for (let i = 0; i < entries; i++) {
              const entry = tiff + ifdOffset + 2 + i * 12;
              if (entry + 12 > view.byteLength) break;
              const tag = view.getUint16(entry, little);
              if (targetTags.includes(tag)) {
                const count = view.getUint32(entry + 4, little);
                const valOffset = count > 4 ? tiff + view.getUint32(entry + 8, little) : entry + 8;
                if (valOffset + count <= view.byteLength) {
                  let str = '';
                  for (let c = 0; c < count - 1; c++) {
                    const ch = view.getUint8(valOffset + c);
                    if (ch === 0) break;
                    str += String.fromCharCode(ch);
                  }
                  const m = str.match(/^(\d{4}):(\d{2}):(\d{2})\s+(\d{2}):(\d{2}):(\d{2})/);
                  if (m) {
                    const ts = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`).getTime();
                    if (!Number.isNaN(ts)) return ts;
                  }
                }
              }
            }
            return null;
          };

          // Find ExifIFD pointer (0x8769) inside IFD0
          let exifIfdOffset = null;
          const ifd0Entries = view.getUint16(tiff + firstIfd, little);
          for (let i = 0; i < ifd0Entries; i++) {
            const entry = tiff + firstIfd + 2 + i * 12;
            if (entry + 12 > view.byteLength) break;
            if (view.getUint16(entry, little) === 0x8769) {
              exifIfdOffset = view.getUint32(entry + 8, little);
              break;
            }
          }

          const orig = readAscii(exifIfdOffset, [0x9003, 0x9004]);
          if (orig) return orig;
          return readAscii(firstIfd, [0x0132]);
        }
        offset += segLen;
      } else if ((marker & 0xff00) !== 0xff00) {
        break;
      } else {
        const len = view.getUint16(offset, false);
        if (len < 2) break;
        offset += len;
      }
    }
  } catch {
    return null;
  }
  return null;
}

// Extract chronological sequence from camera filenames (e.g. DSC02117.jpg -> 2117, 20250614_142210 -> timestamp)
function extractFilenameSequence(filename) {
  if (!filename) return null;
  const base = filename.replace(/\.[^.]+$/, '');
  const dtMatch = base.match(/(20\d{2})[-_]?(\d{2})[-_]?(\d{2})[-_ ]?(\d{2})(\d{2})(\d{2})/);
  if (dtMatch) {
    const ts = new Date(
      `${dtMatch[1]}-${dtMatch[2]}-${dtMatch[3]}T${dtMatch[4]}:${dtMatch[5]}:${dtMatch[6]}`
    ).getTime();
    if (!Number.isNaN(ts)) return ts;
  }
  // Camera sequential shutter number (DSC02117, IMG_4821, _MG_1042, 01_Morning)
  const nums = base.match(/\d+/g);
  if (nums && nums.length > 0) {
    const longest = nums.reduce((a, b) => (b.length >= a.length ? b : a), nums[0]);
    const parsed = Number(longest);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return null;
}

function getChronologicalOrder(photos) {
  if (!photos || photos.length === 0) return { sorted: [], source: 'none' };
  const exifCount = photos.filter((p) => typeof p.exifTime === 'number').length;
  const seqCount = photos.filter((p) => typeof p.filenameSeq === 'number').length;

  const useExif = exifCount >= Math.max(2, photos.length * 0.5);
  const useSeq = !useExif && seqCount >= Math.max(2, photos.length * 0.5);
  const source = useExif ? 'exif' : useSeq ? 'filename' : 'modified';

  const sorted = [...photos].sort((a, b) => {
    if (useExif) {
      const ta = a.exifTime ?? a.lastModified ?? 0;
      const tb = b.exifTime ?? b.lastModified ?? 0;
      if (ta !== tb) return ta - tb;
    }
    if (useSeq || !useExif) {
      const sa = a.filenameSeq;
      const sb = b.filenameSeq;
      if (typeof sa === 'number' && typeof sb === 'number' && sa !== sb) return sa - sb;
    }
    const la = a.lastModified ?? 0;
    const lb = b.lastModified ?? 0;
    if (la !== lb) return la - lb;
    return (a.name || '').localeCompare(b.name || '', undefined, { numeric: true });
  });

  return { sorted, source };
}

async function resizeImageFile(file, maxEdge = 768, quality = 0.8) {
  let exifTime = null;
  try {
    const headerBuf = await file.slice(0, 131072).arrayBuffer();
    exifTime = extractExifTimestamp(headerBuf);
  } catch {
    exifTime = null;
  }
  const filenameSeq = extractFilenameSequence(file.name);

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const origW = img.naturalWidth;
        const origH = img.naturalHeight;
        let targetW = origW;
        let targetH = origH;

        if (Math.max(origW, origH) > maxEdge) {
          if (origW >= origH) {
            targetW = maxEdge;
            targetH = Math.round((origH / origW) * maxEdge);
          } else {
            targetH = maxEdge;
            targetW = Math.round((origW / origH) * maxEdge);
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, targetW, targetH);

        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const base64NoPrefix = dataUrl.split(',')[1];
        const resizedBytes = Math.round((base64NoPrefix.length * 3) / 4);
        const ratio = origW / origH;
        const aspect = ratio > 1.15 ? 'landscape' : ratio < 0.87 ? 'portrait' : 'square';
        const fingerprint = computeVisualFingerprintFromCanvas(canvas);

        resolve({
          id: `photo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          name: file.name,
          dataUrl,
          base64NoPrefix,
          originalBytes: file.size,
          resizedBytes,
          width: targetW,
          height: targetH,
          aspect,
          fingerprint,
          exifTime,
          filenameSeq,
          lastModified: file.lastModified || Date.now(),
          status: 'pending',
          latencyMs: null,
          answers: null,
          error: null,
        });
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

// Compute continuous expected score from Decisions API score answer
function getContinuousScore(answer) {
  if (!answer) return 1.5;
  if (typeof answer.score === 'number') return answer.score;
  if (typeof answer.expectedScore === 'number') return answer.expectedScore;
  if (answer.probabilities && typeof answer.probabilities === 'object') {
    let sum = 0;
    let totalP = 0;
    Object.entries(answer.probabilities).forEach(([k, p]) => {
      const num = parseFloat(k);
      if (!isNaN(num) && typeof p === 'number') {
        sum += num * p;
        totalP += p;
      }
    });
    if (totalP > 0) return sum / totalP;
  }
  if (typeof answer.score === 'string' && !isNaN(parseFloat(answer.score))) {
    return parseFloat(answer.score);
  }
  return 1.5;
}

function getNoulYesProb(answer) {
  if (!answer) return 0;
  if (typeof answer.noul === 'number') return answer.noul;
  if (answer.probabilities && typeof answer.probabilities.yes === 'number') {
    return answer.probabilities.yes;
  }
  if (answer.noul === 'yes' || answer.noul === true) {
    return typeof answer.confidence === 'number' ? answer.confidence : 0.88;
  }
  if (answer.noul === 'no' || answer.noul === false) {
    return typeof answer.confidence === 'number' ? 1 - answer.confidence : 0.12;
  }
  return 0.5;
}

function getChoiceValue(answer) {
  if (!answer) return 'other';
  return answer.choice || 'other';
}

function getChoiceConfidence(answer) {
  if (!answer) return 0;
  if (typeof answer.confidence === 'number') return answer.confidence;
  if (answer.probabilities && answer.choice && typeof answer.probabilities[answer.choice] === 'number') {
    return answer.probabilities[answer.choice];
  }
  return 0.8;
}

// Map Layer 1 horizontal + vertical focal zones to a head-safe CSS object-position
function getSmartObjectPosition({ subjectPos, verticalFocus, shotScale }) {
  const xMap = {
    left: '22%',
    right: '78%',
    center: '50%',
    distributed: '50%',
    other: '50%',
  };
  const yMap = {
    upper_third: '16%',
    middle_third: '50%',
    lower_third: '84%',
    full_frame: '35%',
    other: shotScale === 'portrait' ? '20%' : '50%',
  };
  const x = xMap[subjectPos] || '50%';
  const y =
    verticalFocus && yMap[verticalFocus]
      ? yMap[verticalFocus]
      : shotScale === 'portrait'
      ? '20%'
      : '50%';
  return `${x} ${y}`;
}

// ============================================================================
// 4. SAMPLE EDITORIAL PHOTO GENERATOR (16 Varied Canvas Compositions)
// ============================================================================
function generateSamplePhotos(presetId) {
  const isWedding = presetId === 'wedding';
  const specs = isWedding
    ? [
        { title: '01_Morning_Window.jpg', aspect: 'portrait', bg: ['#F4E9DC', '#D8BFA8'], accent: '#9E6B52', chapter: 'getting_ready', scale: 'portrait', pos: 'left', light: 'warm_golden', energy: 'quiet_still', comp: 2.75, imp: 2.4, blurry: 0.04, awkward: 0.05, shape: 'arch' },
        { title: '02_Rings_Linen.jpg', aspect: 'square', bg: ['#EFECE6', '#D9D2C5'], accent: '#B89768', chapter: 'details_and_venue', scale: 'macro_detail', pos: 'center', light: 'warm_golden', energy: 'quiet_still', comp: 2.6, imp: 1.8, blurry: 0.03, awkward: 0.02, shape: 'rings' },
        { title: '03_Floral_Table.jpg', aspect: 'square', bg: ['#EAE6DF', '#C9C0B1'], accent: '#6B826E', chapter: 'details_and_venue', scale: 'macro_detail', pos: 'distributed', light: 'warm_golden', energy: 'quiet_still', comp: 2.45, imp: 1.6, blurry: 0.05, awkward: 0.02, shape: 'botanical' },
        { title: '04_Venue_Courtyard.jpg', aspect: 'landscape', bg: ['#D9E4E8', '#A5BDC6'], accent: '#4C6B75', chapter: 'details_and_venue', scale: 'establishing_wide', pos: 'distributed', light: 'cool_daylight', energy: 'quiet_still', comp: 2.85, imp: 2.5, blurry: 0.02, awkward: 0.01, shape: 'horizon' },
        { title: '05_Stationery_Flatlay.jpg', aspect: 'square', bg: ['#F3EFE8', '#DDD5C7'], accent: '#8E735B', chapter: 'details_and_venue', scale: 'macro_detail', pos: 'center', light: 'warm_golden', energy: 'quiet_still', comp: 2.35, imp: 1.4, blurry: 0.04, awkward: 0.02, shape: 'cards' },
        { title: '06_Bouquet_Silk.jpg', aspect: 'square', bg: ['#F2E8E1', '#D6BBAE'], accent: '#A86454', chapter: 'details_and_venue', scale: 'macro_detail', pos: 'right', light: 'warm_golden', energy: 'quiet_still', comp: 2.5, imp: 1.5, blurry: 0.06, awkward: 0.02, shape: 'botanical' },
        { title: '07_Ceremony_Aisle_Wide.jpg', aspect: 'landscape', bg: ['#F2DFC8', '#D1A57E'], accent: '#7D4E38', chapter: 'ceremony', scale: 'establishing_wide', pos: 'left', light: 'warm_golden', energy: 'high_energy', comp: 2.92, imp: 2.95, blurry: 0.03, awkward: 0.04, shape: 'horizon' },
        { title: '08_Vows_Emotion.jpg', aspect: 'portrait', bg: ['#EBDAC8', '#C69D7B'], accent: '#6B4230', chapter: 'ceremony', scale: 'portrait', pos: 'right', light: 'warm_golden', energy: 'warm_candid', comp: 2.82, imp: 2.9, blurry: 0.05, awkward: 0.06, shape: 'duo' },
        { title: '09_Guest_Tears.jpg', aspect: 'portrait', bg: ['#E6D5C3', '#BF9A7A'], accent: '#5D3C2D', chapter: 'ceremony', scale: 'medium_action', pos: 'left', light: 'warm_golden', energy: 'warm_candid', comp: 2.4, imp: 2.2, blurry: 0.08, awkward: 0.07, shape: 'duo' },
        { title: '10_Golden_Hour_Couple.jpg', aspect: 'landscape', bg: ['#F6D4A8', '#D68952'], accent: '#6D351A', chapter: 'portraits', scale: 'establishing_wide', pos: 'right', light: 'warm_golden', energy: 'quiet_still', comp: 2.96, imp: 2.88, blurry: 0.02, awkward: 0.02, shape: 'sun' },
        { title: '11_Blurry_Test_Frame.jpg', aspect: 'landscape', bg: ['#D4CFC9', '#9E968E'], accent: '#5C554F', chapter: 'cocktail_and_candid', scale: 'medium_action', pos: 'center', light: 'neutral_indoor', energy: 'high_energy', comp: 0.7, imp: 0.6, blurry: 0.91, awkward: 0.78, shape: 'blur' },
        { title: '12_Cocktail_Laughter.jpg', aspect: 'landscape', bg: ['#DCE5DF', '#9EB6A6'], accent: '#3F5D4B', chapter: 'cocktail_and_candid', scale: 'medium_action', pos: 'left', light: 'cool_daylight', energy: 'warm_candid', comp: 2.68, imp: 2.35, blurry: 0.06, awkward: 0.08, shape: 'duo' },
        { title: '13_Garden_Toast.jpg', aspect: 'portrait', bg: ['#D7E2DC', '#99B2A4'], accent: '#3B5647', chapter: 'cocktail_and_candid', scale: 'portrait', pos: 'right', light: 'cool_daylight', energy: 'warm_candid', comp: 2.55, imp: 2.1, blurry: 0.07, awkward: 0.05, shape: 'arch' },
        { title: '14_BestMan_Speech.jpg', aspect: 'landscape', bg: ['#3F342F', '#7A5944'], accent: '#E5B278', chapter: 'speeches', scale: 'medium_action', pos: 'left', light: 'moody_night', energy: 'warm_candid', comp: 2.72, imp: 2.65, blurry: 0.09, awkward: 0.06, shape: 'candle' },
        { title: '15_Candlelight_Laugh.jpg', aspect: 'portrait', bg: ['#342B27', '#6E4F3D'], accent: '#E8B87E', chapter: 'speeches', scale: 'portrait', pos: 'center', light: 'moody_night', energy: 'high_energy', comp: 2.64, imp: 2.5, blurry: 0.08, awkward: 0.05, shape: 'candle' },
        { title: '16_First_Dance_Sparklers.jpg', aspect: 'landscape', bg: ['#232026', '#563D49'], accent: '#F2C17D', chapter: 'party', scale: 'establishing_wide', pos: 'distributed', light: 'moody_night', energy: 'high_energy', comp: 2.91, imp: 2.92, blurry: 0.06, awkward: 0.03, shape: 'sparkle' },
      ]
    : [
        { title: '01_PourOver_Morning.jpg', aspect: 'portrait', bg: ['#F5E8D8', '#D6B898'], accent: '#7D4F32', chapter: 'morning_and_coffee', scale: 'macro_detail', pos: 'center', light: 'warm_golden', energy: 'quiet_still', comp: 2.78, imp: 2.4, blurry: 0.03, awkward: 0.01, shape: 'rings' },
        { title: '02_Sunlit_Kitchen.jpg', aspect: 'landscape', bg: ['#F7EAD9', '#DFC09C'], accent: '#8E5C3B', chapter: 'morning_and_coffee', scale: 'establishing_wide', pos: 'left', light: 'warm_golden', energy: 'quiet_still', comp: 2.88, imp: 2.65, blurry: 0.02, awkward: 0.02, shape: 'horizon' },
        { title: '03_Park_Walk_Wide.jpg', aspect: 'landscape', bg: ['#D7E5DE', '#96B5A5'], accent: '#3B5C4A', chapter: 'out_and_about', scale: 'establishing_wide', pos: 'right', light: 'cool_daylight', energy: 'quiet_still', comp: 2.91, imp: 2.75, blurry: 0.03, awkward: 0.02, shape: 'horizon' },
        { title: '04_Street_Corner.jpg', aspect: 'portrait', bg: ['#DCE4EA', '#9CB0BF'], accent: '#3F5666', chapter: 'out_and_about', scale: 'medium_action', pos: 'left', light: 'cool_daylight', energy: 'warm_candid', comp: 2.52, imp: 2.1, blurry: 0.06, awkward: 0.04, shape: 'arch' },
        { title: '05_Sourdough_Loaf.jpg', aspect: 'square', bg: ['#EFE5D8', '#D1B89A'], accent: '#8C5E35', chapter: 'food_and_home', scale: 'macro_detail', pos: 'center', light: 'warm_golden', energy: 'quiet_still', comp: 2.6, imp: 1.9, blurry: 0.04, awkward: 0.01, shape: 'rings' },
        { title: '06_Ceramic_Mug.jpg', aspect: 'square', bg: ['#ECE6DE', '#C9BEB0'], accent: '#6E5B4B', chapter: 'small_details', scale: 'macro_detail', pos: 'center', light: 'warm_golden', energy: 'quiet_still', comp: 2.48, imp: 1.7, blurry: 0.05, awkward: 0.01, shape: 'cards' },
        { title: '07_Monstera_Shadow.jpg', aspect: 'square', bg: ['#E6ECE6', '#B9C9BA'], accent: '#48634B', chapter: 'small_details', scale: 'macro_detail', pos: 'distributed', light: 'warm_golden', energy: 'quiet_still', comp: 2.55, imp: 1.8, blurry: 0.03, awkward: 0.01, shape: 'botanical' },
        { title: '08_Open_Notebook.jpg', aspect: 'square', bg: ['#F2EDE4', '#D5CBB9'], accent: '#7D6852', chapter: 'small_details', scale: 'macro_detail', pos: 'right', light: 'warm_golden', energy: 'quiet_still', comp: 2.4, imp: 1.6, blurry: 0.04, awkward: 0.01, shape: 'cards' },
        { title: '09_Friends_Cafe.jpg', aspect: 'landscape', bg: ['#EBDCCB', '#C6A384'], accent: '#6B4631', chapter: 'people_and_moments', scale: 'medium_action', pos: 'left', light: 'warm_golden', energy: 'warm_candid', comp: 2.8, imp: 2.7, blurry: 0.05, awkward: 0.05, shape: 'duo' },
        { title: '10_Candid_Laugh.jpg', aspect: 'portrait', bg: ['#E7D6C4', '#BF9B7D'], accent: '#5E3C2A', chapter: 'people_and_moments', scale: 'portrait', pos: 'right', light: 'warm_golden', energy: 'high_energy', comp: 2.74, imp: 2.6, blurry: 0.06, awkward: 0.04, shape: 'duo' },
        { title: '11_Pocket_Accidental.jpg', aspect: 'landscape', bg: ['#CFCBC6', '#8E8882'], accent: '#4E4944', chapter: 'out_and_about', scale: 'other', pos: 'center', light: 'neutral_indoor', energy: 'other', comp: 0.5, imp: 0.4, blurry: 0.94, awkward: 0.65, shape: 'blur' },
        { title: '12_Pasta_Dinner.jpg', aspect: 'landscape', bg: ['#E9D5C0', '#C49A74'], accent: '#7A4428', chapter: 'food_and_home', scale: 'medium_action', pos: 'distributed', light: 'warm_golden', energy: 'warm_candid', comp: 2.62, imp: 2.3, blurry: 0.05, awkward: 0.02, shape: 'rings' },
        { title: '13_Reading_Nook.jpg', aspect: 'portrait', bg: ['#E6E2DC', '#BEB6AA'], accent: '#595047', chapter: 'food_and_home', scale: 'portrait', pos: 'left', light: 'neutral_indoor', energy: 'quiet_still', comp: 2.66, imp: 2.25, blurry: 0.04, awkward: 0.03, shape: 'arch' },
        { title: '14_Golden_Skyline.jpg', aspect: 'landscape', bg: ['#F2C694', '#C97A4B'], accent: '#5E2E19', chapter: 'evening_vibes', scale: 'establishing_wide', pos: 'distributed', light: 'warm_golden', energy: 'quiet_still', comp: 2.95, imp: 2.85, blurry: 0.02, awkward: 0.01, shape: 'sun' },
        { title: '15_Lamp_Glow.jpg', aspect: 'portrait', bg: ['#342B28', '#6B4F40'], accent: '#E5B47A', chapter: 'evening_vibes', scale: 'portrait', pos: 'right', light: 'moody_night', energy: 'quiet_still', comp: 2.58, imp: 2.2, blurry: 0.07, awkward: 0.03, shape: 'candle' },
        { title: '16_Night_Bistro.jpg', aspect: 'landscape', bg: ['#24222A', '#513D48'], accent: '#F0C078', chapter: 'evening_vibes', scale: 'establishing_wide', pos: 'left', light: 'moody_night', energy: 'warm_candid', comp: 2.84, imp: 2.72, blurry: 0.05, awkward: 0.03, shape: 'sparkle' },
      ];

  const baseTime = Date.now() - 1000 * 60 * 60 * 12;

  return specs.map((spec, idx) => {
    const w = spec.aspect === 'landscape' ? 768 : spec.aspect === 'portrait' ? 540 : 640;
    const h = spec.aspect === 'landscape' ? 512 : spec.aspect === 'portrait' ? 720 : 640;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    // Gradient backdrop
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, spec.bg[0]);
    grad.addColorStop(1, spec.bg[1]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle artistic composition shapes
    ctx.save();
    if (spec.shape === 'horizon') {
      ctx.fillStyle = `${spec.accent}28`;
      ctx.fillRect(0, h * 0.62, w, h * 0.38);
      ctx.fillStyle = `${spec.accent}44`;
      ctx.beginPath();
      ctx.arc(spec.pos === 'left' ? w * 0.28 : spec.pos === 'right' ? w * 0.72 : w * 0.5, h * 0.42, Math.min(w, h) * 0.16, 0, Math.PI * 2);
      ctx.fill();
    } else if (spec.shape === 'sun') {
      const sunX = spec.pos === 'right' ? w * 0.72 : w * 0.5;
      const sunGrad = ctx.createRadialGradient(sunX, h * 0.38, 12, sunX, h * 0.38, w * 0.35);
      sunGrad.addColorStop(0, '#FFF6E5CC');
      sunGrad.addColorStop(1, '#FFF6E500');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = `${spec.accent}55`;
      ctx.beginPath();
      ctx.arc(sunX, h * 0.68, w * 0.12, Math.PI, 0);
      ctx.fill();
    } else if (spec.shape === 'arch') {
      ctx.strokeStyle = `${spec.accent}66`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(w * 0.16, h * 0.12, w * 0.68, h * 0.76, [180, 180, 8, 8]);
      ctx.stroke();
      ctx.fillStyle = `${spec.accent}26`;
      ctx.fill();
    } else if (spec.shape === 'rings') {
      ctx.strokeStyle = `${spec.accent}88`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(w * 0.44, h * 0.5, w * 0.14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w * 0.56, h * 0.52, w * 0.14, 0, Math.PI * 2);
      ctx.stroke();
    } else if (spec.shape === 'botanical') {
      ctx.fillStyle = `${spec.accent}40`;
      for (let i = 0; i < 5; i++) {
        ctx.save();
        ctx.translate(w * 0.5, h * 0.55);
        ctx.rotate((i - 2) * 0.38);
        ctx.beginPath();
        ctx.ellipse(0, -h * 0.15, w * 0.07, h * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else if (spec.shape === 'duo') {
      const cx = spec.pos === 'left' ? w * 0.34 : spec.pos === 'right' ? w * 0.66 : w * 0.5;
      ctx.fillStyle = `${spec.accent}44`;
      ctx.beginPath();
      ctx.arc(cx - 38, h * 0.42, 42, 0, Math.PI * 2);
      ctx.arc(cx + 38, h * 0.45, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `${spec.accent}2E`;
      ctx.beginPath();
      ctx.roundRect(cx - 95, h * 0.54, 190, h * 0.35, [60, 60, 0, 0]);
      ctx.fill();
    } else if (spec.shape === 'candle' || spec.shape === 'sparkle') {
      for (let i = 0; i < 14; i++) {
        const px = ((i * 137) % 80 + 10) / 100 * w;
        const py = ((i * 89) % 70 + 15) / 100 * h;
        const r = (i % 4 + 2) * 4;
        const g = ctx.createRadialGradient(px, py, 1, px, py, r * 3);
        g.addColorStop(0, `${spec.accent}DD`);
        g.addColorStop(1, `${spec.accent}00`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, r * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (spec.shape === 'blur') {
      ctx.fillStyle = '#FFFFFF33';
      for (let i = 0; i < 8; i++) {
        ctx.fillRect(0, i * (h / 8), w, h / 16);
      }
    } else {
      ctx.fillStyle = `${spec.accent}24`;
      ctx.fillRect(w * 0.2, h * 0.22, w * 0.6, h * 0.56);
    }
    ctx.restore();

    // Subtle film frame & editorial label
    ctx.fillStyle = spec.light === 'moody_night' ? 'rgba(255,255,255,0.75)' : 'rgba(28,25,23,0.55)';
    ctx.font = '500 13px Georgia, serif';
    ctx.fillText(spec.title.replace('.jpg', '').replace(/_/g, ' '), 22, h - 22);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    const base64NoPrefix = dataUrl.split(',')[1];
    const resizedBytes = Math.round((base64NoPrefix.length * 3) / 4);
    const fingerprint = computeVisualFingerprintFromCanvas(canvas);

    return {
      id: `sample_${presetId}_${idx}_${Date.now()}`,
      name: spec.title,
      dataUrl,
      base64NoPrefix,
      originalBytes: resizedBytes * 4,
      resizedBytes,
      width: w,
      height: h,
      aspect: spec.aspect,
      fingerprint,
      lastModified: baseTime + idx * 1000 * 60 * 35,
      status: 'pending',
      latencyMs: null,
      answers: null,
      error: null,
      sampleHint: spec,
    };
  });
}

// ============================================================================
// 5. CLASSIFICATION ENGINES (Decisions API, Gemini Vision Fallback, Simulator)
// ============================================================================
function buildSimulatedAnswers(photo, activeQuestions) {
  const hint = photo.sampleHint;
  const answers = {};

  Object.entries(activeQuestions).forEach(([key, q]) => {
    if (q.type === 'choice') {
      const optionKeys = Object.keys(q.criteria || {});
      let chosen = optionKeys[0] || 'other';

      if (hint) {
        if (key === 'shot_scale' && optionKeys.includes(hint.scale)) chosen = hint.scale;
        else if (key === 'subject_position' && optionKeys.includes(hint.pos)) chosen = hint.pos;
        else if (key === 'vertical_focal_zone') {
          chosen = hint.scale === 'portrait' || hint.scale === 'medium_action' ? 'upper_third' : 'middle_third';
        }
        else if (key === 'lighting_temp' && optionKeys.includes(hint.light)) chosen = hint.light;
        else if (key === 'moment_energy' && optionKeys.includes(hint.energy)) chosen = hint.energy;
        else if (key === 'story_chapter' && optionKeys.includes(hint.chapter)) chosen = hint.chapter;
        else chosen = optionKeys[Math.floor(Math.random() * Math.max(1, optionKeys.length - 1))] || 'other';
      } else {
        if (key === 'shot_scale') {
          chosen = photo.aspect === 'landscape' ? 'establishing_wide' : photo.aspect === 'square' ? 'macro_detail' : 'portrait';
        } else if (key === 'vertical_focal_zone') {
          chosen = photo.aspect === 'portrait' ? 'upper_third' : 'middle_third';
        } else {
          const nonOther = optionKeys.filter((k) => k !== 'other');
          chosen = nonOther[Math.floor(Math.random() * nonOther.length)] || 'other';
        }
      }

      const conf = Number((0.76 + Math.random() * 0.21).toFixed(3));
      const probs = {};
      const rem = (1 - conf) / Math.max(1, optionKeys.length - 1);
      optionKeys.forEach((ok) => {
        probs[ok] = ok === chosen ? conf : Number(rem.toFixed(3));
      });
      answers[key] = { type: 'choice', choice: chosen, confidence: conf, probabilities: probs };
    } else if (q.type === 'noul') {
      let yesProb = 0.35 + Math.random() * 0.5;
      if (hint) {
        if (key === 'is_unintentionally_blurry') yesProb = hint.blurry;
        else if (key === 'has_eyes_closed_or_awkward') yesProb = hint.awkward;
        else yesProb = hint.imp > 2.2 ? 0.72 + Math.random() * 0.22 : 0.2 + Math.random() * 0.45;
      } else {
        if (key === 'is_unintentionally_blurry' || key === 'has_eyes_closed_or_awkward') {
          yesProb = Math.random() < 0.1 ? 0.82 : 0.04 + Math.random() * 0.12;
        }
      }
      yesProb = Number(Math.min(0.99, Math.max(0.01, yesProb)).toFixed(3));
      const noProb = Number((1 - yesProb).toFixed(3));
      answers[key] = {
        type: 'noul',
        noul: yesProb,
        confidence: Math.max(yesProb, noProb),
      };
    } else if (q.type === 'score') {
      let target = 1.6 + Math.random() * 1.25;
      if (hint) {
        if (key === 'visual_composition_score') target = hint.comp;
        else target = hint.imp;
      }
      target = Math.min(2.98, Math.max(0.15, target));
      const rounded = Math.min(3, Math.max(0, Math.round(target)));
      const probs = { '0': 0.02, '1': 0.08, '2': 0.45, '3': 0.45 };
      if (target < 1.0) {
        probs['0'] = 0.65; probs['1'] = 0.25; probs['2'] = 0.08; probs['3'] = 0.02;
      } else if (target < 1.8) {
        probs['0'] = 0.08; probs['1'] = 0.48; probs['2'] = 0.36; probs['3'] = 0.08;
      } else if (target < 2.5) {
        probs['0'] = 0.02; probs['1'] = 0.12; probs['2'] = 0.58; probs['3'] = 0.28;
      } else {
        probs['0'] = 0.01; probs['1'] = 0.04; probs['2'] = 0.22; probs['3'] = 0.73;
      }
      answers[key] = {
        type: 'score',
        score: Number(target.toFixed(2)),
        confidence: probs[String(rounded)],
        probabilities: probs,
      };
    }
  });

  return answers;
}

async function classifyWithDecisionsAPI(photo, activeQuestions, apiKey) {
  const url = 'https://generativelanguage.googleapis.com/v1beta/decisions';
  const payload = {
    model: 'gemini-decision-1',
    input: [
      {
        type: 'image',
        data: photo.base64NoPrefix,
        mime_type: 'image/jpeg',
        resolution: 'low',
      },
    ],
    questions: activeQuestions,
  };

  try {
    const response = await fetchWithBackoff(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();
    if (!data || !data.answers) {
      const err = new Error('Unexpected Decisions API response structure (missing answers).');
      err.status = response.status;
      err.rawBody = JSON.stringify(data, null, 2);
      throw err;
    }

    const rawUsage = data.usage || data.usage_metadata || data.usageMetadata || {};
    const exactInput =
      rawUsage.input_tokens ??
      rawUsage.total_input_tokens ??
      rawUsage.prompt_tokens ??
      rawUsage.promptTokenCount ??
      rawUsage.total_tokens ??
      null;
    const inputTokens = typeof exactInput === 'number' && exactInput > 0 ? exactInput : estimateDecisionsInputTokens(activeQuestions);
    const outputTokens = 0;

    return {
      answers: data.answers,
      usage: {
        engine: 'decisions',
        inputTokens,
        outputTokens,
        costUsd: calculateTokenCost('decisions', inputTokens, outputTokens),
        isExact: typeof exactInput === 'number' && exactInput > 0,
      },
    };
  } catch (err) {
    err.payloadSnippet = JSON.stringify(
      {
        ...payload,
        input: [{ type: 'image', data: `<base64:${photo.base64NoPrefix?.length || 0} chars>`, mime_type: 'image/jpeg', resolution: 'low' }],
      },
      null,
      2
    );
    throw err;
  }
}

async function classifyWithGeminiVisionFallback(photo, activeQuestions, userApiKey) {
  const apiKey = userApiKey || '';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${apiKey}`;

  // Build strict JSON schema matching Decisions API answers
  const answerProps = {};
  const requiredKeys = [];
  Object.entries(activeQuestions).forEach(([key, q]) => {
    requiredKeys.push(key);
    if (q.type === 'choice') {
      answerProps[key] = {
        type: 'OBJECT',
        properties: {
          choice: { type: 'STRING', enum: Object.keys(q.criteria || {}) },
          confidence: { type: 'NUMBER' },
        },
        required: ['choice', 'confidence'],
      };
    } else if (q.type === 'noul') {
      answerProps[key] = {
        type: 'OBJECT',
        properties: {
          yes_probability: { type: 'NUMBER' },
        },
        required: ['yes_probability'],
      };
    } else if (q.type === 'score') {
      answerProps[key] = {
        type: 'OBJECT',
        properties: {
          expectedScore: { type: 'NUMBER' },
        },
        required: ['expectedScore'],
      };
    }
  });

  const prompt = `You are a calibrated editorial photo curator evaluating a single photograph against a structured Decisions API questionnaire.
Analyze the attached image carefully and answer every question accurately.
Questions JSON:
${JSON.stringify(activeQuestions, null, 2)}

Return calibrated probabilities (0.0 to 1.0) and continuous expected scores (0.0 to 3.0). Be honest about blur or awkward crops.`;

  const payload = {
    contents: [
      {
        role: 'user',
        parts: [
          { text: prompt },
          {
            inlineData: {
              mimeType: 'image/jpeg',
              data: photo.base64NoPrefix,
            },
          },
        ],
      },
    ],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: answerProps,
        required: requiredKeys,
      },
    },
  };

  const response = await fetchWithBackoff(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const result = await response.json();
  const text = result?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Gemini Vision returned empty response.');
  const parsed = JSON.parse(text);

  // Normalize into Decisions API answer shape
  const normalized = {};
  Object.entries(activeQuestions).forEach(([key, q]) => {
    const raw = parsed[key] || {};
    if (q.type === 'choice') {
      const conf = Math.min(0.99, Math.max(0.01, Number(raw.confidence) || 0.8));
      normalized[key] = {
        type: 'choice',
        choice: raw.choice || 'other',
        confidence: Number(conf.toFixed(3)),
        probabilities: { [raw.choice || 'other']: Number(conf.toFixed(3)) },
      };
    } else if (q.type === 'noul') {
      const yp = Math.min(0.99, Math.max(0.01, Number(raw.yes_probability) || 0.15));
      normalized[key] = {
        type: 'noul',
        noul: Number(yp.toFixed(3)),
        confidence: Number(Math.max(yp, 1 - yp).toFixed(3)),
      };
    } else if (q.type === 'score') {
      const exp = Math.min(3, Math.max(0, Number(raw.expectedScore) ?? 1.5));
      normalized[key] = {
        type: 'score',
        score: Number(exp.toFixed(2)),
        confidence: 0.8,
      };
    }
  });

  const meta = result?.usageMetadata || {};
  const inputTokens = meta.promptTokenCount || estimateDecisionsInputTokens(activeQuestions);
  const outputTokens = meta.candidatesTokenCount || 220;

  return {
    answers: normalized,
    usage: {
      engine: 'gemini_vision',
      inputTokens,
      outputTokens,
      costUsd: calculateTokenCost('gemini_vision', inputTokens, outputTokens),
      isExact: Boolean(meta.promptTokenCount),
    },
  };
}

// ============================================================================
// 6. PASS 0: REAL LLM DYNAMIC LAYER 2 SCHEMA GENERATOR
// ============================================================================
async function generateLayer2SchemaWithLLM(storyDescription, userApiKey) {
  const apiKey = userApiKey || '';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${apiKey}`;

  const systemPrompt = `You are an expert editorial photo-book art director designing a Layer 2 classification schema for Google's Gemini Decisions API.
Given a user's story thread description, generate a tailored classification schema.
IMPORTANT: Write "title" and the snake_case chapter "key" names in natural German (e.g., "ankunft_und_wiedersehen", "stadtspaziergang", "abendessen").
1. "chapters": 5 to 7 German snake_case narrative chapter keys in STRICT chronological order matching the user's narrative arc, each with a concise, visually distinct 1-sentence description (focus on concrete visual cues like location, transit, indoor vs outdoor, crowd vs couple so similar scenes don't collide). (We will automatically append "other").
2. "favorite_moment_question": If the user highlights a favorite, most meaningful, or climax moment (e.g., exiting a venue to waving friends, a specific toast, a sunset reveal), write ONE razor-sharp yes/no visual question that identifies ONLY photographs capturing that exact signature moment. If none is mentioned, write a question for the single most iconic climax moment of the story.
3. "featured_chapter": The exact snake_case key from "chapters" that corresponds to the user's favorite or climax moment (or empty string if none stands out).
4. "noul_checks": 2 to 3 additional snake_case boolean (yes/no) checks tailored to this story thread, phrased positively as clear visual questions.
5. "story_importance_question": A clear question asking how essential a photo is to this specific story thread.
6. "rubric_0", "rubric_1", "rubric_2", "rubric_3": Ordered 0-to-3 scoring criteria tailored to this story thread.`;

  const payload = {
    contents: [
      {
        role: 'user',
        parts: [{ text: `Story thread description: "${storyDescription}"` }],
      },
    ],
    systemInstruction: {
      parts: [{ text: systemPrompt }],
    },
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          title: { type: 'STRING' },
          chapters: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                key: { type: 'STRING' },
                description: { type: 'STRING' },
              },
              required: ['key', 'description'],
            },
          },
          favorite_moment_question: { type: 'STRING' },
          featured_chapter: { type: 'STRING' },
          noul_checks: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                key: { type: 'STRING' },
                question: { type: 'STRING' },
              },
              required: ['key', 'question'],
            },
          },
          story_importance_question: { type: 'STRING' },
          rubric_0: { type: 'STRING' },
          rubric_1: { type: 'STRING' },
          rubric_2: { type: 'STRING' },
          rubric_3: { type: 'STRING' },
        },
        required: [
          'title',
          'chapters',
          'favorite_moment_question',
          'featured_chapter',
          'noul_checks',
          'story_importance_question',
          'rubric_0',
          'rubric_1',
          'rubric_2',
          'rubric_3',
        ],
      },
    },
  };

  const response = await fetchWithBackoff(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const result = await response.json();
  const text = result?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('LLM returned an empty schema response.');
  const parsed = JSON.parse(text);

  // Convert into Decisions API questions map
  const chapterCriteria = {};
  (parsed.chapters || []).slice(0, 8).forEach((ch) => {
    const cleanKey = ch.key.toLowerCase().replace(/[^a-z0-9_]/g, '_');
    if (cleanKey && cleanKey !== 'other') {
      chapterCriteria[cleanKey] = ch.description;
    }
  });
  chapterCriteria.other = 'Does not clearly fit any of the narrative chapters above.';

  const questions = {
    story_chapter: {
      type: 'choice',
      instructions: `Which chapter of "${parsed.title || 'this story'}" does this photograph belong to?`,
      criteria: chapterCriteria,
    },
  };

  if (parsed.favorite_moment_question && parsed.favorite_moment_question.trim()) {
    questions.is_signature_favorite_moment = {
      type: 'noul',
      instructions: parsed.favorite_moment_question.trim(),
    };
  }

  (parsed.noul_checks || []).slice(0, 3).forEach((nc) => {
    const cleanKey = nc.key.toLowerCase().replace(/[^a-z0-9_]/g, '_');
    if (cleanKey && !questions[cleanKey]) {
      questions[cleanKey] = {
        type: 'noul',
        instructions: nc.question,
      };
    }
  });

  questions.story_importance = {
    type: 'score',
    instructions: parsed.story_importance_question,
    criteria: [parsed.rubric_0, parsed.rubric_1, parsed.rubric_2, parsed.rubric_3],
  };

  const cleanFeatured = (parsed.featured_chapter || '').toLowerCase().replace(/[^a-z0-9_]/g, '_');

  return {
    title: parsed.title || 'Custom Story Thread',
    questions,
    featuredChapter: chapterCriteria[cleanFeatured] ? cleanFeatured : null,
  };
}

// ============================================================================
// 7. DETERMINISTIC PHOTO BOOK LAYOUT SOLVER
//    (MONOTONIC TEMPORAL SMOOTHING + FAVORITE HERO PIN + CHAPTER WEIGHTS)
// ============================================================================
function applyMonotonicTemporalSmoothing(candidates, narrativeChapters, adherence = 'balanced') {
  const N = candidates.length;
  const K = narrativeChapters.length;
  if (N < 4 || K < 2) return candidates;

  const { sorted, source } = getChronologicalOrder(candidates);
  // Only smooth when we have a real timeline signal (EXIF timestamps or sequential camera filenames)
  if (source === 'none') return candidates;

  const isStrict = adherence === 'strict';
  const dp = Array.from({ length: N }, () => new Float64Array(K).fill(-Infinity));
  const back = Array.from({ length: N }, () => new Int32Array(K).fill(0));

  const getChapterEmission = (photo, chIdx) => {
    const chKey = narrativeChapters[chIdx];
    const ans = photo.answers?.story_chapter;
    let p = 1 / K;
    if (ans) {
      if (ans.probabilities && typeof ans.probabilities[chKey] === 'number') {
        p = ans.probabilities[chKey];
      } else {
        const chosen = getChoiceValue(ans);
        const conf = getChoiceConfidence(ans);
        p = chosen === chKey ? conf : (1 - conf) / Math.max(1, K - 1);
      }
    }
    // Chronological position prior (stronger in strict mode so chapters track true event progression)
    const relPos = N > 1 ? photo._chronoIdx / (N - 1) : 0.5;
    const expectedPos = K > 1 ? chIdx / (K - 1) : 0.5;
    const posPenalty = (isStrict ? -0.68 : -0.38) * Math.abs(relPos - expectedPos);
    return Math.log(Math.max(0.03, p)) + posPenalty;
  };

  sorted.forEach((p, idx) => {
    p._chronoIdx = idx;
  });

  // Base case
  for (let c = 0; c < K; c++) {
    dp[0][c] = getChapterEmission(sorted[0], c) - (isStrict ? 0.3 : 0.15) * c;
    back[0][c] = c;
  }

  // Forward monotonic Viterbi pass (chapters only stay or advance forward in time)
  for (let i = 1; i < N; i++) {
    for (let c = 0; c < K; c++) {
      const emit = getChapterEmission(sorted[i], c);
      let bestScore = -Infinity;
      let bestPrev = 0;
      for (let prev = 0; prev <= c; prev++) {
        const jump = c - prev;
        const transPenalty = jump === 0 ? 0 : jump === 1 ? (isStrict ? -0.45 : -0.32) : (isStrict ? -0.85 : -0.55) * jump;
        const score = dp[i - 1][prev] + transPenalty + emit;
        if (score > bestScore) {
          bestScore = score;
          bestPrev = prev;
        }
      }
      dp[i][c] = bestScore;
      back[i][c] = bestPrev;
    }
  }

  // Backtrack optimal monotonic chapter sequence
  let bestLast = 0;
  for (let c = 1; c < K; c++) {
    if (dp[N - 1][c] > dp[N - 1][bestLast]) bestLast = c;
  }

  const assigned = new Array(N);
  let cur = bestLast;
  for (let i = N - 1; i >= 0; i--) {
    assigned[i] = narrativeChapters[cur];
    cur = back[i][cur];
  }

  return sorted.map((p, idx) => ({
    ...p,
    meta: {
      ...p.meta,
      rawChapter: p.meta.chapter,
      // In strict mode, absorb 'other' into its surrounding smoothed chapter so early photos never jump to the end!
      chapter:
        !isStrict && p.meta.chapter === 'other' && getChoiceConfidence(p.answers?.story_chapter) > 0.92
          ? 'other'
          : assigned[idx],
      chronoRank: idx,
      timelineSource: source,
    },
  }));
}

export function compilePhotoBook(
  photos,
  config,
  layer2Questions,
  chapterWeights = {},
  chapterSpreadDeltas = {},
  refinementConstraints = null,
  bookFormat = 'portrait'
) {
  const classified = photos.filter((p) => p.status === 'done' && p.answers);
  if (classified.length === 0) {
    return {
      spreads: [],
      culled: [],
      unused: [],
      burstReserve: [],
      chapterSummary: [],
      timelineSource: 'none',
      stats: { total: photos.length, kept: 0, culled: 0, placed: 0, suppressed: 0 },
    };
  }

  const suppressedIds = refinementConstraints?.suppressedIds || new Set();
  const disallowNarrowStripIds = refinementConstraints?.disallowNarrowStripIds || new Set();
  const pairBans = refinementConstraints?.pairBans || new Set();

  const chapterOrder = Object.keys(layer2Questions?.story_chapter?.criteria || { other: '' });
  const narrativeChapters = chapterOrder.filter((k) => k !== 'other');
  const layer2NoulKeys = Object.entries(layer2Questions || {})
    .filter(([k, q]) => q.type === 'noul' && k !== 'is_signature_favorite_moment')
    .map(([k]) => k);

  // 1. Score & Cull (+ Stage A/B suppressed burst duplicates moved to burstReserve)
  const culled = [];
  const burstReserve = [];
  let candidates = [];

  classified.forEach((photo) => {
    const ans = photo.answers;
    const blurProb = getNoulYesProb(ans.is_unintentionally_blurry);
    const awkwardProb = getNoulYesProb(ans.has_eyes_closed_or_awkward);
    const isCulled = blurProb >= config.cullThreshold || awkwardProb >= config.cullThreshold;

    const compScore = getContinuousScore(ans.visual_composition_score);
    const impScore = getContinuousScore(ans.story_importance);
    const noulBonus =
      layer2NoulKeys.length > 0
        ? layer2NoulKeys.reduce((acc, k) => acc + getNoulYesProb(ans[k]), 0) / layer2NoulKeys.length
        : 0.5;
    const favoriteProb = ans.is_signature_favorite_moment
      ? getNoulYesProb(ans.is_signature_favorite_moment)
      : 0;
    const isFavoriteHero = favoriteProb >= 0.62;

    const baseComposite = compScore * 0.45 + impScore * 0.4 + noulBonus * 3 * 0.15;
    const compositeScore = Number((baseComposite + (isFavoriteHero ? favoriteProb * 1.35 : 0)).toFixed(2));
    const chapter = getChoiceValue(ans.story_chapter);
    const shotScale = getChoiceValue(ans.shot_scale);
    const subjectPos = getChoiceValue(ans.subject_position);
    const verticalFocus = getChoiceValue(ans.vertical_focal_zone);
    const lighting = getChoiceValue(ans.lighting_temp);
    const energy = getChoiceValue(ans.moment_energy);
    const gutterSafe = subjectPos !== 'center' && photo.aspect === 'landscape';
    const objectPosition = getSmartObjectPosition({ subjectPos, verticalFocus, shotScale });

    const enriched = {
      ...photo,
      meta: {
        blurProb,
        awkwardProb,
        compScore: Number(compScore.toFixed(2)),
        impScore: Number(impScore.toFixed(2)),
        favoriteProb: Number(favoriteProb.toFixed(2)),
        isFavoriteHero,
        compositeScore,
        chapter,
        shotScale,
        subjectPos,
        verticalFocus,
        objectPosition,
        lighting,
        energy,
        gutterSafe,
        chronoRank: 0,
        timelineSource: 'none',
      },
    };

    if (isCulled) {
      culled.push({
        ...enriched,
        cullReason:
          blurProb >= config.cullThreshold
            ? `Unbeabsichtigte Unschärfe (${Math.round(blurProb * 100)}%)`
            : `Geschlossene Augen / ungünstiger Moment (${Math.round(awkwardProb * 100)}%)`,
      });
    } else if (suppressedIds.has(photo.id)) {
      burstReserve.push(enriched);
    } else {
      candidates.push(enriched);
    }
  });

  // 1b. Temporal Adherence ('strict' | 'balanced' | 'artistic') + Monotonic Viterbi Chapter Smoothing
  const temporalAdherence =
    config.temporalAdherence || (config.enforceTimeline === false ? 'artistic' : 'balanced');
  const maxLocalTimeWindow =
    temporalAdherence === 'strict'
      ? Math.max(4, Math.round(candidates.length * 0.03))
      : temporalAdherence === 'balanced'
      ? Math.max(8, Math.round(candidates.length * 0.08))
      : Infinity;

  if (temporalAdherence !== 'artistic' && candidates.length >= 4 && narrativeChapters.length >= 2) {
    candidates = applyMonotonicTemporalSmoothing(candidates, narrativeChapters, temporalAdherence);
  } else {
    const { sorted, source } = getChronologicalOrder(candidates);
    candidates = sorted.map((p, idx) => ({
      ...p,
      meta: { ...p.meta, chronoRank: idx, timelineSource: source },
    }));
  }

  const detectedTimelineSource = candidates[0]?.meta?.timelineSource || 'none';

  // 2. Group by chapter in narrative order
  const byChapter = {};
  chapterOrder.forEach((ch) => {
    byChapter[ch] = [];
  });
  candidates.forEach((p) => {
    const ch = byChapter[p.meta.chapter] ? p.meta.chapter : 'other';
    if (!byChapter[ch]) byChapter[ch] = [];
    byChapter[ch].push(p);
  });
  Object.keys(byChapter).forEach((ch) => {
    // Keep highest-scoring photos prioritized for selection; ties broken chronologically
    byChapter[ch].sort((a, b) => {
      if (b.meta.compositeScore !== a.meta.compositeScore) {
        return b.meta.compositeScore - a.meta.compositeScore;
      }
      return a.meta.chronoRank - b.meta.chronoRank;
    });
  });

  const activeChapters = chapterOrder.filter((ch) => (byChapter[ch] || []).length > 0);
  if (activeChapters.length === 0) {
    return {
      spreads: [],
      culled,
      unused: [],
      chapterSummary: [],
      timelineSource: detectedTimelineSource,
      stats: { total: photos.length, kept: 0, culled: culled.length, placed: 0 },
    };
  }

  // 3. Mandatory Chapter Spread Budgeting (Proportional + User Emphasis Weights + Direct +/- Offsets)
  const targetSpreads = Math.max(1, Math.min(120, Math.round(config.targetSpreads || 20)));
  const chapterMeta = activeChapters.map((ch) => {
    const chPhotos = byChapter[ch];
    const milestoneCount = chPhotos.filter(
      (p) => p.meta.impScore >= 2.0 || p.meta.compositeScore >= 2.15 || p.meta.isFavoriteHero
    ).length;
    const hasFavorite = chPhotos.some((p) => p.meta.isFavoriteHero);
    const emphasisLevel = chapterWeights[ch] ?? 2; // 1 = compact (0.55x), 2 = balanced (1x), 3 = featured (1.75x)
    const emphasisMult = emphasisLevel === 1 ? 0.55 : emphasisLevel === 3 ? 1.75 : 1.0;
    const rawWeight = (Math.sqrt(chPhotos.length) + milestoneCount * 0.65 + (hasFavorite ? 1.2 : 0)) * emphasisMult;
    const weight = ch === 'other' && activeChapters.length > 1 ? rawWeight * 0.45 : rawWeight;
    const maxSpreads = Math.max(1, chPhotos.length);
    return { ch, weight, maxSpreads, totalPhotos: chPhotos.length };
  });

  const chapterBudgets = {};
  activeChapters.forEach((ch) => {
    chapterBudgets[ch] = 0;
  });

  if (targetSpreads >= activeChapters.length) {
    chapterMeta.forEach((m) => {
      chapterBudgets[m.ch] = 1;
    });
    let remaining = targetSpreads - activeChapters.length;

    while (remaining > 0) {
      const eligible = chapterMeta.filter((m) => chapterBudgets[m.ch] < m.maxSpreads);
      if (eligible.length === 0) break;

      const totalWeight = eligible.reduce((sum, m) => sum + m.weight, 0) || 1;
      const exactShares = eligible.map((m) => {
        const exact = (m.weight / totalWeight) * remaining;
        const cap = m.maxSpreads - chapterBudgets[m.ch];
        const floor = Math.min(cap, Math.floor(exact));
        return { ch: m.ch, floor, rem: exact - Math.floor(exact), cap };
      });

      let assigned = 0;
      exactShares.forEach((s) => {
        if (s.floor > 0) {
          chapterBudgets[s.ch] += s.floor;
          assigned += s.floor;
        }
      });
      remaining -= assigned;

      if (remaining > 0) {
        const byRem = exactShares
          .filter((s) => chapterBudgets[s.ch] < chapterMeta.find((m) => m.ch === s.ch).maxSpreads)
          .sort((a, b) => b.rem - a.rem);
        if (byRem.length === 0) break;
        const toGive = Math.min(remaining, byRem.length);
        for (let i = 0; i < toGive; i++) {
          chapterBudgets[byRem[i].ch] += 1;
          remaining -= 1;
        }
      }
    }
  } else {
    const topChapters = new Set(
      [...chapterMeta]
        .sort((a, b) => b.weight - a.weight)
        .slice(0, targetSpreads)
        .map((m) => m.ch)
    );
    activeChapters.forEach((ch) => {
      if (topChapters.has(ch)) chapterBudgets[ch] = 1;
    });
  }

  // Apply direct user expand / contract (+/-) chapter adjustments cleanly within photo availability
  activeChapters.forEach((ch) => {
    const delta = chapterSpreadDeltas[ch] || 0;
    if (delta !== 0) {
      const maxCap = Math.max(1, byChapter[ch].length);
      chapterBudgets[ch] = Math.max(1, Math.min(maxCap, (chapterBudgets[ch] || 1) + delta));
    }
  });

  const spreads = [];
  const usedIds = new Set();
  const chapterPlacedCount = {};
  const chapterSpreadCount = {};
  activeChapters.forEach((ch) => {
    chapterPlacedCount[ch] = 0;
    chapterSpreadCount[ch] = 0;
  });

  const takePhoto = (photo, ch) => {
    usedIds.add(photo.id);
    chapterPlacedCount[ch] = (chapterPlacedCount[ch] || 0) + 1;
    return photo;
  };

  const remainingInChapter = (ch) => (byChapter[ch] || []).filter((p) => !usedIds.has(p.id));

  // Helper to build a single page (left or right) from a chapter pool (respecting temporalAdherence!)
  const buildSinglePage = (
    ch,
    lastPageTemplate,
    lastPageEnergy,
    reserveOneForRight = false,
    anchorChronoRank = null
  ) => {
    const rawPool = remainingInChapter(ch);
    if (rawPool.length === 0) return null;

    // In 'strict' mode, pack strictly in chronological order (top-scoring photos pre-selected, then sequenced in time!)
    // In 'balanced' mode, if pairing a right page opposite a left page, prefer candidates within the local time window
    let pool = rawPool;
    if (temporalAdherence === 'strict') {
      pool = [...rawPool].sort((a, b) => a.meta.chronoRank - b.meta.chronoRank);
    } else if (temporalAdherence === 'balanced' && typeof anchorChronoRank === 'number') {
      const nearby = rawPool.filter(
        (p) => Math.abs(p.meta.chronoRank - anchorChronoRank) <= maxLocalTimeWindow
      );
      if (nearby.length > 0) pool = nearby;
    }

    // Favorite hero portraits ALWAYS get a dedicated full-page bleed showcase
    if (pool[0]?.meta?.isFavoriteHero && config.templates.fullPage) {
      const chosen = pool[0];
      takePhoto(chosen, ch);
      return {
        template: 'fullPage',
        styleVariant: 'bleed',
        chapter: ch,
        photos: [chosen],
        energy: chosen.meta.energy,
        chronoRank: chosen.meta.chronoRank,
        placementReason: `Hauptmotiv randlos • Komposition ${chosen.meta.compScore}/3 • Geschichte ${chosen.meta.impScore}/3`,
      };
    }

    if (reserveOneForRight && pool.length <= 2 && config.templates.fullPage) {
      const chosen = pool[0];
      takePhoto(chosen, ch);
      const isQuiet = chosen.meta.energy === 'quiet_still' || chosen.meta.shotScale === 'macro_detail';
      const isBleed = !isQuiet && chosen.meta.compScore >= 2.55;
      return {
        template: 'fullPage',
        styleVariant: isBleed ? 'bleed' : isQuiet ? 'quietSolo' : 'matted',
        chapter: ch,
        photos: [chosen],
        energy: chosen.meta.energy,
        chronoRank: chosen.meta.chronoRank,
        placementReason: `Vollseite ${isBleed ? 'randlos' : isQuiet ? 'ruhiges Solo' : 'Tafel'} • Komposition ${chosen.meta.compScore}/3 • Geschichte ${chosen.meta.impScore}/3`,
      };
    }

    const allow4Up =
      config.templates.fourUp &&
      bookFormat !== 'tall' &&
      (!config.enforceRhythm || lastPageTemplate !== 'fourUp') &&
      pool.length >= (reserveOneForRight ? 5 : 4);
    const allow3Up =
      config.templates.threeUp !== false &&
      (!config.enforceRhythm || lastPageTemplate !== 'threeUp') &&
      pool.length >= (reserveOneForRight ? 4 : 3);
    const allow2Up = config.templates.twoUp && pool.length >= (reserveOneForRight ? 3 : 2);
    const allowFull = config.templates.fullPage;

    if (allow4Up) {
      const details = pool.filter(
        (p) =>
          !p.meta.isFavoriteHero &&
          (p.meta.shotScale === 'macro_detail' ||
            (p.meta.shotScale !== 'portrait' &&
              p.meta.verticalFocus !== 'full_frame' &&
              p.meta.impScore < 2.0))
      );
      if (details.length >= 4 || (!allowFull && !allow2Up)) {
        const sourcePool = details.length >= 4 ? details : pool.slice(Math.max(0, pool.length - 4));
        const byLight = {};
        sourcePool.forEach((p) => {
          byLight[p.meta.lighting] = byLight[p.meta.lighting] || [];
          byLight[p.meta.lighting].push(p);
        });
        const bestLightGroup = Object.values(byLight).sort((a, b) => b.length - a.length)[0];
        const chosen4 = (bestLightGroup.length >= 4 ? bestLightGroup.slice(0, 4) : sourcePool.slice(0, 4)).sort(
          (a, b) => a.meta.chronoRank - b.meta.chronoRank
        );
        chosen4.forEach((p) => takePhoto(p, ch));
        return {
          template: 'fourUp',
          chapter: ch,
          photos: chosen4,
          energy: 'quiet_still',
          chronoRank: chosen4[0].meta.chronoRank,
          placementReason: `4er-Detailraster • Stimmige Lichtstimmung (${chosen4[0].meta.lighting.replace(/_/g, ' ')})`,
        };
      }
    }

    if (allow3Up && lastPageTemplate !== 'fourUp') {
      // Asymmetric 3-Up "Hero + 2 Supporting" (Catalogue 4.1 / 4.3 / 4.5 / 4.6)
      const nonHeroPool = pool.filter((p) => !p.meta.isFavoriteHero);
      if (nonHeroPool.length >= 3) {
        if (temporalAdherence === 'strict') {
          // Strict timeline: take the next 3 consecutive chronological frames (zero time-jumps!)
          const window3 = nonHeroPool.slice(0, 3);
          const hasTall = window3[0].aspect === 'portrait';
          const layoutDir = bookFormat !== 'tall' && hasTall ? 'leftHero' : 'topHero';
          window3.forEach((p) => takePhoto(p, ch));
          return {
            template: 'threeUp',
            layoutDir,
            chapter: ch,
            photos: window3,
            energy: window3[0].meta.energy,
            chronoRank: window3[0].meta.chronoRank,
            placementReason: `3er-Trio asymmetrisch (${layoutDir === 'leftHero' ? 'Hochformat-Held + 2' : 'Querformat-Held + 2'}) • Chronologische Folge`,
          };
        }
        const wideHero = nonHeroPool.find((p) => p.aspect === 'landscape');
        const tallHero = nonHeroPool.find((p) => p.aspect === 'portrait');
        const tryLeftHero = bookFormat !== 'tall' && tallHero;
        const hero = tryLeftHero ? tallHero : wideHero;
        if (hero) {
          const layoutDir = tryLeftHero ? 'leftHero' : 'topHero';
          const others = nonHeroPool.filter(
            (p) =>
              p.id !== hero.id &&
              Math.abs(p.meta.chronoRank - hero.meta.chronoRank) <= maxLocalTimeWindow &&
              (!p.fingerprint || !hero.fingerprint || computeVisualSimilarity(p.fingerprint, hero.fingerprint) < 0.78)
          );
          const sameLightOthers = others.filter((p) => p.meta.lighting === hero.meta.lighting);
          const supportPool = sameLightOthers.length >= 2 ? sameLightOthers : others;
          if (supportPool.length >= 2) {
            const trio = [hero, supportPool[0], supportPool[1]];
            trio.forEach((p) => takePhoto(p, ch));
            return {
              template: 'threeUp',
              layoutDir,
              chapter: ch,
              photos: trio,
              energy: hero.meta.energy,
              chronoRank: Math.min(...trio.map((p) => p.meta.chronoRank)),
              placementReason: `3er-Trio asymmetrisch (${layoutDir === 'leftHero' ? 'Hochformat-Held + 2' : 'Querformat-Held + 2'}) • Stimmiges Geschichten-Trio`,
            };
          }
        }
      }
    }

    if (allow2Up) {
      let bestPair = null;
      let bestPairScore = -1;
      const searchLimit = temporalAdherence === 'strict' ? 2 : 8;
      for (let i = 0; i < Math.min(pool.length, searchLimit); i++) {
        for (let j = i + 1; j < Math.min(pool.length, temporalAdherence === 'strict' ? 2 : 10); j++) {
          const a = pool[i];
          const b = pool[j];
          if (Math.abs(a.meta.chronoRank - b.meta.chronoRank) > maxLocalTimeWindow) continue;
          const pairKey = [a.id, b.id].sort().join('::');
          if (pairBans.has(pairKey)) continue;
          // Prevent pairing visually near-duplicate frames on the same page
          if (a.fingerprint && b.fingerprint && computeVisualSimilarity(a.fingerprint, b.fingerprint) >= 0.8) {
            continue;
          }
          const sameLight = a.meta.lighting === b.meta.lighting;
          const diffScale = a.meta.shotScale !== b.meta.shotScale;
          const sameOrient =
            (a.aspect === 'portrait' && b.aspect === 'portrait') ||
            (a.aspect !== 'portrait' && b.aspect !== 'portrait');
          if (sameLight && (diffScale || sameOrient)) {
            const timeBonus = temporalAdherence === 'artistic' ? 0 : Math.max(0, 2 - Math.abs(a.meta.chronoRank - b.meta.chronoRank) * 0.2);
            const pairScore = (sameOrient ? 3 : 0) + (diffScale ? 2 : 0) + (sameLight ? 1 : 0) + timeBonus;
            if (pairScore > bestPairScore) {
              bestPairScore = pairScore;
              bestPair = [a, b];
            }
          }
        }
      }
      if (bestPair || (!allowFull && pool.length >= 2)) {
        const pair = (bestPair || [pool[0], pool[1]]).sort(
          (a, b) => a.meta.chronoRank - b.meta.chronoRank
        );
        const bothPortrait = pair[0].aspect === 'portrait' && pair[1].aspect === 'portrait';
        const bothNonPortrait = pair[0].aspect !== 'portrait' && pair[1].aspect !== 'portrait';
        const isGroupShot = (p) => getNoulYesProb(p.answers?.group_of_guests) >= 0.55;

        // Aspect-safe layout selection (format-aware for Portrait 4:5, Square 1:1, Tall 3:4):
        // 1. Both landscape/square -> 'stacked' (avoid on Square 1:1 where stacked slots are too wide for portraits)
        // 2. Both narrow centered single-subject portraits (or Square 1:1 where half-page is ~0.48) -> 'sideBySide'
        // 3. Any other portrait pair -> 'mattedDiptych' (two aspect-[3/4] frames in gallery margins — 0% face slicing!)
        const canSideBySide =
          bothPortrait &&
          bookFormat !== 'tall' &&
          pair.every((p) => {
            const ratio = (p.width || 3) / Math.max(1, p.height || 4);
            const maxRatio = bookFormat === 'square' ? 0.78 : 0.7;
            return (
              ratio <= maxRatio &&
              p.meta.subjectPos === 'center' &&
              p.meta.verticalFocus !== 'full_frame' &&
              !isGroupShot(p) &&
              !disallowNarrowStripIds.has(p.id)
            );
          });

        if (bothNonPortrait || bothPortrait || !allowFull) {
          pair.forEach((p) => takePhoto(p, ch));
          const layoutDir = bothNonPortrait
            ? 'stacked'
            : canSideBySide
            ? 'sideBySide'
            : 'mattedDiptych';
          const dirLabel =
            layoutDir === 'mattedDiptych'
              ? 'Passepartout-Diptychon'
              : layoutDir === 'sideBySide'
              ? 'Nebeneinander'
              : 'Gestapelt';
          return {
            template: 'twoUp',
            layoutDir,
            chapter: ch,
            photos: pair,
            energy: pair[0].meta.energy,
            chronoRank: pair[0].meta.chronoRank,
            placementReason: bestPair
              ? `2er ${dirLabel} • Passendes Licht (${pair[0].meta.lighting.replace(/_/g, ' ')})`
              : `2er ${dirLabel} • Kapitel-Kontinuität`,
          };
        }
      }
    }

    if (allowFull || pool.length > 0) {
      let chosen = pool[0];
      if (config.enforceRhythm && lastPageEnergy === 'high_energy') {
        const calm = pool.find((p) => p.meta.energy === 'quiet_still' || p.meta.energy === 'posed_formal');
        if (calm) chosen = calm;
      }
      takePhoto(chosen, ch);
      const isQuiet =
        chosen.meta.energy === 'quiet_still' || chosen.meta.shotScale === 'macro_detail';
      const isBleed =
        !isQuiet &&
        chosen.meta.compScore >= 2.55 &&
        lastPageTemplate !== 'fullPage';
      return {
        template: 'fullPage',
        styleVariant: isBleed ? 'bleed' : isQuiet ? 'quietSolo' : 'matted',
        chapter: ch,
        photos: [chosen],
        energy: chosen.meta.energy,
        chronoRank: chosen.meta.chronoRank,
        placementReason: `Vollseite ${isBleed ? 'randlos' : isQuiet ? 'ruhiges Solo' : 'Hauptmotiv'} • Komposition ${chosen.meta.compScore}/3 • Geschichte ${chosen.meta.impScore}/3${
          config.enforceRhythm && lastPageEnergy === 'high_energy' && chosen.meta.energy === 'quiet_still'
            ? ' • Atempause'
            : ''
        }`,
      };
    }

    return null;
  };

  // 4. Build Spreads Strictly Within Each Chapter's Allocated Budget (with Chronological Flow)
  let lastTemplate = null;
  let lastEnergy = null;

  for (const ch of activeChapters) {
    const budget = chapterBudgets[ch] || 0;
    if (budget <= 0) continue;

    const chapterSpreads = [];
    let builtForChapter = 0;

    // In 'strict' mode, pre-select the chapter's top-scoring photos needed for its budget,
    // then sort them strictly chronologically so every single spread flows 100% forward in time!
    if (temporalAdherence === 'strict' && byChapter[ch].length > budget * 3) {
      const cap = Math.max(budget * 3, budget + 4);
      byChapter[ch] = byChapter[ch]
        .slice(0, cap)
        .sort((a, b) => a.meta.chronoRank - b.meta.chronoRank);
    }

    // Anchor this chapter with a 2-Page Panoramic Spread (Favorite Moment Hero gets top priority!)
    if (config.templates.twoPageSpread && builtForChapter < budget && temporalAdherence !== 'strict') {
      const pool = remainingInChapter(ch);
      // Priority 1: User's Signature Favorite Moment in landscape (gutter-safe preferred, or wide crowd shot)
      let hero =
        pool.find((p) => p.meta.isFavoriteHero && p.meta.gutterSafe) ||
        pool.find((p) => p.meta.isFavoriteHero && p.aspect === 'landscape') ||
        pool.find(
          (p) =>
            p.meta.gutterSafe &&
            (p.meta.shotScale === 'establishing_wide' || p.meta.compositeScore >= 2.45)
        );
      if (hero) {
        takePhoto(hero, ch);
        chapterSpreads.push({
          type: 'twoPageSpread',
          chapter: ch,
          photos: [hero],
          chronoRank: hero.meta.chronoRank,
          placementReason: hero.meta.isFavoriteHero
            ? `Lieblings-Panorama • ${Math.round(hero.meta.favoriteProb * 100)}% Treffer • Komposition ${hero.meta.compScore}/3`
            : `2-Seiten-Panorama • Falzsicher (${hero.meta.subjectPos}) • Komposition ${hero.meta.compScore}/3`,
        });
        builtForChapter += 1;
        chapterSpreadCount[ch] += 1;
        lastTemplate = 'twoPageSpread';
        lastEnergy = hero.meta.energy;
      }
    }

    while (builtForChapter < budget && remainingInChapter(ch).length > 0) {
      const hasMultipleLeft = remainingInChapter(ch).length >= 2;
      const left = buildSinglePage(ch, lastTemplate, lastEnergy, hasMultipleLeft, null);
      if (!left) break;
      lastTemplate = left.template;
      lastEnergy = left.energy;

      const right = buildSinglePage(ch, lastTemplate, lastEnergy, false, left.chronoRank);
      if (right) {
        lastTemplate = right.template;
        lastEnergy = right.energy;
      }

      // Order left & right chronologically inside the spread (when temporalAdherence !== 'artistic')
      const swapLR = temporalAdherence !== 'artistic' && right && right.chronoRank < left.chronoRank;
      const orderedLeft = swapLR ? right : left;
      const orderedRight = swapLR ? left : right;

      chapterSpreads.push({
        type: 'split',
        chapter: ch,
        left: orderedLeft,
        right: orderedRight,
        chronoRank: orderedLeft.chronoRank,
        placementReason: `${orderedLeft.placementReason}${orderedRight ? `  |  ${orderedRight.placementReason}` : ''}`,
      });
      builtForChapter += 1;
      chapterSpreadCount[ch] += 1;
    }

    // Sort spreads within this chapter chronologically when temporal adherence is active
    if (temporalAdherence !== 'artistic') {
      chapterSpreads.sort((a, b) => a.chronoRank - b.chronoRank);
    }
    chapterSpreads.forEach((sp) => {
      spreads.push({ ...sp, index: spreads.length });
    });
  }

  const unused = candidates.filter((p) => !usedIds.has(p.id));
  const chapterSummary = activeChapters.map((ch) => ({
    key: ch,
    label: formatChapterLabel(ch),
    totalPhotos: byChapter[ch].length,
    placedPhotos: chapterPlacedCount[ch] || 0,
    spreadsCount: chapterSpreadCount[ch] || 0,
    budget: chapterBudgets[ch] || 0,
  }));

  return {
    spreads,
    culled,
    unused,
    burstReserve,
    chapterSummary,
    timelineSource: detectedTimelineSource,
    stats: {
      total: photos.length,
      kept: candidates.length,
      culled: culled.length,
      suppressed: burstReserve.length,
      placed: usedIds.size,
    },
  };
}

// ============================================================================
// 8. MAIN APPLICATION COMPONENT (PHOTOGRAPHIC 2.5D PINNED EVOLVING STAGE)
// ============================================================================
const BOOK_BINDINGS = [
  {
    id: 'ivory',
    name: 'Elfenbein-Tafel',
    subtitle: 'Zentrierte Serifen & matte Bildtafel',
    format: 'portrait',
    formatLabel: 'Klassisch 4:5',
    closedW: 340,
    closedH: 425,
    spreadRatio: 1.6,
    coverBg: '#ECE9E2',
    coverText: '#23201D',
    spine: '#DDD8CE',
    trim: '#8A837A',
    muted: '#6E685F',
    buttonBg: '#23201D',
    buttonText: '#FAF8F4',
    clothOpacity: 0.28,
  },
  {
    id: 'vermilion',
    name: 'Zinnober-Fenster',
    subtitle: 'Geprägtes Sichtfenster & poetische Serifen',
    format: 'square',
    formatLabel: 'Quadrat 1:1',
    closedW: 380,
    closedH: 380,
    spreadRatio: 2.0,
    coverBg: '#D85E3E',
    coverText: '#FAF4EA',
    spine: '#B9482C',
    trim: '#F5DEC9',
    muted: '#F3D2C4',
    buttonBg: '#C44E30',
    buttonText: '#FAF4EA',
    clothOpacity: 0.44,
  },
  {
    id: 'index',
    name: 'Espresso-Index',
    subtitle: 'Kapitelverzeichnis & Bildtafel unten links',
    format: 'tall',
    formatLabel: 'Hochformat 3:4',
    closedW: 318,
    closedH: 424,
    spreadRatio: 1.5,
    coverBg: '#4A4440',
    coverText: '#C5D5E4',
    spine: '#393430',
    trim: '#DCE7F1',
    muted: '#9FB2C4',
    buttonBg: '#4A4440',
    buttonText: '#EDF3F8',
    clothOpacity: 0.34,
  },
  {
    id: 'cobalt',
    name: 'Archivblau',
    subtitle: 'Passepartout-Rahmen & feine Grotesk',
    format: 'portrait',
    formatLabel: 'Klassisch 4:5',
    closedW: 340,
    closedH: 425,
    spreadRatio: 1.6,
    coverBg: '#4A72B8',
    coverText: '#F5F3EC',
    spine: '#395C9B',
    trim: '#F2EFE6',
    muted: '#D5E1F5',
    buttonBg: '#3E64A8',
    buttonText: '#F5F3EC',
    clothOpacity: 0.32,
  },
  {
    id: 'coastal',
    name: 'Himmels-Atelier',
    subtitle: 'Kalligrafie & obere Bildtafel',
    format: 'tall',
    formatLabel: 'Hochformat 3:4',
    closedW: 318,
    closedH: 424,
    spreadRatio: 1.5,
    coverBg: '#B7CFE0',
    coverText: '#2A4A7A',
    spine: '#9EB9CE',
    trim: '#2A4A7A',
    muted: '#4C6D9B',
    buttonBg: '#2A4A7A',
    buttonText: '#F4F8FC',
    clothOpacity: 0.30,
  },
];

const STAGE_T = [0.0, 0.34, 0.67, 1.0];
const STAGE_LABELS = ['01 Geschichte', '02 Fotos', '03 Einband', '04 Tisch'];

// Radial scatter targets around the evolving book on the pinned 100vh stage
// Tabletop-bounded scatter coordinates in 1344x756 scene units around the sunlit travertine center (0.565, 0.595)
// Kept cleanly between the left loupe/envelopes and right rangefinder camera, strictly inside table edges!
const SCATTER_VECTORS = [
  { tx: -175, ty: -62, rot: -10, depth: 0.95 },
  { tx: 168, ty: -68, rot: 9, depth: 0.90 },
  { tx: 205, ty: 18, rot: -7, depth: 1.0 },
  { tx: 148, ty: 94, rot: 11, depth: 0.92 },
  { tx: -162, ty: 88, rot: -8, depth: 0.88 },
  { tx: -205, ty: 14, rot: 7, depth: 0.98 },
  { tx: -18, ty: -92, rot: -4, depth: 0.85 },
  { tx: 28, ty: 102, rot: 6, depth: 0.90 },
  { tx: -102, ty: -86, rot: 10, depth: 0.92 },
  { tx: 96, ty: 86, rot: -9, depth: 0.90 },
];

const SHEET_SEEDS = [
  { ox: -32, oy: 22, r: -7 },
  { ox: 26, oy: -18, r: 6 },
  { ox: -14, oy: -10, r: -3 },
];

const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smoothstep = (e0, e1, x) => {
  const k = clamp((x - e0) / (e1 - e0), 0, 1);
  return k * k * (3 - 2 * k);
};

export default function App() {
  // Gated Continuous Progress State (t in [0, 1], driven by process gates + wheel)
  const [activeStage, setActiveStage] = useState(0); // 0 = Story, 1 = Photos, 2 = Cover & Bind, 3 = Table
  const [unlockedStage, setUnlockedStage] = useState(0);
  const [gateHint, setGateHint] = useState('Benenne dein Buch & wähle eine Vorlage zum Starten');
  const [transitionWhisper, setTransitionWhisper] = useState(null);
  const [bookBindingId, setBookBindingId] = useState('ivory');
  const [carouselDragPx, setCarouselDragPx] = useState(0);
  const carouselDragPxRef = useRef(0);
  const carouselDragStartXRef = useRef(null);
  const carouselWheelLockRef = useRef(0);
  const activeStageRef = useRef(0);
  const [printTrayOpen, setPrintTrayOpen] = useState(false);
  const [chaptersExpanded, setChaptersExpanded] = useState(false);
  const [isDragActive, setIsDragActive] = useState(false);

  // Live Continuous Binding Craft State (zero jump cuts — parallax & book transform live on stage)
  const [bindingCraft, setBindingCraft] = useState({
    active: false,
    phase: 'idle', // 'idle' | 'gathering' | 'curating' | 'folding' | 'wrapping' | 'embossing'
    statusText: '',
    subText: '',
    currentCard: null, // { id, name, dataUrl, chapter, decision: 'studying' | 'kept' | 'culled', beatId }
    nextCards: [],
    introducedPlates: [], // up to 6 recent kept photos visibly settling onto the cotton page
    recentChapters: [],
    keptCount: 0,
    culledCount: 0,
  });

  // Refs for zero-rerender 60fps pinned-stage animation
  const targetTRef = useRef(0);
  const currentTRef = useRef(0);
  const unlockedStageRef = useRef(0);
  const isFullScreenRef = useRef(false);
  const studioOpenRef = useRef(false);
  const printTrayOpenRef = useRef(false);
  const bindingCraftRef = useRef({
    active: false,
    targetProgress: 0,
    visualProgress: 0,
    startWrap: 1,
    startSheetFade: 0,
  });

  const surfConcreteRef = useRef(null);
  const surfStudioRef = useRef(null);
  const surfRoomRef = useRef(null);
  const surfTableRef = useRef(null);
  const stage4TrayRef = useRef(null);
  const stage4CandleRef = useRef(null);
  const stage4MotionRef = useRef({ px: 0, py: 0, panX: 0, panY: 0, stagePos: 0, scale: 1.02 });
  const [stage4WebglReady, setStage4WebglReady] = useState(false);
  const stage4WebglReadyRef = useRef(false);
  const handleStage4WebglReady = useCallback((ready) => {
    stage4WebglReadyRef.current = ready;
    setStage4WebglReady(ready);
  }, []);
  const sunbeamsRef = useRef(null);
  const dappledShadowRef = useRef(null);
  const candleGlowRef = useRef(null);
  const bookShadowRef = useRef(null);
  const objectAnchorRef = useRef(null);
  const sheetRefs = useRef([]);
  const sheetTopRef = useRef(null);
  const unboundFrontLeafRef = useRef(null);
  const curateDeckRef = useRef(null);
  const hardcoverRef = useRef(null);
  const loosePrintRefs = useRef([]);
  const progressBarRef = useRef(null);

  // Refs for continuous 60fps organic Open/Close Book choreography (no boxy step timers!)
  const openAnimRafRef = useRef(null);
  const openBackdropRef = useRef(null);
  const openBookRigRef = useRef(null);
  const openBookLeafRef = useRef(null);

  // Out-of-the-way Advanced Studio Drawer ('api' | 'schema' | 'logs')
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioTab, setStudioTab] = useState('api');
  const [debugLogs, setDebugLogs] = useState([]);
  const [expandedLogIds, setExpandedLogIds] = useState({});
  const [testConnState, setTestConnState] = useState({ loading: false, result: null });
  const [toast, setToast] = useState(null);

  // API & Engine Settings
  const [engineMode, setEngineMode] = useState('simulator'); // 'decisions' | 'gemini_vision' | 'simulator'
  const [apiKey, setApiKey] = useState(() => {
    try {
      return localStorage.getItem('folio_gemini_api_key') || '';
    } catch {
      return '';
    }
  });
  const [saveKeyToStorage, setSaveKeyToStorage] = useState(() => {
    try {
      return Boolean(localStorage.getItem('folio_gemini_api_key'));
    } catch {
      return false;
    }
  });

  // Stage 1: Story & Schema State
  const [activePresetId, setActivePresetId] = useState('wedding');
  const [storyTitle, setStoryTitle] = useState(LAYER_2_PRESETS.wedding.name);
  const [storyPrompt, setStoryPrompt] = useState('');
  const [layer2Questions, setLayer2Questions] = useState(LAYER_2_PRESETS.wedding.questions);
  const [disabledQuestions, setDisabledQuestions] = useState({});
  const [schemaSubTab, setSchemaSubTab] = useState('layer2');
  const [isGeneratingSchema, setIsGeneratingSchema] = useState(false);
  const [newQuestionKey, setNewQuestionKey] = useState('');
  const [newQuestionText, setNewQuestionText] = useState('');

  // Stage 2: Photos & Classification State
  const [photos, setPhotos] = useState([]);
  const [visiblePhotoCount, setVisiblePhotoCount] = useState(36);
  const [isClassifying, setIsClassifying] = useState(false);
  const [classifyProgress, setClassifyProgress] = useState({ done: 0, total: 0 });
  const [inspectedPhotoId, setInspectedPhotoId] = useState(null);
  const [sessionUsage, setSessionUsage] = useState({
    calls: 0,
    inputTokens: 0,
    outputTokens: 0,
    costUsd: 0,
    exactCalls: 0,
  });
  const fileInputRef = useRef(null);

  // Stage 3 & 4: Book Configuration & Reader State
  const [bookConfig, setBookConfig] = useState({
    targetSpreads: 20,
    cullThreshold: 0.72,
    enforceRhythm: true,
    temporalAdherence: 'balanced', // 'strict' | 'balanced' | 'artistic'
    enforceTimeline: true,
    templates: {
      twoPageSpread: true,
      fullPage: true,
      twoUp: true,
      threeUp: true,
      fourUp: true,
    },
  });
  const [chapterWeights, setChapterWeights] = useState({});
  const [chapterSpreadDeltas, setChapterSpreadDeltas] = useState({});
  const [refinementConstraints, setRefinementConstraints] = useState(null);
  const [refinementSummary, setRefinementSummary] = useState(null);
  const [currentSpreadIdx, setCurrentSpreadIdx] = useState(0);
  const [viewMode, setViewMode] = useState('spread'); // 'spread' | 'flatplan'
  const [showArtDirectorOverlay, setShowArtDirectorOverlay] = useState(false);
  // Physical 3D Book Open/Close Transition ('closed' | 'lifting' | 'centered' | 'opening' | 'open' | 'closing_cover' | 'returning')
  const [readerPhase, setReaderPhase] = useState('closed');
  const [bookTransitionGeom, setBookTransitionGeom] = useState(null);
  const readerTimersRef = useRef([]);
  const isFullScreen = readerPhase === 'open';
  const touchStartXRef = useRef(null);

  // Keep refs in sync for the 60fps loop & wheel listener
  useEffect(() => {
    unlockedStageRef.current = unlockedStage;
  }, [unlockedStage]);
  useEffect(() => {
    isFullScreenRef.current = readerPhase !== 'closed';
  }, [readerPhase]);
  useEffect(() => {
    studioOpenRef.current = studioOpen;
  }, [studioOpen]);
  useEffect(() => {
    printTrayOpenRef.current = printTrayOpen;
  }, [printTrayOpen]);

  const activeBindingIndex = useMemo(() => {
    const idx = BOOK_BINDINGS.findIndex((b) => b.id === bookBindingId);
    return idx >= 0 ? idx : 0;
  }, [bookBindingId]);

  const activeBinding = BOOK_BINDINGS[activeBindingIndex] || BOOK_BINDINGS[0];

  const [stackDealAnim, setStackDealAnim] = useState(null);
  const stackDealTimerRef = useRef(null);

  const triggerStackDeal = useCallback((outgoingBinding, dir) => {
    if (!outgoingBinding) return;
    if (stackDealTimerRef.current) clearTimeout(stackDealTimerRef.current);
    setStackDealAnim({ binding: outgoingBinding, dir, id: Date.now() });
    stackDealTimerRef.current = setTimeout(() => {
      setStackDealAnim(null);
      stackDealTimerRef.current = null;
    }, 640);
  }, []);

  const stepBindingCarousel = useCallback((delta) => {
    setBookBindingId((curId) => {
      const idx = BOOK_BINDINGS.findIndex((b) => b.id === curId);
      const safeIdx = idx >= 0 ? idx : 0;
      triggerStackDeal(BOOK_BINDINGS[safeIdx], delta >= 0 ? 1 : -1);
      const nextIdx = (safeIdx + delta + BOOK_BINDINGS.length) % BOOK_BINDINGS.length;
      return BOOK_BINDINGS[nextIdx].id;
    });
  }, [triggerStackDeal]);

  useEffect(() => {
    activeStageRef.current = activeStage;
  }, [activeStage]);

  // Keyboard Left/Right arrows cycle the full-stage book carousel on Stage 03
  useEffect(() => {
    if (activeStage !== 2 || bindingCraft.active || readerPhase !== 'closed' || studioOpen || printTrayOpen) return;
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowRight') stepBindingCarousel(1);
      else if (e.key === 'ArrowLeft') stepBindingCarousel(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeStage, bindingCraft.active, readerPhase, studioOpen, printTrayOpen, stepBindingCarousel]);

  const glideToStage = useCallback((stageIdx, unlockUpTo = null, whisper = null) => {
    if (typeof unlockUpTo === 'number') {
      const nextUnlock = Math.max(unlockedStageRef.current, unlockUpTo);
      unlockedStageRef.current = nextUnlock;
      setUnlockedStage(nextUnlock);
    }
    if (whisper) {
      setTransitionWhisper(whisper);
      setTimeout(() => setTransitionWhisper((cur) => (cur === whisper ? null : cur)), 1500);
    }
    const maxStage = unlockedStageRef.current;
    const clampedStage = Math.min(stageIdx, maxStage);
    targetTRef.current = STAGE_T[clampedStage];
  }, []);

  // ============================================================================
  // 60FPS CONTINUOUS 2.5D EVOLVING STAGE LOOP (ZERO REACT RERENDERS PER FRAME)
  // ============================================================================
  useEffect(() => {
    let rafId = null;
    let mx = 0;
    let my = 0;
    let cmx = 0;
    let cmy = 0;
    let lastStage = 0;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const onPointerMove = (e) => {
      mx = (e.clientX / (window.innerWidth || 1) - 0.5) * 2;
      my = (e.clientY / (window.innerHeight || 1) - 0.5) * 2;
    };

    const onWheel = (e) => {
      if (isFullScreenRef.current || studioOpenRef.current || printTrayOpenRef.current || bindingCraftRef.current.active) return;
      if (e.target.closest?.('[data-scrollable="true"]')) return;
      // On Stage 03, horizontal trackpad swipe smoothly cycles through the full-stage book carousel!
      if (activeStageRef.current === 2 && Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 14) {
        const now = performance.now();
        if (now - carouselWheelLockRef.current > 360) {
          carouselWheelLockRef.current = now;
          stepBindingCarousel(e.deltaX > 0 ? 1 : -1);
        }
        return;
      }
      const maxT = STAGE_T[unlockedStageRef.current];
      const next = targetTRef.current + e.deltaY * 0.00042;
      if (next > maxT + 0.004 && unlockedStageRef.current < 3) {
        const msgs = [
          'Benenne dein Buch & klicke auf Deine Fotos hinzufügen',
          'Füge Fotos hinzu oder teste die 16 Beispielfotos für den Einband',
          'Klicke auf Buch binden, um dein Fotobuch gestalten zu lassen',
        ];
        setGateHint(msgs[unlockedStageRef.current] || 'Schließe diesen Schritt ab, um fortzufahren');
      } else if (unlockedStageRef.current === 3) {
        setGateHint('Alle Schritte freigeschaltet · Scrolle frei durch den gesamten Ablauf');
      }
      targetTRef.current = clamp(next, 0, maxT);
    };

    const tick = () => {
      rafId = requestAnimationFrame(tick);
      // Slower, atmospheric cinematic easing (~1.5s glide between stages)
      const t = currentTRef.current + (targetTRef.current - currentTRef.current) * (prefersReduced ? 0.35 : 0.036);
      currentTRef.current = t;

      const bc = bindingCraftRef.current;
      if (bc.active) {
        bc.visualProgress += (bc.targetProgress - bc.visualProgress) * (prefersReduced ? 0.25 : 0.042);
      }
      const bp = bc.active ? clamp(bc.visualProgress, 0, 1) : 0;

      cmx += (mx - cmx) * 0.055;
      cmy += (my - cmy) * 0.055;
      const px = prefersReduced ? 0 : cmx;
      const py = prefersReduced ? 0 : cmy;

      const stage = t < 0.17 ? 0 : t < 0.50 ? 1 : t < 0.84 ? 2 : 3;
      if (stage !== lastStage) {
        lastStage = stage;
        setActiveStage(stage);
      }

      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${clamp(t, 0.02, 1).toFixed(4)})`;
      }

      const wPrints = smoothstep(0.14, 0.42, t);
      const wGather = smoothstep(0.48, 0.78, t);
      const wTable = smoothstep(0.70, 1.0, t);

      // 1. Unified 4-Stage Perspective Continuity & 100% Grounded Tabletop Physics
      // ALL 4 stages (Raw Sheets, Loose Prints, Physical Book Stack & Proofing Dummy, Finished Book at Home)
      // rest flat on the 3/4 travertine table plane (55deg), locked 1:1 to coverScale & WebGL POM pivot (0.80)!
      const stagePos = t * 3.0;
      const stage4ScaleNum = 1.015;
      const stage4Scale = stage4ScaleNum.toFixed(4);
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 810;

      // Exact object-fit: cover scale & screen projection of tabletop UV (tableUvX, 0.595)
      const coverScale = Math.max(vw / 1344, vh / 756) * stage4ScaleNum;
      const tableUvX = vw < 1024 ? lerp(0.50, 0.565, clamp((vw - 640) / 384, 0, 1)) : 0.565;
      const tableCenterScreenX = vw * 0.5 + (tableUvX - 0.5) * 1344 * coverScale;
      const tableCenterScreenY = vh * 0.5 + (0.595 - 0.5) * 756 * coverScale;
      const baseAnchorX = vw * (vw >= 640 ? 0.6 : 0.58);
      const baseAnchorY = vh * 0.48;
      const tableShiftX = tableCenterScreenX - baseAnchorX;
      const tableShiftY = tableCenterScreenY - baseAnchorY;
      // Scale book, stack & sheets directly with coverScale (capped cleanly on narrow/portrait screens)
      const tableScale = Math.min(coverScale * 0.90, (vw * 0.60) / (activeBinding.closedW || 340));

      const tableTiltX = lerp(54, 56, wTable);
      const tableTiltY = -5;
      const tableTiltZ = lerp(-23, -25, wTable);
      const pointerTiltWeight = 0;
      const bookParallaxX = px * -15;
      const bookParallaxY = py * -9.5;
      // Lock shadow to the exact same parallax vector across all 4 stages so objects NEVER float
      const shadowParallaxX = bookParallaxX;
      const shadowParallaxY = bookParallaxY;

      // Feed live 60fps pointer, exact CSS-pixel pan & continuous stagePos (0..3) into the unified 4-stage WebGL canvas
      stage4MotionRef.current.px = px;
      stage4MotionRef.current.py = py;
      stage4MotionRef.current.panX = bookParallaxX;
      stage4MotionRef.current.panY = bookParallaxY;
      stage4MotionRef.current.stagePos = stagePos;
      stage4MotionRef.current.scale = stage4ScaleNum;

      // Legacy 2D CSS surfaces (only visible if WebGL is unavailable)
      const cssFallbackOn = !stage4WebglReadyRef.current;
      if (surfConcreteRef.current) {
        surfConcreteRef.current.style.opacity = cssFallbackOn ? (1 - wPrints).toFixed(3) : '0';
        surfConcreteRef.current.style.transform = `translate3d(${(px * -6).toFixed(1)}px, ${(py * -6).toFixed(1)}px, 0) scale(${lerp(1.03, 1.1, wPrints).toFixed(4)})`;
      }
      if (surfStudioRef.current) {
        surfStudioRef.current.style.opacity = cssFallbackOn ? (wPrints * (1 - wTable)).toFixed(3) : '0';
        surfStudioRef.current.style.transform = `translate3d(${(px * -4).toFixed(1)}px, ${(py * -4).toFixed(1)}px, 0) scale(1.04)`;
      }

      const fallbackOpacity = cssFallbackOn ? wTable.toFixed(3) : '0';
      // Layer 1 (Deepest): Far living room background (sofa, wall, curtains) — moves slowest
      if (surfRoomRef.current) {
        surfRoomRef.current.style.opacity = fallbackOpacity;
        surfRoomRef.current.style.transform = `translate3d(${(px * -4).toFixed(1)}px, ${(py * -2.5).toFixed(1)}px, 0) scale(${stage4Scale})`;
      }
      // Layer 2 (Mid-Plane): Honed travertine coffee table surface
      if (surfTableRef.current) {
        surfTableRef.current.style.opacity = fallbackOpacity;
        surfTableRef.current.style.transform = `translate3d(${(px * -12).toFixed(1)}px, ${(py * -7).toFixed(1)}px, 0) scale(${stage4Scale})`;
      }
      // Layer 3a & 3b (Tabletop Props): Fluted tray + ceramic bowl, and frosted lit candle
      if (stage4TrayRef.current) {
        stage4TrayRef.current.style.opacity = fallbackOpacity;
        stage4TrayRef.current.style.transform = `translate3d(${(px * -16).toFixed(1)}px, ${(py * -9.5).toFixed(1)}px, 0) scale(${stage4Scale})`;
      }
      if (stage4CandleRef.current) {
        stage4CandleRef.current.style.opacity = fallbackOpacity;
        stage4CandleRef.current.style.transform = `translate3d(${(px * -15).toFixed(1)}px, ${(py * -9).toFixed(1)}px, 0) scale(${stage4Scale})`;
      }

      // Foreground Atmosphere: Golden-hour sunbeams + candle glow locked to candle layer
      if (sunbeamsRef.current) {
        sunbeamsRef.current.style.opacity = (wTable * 0.52).toFixed(3);
        sunbeamsRef.current.style.transform = `translate3d(${(px * -22).toFixed(1)}px, ${(py * -13).toFixed(1)}px, 0)`;
      }
      if (dappledShadowRef.current) {
        dappledShadowRef.current.style.opacity = (wTable * 0.24).toFixed(3);
        dappledShadowRef.current.style.transform = `translate3d(${(px * -20).toFixed(1)}px, ${(py * -12).toFixed(1)}px, 0)`;
      }
      if (candleGlowRef.current) {
        candleGlowRef.current.style.opacity = (wTable * 0.85).toFixed(3);
        candleGlowRef.current.style.transform = `translate3d(${(px * -14).toFixed(1)}px, ${(py * -8.5).toFixed(1)}px, 0)`;
      }

      if (bookShadowRef.current) {
        // Soft ambient studio shadow on Stages 01-03; fades down on Stage 04 where the book's own
        // crisp directional golden-hour shadow (at z=-0.5px inside hardcoverRef) takes over!
        bookShadowRef.current.style.opacity = lerp(0.24, 0.34, wTable).toFixed(3);
        bookShadowRef.current.style.transform = `translate3d(${(tableShiftX + lerp(16, 38, wTable) + shadowParallaxX).toFixed(1)}px, ${(tableShiftY + lerp(20, 22, wTable) + shadowParallaxY).toFixed(1)}px, 0) rotateX(${(tableTiltX - py * 3 * pointerTiltWeight).toFixed(2)}deg) rotateY(${(tableTiltY + px * 4 * pointerTiltWeight).toFixed(2)}deg) rotateZ(${tableTiltZ.toFixed(2)}deg) scale(${(tableScale * 1.04).toFixed(4)})`;
      }

      // 3. The One Evolving 3D Book Object Anchor (Locked flat onto the 3/4 table plane across all 4 stages!)
      if (objectAnchorRef.current) {
        const rotX = tableTiltX - py * 4.5 * pointerTiltWeight;
        const rotY = tableTiltY + px * 5.5 * pointerTiltWeight;
        objectAnchorRef.current.style.transform = `translate3d(${(tableShiftX + bookParallaxX).toFixed(1)}px, ${(tableShiftY + bookParallaxY).toFixed(1)}px, 0) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) rotateZ(${tableTiltZ.toFixed(2)}deg) scale(${tableScale.toFixed(4)})`;
      }

      // 4. Hinged 3D Unbound Cotton Signature + Cloth Hardcover Wrap
      // Strictly monotonic bp (0 -> 1): unwrap old cover -> slide prints in -> hinge cotton signature open ->
      // turn pages & compose layouts -> fold signature closed -> wrap cloth cover -> emboss & settle!
      let fan;
      let sheetFade;
      let wrap;
      let openFolio = 0;

      if (bc.active) {
        const unwrapPhase = smoothstep(0.0, 0.12, bp);
        const rewrapPhase = smoothstep(0.86, 0.94, bp);
        fan = smoothstep(0.02, 0.14, bp) * (1 - smoothstep(0.40, 0.50, bp)) * 0.85;
        openFolio = smoothstep(0.47, 0.57, bp) * (1 - smoothstep(0.78, 0.86, bp));
        const unWrapCover = lerp(bc.startWrap, 0, unwrapPhase);
        wrap = Math.max(unWrapCover, rewrapPhase);
        sheetFade = Math.max(
          lerp(bc.startSheetFade, 1, smoothstep(0.02, 0.12, bp)) * (1 - smoothstep(0.87, 0.93, bp)),
          0
        );
      } else {
        fan = 1 - wGather;
        sheetFade = 1 - smoothstep(0.50, 0.65, t);
        wrap = smoothstep(0.46, 0.65, t);
      }

      SHEET_SEEDS.forEach((s, idx) => {
        const el = sheetRefs.current[idx];
        if (!el) return;
        const underFade = sheetFade * (1 - openFolio * 0.85);
        el.style.transform = `translate3d(${(s.ox * fan).toFixed(1)}px, ${(s.oy * fan).toFixed(1)}px, ${idx * 3}px) rotate(${(s.r * fan).toFixed(2)}deg)`;
        el.style.opacity = underFade.toFixed(3);
      });
      if (sheetTopRef.current) {
        sheetTopRef.current.style.opacity = sheetFade.toFixed(3);
        // Shift spine smoothly rightward as the front cotton leaf opens to the left, keeping the open spread balanced!
        const openShiftX = openFolio * 62;
        const openScale = lerp(1, 0.88, openFolio);
        sheetTopRef.current.style.transform = `translate3d(${openShiftX.toFixed(1)}px, 0px, 12px) scale(${openScale.toFixed(3)})`;
      }
      if (unboundFrontLeafRef.current) {
        unboundFrontLeafRef.current.style.transform = `rotateY(${(-180 * openFolio).toFixed(2)}deg)`;
      }

      // 5. Hardcover Cloth Wraps Over the Aligned Sheets (during Stage 03 drag, top book subtly slides in response to swipe!)
      if (hardcoverRef.current) {
        const dragX = activeStageRef.current === 2 && !bc.active ? carouselDragPxRef.current : 0;
        const dragLift = Math.min(18, Math.abs(dragX) * 0.14);
        const dragRot = dragX * 0.04;
        hardcoverRef.current.style.opacity = wrap.toFixed(3);
        hardcoverRef.current.style.pointerEvents = !bc.active && wrap > 0.72 ? 'auto' : 'none';
        hardcoverRef.current.style.transform = `translate3d(${(lerp(-58, 0, wrap) + dragX * 0.75).toFixed(1)}px, ${(lerp(-28, 0, wrap) - dragLift * 0.35).toFixed(1)}px, ${(lerp(96, 18, wrap) + dragLift).toFixed(1)}px) rotateY(${lerp(-26, 0, wrap).toFixed(2)}deg) rotateZ(${dragRot.toFixed(2)}deg)`;
      }

      // Live Curating Deck Parallax — grounded flat on the 3/4 travertine table right beside the cotton signature!
      if (curateDeckRef.current) {
        const deckIn = bc.active ? smoothstep(0.08, 0.16, bp) * (1 - smoothstep(0.42, 0.48, bp)) : 0;
        const deckAnchorX = tableCenterScreenX - 245 * coverScale - vw * 0.26;
        const deckAnchorY = tableCenterScreenY + 26 * coverScale - vh * 0.46;
        const deckScale = tableScale * lerp(0.82, 0.88, smoothstep(0.08, 0.16, bp)) * lerp(1, 0.82, smoothstep(0.42, 0.48, bp));
        curateDeckRef.current.style.opacity = deckIn.toFixed(3);
        curateDeckRef.current.style.transform = `translate3d(${(deckAnchorX + bookParallaxX).toFixed(1)}px, ${(deckAnchorY + bookParallaxY).toFixed(1)}px, 0) rotateX(55deg) rotateY(-5deg) rotateZ(-22deg) scale(${deckScale.toFixed(3)})`;
      }

      // 6. Staggered Loose Matte Prints: Drift Out on Stage 1, Pull Smoothly Into the Curating Stack on Bind!
      SCATTER_VECTORS.forEach((v, i) => {
        const el = loosePrintRefs.current[i];
        if (!el) return;
        if (bc.active) {
          // Smoothly glide across the 3/4 travertine table into the grounded left-side curating stack (same 55deg plane!)
          const emerge = smoothstep(0.0 + i * 0.008, 0.07 + i * 0.008, bp);
          const intoDeck = smoothstep(0.04 + i * 0.01, 0.17 + i * 0.01, bp);
          const op = emerge * (1 - smoothstep(0.13 + i * 0.008, 0.19 + i * 0.008, bp));
          const printAnchorDeltaX = tableCenterScreenX - vw * 0.58;
          const printAnchorDeltaY = tableCenterScreenY - vh * 0.49;
          const startX = v.tx * 0.65 * coverScale + printAnchorDeltaX;
          const startY = v.ty * 0.65 * coverScale + printAnchorDeltaY;
          const targetDeckX = tableCenterScreenX - 245 * coverScale - vw * 0.58;
          const targetDeckY = tableCenterScreenY + 26 * coverScale - vh * 0.49;
          const x = lerp(startX, targetDeckX, intoDeck) + bookParallaxX;
          const y = lerp(startY, targetDeckY, intoDeck) + bookParallaxY;
          const scP = coverScale * lerp(0.76, 0.84, intoDeck);
          el.style.opacity = op.toFixed(3);
          el.style.pointerEvents = 'none';
          el.style.transform = `translate3d(calc(-50% + ${x.toFixed(1)}px), calc(-50% + ${y.toFixed(1)}px), 0) rotateX(55deg) rotateY(-5deg) rotateZ(${lerp(-24 + v.rot, -22, intoDeck).toFixed(2)}deg) scale(${scP.toFixed(3)})`;
          return;
        }
        const show = smoothstep(0.10 + i * 0.024, 0.28 + i * 0.024, t);
        // Cleanly clear all loose prints before Stage 03 (t = 0.667) so the physical book stack sits on a spotless table!
        const absorb = smoothstep(0.38 + i * 0.014, 0.54 + i * 0.014, t);
        const op = show * (1 - absorb);
        // Anchor loose matte prints to exact travertine tabletop center & scale 1:1 with coverScale!
        const printAnchorDeltaX = tableCenterScreenX - vw * 0.58;
        const printAnchorDeltaY = tableCenterScreenY - vh * 0.49;
        const spreadX = v.tx * coverScale;
        const spreadY = v.ty * coverScale;
        const x = lerp(spreadX * 1.18, lerp(spreadX, 0, absorb), show) + printAnchorDeltaX + bookParallaxX;
        const y = lerp(spreadY * 1.12 - 14, lerp(spreadY, 0, absorb), show) + printAnchorDeltaY + bookParallaxY;
        const scP = coverScale * lerp(0.86, 0.80, show) * lerp(1.0, 0.42, absorb);
        const printTiltX = lerp(55, 22, absorb);
        const printRotZ = lerp(-24 + v.rot, -8, absorb);
        el.style.opacity = op.toFixed(3);
        el.style.pointerEvents = op > 0.45 ? 'auto' : 'none';
        el.style.transform = `translate3d(calc(-50% + ${x.toFixed(1)}px), calc(-50% + ${y.toFixed(1)}px), 0) rotateX(${printTiltX.toFixed(1)}deg) rotateY(-5deg) rotateZ(${printRotZ.toFixed(2)}deg) scale(${scP.toFixed(3)})`;
      });
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: true });
    rafId = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('wheel', onWheel);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  const showToast = useCallback((message, type = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 2800);
  }, []);

  const addDebugLog = useCallback((entry) => {
    setDebugLogs((prev) => [
      {
        id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toLocaleTimeString(),
        ...entry,
      },
      ...prev,
    ]);
  }, []);

  useEffect(() => {
    try {
      if (saveKeyToStorage && apiKey.trim()) {
        localStorage.setItem('folio_gemini_api_key', apiKey.trim());
      } else if (!saveKeyToStorage) {
        localStorage.removeItem('folio_gemini_api_key');
      }
    } catch {
      // Ignore storage errors
    }
  }, [apiKey, saveKeyToStorage]);

  const activeQuestions = useMemo(() => {
    const merged = { ...LAYER_1_QUESTIONS, ...layer2Questions };
    const filtered = {};
    Object.entries(merged).forEach(([k, v]) => {
      if (!disabledQuestions[k]) filtered[k] = v;
    });
    return filtered;
  }, [layer2Questions, disabledQuestions]);

  // Deterministic book compilation — recalculates live whenever bookConfig, weights, constraints, format, or photos change
  const compiledBook = useMemo(
    () =>
      compilePhotoBook(
        photos,
        bookConfig,
        layer2Questions,
        chapterWeights,
        chapterSpreadDeltas,
        refinementConstraints,
        activeBinding.format
      ),
    [photos, bookConfig, layer2Questions, chapterWeights, chapterSpreadDeltas, refinementConstraints, activeBinding.format]
  );

  // Keep spread index in bounds (-1 for Cover, 0..N-1 for spreads)
  useEffect(() => {
    if (compiledBook.spreads.length > 0 && currentSpreadIdx >= compiledBook.spreads.length) {
      setCurrentSpreadIdx(compiledBook.spreads.length - 1);
    } else if (compiledBook.spreads.length === 0 && currentSpreadIdx !== 0) {
      setCurrentSpreadIdx(0);
    }
  }, [compiledBook.spreads.length, currentSpreadIdx]);

  const clearReaderTimers = useCallback(() => {
    readerTimersRef.current.forEach((id) => clearTimeout(id));
    readerTimersRef.current = [];
    if (openAnimRafRef.current) {
      cancelAnimationFrame(openAnimRafRef.current);
      openAnimRafRef.current = null;
    }
  }, []);

  useEffect(() => () => clearReaderTimers(), [clearReaderTimers]);

  const computeBookTransitionGeom = useCallback(() => {
    const vw = window.innerWidth || 1440;
    const vh = window.innerHeight || 810;
    const horizontalPad = vw >= 768 ? 112 : 24;
    const verticalPad = vw >= 640 ? 152 : 132;
    const spreadRatio = activeBinding.spreadRatio || 1.6;
    const spreadW = Math.max(300, Math.min(vw - horizontalPad, (vh - verticalPad) * spreadRatio));
    const spreadH = spreadW / spreadRatio;
    const halfW = spreadW / 2;

    // Exact match to Stage 04 objectAnchorRef resting pose using coverScale + live parallax (zero jump on any screen!)
    const wTableNow = smoothstep(0.7, 1.0, currentTRef.current);
    const baseW = activeBinding.closedW || 340;
    const baseH = activeBinding.closedH || 425;
    const stage4ScaleNum = lerp(1.03, 1.015, wTableNow);
    const coverScale = Math.max(vw / 1344, vh / 756) * stage4ScaleNum;
    const tableUvX = vw < 1024 ? lerp(0.50, 0.565, clamp((vw - 640) / 384, 0, 1)) : 0.565;
    const tableCenterScreenX = vw * 0.5 + (tableUvX - 0.5) * 1344 * coverScale;
    const tableCenterScreenY = vh * 0.5 + (0.595 - 0.5) * 756 * coverScale;
    const groundedScale = Math.min(coverScale * 0.90, (vw * 0.60) / baseW);
    const livePanX = stage4MotionRef.current?.panX || 0;
    const livePanY = stage4MotionRef.current?.panY || 0;

    const anchorX = tableCenterScreenX + livePanX;
    const anchorY = tableCenterScreenY + livePanY;

    return {
      startCenterX: anchorX,
      startCenterY: anchorY,
      startW: baseW * groundedScale,
      startH: baseH * groundedScale,
      spreadW,
      spreadH,
      halfW,
      centerX: vw / 2,
      centerY: vh / 2,
      startRotX: lerp(54, 56, wTableNow),
      startRotY: -5,
      startRotZ: lerp(-23, -25, wTableNow),
    };
  }, [activeBinding]);

  // Continuous 60fps organic physics curve for opening (dir = 1) or closing (dir = -1) the book
  // Starts whisper-slow off the travertine table, builds natural momentum, and expands as pages unfold
  const runOrganicBookAnim = useCallback((geom, direction, onDone) => {
    if (openAnimRafRef.current) cancelAnimationFrame(openAnimRafRef.current);
    const duration = direction === 1 ? 1650 : 1250;
    const t0 = performance.now();

    const easeInOutCubic = (x) => {
      const c = clamp(x, 0, 1);
      return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
    };
    const easeInOutQuart = (x) => {
      const c = clamp(x, 0, 1);
      return c < 0.5 ? 8 * c * c * c * c : 1 - Math.pow(-2 * c + 2, 4) / 2;
    };
    const easeInOutSine = (x) => -(Math.cos(Math.PI * clamp(x, 0, 1)) - 1) / 2;

    const applyFrame = (u) => {
      // 1. Slow, heavy lift off the 3/4 table (zero velocity at t=0, building momentum gradually)
      const pLift = easeInOutCubic(clamp(u / 0.76, 0, 1));
      // 2. Book stays near natural table size at first, expanding toward full-screen as pages extend
      const pScale = easeInOutCubic(clamp((u - 0.14) / 0.86, 0, 1));
      // 3. Cover gently cracks open, accelerates smoothly through the sweep, and settles softly at -180deg
      const pOpen = easeInOutQuart(clamp((u - 0.20) / 0.80, 0, 1));
      // 4. Gentle physical lift arc
      const arcY = -Math.sin(pLift * Math.PI) * 38;
      // 5. Gallery backdrop dims gradually alongside the lift
      const pBg = easeInOutSine(clamp((u - 0.04) / 0.68, 0, 1));

      // Center-of-mass tracking around transformOrigin: 'center center' (matches resting book 1:1!)
      // Closed (pOpen=0): rig center sits at startCenterX -> centerX (dx=0).
      // Fully open (pOpen=1): right-half rig shifts right by +halfW/2 so full spread is dead-centered.
      const dx = lerp(geom.startCenterX - geom.centerX, 0, pLift) + (geom.halfW / 2) * pOpen;
      const dy = lerp(geom.startCenterY - geom.centerY, 0, pLift) + arcY;

      const curScaleX = lerp(geom.startW / geom.halfW, 1, pScale);
      const curScaleY = lerp(geom.startH / geom.spreadH, 1, pScale);
      const curRotX = lerp(geom.startRotX, 0, pLift) + Math.sin(pOpen * Math.PI) * 4.5;
      const curRotY = lerp(geom.startRotY, 0, pLift);
      const curRotZ = lerp(geom.startRotZ, 0, pLift);
      const coverAngle = -180 * pOpen;

      if (openBackdropRef.current) {
        openBackdropRef.current.style.opacity = pBg.toFixed(3);
      }
      if (openBookRigRef.current) {
        openBookRigRef.current.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0px) rotateX(${curRotX.toFixed(2)}deg) rotateY(${curRotY.toFixed(2)}deg) rotateZ(${curRotZ.toFixed(2)}deg) scale(${curScaleX.toFixed(4)}, ${curScaleY.toFixed(4)})`;
      }
      if (openBookLeafRef.current) {
        openBookLeafRef.current.style.transform = `rotateY(${coverAngle.toFixed(2)}deg)`;
      }
    };

    const step = (now) => {
      const raw = clamp((now - t0) / duration, 0, 1);
      const u = direction === 1 ? raw : 1 - raw;
      applyFrame(u);
      if (raw < 1) {
        openAnimRafRef.current = requestAnimationFrame(step);
      } else {
        openAnimRafRef.current = null;
        onDone();
      }
    };

    // Paint initial frame immediately on mount before advancing
    applyFrame(direction === 1 ? 0 : 1);
    openAnimRafRef.current = requestAnimationFrame(step);
  }, []);

  const exitFullScreen = useCallback(() => {
    if (readerPhase === 'closed' || readerPhase === 'animating_close') return;
    clearReaderTimers();
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setReaderPhase('closed');
      return;
    }

    const geom = computeBookTransitionGeom();
    setBookTransitionGeom(geom);
    setViewMode('spread');
    setReaderPhase('animating_close');

    requestAnimationFrame(() => {
      runOrganicBookAnim(geom, -1, () => {
        setReaderPhase('closed');
      });
    });
  }, [readerPhase, clearReaderTimers, computeBookTransitionGeom, runOrganicBookAnim]);

  // Keyboard navigation in Full-Screen Reader
  useEffect(() => {
    if (readerPhase !== 'open') return;
    const onKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowRight') {
        setCurrentSpreadIdx((i) => Math.min(Math.max(0, compiledBook.spreads.length - 1), i + 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentSpreadIdx((i) => Math.max(-1, i - 1));
      } else if (e.key === 'Escape') {
        exitFullScreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [readerPhase, compiledBook.spreads.length, exitFullScreen]);

  const enterFullScreen = (startIdx = 0) => {
    if (compiledBook.spreads.length === 0) {
      showToast('Binde zuerst deine Fotos, um das Buch zu öffnen.', 'info');
      glideToStage(Math.min(2, unlockedStageRef.current));
      return;
    }
    if (readerPhase !== 'closed') return;
    clearReaderTimers();

    const safeStart = Math.max(0, Math.min(compiledBook.spreads.length - 1, startIdx));
    setCurrentSpreadIdx(safeStart);
    setViewMode('spread');

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setReaderPhase('open');
      return;
    }

    const geom = computeBookTransitionGeom();
    setBookTransitionGeom(geom);
    setReaderPhase('animating_open');

    requestAnimationFrame(() => {
      runOrganicBookAnim(geom, 1, () => {
        setReaderPhase('open');
      });
    });
  };

  const handleTouchStart = (e) => {
    touchStartXRef.current = e.touches?.[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e) => {
    if (touchStartXRef.current === null) return;
    const endX = e.changedTouches?.[0]?.clientX;
    if (typeof endX !== 'number') return;
    const delta = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(delta) < 42) return;
    if (delta < 0) {
      setCurrentSpreadIdx((i) => Math.min(Math.max(0, compiledBook.spreads.length - 1), i + 1));
    } else {
      setCurrentSpreadIdx((i) => Math.max(-1, i - 1));
    }
  };

  const updateTargetSpreads = (val) => {
    const clamped = Math.max(4, Math.min(80, Number(val) || 4));
    setBookConfig((c) => ({ ...c, targetSpreads: clamped }));
    setChapterSpreadDeltas({});
  };

  const cycleChapterWeight = (chapterKey) => {
    setChapterWeights((prev) => {
      const current = prev[chapterKey] ?? 2;
      const next = current === 2 ? 3 : current === 3 ? 1 : 2;
      return { ...prev, [chapterKey]: next };
    });
    setChapterSpreadDeltas({});
  };

  const adjustChapterSpreads = (chapterKey, delta) => {
    setChapterSpreadDeltas((prev) => ({
      ...prev,
      [chapterKey]: (prev[chapterKey] || 0) + delta,
    }));
  };

  const handleSelectPreset = (presetId) => {
    const preset = LAYER_2_PRESETS[presetId];
    if (!preset) return;
    setActivePresetId(preset.id);
    setStoryTitle(preset.name);
    setStoryPrompt('');
    setLayer2Questions(preset.questions);
    setDisabledQuestions({});
    setChapterWeights({});
    setChapterSpreadDeltas({});
  };

  const handleGenerateLayer2 = async () => {
    if (!storyPrompt.trim()) {
      showToast('Beschreibe zuerst deine Geschichte.', 'error');
      return;
    }
    setIsGeneratingSchema(true);
    try {
      const generated = await generateLayer2SchemaWithLLM(storyPrompt.trim(), apiKey.trim());
      setActivePresetId('custom');
      setStoryTitle(generated.title);
      setLayer2Questions(generated.questions);
      setDisabledQuestions({});
      setChapterWeights(generated.featuredChapter ? { [generated.featuredChapter]: 3 } : {});
      setChapterSpreadDeltas({});
      showToast(`„${generated.title}“ gestaltet.`, 'success');
    } catch (err) {
      showToast(err.message || 'Kapitel konnten nicht erstellt werden.', 'error');
      addDebugLog({
        filename: 'Kapitel-Generator',
        mode: 'Gemini LLM',
        status: err.status || 'Fehler',
        message: err.message || 'Kapitel-Generierung fehlgeschlagen',
        rawBody: err.rawBody || err.message || '',
      });
    } finally {
      setIsGeneratingSchema(false);
    }
  };

  const handleTestConnection = async () => {
    if (!apiKey.trim()) {
      showToast('Bitte gib zuerst deinen Google-AI-Studio-API-Schlüssel ein.', 'error');
      return;
    }
    setTestConnState({ loading: true, result: null });
    const url = 'https://generativelanguage.googleapis.com/v1beta/decisions';
    const testPayload = {
      model: 'gemini-decision-1',
      input: 'A sunny outdoor wedding ceremony.',
      questions: {
        is_outdoor: {
          type: 'noul',
          instructions: 'Does this describe an outdoor scene?',
        },
      },
    };
    const t0 = performance.now();
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey.trim(),
        },
        body: JSON.stringify(testPayload),
      });
      const latencyMs = Math.round(performance.now() - t0);
      const rawText = await response.text();
      let formattedBody = rawText;
      try {
        formattedBody = JSON.stringify(JSON.parse(rawText), null, 2);
      } catch {
        // keep raw
      }

      if (response.ok) {
        setTestConnState({
          loading: false,
          result: { ok: true, status: response.status, latencyMs, rawBody: formattedBody, hint: null },
        });
        showToast(`Decisions API verbunden (${latencyMs} ms).`, 'success');
      } else {
        const hint = getDiagnosticHint(response.status, rawText);
        setTestConnState({
          loading: false,
          result: { ok: false, status: response.status, latencyMs, rawBody: formattedBody, hint },
        });
        addDebugLog({
          filename: 'Verbindungstest',
          mode: 'Decisions API',
          status: response.status,
          message: `Verbindungstest fehlgeschlagen (HTTP ${response.status})`,
          rawBody: formattedBody,
          payloadSnippet: JSON.stringify(testPayload, null, 2),
        });
      }
    } catch (err) {
      const latencyMs = Math.round(performance.now() - t0);
      const hint = getDiagnosticHint('Network / CORS', err.message);
      setTestConnState({
        loading: false,
        result: {
          ok: false,
          status: 'Network / CORS Error',
          latencyMs,
          rawBody: err.message || 'TypeError: Failed to fetch',
          hint,
        },
      });
      addDebugLog({
        filename: 'Connection Test',
        mode: 'Decisions API',
        status: 'Network / CORS',
        message: err.message || 'Network / CORS Error',
        rawBody: err.stack || err.message || 'Fetch threw before receiving a response.',
        payloadSnippet: JSON.stringify(testPayload, null, 2),
      });
    }
  };

  const handleAddCustomNoul = () => {
    const cleanKey = newQuestionKey.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
    if (!cleanKey || !newQuestionText.trim()) return;
    setLayer2Questions((prev) => ({
      ...prev,
      [cleanKey]: { type: 'noul', instructions: newQuestionText.trim() },
    }));
    setNewQuestionKey('');
    setNewQuestionText('');
    showToast(`Eigene Prüfung „${cleanKey}“ hinzugefügt.`);
  };

  const handleFileUpload = async (fileList) => {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;
    showToast(`Lege ${files.length} Foto${files.length > 1 ? 's' : ''} auf den Tisch…`);
    try {
      const batchSize = 12;
      const allProcessed = [];
      for (let i = 0; i < files.length; i += batchSize) {
        const chunk = files.slice(i, i + batchSize);
        const res = await Promise.all(chunk.map((f) => resizeImageFile(f, 768, 0.8)));
        allProcessed.push(...res);
      }
      setPhotos((prev) => [...prev, ...allProcessed]);
      const nextUnlock = Math.max(unlockedStageRef.current, 2);
      unlockedStageRef.current = nextUnlock;
      setUnlockedStage(nextUnlock);
      setGateHint('Fotos bereit · Scrolle oder klicke weiter zum Einband');
      if (targetTRef.current < STAGE_T[1]) {
        targetTRef.current = STAGE_T[1];
      }
      showToast(`${allProcessed.length} Foto${allProcessed.length > 1 ? 's' : ''} hinzugefügt.`, 'success');
    } catch {
      showToast('Einige Fotos konnten nicht gelesen werden.', 'error');
    }
  };

  const handleLoadSamples = () => {
    const samplePreset = activePresetId === 'everyday' ? 'everyday' : 'wedding';
    const samples = generateSamplePhotos(samplePreset);
    setPhotos(samples);
    const nextUnlock = Math.max(unlockedStageRef.current, 2);
    unlockedStageRef.current = nextUnlock;
    setUnlockedStage(nextUnlock);
    setGateHint('16 Beispielfotos ausgelegt · Weiter zum Einband');
    showToast('16 Beispielfotos auf den Tisch gelegt.', 'success');
  };

  const handleRunClassification = async () => {
    if (photos.length === 0) {
      showToast('Füge zuerst Fotos hinzu oder teste die Beispielfotos.', 'error');
      return;
    }
    if (engineMode === 'decisions' && !apiKey.trim()) {
      showToast('Bitte hinterlege deinen API-Schlüssel in den Studio-Einstellungen.', 'error');
      setStudioTab('api');
      setStudioOpen(true);
      return;
    }

    setIsClassifying(true);
    setRefinementConstraints(null);
    setRefinementSummary(null);
    setClassifyProgress({ done: 0, total: photos.length });
    setPhotos((prev) => prev.map((p) => ({ ...p, status: 'queued', error: null })));
    setGateHint('Deine Ausgabe entsteht · Bewege den Cursor zum Neigen');

    const snapshot = [...photos];
    const startT = currentTRef.current;
    const startWrap = smoothstep(0.46, 0.65, startT);
    const startSheetFade = 1 - smoothstep(0.50, 0.65, startT);

    // Activate continuous 2.5D craft loop starting smoothly from exact current pose (zero cut!)
    bindingCraftRef.current = {
      active: true,
      targetProgress: 0.14,
      visualProgress: 0,
      startWrap,
      startSheetFade,
    };
    targetTRef.current = 0.48;

    setBindingCraft({
      active: true,
      phase: 'gathering',
      progressPct: 3,
      statusText: 'Abzüge werden auf dem Tisch gesammelt…',
      subText: `${snapshot.length} Fotografien werden für die Auswahl vorbereitet`,
      currentCard: snapshot[0]
        ? { id: snapshot[0].id, name: snapshot[0].name, dataUrl: snapshot[0].dataUrl, chapter: '', decision: 'studying', beatId: 0 }
        : null,
      nextCards: snapshot.slice(1, 4),
      introducedPlates: [],
      recentChapters: [],
      keptCount: 0,
      culledCount: 0,
    });

    const concurrency = 4;
    let cursor = 0;
    let completed = 0;
    let successCount = 0;
    let allWorkersDone = false;
    const classifiedStream = [];
    const classifiedById = new Map();
    const seenChapterSet = new Set();
    let keptTotal = 0;
    let culledTotal = 0;

    const worker = async () => {
      while (cursor < snapshot.length) {
        const idx = cursor++;
        const photo = snapshot[idx];
        const t0 = performance.now();

        setPhotos((prev) =>
          prev.map((p) => (p.id === photo.id ? { ...p, status: 'processing' } : p))
        );

        try {
          let answers;
          let usage = null;
          if (engineMode === 'decisions') {
            const res = await classifyWithDecisionsAPI(photo, activeQuestions, apiKey.trim());
            answers = res.answers;
            usage = res.usage;
          } else if (engineMode === 'gemini_vision') {
            const res = await classifyWithGeminiVisionFallback(photo, activeQuestions, apiKey.trim());
            answers = res.answers;
            usage = res.usage;
          } else {
            await new Promise((r) => setTimeout(r, 42 + Math.random() * 48));
            answers = buildSimulatedAnswers(photo, activeQuestions);
            const estTokens = estimateDecisionsInputTokens(activeQuestions);
            usage = {
              engine: 'simulator',
              inputTokens: estTokens,
              outputTokens: 0,
              costUsd: 0,
              simulatedDecisionsCostUsd: calculateTokenCost('decisions', estTokens, 0),
              isExact: false,
            };
          }

          const latencyMs = Math.round(performance.now() - t0);
          successCount += 1;

          const isCulled =
            getNoulYesProb(answers?.is_unintentionally_blurry) >= bookConfig.cullThreshold ||
            getNoulYesProb(answers?.has_eyes_closed_or_awkward) >= bookConfig.cullThreshold;
          const chapter = answers?.story_chapter
            ? getChoiceValue(answers.story_chapter).replace(/_/g, ' ')
            : '';
          if (chapter && chapter !== 'other') seenChapterSet.add(chapter);
          if (isCulled) culledTotal += 1;
          else keptTotal += 1;
          classifiedById.set(photo.id, { ...photo, status: 'done', answers, usage, latencyMs, error: null });
          classifiedStream.push({ photo, isCulled, chapter });

          setPhotos((prev) =>
            prev.map((p) =>
              p.id === photo.id ? { ...p, status: 'done', answers, usage, latencyMs, error: null } : p
            )
          );
          if (usage && usage.engine !== 'simulator') {
            setSessionUsage((prev) => ({
              calls: prev.calls + 1,
              inputTokens: prev.inputTokens + usage.inputTokens,
              outputTokens: prev.outputTokens + usage.outputTokens,
              costUsd: prev.costUsd + usage.costUsd,
              exactCalls: prev.exactCalls + (usage.isExact ? 1 : 0),
            }));
          }
        } catch (err) {
          const latencyMs = Math.round(performance.now() - t0);
          setPhotos((prev) =>
            prev.map((p) =>
              p.id === photo.id ? { ...p, status: 'error', error: err.message, latencyMs } : p
            )
          );
          addDebugLog({
            filename: photo.name,
            mode: engineMode === 'decisions' ? 'Decisions API' : 'Vision Fallback',
            status: err.status || 'Error',
            message: err.message || 'Classification failed',
            rawBody: err.rawBody || err.message || '',
            payloadSnippet: err.payloadSnippet || null,
          });
        } finally {
          completed += 1;
          setClassifyProgress({ done: completed, total: snapshot.length });
        }
      }
    };

    const classificationPromise = Promise.all(
      Array.from({ length: Math.min(concurrency, snapshot.length) }, () => worker())
    ).finally(() => {
      allWorkersDone = true;
    });

    // Live, continuously-paced visual craft choreographer — NEVER runs out of photos or stalls!
    const craftChoreographer = (async () => {
      const tStart = performance.now();
      const minCraftMs = 3800; // Ensures even fast simulator runs feel deliberate & readable
      let streamCursor = 0;
      let beatId = 1;
      const platesRing = [];

      // Phase 0: Smooth gather (cover peels back if re-binding, loose prints flow into curating stack)
      await new Promise((r) => setTimeout(r, 640));

      // Phases 1–3: Continuous curation -> folding & stitching -> cloth wrapping (runs until ALL photos finish!)
      while (!allWorkersDone || performance.now() - tStart < minCraftMs) {
        const elapsed = performance.now() - tStart;
        const apiRatio = completed / Math.max(1, snapshot.length);
        const timeRatio = Math.min(1, elapsed / minCraftMs);
        const effectiveRatio = allWorkersDone ? timeRatio : Math.min(apiRatio, Math.max(0.08, timeRatio));

        // Drive strictly monotonic Pass 1 curation across [0.14 -> 0.45] (NEVER wraps cover early!)
        const targetBp = lerp(0.14, 0.45, effectiveRatio);
        bindingCraftRef.current.targetProgress = targetBp;
        targetTRef.current = lerp(0.48, 0.60, effectiveRatio);

        // Warm editorial status matching Pass 1 print sliding into the unbound cotton pages
        const phase = targetBp >= 0.36 ? 'folding' : 'curating';
        let statusText =
          phase === 'folding' ? 'Bögen werden ausgerichtet…' : 'Fotos werden in Kapitel sortiert…';
        const subText = `${completed} von ${snapshot.length} gesichtet · ${keptTotal} ausgewählt`;

        // Pull next real classified photo (if a large backlog built up, skip to a fresh representative photo)
        let item = null;
        if (streamCursor < classifiedStream.length) {
          const backlog = classifiedStream.length - streamCursor;
          if (backlog > 10) {
            streamCursor = classifiedStream.length - 4;
          }
          item = classifiedStream[streamCursor++];
        }

        if (item) {
          const nextLookahead = [];
          for (let k = 0; k < 3; k++) {
            const p = snapshot[(streamCursor + k) % snapshot.length];
            if (p) nextLookahead.push(p);
          }

          if (phase === 'curating' && item.chapter && item.chapter !== 'other') {
            statusText = `Kuratiere · ${formatChapterLabel(item.chapter)}`;
          }

          // First show the print briefly being studied, then glide into the book or drift aside
          const thisBeat = beatId++;
          if (!item.isCulled) {
            // Keep up to 6 recent kept plates visibly arranged on the unbound cotton page
            const slotIdx = platesRing.length % 6;
            const plateObj = { id: `${item.photo.id}_${thisBeat}`, dataUrl: item.photo.dataUrl, name: item.photo.name, slotIdx };
            if (platesRing.length < 6) platesRing.push(plateObj);
            else platesRing[slotIdx] = plateObj;
          }

          setBindingCraft({
            active: true,
            phase,
            progressPct: Math.min(62, Math.max(4, Math.round(4 + effectiveRatio * 58))),
            statusText,
            subText,
            currentCard: {
              id: item.photo.id,
              name: item.photo.name,
              dataUrl: item.photo.dataUrl,
              chapter: item.chapter,
              decision: item.isCulled ? 'culled' : 'kept',
              beatId: thisBeat,
            },
            nextCards: nextLookahead,
            introducedPlates: [...platesRing],
            recentChapters: Array.from(seenChapterSet).slice(-4),
            keptCount: keptTotal,
            culledCount: culledTotal,
          });

          // Smooth cadence: slightly quicker when many photos remain, unhurried when near the end
          await new Promise((r) => setTimeout(r, snapshot.length > 30 ? 440 : 480));
        } else {
          // API batch still in flight — keep the top card visibly breathing/studying without stalling
          const inFlightPhoto = snapshot[Math.min(cursor, snapshot.length - 1)] || snapshot[0];
          setBindingCraft((prev) => ({
            ...prev,
            phase,
            progressPct: Math.min(62, Math.max(prev.progressPct || 4, Math.round(4 + effectiveRatio * 58))),
            statusText,
            subText,
            currentCard: inFlightPhoto
              ? {
                  id: inFlightPhoto.id,
                  name: inFlightPhoto.name,
                  dataUrl: inFlightPhoto.dataUrl,
                  chapter: '',
                  decision: 'studying',
                  beatId: prev.currentCard?.beatId || 0,
                }
              : prev.currentCard,
            recentChapters: Array.from(seenChapterSet).slice(-4),
            keptCount: keptTotal,
            culledCount: culledTotal,
          }));
          await new Promise((r) => setTimeout(r, 260));
        }
      }
    })();

    await Promise.all([classificationPromise, craftChoreographer]);

    if (successCount > 0) {
      const classifiedSnapshot = snapshot.map((p) => classifiedById.get(p.id) || p);
      const keptPool = classifiedSnapshot.filter((p) => p.status === 'done' && p.answers);

      // 1. Physically hinge open the unbound cotton signature (bp: 0.45 -> 0.58)
      let previewBeat = 0;
      let prevSpreadPreview = null;
      const layoutVariants = [
        ['fullPage', 'mattedDiptych'],
        ['threeUp', 'fullPage'],
        ['mattedDiptych', 'stacked'],
        ['fullPage', 'threeUp'],
      ];
      const pushSpreadPreview = () => {
        if (keptPool.length < 2) return;
        const [leftLayout, rightLayout] = layoutVariants[previewBeat % layoutVariants.length];
        const countFor = (l) => (l === 'fullPage' ? 1 : l === 'threeUp' ? 3 : 2);
        const pick = (offset, count) =>
          Array.from({ length: count }, (_, k) => keptPool[(previewBeat * 3 + offset + k) % keptPool.length]);
        const leftPhotos = pick(0, countFor(leftLayout));
        const rightPhotos = pick(3, countFor(rightLayout));
        const ch = leftPhotos[0]?.answers?.story_chapter
          ? getChoiceValue(leftPhotos[0].answers.story_chapter).replace(/_/g, ' ')
          : storyTitle || 'Folio';
        previewBeat += 1;
        const nextPreview = {
          leftPhotos,
          rightPhotos,
          leftLayout,
          rightLayout,
          prevRightPhotos: prevSpreadPreview?.rightPhotos || null,
          prevRightLayout: prevSpreadPreview?.rightLayout || null,
          chapter: ch,
          beat: previewBeat,
        };
        prevSpreadPreview = nextPreview;
        setBindingCraft((prev) => ({
          ...prev,
          spreadPreview: nextPreview,
        }));
      };

      pushSpreadPreview();
      bindingCraftRef.current.targetProgress = 0.59;
      targetTRef.current = 0.64;
      setBindingCraft((prev) => ({
        ...prev,
        phase: 'composing',
        progressPct: 64,
        statusText: 'Ungebundene Bögen werden aufgeschlagen…',
        subText: 'Deine Fotografien werden auf den Baumwollseiten arrangiert',
        currentCard: null,
      }));
      await new Promise((r) => setTimeout(r, 700));

      const spreadPreviewTimer = setInterval(pushSpreadPreview, 920);

      // ======================================================================
      // STAGE A: Selecting the finest moments (progressPct: 64% -> 76%)
      // ======================================================================
      bindingCraftRef.current.targetProgress = 0.68;
      setBindingCraft((prev) => ({
        ...prev,
        phase: 'composing',
        progressPct: 66,
        statusText: 'Die schönsten Momente werden gewählt…',
        subText: 'Die schärfsten Ausdrücke aus deiner Sammlung werden hervorgehoben',
        currentCard: null,
      }));

      const stageARes = await runStageABurstDedup({
        photos: classifiedSnapshot,
        engineMode,
        apiKey: apiKey.trim(),
        onProgress: ({ done, total }) => {
          const pct = total > 0 ? Math.round(66 + (done / total) * 10) : 76;
          setBindingCraft((prev) => ({
            ...prev,
            progressPct: Math.max(prev.progressPct || 66, Math.min(76, pct)),
            subText:
              total > 0 && done > Math.floor(total / 2)
                ? 'Ähnliche Aufnahmen werden aussortiert, damit jede Seite frisch wirkt'
                : prev.subText,
          }));
        },
      });

      // ======================================================================
      // STAGE B: Composing & harmonizing spreads (progressPct: 76% -> 94%)
      // ======================================================================
      bindingCraftRef.current.targetProgress = 0.77;
      setBindingCraft((prev) => ({
        ...prev,
        phase: 'composing',
        progressPct: 77,
        statusText: 'Doppelseiten werden komponiert…',
        subText: 'Rhythmus, Lichtstimmung und Weißraum werden ausbalanciert',
      }));

      const stageBRes = await runStageBProofCritic({
        photos: classifiedSnapshot,
        bookConfig,
        layer2Questions,
        chapterWeights,
        chapterSpreadDeltas,
        initialConstraints: { suppressedIds: stageARes.suppressedIds },
        bookFormat: activeBinding.format,
        spreadRatio: activeBinding.spreadRatio,
        compileFn: compilePhotoBook,
        engineMode,
        apiKey: apiKey.trim(),
        maxPasses: 3,
        onProgress: ({ pass, maxPasses, doneSheets, totalSheets }) => {
          const passFrac =
            ((pass - 1) + (totalSheets > 0 ? doneSheets / totalSheets : 0)) / Math.max(1, maxPasses);
          const pct = Math.round(77 + passFrac * 17);
          setBindingCraft((prev) => ({
            ...prev,
            progressPct: Math.max(prev.progressPct || 77, Math.min(94, pct)),
            statusText: pass === 1 ? 'Doppelseiten werden komponiert…' : 'Feinschliff der Seitenharmonie…',
            subText:
              pass === 1
                ? 'Rhythmus, Lichtstimmung und Weißraum werden ausbalanciert'
                : 'Fotografien werden zu einem natürlichen Erzählfluss verbunden',
          }));
        },
      });

      clearInterval(spreadPreviewTimer);

      setRefinementConstraints(stageBRes.bestConstraints);
      setRefinementSummary({
        burstClusters: stageARes.clustersFound,
        burstSuppressed: stageARes.suppressedIds.size,
        passesRun: stageBRes.passesRun,
        bestScore: stageBRes.bestAvgScore,
        fixesApplied: stageBRes.fixesApplied,
        extraCalls: stageARes.totalCalls + stageBRes.totalCalls,
        extraCostUsd: stageARes.totalCostUsd + stageBRes.totalCostUsd,
      });

      const extraCalls = stageARes.totalCalls + stageBRes.totalCalls;
      if (extraCalls > 0) {
        setSessionUsage((prev) => ({
          calls: prev.calls + extraCalls,
          inputTokens: prev.inputTokens + stageARes.totalInputTokens + stageBRes.totalInputTokens,
          outputTokens: prev.outputTokens + stageARes.totalOutputTokens + stageBRes.totalOutputTokens,
          costUsd: prev.costUsd + stageARes.totalCostUsd + stageBRes.totalCostUsd,
          exactCalls: prev.exactCalls + extraCalls,
        }));
      }

      // 2. Smoothly fold the unbound cotton signature back closed (progressPct: 95%)
      bindingCraftRef.current.targetProgress = 0.85;
      setBindingCraft((prev) => ({
        ...prev,
        phase: 'binding',
        progressPct: 95,
        statusText: 'Fertige Bögen werden gefaltet…',
        subText: 'Die gestalteten Doppelseiten werden zu einem Buchblock vereint',
      }));
      await new Promise((r) => setTimeout(r, 780));

      // 3. Wrap the chosen woven cloth hardcover over the closed signature (progressPct: 98%)
      bindingCraftRef.current.targetProgress = 0.94;
      targetTRef.current = 0.86;
      setBindingCraft((prev) => ({
        ...prev,
        phase: 'binding',
        progressPct: 98,
        statusText: `Einband „${activeBinding.name}“ wird bezogen…`,
        subText: 'Der Buchblock wird in deinen Leineneinband gebunden',
        spreadPreview: null,
        currentCard: null,
      }));
      await new Promise((r) => setTimeout(r, 850));

      // 4. Emboss title onto the wrapped cloth cover & settle onto the 3/4 travertine coffee table (progressPct: 100%)
      bindingCraftRef.current.targetProgress = 1.0;
      targetTRef.current = STAGE_T[3];
      setCurrentSpreadIdx(0);
      setViewMode('spread');
      setBindingCraft((prev) => ({
        ...prev,
        phase: 'embossing',
        progressPct: 100,
        statusText: 'Titel wird geprägt & das Buch auf den Tisch gelegt…',
        subText: `${storyTitle || 'Ohne Titel'} · ${stageBRes.bestBook.stats.placed} kuratierte Tafeln`,
        spreadPreview: null,
        currentCard: null,
      }));

      await new Promise((r) => setTimeout(r, 1300));

      bindingCraftRef.current.active = false;
      setBindingCraft((prev) => ({ ...prev, active: false, phase: 'idle' }));
      setIsClassifying(false);

      const nextUnlock = Math.max(unlockedStageRef.current, 3);
      unlockedStageRef.current = nextUnlock;
      setUnlockedStage(nextUnlock);
      setGateHint('Alle Schritte freigeschaltet · Scrolle frei oder klicke das Buch zum Öffnen');
      showToast('Buch gebunden & bereit auf dem Tisch.', 'success');
    } else {
      bindingCraftRef.current.active = false;
      setBindingCraft((prev) => ({ ...prev, active: false, phase: 'idle' }));
      setIsClassifying(false);
      targetTRef.current = STAGE_T[2];
    }
  };

  const handleExportJSON = () => {
    const exportObj = {
      exportedAt: new Date().toISOString(),
      storyTitle,
      engineMode,
      schema: { layer1: LAYER_1_QUESTIONS, layer2: layer2Questions },
      bookConfig,
      chapterSummary: compiledBook.chapterSummary,
      stats: compiledBook.stats,
      spreads: compiledBook.spreads.map((s) => ({
        ...s,
        photos: s.photos?.map((p) => ({ id: p.id, name: p.name, meta: p.meta })),
        left: s.left
          ? { ...s.left, photos: s.left.photos.map((p) => ({ id: p.id, name: p.name, meta: p.meta })) }
          : undefined,
        right: s.right
          ? { ...s.right, photos: s.right.photos.map((p) => ({ id: p.id, name: p.name, meta: p.meta })) }
          : undefined,
      })),
    };
    const blob = new Blob([JSON.stringify(exportObj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `folio-${storyTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Buch-Layout als JSON exportiert.', 'success');
  };

  const rawDecisionsPayload = useMemo(() => {
    return JSON.stringify(
      {
        model: 'gemini-decision-1',
        input: [
          {
            type: 'image',
            data: '<base64_jpeg_768px_no_prefix>',
            mime_type: 'image/jpeg',
            resolution: 'low',
          },
        ],
        questions: activeQuestions,
      },
      null,
      2
    );
  }, [activeQuestions]);

  const inspectedPhoto = useMemo(
    () => photos.find((p) => p.id === inspectedPhotoId) || null,
    [photos, inspectedPhotoId]
  );

  const estimatedBatchDecisions = useMemo(() => {
    const perPhotoTokens = estimateDecisionsInputTokens(activeQuestions);
    const totalTokens = perPhotoTokens * photos.length;
    return {
      perPhotoTokens,
      totalTokens,
      totalCostUsd: calculateTokenCost('decisions', totalTokens, 0),
    };
  }, [activeQuestions, photos.length]);

  const storyChaptersList = useMemo(() => {
    const criteria = layer2Questions?.story_chapter?.criteria || {};
    return Object.entries(criteria)
      .filter(([k]) => k !== 'other')
      .map(([key, desc]) => ({ key, label: formatChapterLabel(key), desc }));
  }, [layer2Questions]);

  // Select up to 10 evenly distributed photos for the radial loose-print scatter around the evolving book
  const scatteredPrints = useMemo(() => {
    if (photos.length === 0) return [];
    const maxSlots = SCATTER_VECTORS.length;
    if (photos.length <= maxSlots) return photos;
    const step = photos.length / maxSlots;
    return Array.from({ length: maxSlots }, (_, i) => photos[Math.floor(i * step)]);
  }, [photos]);

  const coverPhoto =
    compiledBook.spreads[0]?.photos?.[0] ||
    compiledBook.spreads[0]?.left?.photos?.[0] ||
    photos[0] ||
    null;

  // ============================================================================
  // RENDER HELPERS FOR FULL-SCREEN READER & EDITORIAL HARDCOVER
  // ============================================================================
  const renderPageSlot = (page, pageNum) => {
    if (!page) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center bg-[#FAF8F4] text-[#B5B0A8] p-6 select-none">
          <div className="w-8 h-px bg-[#DFDBD3] mb-3" />
          <span className="font-serif italic text-xs tracking-wide">Kapitelpause</span>
          <span className="text-[10px] mt-1 tracking-widest uppercase">{pageNum}</span>
        </div>
      );
    }

    const chapterLabel = formatChapterLabel(page.chapter);
    const isBleed = page.template === 'fullPage' && page.styleVariant === 'bleed' && page.photos[0];

    if (isBleed) {
      return (
        <div className="relative w-full h-full bg-[#1C1917] overflow-hidden select-none">
          <img
            src={page.photos[0].dataUrl}
            alt={page.photos[0].name}
            className="w-full h-full object-cover"
            style={{ objectPosition: page.photos[0].meta.objectPosition || '50% 50%' }}
          />
          <span className="pointer-events-none absolute bottom-3 right-3.5 px-2 py-0.5 rounded-full bg-black/40 backdrop-blur-xs font-serif text-[10px] text-white/90">
            {pageNum}
          </span>
          {showArtDirectorOverlay && (
            <div className="absolute bottom-2 left-2 right-12 bg-[#1C1917]/80 backdrop-blur-xs text-white text-[10px] px-2.5 py-1.5 rounded">
              <div className="font-medium truncate">{page.photos[0].name}</div>
              <div className="text-[#E7E5E0] text-[9px]">{page.placementReason}</div>
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="relative w-full h-full bg-[#FCFBF8] flex flex-col justify-between p-4 sm:p-6 md:p-8 select-none">
        <div
          className="pointer-events-none absolute inset-0 opacity-35 mix-blend-multiply"
          style={{
            backgroundImage: 'url(/atelier/paper-grain-tile.webp)',
            backgroundSize: '360px 360px',
          }}
        />
        <div className="relative z-10 flex items-center justify-between text-[9px] sm:text-[10px] tracking-[0.18em] uppercase text-[#8A847C] mb-2">
          <span className="truncate">{chapterLabel}</span>
          <span className="shrink-0 ml-2 opacity-75">
            {page.template === 'fourUp'
              ? 'Details'
              : page.template === 'threeUp'
              ? 'Trio'
              : page.template === 'twoUp'
              ? 'Diptychon'
              : page.styleVariant === 'quietSolo'
              ? 'Studie'
              : 'Tafel'}
          </span>
        </div>

        <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center">
          {page.template === 'fullPage' && page.photos[0] && (
            <div
              className={`relative overflow-hidden rounded-[2px] bg-[#EFECE5] ${
                page.styleVariant === 'quietSolo'
                  ? page.photos[0].aspect === 'landscape'
                    ? 'w-[84%] aspect-[4/3] shadow-xs'
                    : 'w-[72%] aspect-[4/5] shadow-xs'
                  : 'w-full h-full'
              }`}
            >
              <img
                src={page.photos[0].dataUrl}
                alt={page.photos[0].name}
                className="w-full h-full object-cover"
                style={{ objectPosition: page.photos[0].meta.objectPosition || '50% 50%' }}
              />
              {showArtDirectorOverlay && (
                <div className="absolute bottom-2 left-2 right-2 bg-[#1C1917]/80 backdrop-blur-xs text-white text-[10px] px-2.5 py-1.5 rounded">
                  <div className="font-medium truncate">{page.photos[0].name}</div>
                  <div className="text-[#E7E5E0] text-[9px]">
                    Komposition {page.photos[0].meta.compScore}/3 • Geschichte {page.photos[0].meta.impScore}/3 • Fokus{' '}
                    {page.photos[0].meta.objectPosition}
                  </div>
                </div>
              )}
            </div>
          )}

          {page.template === 'threeUp' && (
            page.layoutDir === 'leftHero' ? (
              <div className="w-full h-full grid grid-cols-[1.35fr_1fr] gap-2.5 sm:gap-3">
                {page.photos[0] && (
                  <div className="relative w-full h-full overflow-hidden rounded-[2px] bg-[#EFECE5]">
                    <img
                      src={page.photos[0].dataUrl}
                      alt={page.photos[0].name}
                      className="w-full h-full object-cover"
                      style={{ objectPosition: page.photos[0].meta.objectPosition || '50% 50%' }}
                    />
                  </div>
                )}
                <div className="grid grid-rows-2 gap-2.5 sm:gap-3 min-h-0">
                  {page.photos.slice(1, 3).map((p) => (
                    <div key={p.id} className="relative w-full h-full overflow-hidden rounded-[2px] bg-[#EFECE5]">
                      <img
                        src={p.dataUrl}
                        alt={p.name}
                        className="w-full h-full object-cover"
                        style={{ objectPosition: p.meta.objectPosition || '50% 50%' }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="w-full h-full grid grid-rows-[1.35fr_1fr] gap-2.5 sm:gap-3">
                {page.photos[0] && (
                  <div className="relative w-full h-full overflow-hidden rounded-[2px] bg-[#EFECE5]">
                    <img
                      src={page.photos[0].dataUrl}
                      alt={page.photos[0].name}
                      className="w-full h-full object-cover"
                      style={{ objectPosition: page.photos[0].meta.objectPosition || '50% 50%' }}
                    />
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2.5 sm:gap-3 min-h-0">
                  {page.photos.slice(1, 3).map((p) => (
                    <div key={p.id} className="relative w-full h-full overflow-hidden rounded-[2px] bg-[#EFECE5]">
                      <img
                        src={p.dataUrl}
                        alt={p.name}
                        className="w-full h-full object-cover"
                        style={{ objectPosition: p.meta.objectPosition || '50% 50%' }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )
          )}

          {page.template === 'twoUp' && (
            <div
              className={`w-full ${
                page.layoutDir === 'mattedDiptych'
                  ? 'my-auto grid grid-cols-2 gap-3 sm:gap-4 items-center'
                  : `h-full grid gap-2.5 sm:gap-3.5 ${
                      page.layoutDir === 'sideBySide' ? 'grid-cols-2' : 'grid-rows-2'
                    }`
              }`}
            >
              {page.photos.slice(0, 2).map((p) => (
                <div
                  key={p.id}
                  className={`relative w-full overflow-hidden rounded-[2px] bg-[#EFECE5] ${
                    page.layoutDir === 'mattedDiptych' ? 'aspect-[3/4] shadow-xs' : 'h-full'
                  }`}
                >
                  <img
                    src={p.dataUrl}
                    alt={p.name}
                    className="w-full h-full object-cover"
                    style={{ objectPosition: p.meta.objectPosition || '50% 50%' }}
                  />
                  {showArtDirectorOverlay && (
                    <div className="absolute bottom-1.5 left-1.5 right-1.5 bg-[#1C1917]/80 text-white text-[9px] px-2 py-1 rounded truncate">
                      {p.meta.shotScale.replace(/_/g, ' ')} • Fokus {p.meta.objectPosition}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {page.template === 'fourUp' && (
            <div className="w-full h-full grid grid-cols-2 grid-rows-2 gap-2 sm:gap-3">
              {page.photos.slice(0, 4).map((p) => (
                <div key={p.id} className="relative w-full h-full overflow-hidden rounded-[2px] bg-[#EFECE5]">
                  <img
                    src={p.dataUrl}
                    alt={p.name}
                    className="w-full h-full object-cover"
                    style={{ objectPosition: p.meta.objectPosition || '50% 50%' }}
                  />
                  {showArtDirectorOverlay && (
                    <div className="absolute bottom-1 left-1 right-1 bg-[#1C1917]/75 text-white text-[9px] px-1.5 py-0.5 rounded truncate">
                      {p.meta.compScore}/3 • {p.meta.objectPosition}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="relative z-10 mt-2 flex items-center justify-between text-[10px] text-[#8A847C]">
          <span className="truncate max-w-[82%] italic">
            {showArtDirectorOverlay ? page.placementReason : ''}
          </span>
          <span className="font-serif text-[11px] text-[#57534E]">{pageNum}</span>
        </div>
      </div>
    );
  };

  const renderLayoutGlyph = (key) => {
    if (key === 'twoPageSpread') {
      return (
        <span className="relative inline-flex w-5 h-3.5 rounded-[2px] border border-current overflow-hidden">
          <span className="w-full h-full bg-current opacity-30" />
          <span className="absolute inset-y-0 left-1/2 w-px bg-current opacity-60" />
        </span>
      );
    }
    if (key === 'fullPage') {
      return (
        <span className="inline-flex w-5 h-3.5 gap-[2px]">
          <span className="flex-1 rounded-[1.5px] border border-current bg-current/25" />
          <span className="flex-1 rounded-[1.5px] border border-current bg-current/25" />
        </span>
      );
    }
    if (key === 'twoUp') {
      return (
        <span className="inline-flex flex-col w-3.5 h-3.5 gap-[2px]">
          <span className="flex-1 rounded-[1px] border border-current bg-current/25" />
          <span className="flex-1 rounded-[1px] border border-current bg-current/25" />
        </span>
      );
    }
    if (key === 'threeUp') {
      return (
        <span className="grid grid-rows-[1.2fr_1fr] w-3.5 h-3.5 gap-[1.5px]">
          <span className="rounded-[1px] border border-current bg-current/25" />
          <span className="grid grid-cols-2 gap-[1.5px]">
            <span className="rounded-[1px] border border-current bg-current/25" />
            <span className="rounded-[1px] border border-current bg-current/25" />
          </span>
        </span>
      );
    }
    return (
      <span className="grid grid-cols-2 grid-rows-2 w-3.5 h-3.5 gap-[2px]">
        <span className="rounded-[1px] border border-current bg-current/25" />
        <span className="rounded-[1px] border border-current bg-current/25" />
        <span className="rounded-[1px] border border-current bg-current/25" />
        <span className="rounded-[1px] border border-current bg-current/25" />
      </span>
    );
  };

  const renderEditorialHardcoverContent = ({
    binding = activeBinding,
    onOpen = null,
    compact = false,
    craftPhase = null,
    in3DModel = false,
  } = {}) => {
    const isBound = compiledBook.spreads.length > 0;
    const rawTitle = (storyTitle || 'Ohne Titel').trim();
    const words = rawTitle.split(/\s+/).filter(Boolean);
    const yearStr = String(new Date().getFullYear());
    const isWrapping = craftPhase === 'wrapping' || craftPhase === 'binding';
    const isEmbossing = craftPhase === 'embossing';
    const hideTitleUntilEmboss =
      craftPhase === 'gathering' ||
      craftPhase === 'curating' ||
      craftPhase === 'folding' ||
      craftPhase === 'composing' ||
      isWrapping;

    const textRevealStyle = {
      opacity: hideTitleUntilEmboss ? 0 : 1,
      transform: hideTitleUntilEmboss ? 'translateY(6px)' : 'translateY(0)',
      transition: 'opacity 700ms ease, transform 700ms cubic-bezier(0.22, 1, 0.36, 1)',
    };

    const photoRevealStyle = {
      opacity: isWrapping ? 0.92 : hideTitleUntilEmboss ? 0 : 1,
      transform: isWrapping ? 'scale(1.03)' : 'scale(1)',
      transition: 'opacity 700ms ease, transform 700ms cubic-bezier(0.22, 1, 0.36, 1)',
    };

    const placeholderPlate = (
      <div
        className="w-full h-full flex items-center justify-center"
        style={{
          background:
            'linear-gradient(145deg, rgba(255,255,255,0.22) 0%, rgba(0,0,0,0.08) 100%)',
        }}
      >
        <div className="w-6 h-6 rounded-full border border-current opacity-20" />
      </div>
    );

    const renderCoverImage = (extraClass = '') =>
      coverPhoto ? (
        <div className="relative w-full h-full">
          <img
            src={coverPhoto.dataUrl}
            alt=""
            className={`w-full h-full object-cover ${extraClass}`}
            style={{
              objectPosition: coverPhoto.meta?.objectPosition || '50% 50%',
              filter: in3DModel ? 'contrast(0.93) saturate(0.90) brightness(0.98)' : undefined,
            }}
          />
          {in3DModel && (
            <div
              className="pointer-events-none absolute inset-0 mix-blend-multiply opacity-20"
              style={{
                backgroundImage: 'url(/atelier/paper-grain-tile.webp)',
                backgroundSize: '200px 200px',
              }}
            />
          )}
        </div>
      ) : (
        placeholderPlate
      );

    // Split title into 2–3 poetic lines for the Vermilion Window template (avoiding 1-2 letter orphans)
    const vermilionLines = (() => {
      if (words.length <= 1) return [rawTitle.toLowerCase(), '', ''];
      if (words.length === 2) return [words[0].toLowerCase(), words[1].toLowerCase(), ''];
      if (words.length === 3 && words[0].length <= 3) {
        return [`${words[0]} ${words[1]}`.toLowerCase(), words[2].toLowerCase(), ''];
      }
      const third = Math.ceil(words.length / 3);
      return [
        words.slice(0, third).join(' ').toLowerCase(),
        words.slice(third, third * 2).join(' ').toLowerCase(),
        words.slice(third * 2).join(' ').toLowerCase(),
      ];
    })();

    // Stacked lines for Cobalt Archival
    const archivalLines = (() => {
      if (words.length <= 3) return words;
      const mid = Math.ceil(words.length / 3);
      return [
        words.slice(0, mid).join(' '),
        words.slice(mid, mid * 2).join(' '),
        words.slice(mid * 2).join(' '),
      ].filter(Boolean);
    })();

    const firstChapterLabel = storyChaptersList[0]?.label || 'Folio-Ausgabe';
    const editionMeta = isBound
      ? `${compiledBook.spreads.length} Doppelseiten`
      : `${storyChaptersList.length} Kapitel`;

    return (
      <div
        onClick={onOpen || undefined}
        className={`relative w-full h-full rounded-r-[7px] rounded-l-[3px] overflow-hidden select-none transition-colors duration-300 ${
          onOpen ? 'cursor-pointer group' : ''
        }`}
        style={{
          backgroundColor: binding.coverBg,
          color: binding.coverText,
          boxShadow: in3DModel
            ? 'inset 0 1px 0 rgba(255,250,240,0.09), inset 0 -1px 0 rgba(28,20,12,0.16), inset 1px 0 0 rgba(255,250,240,0.06)'
            : '24px 34px 60px -14px rgba(36,26,16,0.48), 6px 10px 22px -6px rgba(36,26,16,0.24), inset 0 1px 0 rgba(255,255,255,0.20)',
        }}
      >
        {/* True Matte Uncoated Woven Linen Bookcloth (Multiply micro-weave + soft cotton grain, zero plastic gloss) */}
        <div
          className="pointer-events-none absolute inset-0 mix-blend-multiply"
          style={{
            opacity: Math.min(0.36, (binding.clothOpacity ?? 0.38) * 0.88),
            backgroundImage: 'url(/atelier/book-cloth-texture.webp)',
            backgroundSize: '136px 136px',
          }}
        />
        <div
          className="pointer-events-none absolute inset-0 mix-blend-soft-light"
          style={{
            opacity: Math.min(0.22, (binding.clothOpacity ?? 0.35) * 0.55),
            backgroundImage: 'url(/atelier/paper-grain-tile.webp)',
            backgroundSize: '180px 180px',
          }}
        />
        {/* Velvety Diffuse Golden-Hour Ambient Falloff (No Glossy Specular Highlight) */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(128deg, rgba(255,247,232,0.09) 0%, rgba(255,245,228,0.02) 38%, rgba(40,28,16,0.04) 68%, rgba(34,24,14,0.14) 100%)',
          }}
        />
        {/* Subtle Warm Candlelight Grazing the Upper-Right Corner */}
        {in3DModel && (
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 96% 10%, rgba(255,204,132,0.11) 0%, rgba(255,204,132,0) 44%)',
            }}
          />
        )}
        {/* Embossing foil/deboss sheen sweep when title is pressed onto cloth */}
        {isEmbossing && (
          <div
            className="emboss-sheen pointer-events-none absolute inset-y-0 left-0 w-1/2 z-20"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, rgba(255,248,235,0.45) 50%, transparent 100%)',
            }}
          />
        )}
        {/* Realistic Matte Linen French Groove (Soft Cloth Hinge Crease) */}
        <div
          className="pointer-events-none absolute inset-y-0 left-0 w-6 sm:w-7 z-20"
          style={{
            background: `linear-gradient(90deg, ${binding.spine} 0%, ${binding.spine}DC 44%, rgba(28,20,12,0.22) 64%, rgba(255,248,238,0.13) 76%, rgba(28,20,12,0.05) 86%, transparent 100%)`,
          }}
        />

        {/* ================================================================
            TEMPLATE 1: IVORY PLATE (Centered Serif + Flush Plate + Italic Meta)
           ================================================================ */}
        {binding.id === 'ivory' && (
          <div className="relative z-10 w-full h-full pl-9 pr-5 py-6 flex flex-col items-center justify-center">
            <div className="w-[64%] flex flex-col items-stretch">
              <h2
                className={`font-editorial uppercase text-center leading-[1.08] tracking-[0.04em] mb-2 line-clamp-2 ${
                  rawTitle.length > 22
                    ? compact ? 'text-[14px] sm:text-[16px]' : 'text-[17px] sm:text-[19px]'
                    : compact ? 'text-[18px] sm:text-[21px]' : 'text-[22px] sm:text-[25px]'
                }`}
                style={textRevealStyle}
              >
                {rawTitle}
              </h2>

              <div
                className="w-full aspect-[4/5] overflow-hidden bg-[#DCD6CB] shadow-[0_2px_10px_rgba(35,32,29,0.12)]"
                style={photoRevealStyle}
              >
                {renderCoverImage()}
              </div>

              <div
                className="mt-2 flex items-baseline justify-between gap-2 font-editorial text-[10px] sm:text-[11px] opacity-85"
                style={textRevealStyle}
              >
                <span className="italic capitalize truncate">{firstChapterLabel}</span>
                <span className="shrink-0 tracking-[0.04em]">{yearStr}</span>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================
            TEMPLATE 2: VERMILION WINDOW (Debossed Upper-Right Window + Poetic Serif)
           ================================================================ */}
        {binding.id === 'vermilion' && (
          <div className="relative z-10 w-full h-full pl-8 pr-5 py-5">
            {/* Poetic Top Fragment (aligned to left edge of recessed window) */}
            <div
              className="absolute top-[10.5%] left-[44%] right-[9%] font-editorial font-medium text-[12.5px] sm:text-[14px] tracking-[0.02em] leading-tight truncate"
              style={textRevealStyle}
            >
              {vermilionLines[0]}
            </div>

            {/* Poetic Left Fragment */}
            {vermilionLines[1] && (
              <div
                className="absolute top-[25%] left-[12%] max-w-[29%] font-editorial font-medium text-[12.5px] sm:text-[14px] tracking-[0.02em] leading-snug"
                style={textRevealStyle}
              >
                {vermilionLines[1]}
              </div>
            )}

            {/* Recessed Die-Cut Board Window */}
            <div
              className="absolute top-[17.5%] right-[9.5%] w-[46.5%] aspect-[4/5] p-[2px] rounded-[1px]"
              style={{
                ...photoRevealStyle,
                backgroundColor: '#9E381E',
                boxShadow:
                  'inset 2px 3px 6px rgba(56,14,4,0.55), inset -1px -1px 2px rgba(255,214,190,0.35), 1px 1px 0 rgba(255,220,196,0.28)',
              }}
            >
              <div className="relative w-full h-full overflow-hidden bg-[#2A2522]">
                {renderCoverImage()}
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    boxShadow: 'inset 2px 3px 7px rgba(0,0,0,0.38)',
                  }}
                />
              </div>
            </div>

            {/* Poetic Lower Fragment */}
            {vermilionLines[2] && (
              <div
                className="absolute top-[69%] left-[44%] right-[9%] font-editorial text-[12px] sm:text-[13.5px] tracking-[0.02em] leading-snug line-clamp-2"
                style={textRevealStyle}
              >
                {vermilionLines[2]}
              </div>
            )}

            {/* Bottom-Right Subtle Edition Signature */}
            <div
              className="absolute bottom-[6%] right-[9.5%] font-editorial text-[11px] sm:text-[12px] tracking-[0.02em] opacity-90"
              style={textRevealStyle}
            >
              Folio · {yearStr}
            </div>
          </div>
        )}

        {/* ================================================================
            TEMPLATE 3: ESPRESSO INDEX (Top-Left Title + Numbered Chapters + Lower Plate)
           ================================================================ */}
        {binding.id === 'index' && (
          <div className="relative z-10 w-full h-full pl-9 pr-5 py-6 flex flex-col justify-between">
            {/* Upper Row: Title Left + Live Numbered Chapter Index Right */}
            <div className="flex items-start justify-between gap-3 pt-1" style={textRevealStyle}>
              <h2
                className={`font-normal tracking-[0.01em] leading-[1.25] max-w-[48%] line-clamp-3 ${
                  compact ? 'text-[12px] sm:text-[13.5px]' : 'text-[14px] sm:text-[16px]'
                }`}
              >
                {rawTitle}
              </h2>

              <ol className="shrink-0 max-w-[47%] space-y-[3px] text-[9.5px] sm:text-[10.5px] leading-tight">
                {(storyChaptersList.length > 0
                  ? storyChaptersList.slice(0, 7)
                  : [{ key: '1', label: 'Einleitung' }]
                ).map((ch, i) => (
                  <li key={ch.key} className="flex items-baseline gap-1.5">
                    <span className="text-[7.5px] opacity-65 font-mono">({i + 1})</span>
                    <span className="capitalize truncate">{ch.label}</span>
                  </li>
                ))}
              </ol>
            </div>

            {/* Lower-Left Portrait Plate + Quiet Serif Caption */}
            <div className="w-[46%] pb-0.5">
              <div
                className="w-full aspect-[4/5] overflow-hidden bg-[#35302D] shadow-md"
                style={photoRevealStyle}
              >
                {renderCoverImage()}
              </div>
              <div
                className="mt-2 font-editorial text-[10px] sm:text-[11px] tracking-[0.02em] opacity-92 truncate"
                style={textRevealStyle}
              >
                {editionMeta} · {yearStr}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================
            TEMPLATE 4: BLUE ARCHIVAL (Stacked Sans Top + Cream-Matted Frame + Year)
           ================================================================ */}
        {binding.id === 'cobalt' && (
          <div className="relative z-10 w-full h-full pl-9 pr-5 py-6 flex flex-col items-center justify-between">
            {/* Tiny Stacked Uppercase Sans Title */}
            <div
              className="pt-1 text-center uppercase font-medium tracking-[0.14em] leading-[1.35] text-[9px] sm:text-[10px] max-w-[78%]"
              style={textRevealStyle}
            >
              {archivalLines.slice(0, 3).map((line, i) => (
                <div key={i} className="truncate">
                  {line}
                </div>
              ))}
            </div>

            {/* Centered Archival Cream-Matted Portrait Frame */}
            <div
              className="w-[54%] bg-[#F2EFE6] p-[5px] sm:p-[6px] shadow-[0_8px_20px_rgba(20,34,66,0.28)]"
              style={photoRevealStyle}
            >
              <div className="w-full aspect-[4/5] overflow-hidden bg-[#DDD8CE]">
                {renderCoverImage()}
              </div>
            </div>

            {/* Bottom-Center Year */}
            <div
              className="pb-1 text-[9px] sm:text-[10px] font-medium tracking-[0.16em] opacity-90"
              style={textRevealStyle}
            >
              {yearStr}
            </div>
          </div>
        )}

        {/* ================================================================
            TEMPLATE 5: SKY ATELIER (Quiet Upper-Left Eyebrow + Upper-Right Plate + Script)
           ================================================================ */}
        {binding.id === 'coastal' && (
          <div className="relative z-10 w-full h-full pl-9 pr-5 py-6 flex flex-col justify-between">
            {/* Top Row: Quiet Eyebrow Left + Crisp Portrait Plate Right */}
            <div className="flex items-start justify-between gap-3 pt-1">
              <div
                className="text-[10px] sm:text-[11px] tracking-[0.03em] opacity-85 max-w-[46%] capitalize leading-snug"
                style={textRevealStyle}
              >
                {firstChapterLabel}
                <div className="text-[8.5px] opacity-65 mt-0.5">{yearStr}</div>
              </div>

              <div
                className="w-[41%] aspect-[4/5] overflow-hidden bg-[#9BB6CA] shadow-[0_4px_14px_rgba(32,58,94,0.16)]"
                style={photoRevealStyle}
              >
                {renderCoverImage()}
              </div>
            </div>

            {/* Bottom Sweeping Calligraphic Script Display Title */}
            <div className="pb-1 text-center px-1" style={textRevealStyle}>
              <h2
                className={`font-script font-normal leading-[1.08] line-clamp-2 ${
                  rawTitle.length > 24
                    ? compact ? 'text-[24px] sm:text-[28px]' : 'text-[28px] sm:text-[34px]'
                    : rawTitle.length > 14
                    ? compact ? 'text-[30px] sm:text-[34px]' : 'text-[36px] sm:text-[42px]'
                    : compact ? 'text-[36px] sm:text-[42px]' : 'text-[42px] sm:text-[48px]'
                }`}
              >
                {rawTitle}
              </h2>
            </div>
          </div>
        )}

        {/* Quiet Hover-Only Open Cue (keeps every cover museum-clean until hovered) */}
        {onOpen && (
          <div className="pointer-events-none absolute bottom-3 right-3 z-20 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#1C1917]/75 backdrop-blur-xs text-[#FAF8F4] font-mono text-[9px] tracking-[0.16em] uppercase shadow-md">
              <span>{isBound ? 'Buch öffnen' : 'Zuerst binden'}</span>
              <ChevronRight className="w-2.5 h-2.5" />
            </span>
          </div>
        )}
      </div>
    );
  };

  const renderSpreadCanvas = (spread, idx) => {
    if (!spread) return null;
    const leftPageNum = idx * 2 + 1;
    const rightPageNum = idx * 2 + 2;
    const total = Math.max(1, compiledBook.spreads.length);
    const leftStackPx = Math.max(3, Math.round(((idx + 1) / total) * 11));
    const rightStackPx = Math.max(3, Math.round(((total - idx) / total) * 11));

    return (
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="relative w-full p-[7px] sm:p-[10px] rounded-[8px] shadow-2xl transition-colors duration-300"
        style={{ backgroundColor: activeBinding.coverBg }}
      >
        <div
          className="pointer-events-none hidden sm:block absolute inset-y-[10px] rounded-l-[2px] border-y border-l border-[#D5CFC4]"
          style={{
            left: `${10 - leftStackPx}px`,
            width: `${leftStackPx}px`,
            background:
              'repeating-linear-gradient(90deg, #FAF8F4 0px, #FAF8F4 1.5px, #E4DFD5 1.5px, #E4DFD5 3px)',
          }}
        />
        <div
          className="pointer-events-none hidden sm:block absolute inset-y-[10px] rounded-r-[2px] border-y border-r border-[#D5CFC4]"
          style={{
            right: `${10 - rightStackPx}px`,
            width: `${rightStackPx}px`,
            background:
              'repeating-linear-gradient(90deg, #FAF8F4 0px, #FAF8F4 1.5px, #E4DFD5 1.5px, #E4DFD5 3px)',
          }}
        />

        <div
          className="relative w-full bg-[#FCFBF8] rounded-[3px] overflow-hidden flex border border-[#DDD8CE]"
          style={{ aspectRatio: String(activeBinding.spreadRatio || 1.6) }}
        >
          {spread.type === 'twoPageSpread' && spread.photos[0] ? (
            <div className="relative w-full h-full">
              <img
                src={spread.photos[0].dataUrl}
                alt={spread.photos[0].name}
                className="w-full h-full object-cover"
                style={{ objectPosition: spread.photos[0].meta.objectPosition || '50% 50%' }}
              />
              <div
                className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-12"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.16) 47%, rgba(0,0,0,0.28) 50%, rgba(0,0,0,0.14) 53%, rgba(0,0,0,0) 100%)',
                }}
              />
              {showArtDirectorOverlay && (
                <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between bg-[#1C1917]/80 backdrop-blur-xs text-white px-4 py-2 rounded-lg text-xs">
                  <div className="min-w-0 pr-3">
                    <span className="uppercase tracking-wider text-[10px] text-[#E5B278] font-medium">
                      Panorama • {formatChapterLabel(spread.chapter)}
                    </span>
                    <div className="truncate mt-0.5 text-[11px]">{spread.placementReason}</div>
                  </div>
                  <span className="font-serif text-xs shrink-0 opacity-80">
                    {leftPageNum}–{rightPageNum}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="w-1/2 h-full relative">{renderPageSlot(spread.left, leftPageNum)}</div>
              <div className="w-1/2 h-full relative">{renderPageSlot(spread.right, rightPageNum)}</div>
              <div
                className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-10"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.07) 44%, rgba(0,0,0,0.18) 50%, rgba(0,0,0,0.07) 56%, rgba(0,0,0,0) 100%)',
                }}
              />
            </>
          )}

          {/* Direct Click-to-Turn Left / Right Zones */}
          <button
            type="button"
            onClick={() => setCurrentSpreadIdx((i) => Math.max(-1, i - 1))}
            disabled={idx <= -1}
            aria-label="Vorherige Doppelseite"
            className="absolute inset-y-0 left-0 w-1/4 z-10 cursor-w-resize disabled:cursor-default focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setCurrentSpreadIdx((i) => Math.min(compiledBook.spreads.length - 1, i + 1))}
            disabled={idx >= compiledBook.spreads.length - 1}
            aria-label="Nächste Doppelseite"
            className="absolute inset-y-0 right-0 w-1/4 z-10 cursor-e-resize disabled:cursor-default focus:outline-none"
          />
        </div>
      </div>
    );
  };

  // ============================================================================
  // MAIN RENDER — SINGLE PINNED 100VH PHOTOGRAPHIC 2.5D EVOLVING STAGE
  // ============================================================================
  const activeSpreadIdxSafe = Math.max(0, Math.min(Math.max(0, compiledBook.spreads.length - 1), currentSpreadIdx));

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDragActive) setIsDragActive(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragActive(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragActive(false);
        handleFileUpload(e.dataTransfer.files);
      }}
      className="fixed inset-0 w-screen h-screen overflow-hidden text-[#23201D] select-none"
      style={{ perspective: '1400px' }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&family=Pinyon+Script&family=Playfair+Display:ital,wght@0,400;0,500;0,600;1,400&display=swap');
        body { font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif; }
        .font-serif { font-family: 'Playfair Display', Georgia, serif; }
        .font-editorial { font-family: 'Cormorant Garamond', 'Playfair Display', Georgia, serif; }
        .font-script { font-family: 'Pinyon Script', 'Cormorant Garamond', Georgia, serif; }
        .font-mono { font-family: 'JetBrains Mono', ui-monospace, monospace; }
      `}</style>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => handleFileUpload(e.target.files)}
      />

      {/* ====================================================================
          UNIFIED 4-STAGE WEBGL 2.5D DEPTH-DISPLACED PARALLAX & MORPHING SCENE
          Seamlessly morphs Stage 01 (Raw) -> Stage 02 (Editing Desk) -> Stage 03 (Bookbinder) -> Stage 04 (Home)
          Falls back cleanly to legacy CSS surfaces if WebGL is unavailable.
         ==================================================================== */}
      <Stage4ParallaxCanvas motionRef={stage4MotionRef} onReady={handleStage4WebglReady} />

      <div
        ref={surfConcreteRef}
        className="pointer-events-none absolute -inset-10 bg-cover bg-center will-change-transform"
        style={{ backgroundImage: 'url(/atelier/concrete-plaster-bg.webp)', opacity: 1, display: stage4WebglReady ? 'none' : undefined }}
      />
      <div
        ref={surfStudioRef}
        className="pointer-events-none absolute -inset-10 bg-cover bg-center will-change-transform"
        style={{ backgroundImage: 'url(/atelier/studio-table-surface.webp)', opacity: 0, display: stage4WebglReady ? 'none' : undefined }}
      />

      <div
        ref={surfRoomRef}
        className="pointer-events-none absolute -inset-10 bg-cover bg-center will-change-transform"
        style={{ backgroundImage: 'url(/atelier/stage4-room-bg.jpg)', opacity: 0, display: stage4WebglReady ? 'none' : undefined }}
      />
      <div
        ref={surfTableRef}
        className="pointer-events-none absolute -inset-10 bg-cover bg-center will-change-transform"
        style={{ backgroundImage: 'url(/atelier/stage4-table-surface.webp)', opacity: 0, display: stage4WebglReady ? 'none' : undefined }}
      />
      <div
        ref={stage4TrayRef}
        className="pointer-events-none absolute -inset-10 z-[12] bg-cover bg-center will-change-transform"
        style={{ backgroundImage: 'url(/atelier/stage4-tray-prop.webp)', opacity: 0, display: stage4WebglReady ? 'none' : undefined }}
      />
      <div
        ref={stage4CandleRef}
        className="pointer-events-none absolute -inset-10 z-[13] bg-cover bg-center will-change-transform"
        style={{ backgroundImage: 'url(/atelier/stage4-candle-prop.webp)', opacity: 0, display: stage4WebglReady ? 'none' : undefined }}
      />

      {/* Subtle Warm Candle Glow Breathing Over the Zoomed-Out Candle Flame */}
      <div
        ref={candleGlowRef}
        className="pointer-events-none absolute top-[26%] right-[14%] w-40 h-40 z-[15] will-change-transform"
        style={{ opacity: 0 }}
      >
        <div
          className="candle-glow w-full h-full rounded-full blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(255,216,138,0.45) 0%, rgba(255,180,92,0.16) 46%, rgba(255,180,92,0) 76%)',
          }}
        />
      </div>

      {/* Foreground Atmosphere: Golden-Hour Sunbeams + Dappled Window Shadow Passing OVER All Objects */}
      <div
        ref={sunbeamsRef}
        className="pointer-events-none absolute -inset-10 z-[25] will-change-transform"
        style={{
          opacity: 0,
          mixBlendMode: 'soft-light',
          background:
            'linear-gradient(128deg, transparent 14%, rgba(255,236,198,0.28) 26%, transparent 38%, rgba(255,236,198,0.32) 50%, transparent 64%)',
        }}
      />
      <div
        ref={dappledShadowRef}
        className="pointer-events-none absolute -inset-10 z-[25] will-change-transform"
        style={{
          opacity: 0,
          mixBlendMode: 'multiply',
          background:
            'linear-gradient(128deg, rgba(64,46,30,0.26) 0%, rgba(64,46,30,0.03) 24%, rgba(64,46,30,0.16) 39%, rgba(64,46,30,0.02) 55%, rgba(64,46,30,0.24) 100%)',
        }}
      />

      {/* Drag-Over Luminous Cue */}
      {isDragActive && (
        <div className="pointer-events-none fixed inset-4 z-40 rounded-3xl border-2 border-dashed border-[#B86B4B] bg-[#FAF8F4]/35 backdrop-blur-[2px] flex items-center justify-center">
          <div className="px-6 py-3 rounded-full bg-[#23201D] text-[#FAF8F4] font-serif text-lg shadow-xl">
            Lege deine Fotos auf den Ateliertisch
          </div>
        </div>
      )}

      {/* ====================================================================
          LOOSE SINGLE MATTE PRINTS PLANE (STAGGERED ENTRANCE AROUND THE BOOK)
         ==================================================================== */}
      <div className="pointer-events-none absolute inset-0 z-10">
        {SCATTER_VECTORS.map((_, i) => {
          const photo = scatteredPrints[i] || null;
          const isCulled =
            photo?.answers &&
            (getNoulYesProb(photo.answers.is_unintentionally_blurry) >= bookConfig.cullThreshold ||
              getNoulYesProb(photo.answers.has_eyes_closed_or_awkward) >= bookConfig.cullThreshold);
          return (
            <button
              key={`loose-${i}`}
              ref={(el) => {
                loosePrintRefs.current[i] = el;
              }}
              type="button"
              onClick={() => photo && setInspectedPhotoId(photo.id)}
              title={photo ? photo.name : 'Warte auf Fotos'}
              className={`absolute left-[58%] top-[49%] w-28 sm:w-36 will-change-transform ${
                photo ? 'cursor-pointer' : 'cursor-default'
              }`}
              style={{ opacity: 0, pointerEvents: 'none' }}
            >
              <div
                key={photo ? photo.id : `empty-${i}`}
                className={`bg-[#FAF8F3] p-1 pb-2.5 rounded-[2px] border border-black/12 shadow-[4px_7px_12px_rgba(32,22,12,0.28)] transition-colors ${
                  photo ? 'print-land hover:border-[#23201D]' : ''
                }`}
                style={photo ? { animationDelay: `${i * 115}ms` } : undefined}
              >
                <div
                  className={`relative w-full aspect-[4/5] rounded-[1px] overflow-hidden bg-[#E7E3DA] ${
                    isCulled ? 'opacity-40' : ''
                  }`}
                >
                  {photo ? (
                    <>
                      <img
                        src={photo.dataUrl}
                        alt={photo.name}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                      {photo.status === 'processing' && (
                        <div className="absolute inset-0 bg-white/60 flex items-center justify-center">
                          <RefreshCw className="w-4 h-4 animate-spin text-[#23201D]" />
                        </div>
                      )}
                      {photo.status === 'done' && !isCulled && (
                        <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#4A6B5D] ring-2 ring-white" />
                      )}
                    </>
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-[#ECE8DF] to-[#DCD6CA]" />
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Separate Ground Cast Shadow Beneath the Evolving Book (True 3D Separation) */}
      <div
        ref={bookShadowRef}
        className="pointer-events-none absolute left-[58%] sm:left-[60%] top-[48%] rounded-lg blur-2xl z-10 will-change-transform transition-[width,height,margin] duration-500"
        style={{
          width: `${activeBinding.closedW || 340}px`,
          height: `${activeBinding.closedH || 425}px`,
          marginLeft: `${-(activeBinding.closedW || 340) / 2}px`,
          marginTop: `${-(activeBinding.closedH || 425) / 2}px`,
          opacity: 0.28,
          background: 'radial-gradient(ellipse at 50% 50%, rgba(30,20,10,0.62) 0%, rgba(30,20,10,0.28) 58%, transparent 82%)',
        }}
      />

      {/* ====================================================================
          THE ONE EVOLVING BOOK OBJECT (CENTER-RIGHT HERO ON PINNED STAGE)
         ==================================================================== */}
      <div
        ref={objectAnchorRef}
        className="absolute left-[58%] sm:left-[60%] top-[48%] z-20 will-change-transform"
        style={{ transformStyle: 'preserve-3d' }}
      >
        {/* Under-sheets (fanned cotton sheets that align tightly during Stage 3) */}
        {SHEET_SEEDS.map((_, idx) => (
          <div
            key={`sheet-${idx}`}
            ref={(el) => {
              sheetRefs.current[idx] = el;
            }}
            className="pointer-events-none absolute -ml-[135px] sm:-ml-[160px] -mt-[175px] sm:-mt-[205px] w-[270px] sm:w-[320px] h-[350px] sm:h-[410px] rounded-[2px] border border-black/10 will-change-transform"
            style={{
              backgroundColor: '#F4F1EA',
              backgroundImage: 'url(/atelier/paper-grain-tile.webp)',
              backgroundSize: '300px 300px',
              boxShadow: '10px 20px 36px rgba(25,22,18,0.16)',
            }}
          />
        ))}

        {/* Hinged 3D Unbound Cotton Signature (Replaces static image so it physically opens, turns pages, and folds closed!) */}
        <div
          ref={sheetTopRef}
          className="pointer-events-none absolute will-change-transform transition-[width,height,margin] duration-500"
          style={{
            width: `${activeBinding.closedW || 340}px`,
            height: `${activeBinding.closedH || 425}px`,
            marginLeft: `${-(activeBinding.closedW || 340) / 2}px`,
            marginTop: `${-(activeBinding.closedH || 425) / 2}px`,
            transform: 'translate3d(0, 0, 12px)',
            transformStyle: 'preserve-3d',
            filter: 'drop-shadow(12px 20px 28px rgba(25,22,18,0.20))',
          }}
        >
          {(() => {
            const renderMiniPage = (photosList, layout, headerLabel) => {
              if (!photosList || photosList.length === 0) {
                return (
                  <div className="w-full h-full flex items-center justify-center opacity-30">
                    <div className="w-10 h-px bg-[#8A847C]" />
                  </div>
                );
              }
              return (
                <div className="relative w-full h-full p-4 sm:p-5 flex flex-col justify-between">
                  {/* Whisper-subtle graphite editorial margin crop ticks */}
                  <span className="pointer-events-none absolute top-2.5 left-2.5 w-2 h-2 border-t border-l border-[#8A847C]/35" />
                  <span className="pointer-events-none absolute top-2.5 right-2.5 w-2 h-2 border-t border-r border-[#8A847C]/35" />
                  <span className="pointer-events-none absolute bottom-2.5 left-2.5 w-2 h-2 border-b border-l border-[#8A847C]/35" />
                  <span className="pointer-events-none absolute bottom-2.5 right-2.5 w-2 h-2 border-b border-r border-[#8A847C]/35" />
                  <div className="text-[7.5px] font-mono uppercase tracking-[0.2em] text-[#7A746B] truncate">
                    {headerLabel}
                  </div>
                  <div className="flex-1 min-h-0 my-2 flex items-center justify-center">
                    {layout === 'fullPage' && photosList[0] && (
                      <div
                        key={`fp-${photosList[0].id}`}
                        className="proof-print-settle w-full h-full overflow-hidden rounded-[2px] bg-[#E8E3D9] shadow-[2px_3px_6px_rgba(28,20,12,0.16)]"
                      >
                        <img
                          src={photosList[0].dataUrl}
                          alt=""
                          className="w-full h-full object-cover"
                          style={{ filter: 'contrast(0.95) saturate(0.92)' }}
                        />
                      </div>
                    )}
                    {layout === 'mattedDiptych' && (
                      <div className="w-full my-auto grid grid-cols-2 gap-2 items-center">
                        {photosList.slice(0, 2).map((p, pIdx) => (
                          <div
                            key={p.id}
                            className="proof-print-settle w-full aspect-[3/4] overflow-hidden rounded-[2px] bg-[#E8E3D9] shadow-[2px_3px_6px_rgba(28,20,12,0.16)]"
                            style={{ animationDelay: `${pIdx * 75}ms` }}
                          >
                            <img
                              src={p.dataUrl}
                              alt=""
                              className="w-full h-full object-cover"
                              style={{ filter: 'contrast(0.95) saturate(0.92)' }}
                            />
                          </div>
                        ))}
                      </div>
                    )}
                    {layout === 'threeUp' && (
                      <div className="w-full h-full grid grid-rows-[1.3fr_1fr] gap-2">
                        {photosList[0] && (
                          <div
                            key={`t0-${photosList[0].id}`}
                            className="proof-print-settle w-full h-full overflow-hidden rounded-[2px] bg-[#E8E3D9] shadow-[2px_3px_6px_rgba(28,20,12,0.16)]"
                          >
                            <img
                              src={photosList[0].dataUrl}
                              alt=""
                              className="w-full h-full object-cover"
                              style={{ filter: 'contrast(0.95) saturate(0.92)' }}
                            />
                          </div>
                        )}
                        <div className="grid grid-cols-2 gap-2 min-h-0">
                          {photosList.slice(1, 3).map((p, pIdx) => (
                            <div
                              key={p.id}
                              className="proof-print-settle w-full h-full overflow-hidden rounded-[2px] bg-[#E8E3D9] shadow-[2px_3px_6px_rgba(28,20,12,0.16)]"
                              style={{ animationDelay: `${(pIdx + 1) * 70}ms` }}
                            >
                              <img
                                src={p.dataUrl}
                                alt=""
                                className="w-full h-full object-cover"
                                style={{ filter: 'contrast(0.95) saturate(0.92)' }}
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {layout === 'stacked' && (
                      <div className="w-full h-full grid grid-rows-2 gap-2">
                        {photosList.slice(0, 2).map((p, pIdx) => (
                          <div
                            key={p.id}
                            className="proof-print-settle w-full h-full overflow-hidden rounded-[2px] bg-[#E8E3D9] shadow-[2px_3px_6px_rgba(28,20,12,0.16)]"
                            style={{ animationDelay: `${pIdx * 75}ms` }}
                          >
                            <img
                              src={p.dataUrl}
                              alt=""
                              className="w-full h-full object-cover"
                              style={{ filter: 'contrast(0.95) saturate(0.92)' }}
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="h-px w-full bg-black/6" />
                </div>
              );
            };

            const sp = bindingCraft.spreadPreview;
            return (
              <>
                {/* 1. RIGHT COTTON PAGE BASE (revealed underneath when the front cotton leaf hinges open flat on the table!) */}
                <div className="absolute inset-0 bg-[#F6F3EB] rounded-r-[3px] border border-black/12 overflow-hidden shadow-[14px_18px_28px_rgba(28,18,10,0.34)]">
                  <div
                    className="pointer-events-none absolute inset-0 opacity-35 mix-blend-multiply"
                    style={{ backgroundImage: 'url(/atelier/paper-grain-tile.webp)', backgroundSize: '280px 280px' }}
                  />
                  {sp &&
                    renderMiniPage(
                      sp.rightPhotos,
                      sp.rightLayout,
                      sp.rightLayout === 'mattedDiptych'
                        ? 'Diptychon'
                        : sp.rightLayout === 'threeUp'
                        ? 'Trio'
                        : sp.rightLayout === 'stacked'
                        ? 'Paar'
                        : 'Tafel'
                    )}
                  {/* Left gutter crease shadow */}
                  <div
                    className="pointer-events-none absolute inset-y-0 left-0 w-7"
                    style={{
                      background:
                        'linear-gradient(90deg, rgba(28,22,16,0.16) 0%, rgba(28,22,16,0.04) 48%, transparent 100%)',
                    }}
                  />
                </div>

                {/* 2. GENTLE 3D TURNING PAGE LEAF (flips smoothly across the open cotton folio on each composition beat!) */}
                {sp && sp.beat > 1 && sp.prevRightPhotos && (
                  <div
                    key={`turn-${sp.beat}`}
                    className="unbound-page-turn absolute inset-0"
                    style={{ zIndex: 8 }}
                  >
                    <div className="book-3d-face absolute inset-0 bg-[#FCFBF8] rounded-r-[3px] border border-black/8 overflow-hidden">
                      {renderMiniPage(sp.prevRightPhotos, sp.prevRightLayout, sp.chapter)}
                    </div>
                    <div className="book-3d-face-back absolute inset-0 bg-[#FCFBF8] rounded-l-[3px] border border-black/8 overflow-hidden">
                      {renderMiniPage(sp.leftPhotos, sp.leftLayout, sp.chapter)}
                    </div>
                  </div>
                )}

                {/* 3. HINGED FRONT COTTON LEAF (0deg closed -> -180deg open left page!) */}
                <div
                  ref={unboundFrontLeafRef}
                  className="book-3d-leaf absolute inset-0 will-change-transform"
                  style={{ transform: 'rotateY(0deg)', zIndex: 10 }}
                >
                  {/* Front Face: Tactile Ribbed Cotton Folio with Stitched Binding Holes & Linen Thread */}
                  <div className="book-3d-face cotton-ribbed-surface absolute inset-0 rounded-r-[3px] rounded-l-[2px] border border-black/10 overflow-hidden shadow-lg">
                    {/* Subtle left spine fold highlight */}
                    <div
                      className="pointer-events-none absolute inset-y-0 left-0 w-5"
                      style={{
                        background:
                          'linear-gradient(90deg, rgba(0,0,0,0.07) 0%, rgba(255,255,255,0.28) 55%, transparent 100%)',
                      }}
                    />
                    {/* Authentic Hand-Stitched Linen Thread & Punched Holes Along Spine */}
                    <svg
                      viewBox="0 0 40 420"
                      className="pointer-events-none absolute left-2 top-[11%] h-[78%] w-8 opacity-85"
                      fill="none"
                    >
                      <circle cx="14" cy="24" r="3" fill="#3B352E" fillOpacity="0.65" />
                      <circle cx="14" cy="210" r="3" fill="#3B352E" fillOpacity="0.65" />
                      <circle cx="14" cy="376" r="3" fill="#3B352E" fillOpacity="0.65" />
                      <path
                        d="M14 24 L14 210 L14 376 C14 392 4 402 22 408"
                        stroke="#6C6458"
                        strokeWidth="2.1"
                        strokeLinecap="round"
                      />
                      <path
                        d="M13 24 L13 376"
                        stroke="#FAF8F4"
                        strokeOpacity="0.45"
                        strokeWidth="0.9"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>

                  {/* Back Face: Inner Left Cotton Spread Page (revealed smoothly as front leaf opens past -90deg!) */}
                  <div className="book-3d-face-back absolute inset-0 bg-[#FCFBF8] rounded-l-[3px] border border-black/10 overflow-hidden shadow-md">
                    <div
                      className="pointer-events-none absolute inset-0 opacity-35 mix-blend-multiply"
                      style={{ backgroundImage: 'url(/atelier/paper-grain-tile.webp)', backgroundSize: '280px 280px' }}
                    />
                    {sp && renderMiniPage(sp.leftPhotos, sp.leftLayout, sp.chapter)}
                    {/* Right gutter crease shadow */}
                    <div
                      className="pointer-events-none absolute inset-y-0 right-0 w-7"
                      style={{
                        background:
                          'linear-gradient(270deg, rgba(28,22,16,0.16) 0%, rgba(28,22,16,0.04) 48%, transparent 100%)',
                      }}
                    />
                  </div>
                </div>
              </>
            );
          })()}
        </div>

        {/* STAGE 03 PHYSICAL TABLETOP SINGLE BOOK STACK (4 Peeking Editions Stacked Physically Beneath Top Book!) */}
        {activeStage === 2 && !bindingCraft.active && readerPhase === 'closed' && (
          <>
            {[4, 3, 2, 1].map((stackDepth) => {
              const bIdx = (activeBindingIndex + stackDepth) % BOOK_BINDINGS.length;
              const b = BOOK_BINDINGS[bIdx];
              const w = b.closedW || 340;
              const h = b.closedH || 425;
              // Organic, slightly fanned tabletop stack offsets so every cloth spine & corner peeks out naturally
              const ox = stackDepth === 1 ? -14 : stackDepth === 2 ? 12 : stackDepth === 3 ? -22 : 18;
              const oy = stackDepth === 1 ? 10 : stackDepth === 2 ? 20 : stackDepth === 3 ? 28 : 36;
              const rz = stackDepth === 1 ? -3.2 : stackDepth === 2 ? 2.8 : stackDepth === 3 ? -5.0 : 4.2;
              const tz = -stackDepth * 14;
              return (
                <button
                  key={`stack-${b.id}`}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    triggerStackDeal(activeBinding, 1);
                    setBookBindingId(b.id);
                  }}
                  aria-label={`Vorlage ${b.name} nach oben holen`}
                  title={b.name}
                  className="group absolute text-left focus:outline-none cursor-pointer"
                  style={{
                    width: `${w}px`,
                    height: `${h}px`,
                    marginLeft: `${-w / 2}px`,
                    marginTop: `${-h / 2}px`,
                    transformStyle: 'preserve-3d',
                    transform: `translate3d(${ox}px, ${oy}px, ${tz}px) rotateZ(${rz}deg)`,
                    transition: 'transform 520ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  {/* Contact shadow on bottom-most book */}
                  {stackDepth === 4 && (
                    <div
                      className="pointer-events-none absolute inset-0 rounded-r-[7px] rounded-l-[3px]"
                      style={{
                        transform: 'translate3d(26px, 24px, -2px) skewX(6deg)',
                        background: 'linear-gradient(125deg, rgba(40,28,16,0.42) 0%, rgba(40,28,16,0.12) 100%)',
                        filter: 'blur(10px)',
                      }}
                    />
                  )}
                  {/* 3D Cloth Spine (left edge) */}
                  <div
                    className="pointer-events-none absolute top-0 bottom-0 left-0 w-[26px]"
                    style={{
                      transformOrigin: 'left center',
                      transform: 'rotateY(-90deg)',
                      backgroundColor: b.spine,
                      backgroundImage: 'linear-gradient(90deg, rgba(24,16,8,0.32) 0%, rgba(255,248,236,0.06) 40%, rgba(24,16,8,0.28) 100%)',
                    }}
                  />
                  {/* Shaded Paper Bottom Edge */}
                  <div
                    className="pointer-events-none absolute left-[4px] right-[4px] bottom-[4px] h-[20px]"
                    style={{
                      transformOrigin: 'bottom center',
                      transform: 'translateZ(3px) rotateX(-90deg)',
                      background: 'repeating-linear-gradient(180deg, #CCC6BA 0px, #CCC6BA 1.1px, #B4ADA0 1.1px, #B4ADA0 2.2px)',
                      boxShadow: 'inset 0 6px 8px -2px rgba(20,14,6,0.48)',
                    }}
                  />
                  {/* Matte Cloth Top Face (slightly shaded by the books resting above it) */}
                  <div
                    className="absolute inset-0 transition-transform duration-300 group-hover:translate-x-[-6px]"
                    style={{
                      transform: 'translateZ(26px)',
                      filter: `brightness(${(1 - stackDepth * 0.045).toFixed(2)})`,
                    }}
                  >
                    {renderEditorialHardcoverContent({ binding: b, compact: true, in3DModel: true })}
                  </div>
                </button>
              );
            })}

            {/* Option A: Outgoing Top Book Arcing Smoothly Out & Tucking Under to Bottom of Stack! */}
            {stackDealAnim && (
              <div
                key={`deal-${stackDealAnim.id}`}
                className={`pointer-events-none absolute ${
                  stackDealAnim.dir >= 0 ? 'book-stack-deal-next' : 'book-stack-deal-prev'
                }`}
                style={{
                  width: `${stackDealAnim.binding.closedW || 340}px`,
                  height: `${stackDealAnim.binding.closedH || 425}px`,
                  marginLeft: `${-(stackDealAnim.binding.closedW || 340) / 2}px`,
                  marginTop: `${-(stackDealAnim.binding.closedH || 425) / 2}px`,
                  transformStyle: 'preserve-3d',
                }}
              >
                {renderEditorialHardcoverContent({
                  binding: stackDealAnim.binding,
                  compact: true,
                  in3DModel: true,
                })}
              </div>
            )}
          </>
        )}

        {/* True 3D Luxury Hardcover Book (34px Architectural Spine + Overhanging Cloth Boards + Recessed Shaded Paper Block + Grounded Contact Shadow) */}
        <div
          ref={hardcoverRef}
          className="absolute will-change-transform transition-[width,height,margin] duration-500 ease-out"
          style={{
            width: `${activeBinding.closedW || 340}px`,
            height: `${activeBinding.closedH || 425}px`,
            marginLeft: `${-(activeBinding.closedW || 340) / 2}px`,
            marginTop: `${-(activeBinding.closedH || 425) / 2}px`,
            opacity: 0,
            pointerEvents: 'none',
            transformStyle: 'preserve-3d',
            visibility: readerPhase !== 'closed' ? 'hidden' : 'visible',
          }}
        >
          {/* 0. Crisp Directional Golden-Hour Cast Shadow + Contact AO (Physically Attached to Bottom Board at z = -0.5px!) */}
          <div
            className="pointer-events-none absolute inset-0 rounded-r-[7px] rounded-l-[3px]"
            style={{
              transform: 'translate3d(28px, 26px, -0.5px) skewX(6deg)',
              background: 'linear-gradient(125deg, rgba(46,32,18,0.44) 0%, rgba(46,32,18,0.30) 65%, rgba(46,32,18,0.08) 100%)',
              filter: 'blur(9px)',
              opacity: activeStage === 3 ? 0.92 : 0.25,
              transition: 'opacity 500ms ease',
            }}
          />

          {/* 1. Back Hardcover Board (z = 0, overhangs recessed page block by 5px + tight grounded contact AO) */}
          <div
            className="pointer-events-none absolute inset-0 rounded-r-[7px] rounded-l-[3px]"
            style={{
              backgroundColor: activeBinding.spine,
              transform: 'translateZ(0px)',
              boxShadow:
                '2px 4px 8px rgba(24,16,8,0.62), 8px 10px 18px -2px rgba(28,18,10,0.46), 0 0 2px rgba(24,16,8,0.52), inset 0 0 0 1px rgba(0,0,0,0.22)',
            }}
          />

          {/* 1b. Back Board Visible Cloth Rim — Bottom & Fore-Edge (z: 0 -> 4px) */}
          <div
            className="pointer-events-none absolute left-0 right-0 bottom-0 h-[4px]"
            style={{
              transformOrigin: 'bottom center',
              transform: 'translateZ(0px) rotateX(-90deg)',
              backgroundColor: activeBinding.spine,
              backgroundImage: 'linear-gradient(180deg, rgba(0,0,0,0.24) 0%, rgba(0,0,0,0.42) 100%)',
            }}
          />
          <div
            className="pointer-events-none absolute top-0 bottom-0 right-0 w-[4px]"
            style={{
              transformOrigin: 'right center',
              transform: 'translateZ(0px) rotateY(90deg)',
              backgroundColor: activeBinding.spine,
              backgroundImage: 'linear-gradient(90deg, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0.38) 100%)',
            }}
          />

          {/* 2. True 3D Sculpted Matte Cloth Spine (left face, spanning z: 0 -> 34px) */}
          <div
            className="pointer-events-none absolute top-0 bottom-0 left-0 w-[34px] overflow-hidden flex items-center justify-center"
            style={{
              transformOrigin: 'left center',
              transform: 'rotateY(-90deg)',
              backgroundColor: activeBinding.spine,
              backgroundImage:
                'linear-gradient(90deg, rgba(28,20,12,0.28) 0%, rgba(255,248,236,0.08) 30%, rgba(28,20,12,0.04) 60%, rgba(28,20,12,0.24) 100%)',
              boxShadow: 'inset 0 1px 0 rgba(255,248,236,0.08), inset 0 -1px 0 rgba(24,16,8,0.24)',
            }}
          >
            <div
              className="pointer-events-none absolute inset-0 mix-blend-multiply opacity-30"
              style={{
                backgroundImage: 'url(/atelier/book-cloth-texture.webp)',
                backgroundSize: '130px 130px',
              }}
            />
            <span
              className="relative font-mono text-[8px] uppercase tracking-[0.24em] opacity-65 truncate max-h-[70%]"
              style={{
                color: activeBinding.coverText,
                writingMode: 'vertical-rl',
              }}
            >
              {storyTitle || 'Folio'}
            </span>
          </div>

          {/* 3. Recessed Paper Textblock — Fore-Edge (Right Face, inset 5px from overhanging boards, z: 4 -> 30px) */}
          <div
            className="pointer-events-none absolute top-[5px] bottom-[5px] right-[5px] w-[26px]"
            style={{
              transformOrigin: 'right center',
              transform: 'translateZ(4px) rotateY(90deg)',
              background:
                'repeating-linear-gradient(90deg, #D5CFC3 0px, #D5CFC3 1.1px, #BEB7AA 1.1px, #BEB7AA 2.2px)',
              boxShadow:
                'inset 7px 0 9px -2px rgba(24,16,8,0.48), inset -5px 0 7px -2px rgba(24,16,8,0.36), inset 0 2px 3px rgba(255,255,255,0.22)',
            }}
          />

          {/* 4. Recessed Paper Textblock — Bottom Edge (Main visible edge on 55deg table, shaded warm taupe + deep overhang AO!) */}
          <div
            className="pointer-events-none absolute left-[5px] right-[5px] bottom-[5px] h-[26px]"
            style={{
              transformOrigin: 'bottom center',
              transform: 'translateZ(4px) rotateX(-90deg)',
              background:
                'repeating-linear-gradient(180deg, #D4CEC2 0px, #D4CEC2 1.1px, #B9B2A5 1.1px, #B9B2A5 2.2px)',
              boxShadow:
                'inset 0 8px 10px -2px rgba(22,14,6,0.54), inset 0 -6px 7px -2px rgba(22,14,6,0.40), inset 18px 0 14px -8px rgba(22,14,6,0.34)',
            }}
          />

          {/* 5. Recessed Paper Textblock — Top Edge (catches softer upper-left window light) */}
          <div
            className="pointer-events-none absolute left-[5px] right-[5px] top-[5px] h-[26px]"
            style={{
              transformOrigin: 'top center',
              transform: 'translateZ(4px) rotateX(90deg)',
              background:
                'repeating-linear-gradient(180deg, #EFECE4 0px, #EFECE4 1.1px, #DBD5C9 1.1px, #DBD5C9 2.2px)',
              boxShadow: 'inset 0 5px 7px rgba(28,20,12,0.28), inset 0 -5px 7px rgba(28,20,12,0.24)',
            }}
          />

          {/* 5b. Front Hardcover Board Visible Matte Cloth Rim — Bottom & Fore-Edge (z: 30 -> 34px) */}
          <div
            className="pointer-events-none absolute left-0 right-0 bottom-0 h-[4px]"
            style={{
              transformOrigin: 'bottom center',
              transform: 'translateZ(30px) rotateX(-90deg)',
              backgroundColor: activeBinding.coverBg,
              backgroundImage: 'linear-gradient(180deg, rgba(28,20,12,0.08) 0%, rgba(28,20,12,0.26) 100%)',
            }}
          />
          <div
            className="pointer-events-none absolute top-0 bottom-0 right-0 w-[4px]"
            style={{
              transformOrigin: 'right center',
              transform: 'translateZ(30px) rotateY(90deg)',
              backgroundColor: activeBinding.coverBg,
              backgroundImage: 'linear-gradient(90deg, rgba(28,20,12,0.06) 0%, rgba(28,20,12,0.22) 100%)',
            }}
          />

          {/* 6. Front Hardcover Board (z = 34px, overhangs recessed paper block cleanly on top/bottom/right!) */}
          <div
            className="absolute inset-0"
            style={{ transform: 'translateZ(34px)' }}
          >
            {renderEditorialHardcoverContent({
              compact: true,
              in3DModel: true,
              onOpen: () => enterFullScreen(0),
              craftPhase: bindingCraft.active ? bindingCraft.phase : null,
            })}
          </div>
        </div>
      </div>

      {/* ====================================================================
          TOP MINIMAL FLOATING BAR (BRAND + PROGRESS HAIRLINE + STUDIO SETTINGS)
         ==================================================================== */}
      <header
        className={`fixed top-5 inset-x-5 sm:inset-x-7 z-30 pointer-events-none flex items-center justify-between gap-3 transition-opacity duration-300 ${
          readerPhase !== 'closed' ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <button
          type="button"
          onClick={() => glideToStage(0)}
          className="pointer-events-auto inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FAF8F4]/85 backdrop-blur-md border border-black/10 shadow-xs hover:bg-white transition-colors"
        >
          <span
            className="w-3.5 h-3.5 rounded-full ring-1 ring-black/15 transition-colors"
            style={{ backgroundColor: activeBinding.coverBg }}
          />
          <span className="font-serif text-sm font-medium tracking-tight text-[#23201D]">Folio</span>
        </button>

        {/* Quiet Continuous Progress Hairline */}
        <div className="hidden sm:flex items-center gap-3 px-4 py-1.5 rounded-full bg-[#FAF8F4]/80 backdrop-blur-md border border-black/10">
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#6E685F]">
            {STAGE_LABELS[activeStage]}
          </span>
          <div className="w-28 h-[2px] bg-black/10 rounded-full overflow-hidden">
            <div
              ref={progressBarRef}
              className="h-full bg-[#23201D] origin-left"
              style={{ transform: 'scaleX(0.02)' }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => setStudioOpen(true)}
          className="pointer-events-auto relative w-9 h-9 rounded-full bg-[#FAF8F4]/85 backdrop-blur-md hover:bg-white border border-black/10 shadow-xs flex items-center justify-center text-[#44403C] transition-colors"
          aria-label="Studio-Einstellungen"
          title="Studio- & API-Einstellungen"
        >
          <Sliders className="w-4 h-4" />
          {debugLogs.length > 0 && (
            <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-red-600 text-white text-[9px] flex items-center justify-center font-semibold">
              {debugLogs.length}
            </span>
          )}
        </button>
      </header>

      {/* ====================================================================
          RIGHT VERTICAL GATED STAGE RAIL
         ==================================================================== */}
      <nav
        className={`hidden sm:flex fixed right-6 top-1/2 -translate-y-1/2 z-30 flex-col items-end gap-4 transition-opacity duration-300 ${
          readerPhase !== 'closed' ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        {STAGE_LABELS.map((label, idx) => {
          const isUnlocked = idx <= unlockedStage;
          const isActive = idx === activeStage;
          return (
            <button
              key={label}
              type="button"
              disabled={!isUnlocked}
              onClick={() => isUnlocked && glideToStage(idx)}
              className={`flex items-center gap-2.5 font-mono text-[10px] tracking-[0.18em] uppercase transition-all ${
                isActive
                  ? 'text-[#23201D] font-semibold'
                  : isUnlocked
                  ? 'text-[#23201D]/60 hover:text-[#23201D]'
                  : 'text-[#23201D]/25 cursor-not-allowed'
              }`}
            >
              <span>{label}</span>
              <span
                className={`w-2 h-2 rounded-full border border-current transition-transform ${
                  isActive ? 'bg-[#23201D] scale-125' : ''
                }`}
              />
            </button>
          );
        })}
      </nav>

      {/* ====================================================================
          POETIC TRANSITION WHISPER (BETWEEN STAGES)
         ==================================================================== */}
      {transitionWhisper && !bindingCraft.active && (
        <div className="pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 z-30 px-4 py-1.5 rounded-full bg-[#23201D]/80 backdrop-blur-md text-[#FAF8F4] font-serif italic text-xs tracking-wide shadow-lg transition-opacity">
          {transitionWhisper}
        </div>
      )}

      {/* ====================================================================
          STAGE 03 INTERACTIVE SWIPE SURFACE & EDITION STACK INDICATOR
          Swipe anywhere on the travertine table to deal the top book to the bottom of the stack!
         ==================================================================== */}
      {activeStage === 2 && !bindingCraft.active && readerPhase === 'closed' && (
        <div
          onPointerDown={(e) => {
            if (e.target.closest?.('button, aside, nav, header')) return;
            carouselDragStartXRef.current = e.clientX;
          }}
          onPointerMove={(e) => {
            if (carouselDragStartXRef.current === null) return;
            const dx = clamp(e.clientX - carouselDragStartXRef.current, -220, 220);
            carouselDragPxRef.current = dx;
            setCarouselDragPx(dx);
          }}
          onPointerUp={() => {
            if (carouselDragStartXRef.current === null) return;
            const dx = carouselDragPxRef.current;
            carouselDragStartXRef.current = null;
            carouselDragPxRef.current = 0;
            setCarouselDragPx(0);
            if (dx <= -48) stepBindingCarousel(1);
            else if (dx >= 48) stepBindingCarousel(-1);
          }}
          onPointerCancel={() => {
            carouselDragStartXRef.current = null;
            carouselDragPxRef.current = 0;
            setCarouselDragPx(0);
          }}
          className="fixed inset-0 z-[19] cursor-grab active:cursor-grabbing overflow-hidden"
        >
          {/* Subtle Stack Switcher Controls Below the Grounded Tabletop Book Stack */}
          <div className="pointer-events-none fixed left-1/2 bottom-16 sm:bottom-10 -translate-x-1/2 z-30 flex items-center gap-3">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                stepBindingCarousel(-1);
              }}
              aria-label="Vorherige Buchausgabe"
              className="pointer-events-auto w-8 h-8 rounded-full bg-[#FAF8F4]/88 backdrop-blur-md border border-black/10 shadow-sm hover:bg-white flex items-center justify-center text-[#23201D] transition-all hover:scale-105"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="pointer-events-auto flex items-center gap-2 px-3 py-2 rounded-full bg-[#FAF8F4]/88 backdrop-blur-md border border-black/10 shadow-sm">
              {BOOK_BINDINGS.map((b) => {
                const selected = b.id === bookBindingId;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (b.id !== bookBindingId) {
                        triggerStackDeal(activeBinding, 1);
                        setBookBindingId(b.id);
                      }
                    }}
                    title={b.name}
                    aria-label={`Vorlage ${b.name} auswählen`}
                    aria-pressed={selected}
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      selected ? 'w-5 bg-[#23201D]' : 'w-1.5 bg-[#23201D]/25 hover:bg-[#23201D]/55'
                    }`}
                  />
                );
              })}
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                stepBindingCarousel(1);
              }}
              aria-label="Nächste Buchausgabe"
              className="pointer-events-auto w-8 h-8 rounded-full bg-[#FAF8F4]/88 backdrop-blur-md border border-black/10 shadow-sm hover:bg-white flex items-center justify-center text-[#23201D] transition-all hover:scale-105"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================
          LIVE 2.5D CURATING PRINT STACK ON THE STUDIO DESK (NO DARK MODAL CUT!)
          Layered at z-[18] right behind objectAnchorRef (z-20) so kept prints
          physically slide underneath the top ribbed cotton sheet into the inner pages!
         ==================================================================== */}
      <div
        ref={curateDeckRef}
        className="pointer-events-none fixed left-[22%] sm:left-[26%] top-[44%] sm:top-[46%] -ml-[95px] sm:-ml-[115px] -mt-[125px] sm:-mt-[150px] w-[190px] sm:w-[230px] h-[245px] sm:h-[295px] z-[18] will-change-transform"
        style={{ opacity: 0, transformStyle: 'preserve-3d' }}
      >
        {bindingCraft.active && (
          <>
            {/* Upcoming prints resting beneath the top card */}
            {bindingCraft.nextCards
              .slice(0, 3)
              .reverse()
              .map((card, rIdx, arr) => {
                const depth = arr.length - rIdx;
                const rot = depth === 1 ? -4 : depth === 2 ? 3.5 : -2;
                return (
                  <div
                    key={`next-${card.id}-${depth}`}
                    className="absolute inset-0 bg-[#FCFBF8] p-2 pb-5 rounded-[3px] border border-black/10 shadow-xl"
                    style={{
                      transform: `translate3d(${depth * -4}px, ${depth * 5}px, ${-depth * 6}px) rotate(${rot}deg) scale(${1 - depth * 0.035})`,
                      opacity: 1 - depth * 0.14,
                    }}
                  >
                    <div className="w-full h-full overflow-hidden rounded-[2px] bg-[#ECE8DF]">
                      <img src={card.dataUrl} alt="" className="w-full h-full object-cover" />
                    </div>
                  </div>
                );
              })}

            {/* Active Top Print: slides cleanly UNDER the ribbed cotton sheet into the inner pages! */}
            {bindingCraft.currentCard && (
              <div
                key={`active-${bindingCraft.currentCard.id}-${bindingCraft.currentCard.beatId}`}
                className={`absolute inset-0 bg-[#FCFBF8] p-2.5 pb-6 rounded-[3px] border border-black/12 shadow-2xl ${
                  bindingCraft.currentCard.decision === 'kept'
                    ? 'print-slide-into-pages'
                    : bindingCraft.currentCard.decision === 'culled'
                    ? 'print-drift-aside'
                    : ''
                }`}
                style={{ zIndex: 12 }}
              >
                <div className="relative w-full h-full overflow-hidden rounded-[2px] bg-[#ECE8DF]">
                  <img
                    src={bindingCraft.currentCard.dataUrl}
                    alt={bindingCraft.currentCard.name}
                    className="w-full h-full object-cover"
                  />
                  {bindingCraft.currentCard.chapter && bindingCraft.currentCard.chapter !== 'other' && (
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-[#23201D]/78 backdrop-blur-xs text-[#FAF8F4] font-mono text-[9px] uppercase tracking-wider">
                      {formatChapterLabel(bindingCraft.currentCard.chapter)}
                    </span>
                  )}
                  {bindingCraft.currentCard.decision === 'culled' && (
                    <span className="absolute inset-0 bg-[#23201D]/30 flex items-center justify-center">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FAF8F4]/90 text-[#6E685F] font-mono text-[9px] uppercase tracking-widest">
                        Beiseite
                      </span>
                    </span>
                  )}
                </div>
                <div className="mt-1.5 flex items-center justify-between font-mono text-[9px] text-[#7A746B]">
                  <span className="truncate max-w-[76%]">{bindingCraft.currentCard.name}</span>
                  <span>
                    {classifyProgress.done}/{classifyProgress.total}
                  </span>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* ====================================================================
          ORBITING EDITORIAL UI PANEL (STAGE 01 HERO LEFT -> COMPACT BOTTOM-LEFT)
          During bindingCraft, seamlessly morphs in place into a live craft status card!
         ==================================================================== */}
      <aside
        className={`fixed left-4 right-4 sm:right-auto sm:left-8 z-30 bg-[#FCFBF8]/92 backdrop-blur-xl border border-black/10 rounded-3xl shadow-2xl transition-all duration-500 ${
          readerPhase !== 'closed' ? 'opacity-0 pointer-events-none translate-y-3' : 'opacity-100'
        } ${
          !bindingCraft.active && activeStage === 0
            ? 'bottom-6 sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:w-[440px] p-6 sm:p-7 space-y-5'
            : 'bottom-6 sm:bottom-8 sm:w-[390px] p-5 sm:p-6 space-y-4'
        }`}
      >
        {bindingCraft.active ? (
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] tracking-[0.22em] uppercase text-[#B86B4B] flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#B86B4B] animate-pulse" />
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
              <span className="font-mono text-[10px] text-[#7A746B]">
                {Math.min(100, Math.max(3, bindingCraft.progressPct || 3))}%
              </span>
            </div>

            <div className="space-y-1">
              <h2 className="font-serif italic text-xl leading-snug text-[#23201D]">
                {bindingCraft.statusText || 'Deine Geschichte wird kuratiert…'}
              </h2>
              <p className="text-xs text-[#6E685F]">{bindingCraft.subText}</p>
            </div>

            {/* Unified Continuous End-to-End Craft Progress Bar (Pass 1 + Composing + Binding) */}
            <div className="w-full h-1.5 bg-black/8 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500 ease-out"
                style={{
                  backgroundColor: activeBinding.buttonBg || activeBinding.coverBg,
                  width: `${Math.min(100, Math.max(4, bindingCraft.progressPct || 4))}%`,
                }}
              />
            </div>

            {/* Live Discovered Chapters + Craft Step Pills */}
            <div className="flex items-center justify-between gap-2 pt-0.5 text-[10px] font-mono text-[#7A746B]">
              <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                {bindingCraft.recentChapters.length > 0 ? (
                  bindingCraft.recentChapters.map((ch) => (
                    <span
                      key={ch}
                      className="px-2 py-0.5 rounded-full bg-[#EFECE5] text-[#44403C] truncate max-w-[120px]"
                    >
                      {formatChapterLabel(ch)}
                    </span>
                  ))
                ) : (
                  <span className="text-[#9A9389]">Lese Bilder &amp; Kapitel…</span>
                )}
              </div>
              <span className="shrink-0">
                {bindingCraft.keptCount} gewählt{bindingCraft.culledCount > 0 ? ` · ${bindingCraft.culledCount} beiseite` : ''}
              </span>
            </div>
          </div>
        ) : (
          <>
          {activeStage === 0 && (
            <>
              <div className="space-y-1.5">
                <div className="font-mono text-[10px] tracking-[0.22em] uppercase text-[#8A837A]">
                  Folio · Fotobuch-Atelier
                </div>
                <h1 className="font-serif text-2xl sm:text-[28px] font-normal leading-[1.18] text-[#23201D]">
                  Verwandle deine Fotos in ein ruhiges, gebundenes Buch.
                </h1>
                <p className="text-xs text-[#6E685F] leading-relaxed">
                  Gib deinem Buch einen Titel und verrate Folio, welche Geschichte es erzählt – wir ordnen die Kapitel, wählen die stärksten Bilder und gestalten jede Doppelseite.
                </p>
              </div>

              <div className="space-y-4">
                {/* 1. Book Title */}
                <div className="space-y-1">
                  <label className="block font-mono text-[10px] uppercase tracking-[0.18em] text-[#8A837A]">
                    1 · Buchtitel
                  </label>
                  <input
                    type="text"
                    value={storyTitle}
                    onChange={(e) => setStoryTitle(e.target.value)}
                    aria-label="Buchtitel"
                    placeholder="z. B. Sommer in Lissabon"
                    className="w-full bg-transparent border-b border-black/20 focus:border-[#23201D] py-1.5 font-serif text-xl text-[#23201D] focus:outline-none transition-colors"
                  />
                </div>

                {/* 2. Story Chapters (Template OR Custom Description) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8A837A]">
                      2 · Kapitel der Geschichte
                    </span>
                    <button
                      type="button"
                      onClick={() => setChaptersExpanded((v) => !v)}
                      className="inline-flex items-center gap-1 font-mono text-[10px] text-[#6E685F] hover:text-[#23201D]"
                    >
                      <span>{storyChaptersList.length} Kapitel</span>
                      {chaptersExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>
                  </div>

                  {/* Story Templates */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {Object.values(LAYER_2_PRESETS).map((preset) => {
                      const active = activePresetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => handleSelectPreset(preset.id)}
                          className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                            active
                              ? 'bg-[#23201D] text-[#FAF8F4] border-[#23201D]'
                              : 'bg-white/75 text-[#5C574F] border-black/12 hover:border-[#23201D]'
                          }`}
                        >
                          {preset.id === 'everyday' ? 'Alltagswoche' : preset.name}
                        </button>
                      );
                    })}
                  </div>

                  {/* Or describe a custom event to auto-generate chapters */}
                  <div className="flex items-center gap-1.5 border-b border-black/15 focus-within:border-[#23201D] pb-1">
                    <input
                      type="text"
                      value={storyPrompt}
                      onChange={(e) => setStoryPrompt(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && storyPrompt.trim()) handleGenerateLayer2();
                      }}
                      placeholder='Oder beschreibe deinen Anlass (z. B. „10 Tage in Kyoto“)…'
                      className="flex-1 min-w-0 bg-transparent text-xs text-[#23201D] placeholder:text-[#9A9389] focus:outline-none py-1"
                    />
                    <button
                      type="button"
                      onClick={handleGenerateLayer2}
                      disabled={isGeneratingSchema || !storyPrompt.trim()}
                      className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#23201D] disabled:opacity-25 text-white text-[10px] font-mono uppercase tracking-wider"
                    >
                      {isGeneratingSchema ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                      <span>Erstellen</span>
                    </button>
                  </div>

                  {/* Quiet Preview of Active Chapters */}
                  {!chaptersExpanded ? (
                    <div className="text-[11px] text-[#7A746B] truncate">
                      {storyChaptersList.map((c) => c.label).join(' · ')}
                    </div>
                  ) : (
                    <div
                      data-scrollable="true"
                      className="max-h-36 overflow-y-auto pr-1 space-y-1 border-t border-black/8 pt-2"
                    >
                      {storyChaptersList.map((ch, idx) => {
                        const level = chapterWeights[ch.key] ?? 2;
                        return (
                          <button
                            key={ch.key}
                            type="button"
                            onClick={() => cycleChapterWeight(ch.key)}
                            title="Tippen, um die Gewichtung dieses Kapitels anzupassen"
                            className="w-full flex items-center justify-between py-1 text-xs"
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
                                    dot <= level ? (level === 3 ? 'bg-[#B86B4B]' : 'bg-[#6E685F]') : 'bg-[#DDD7CC]'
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

              <button
                type="button"
                disabled={!storyTitle.trim()}
                onClick={() => {
                  setGateHint('Ziehe Fotos auf den Ateliertisch oder probiere 16 Beispielfotos');
                  glideToStage(1, 1, 'Der Ateliertisch wird für deine Fotos vorbereitet…');
                }}
                className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-full bg-[#23201D] hover:bg-[#38332E] disabled:opacity-35 text-[#FAF8F4] text-xs font-medium tracking-wide transition-colors"
              >
                <span>Fotos hinzufügen</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          {activeStage === 1 && (
            <>
              <div className="space-y-1">
                <div className="font-mono text-[10px] tracking-[0.22em] uppercase text-[#8A837A]">
                  Schritt 02 · Fotos sammeln
                </div>
                <h2 className="font-serif text-2xl font-normal leading-tight text-[#23201D]">
                  {photos.length === 0 ? 'Lege deine Fotos auf den Tisch.' : `${photos.length} Fotos liegen bereit.`}
                </h2>
                <p className="text-xs text-[#6E685F] leading-relaxed">
                  Ziehe einen Ordner mit Fotos irgendwo auf den Ateliertisch – oder probiere 16 Beispielfotos aus.
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-full bg-[#23201D] hover:bg-[#38332E] text-white text-xs font-medium transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{photos.length === 0 ? 'Fotos auswählen' : 'Weitere hinzufügen'}</span>
                </button>

                {photos.length === 0 ? (
                  <button
                    type="button"
                    onClick={handleLoadSamples}
                    className="inline-flex items-center gap-1.5 py-2.5 px-4 rounded-full bg-[#EFECE5] hover:bg-[#E5E0D6] text-[#23201D] text-xs font-medium transition-colors"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-[#B86B4B]" />
                    <span>Beispiele testen</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setPrintTrayOpen(true)}
                      className="inline-flex items-center gap-1.5 py-2.5 px-3.5 rounded-full bg-[#EFECE5] hover:bg-[#E5E0D6] text-[#23201D] text-xs font-medium transition-colors"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>Alle ({photos.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPhotos([]);
                        setVisiblePhotoCount(36);
                      }}
                      title="Fotos entfernen"
                      className="w-9 h-9 rounded-full bg-[#EFECE5] hover:bg-red-50 hover:text-red-600 flex items-center justify-center text-[#6E685F]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>

              {photos.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setGateHint('Wische oder klicke eine Buchausgabe · Klicke auf „Buch binden“, wenn du bereit bist');
                    glideToStage(2, 2, 'Bögen werden ausgerichtet & Einband vorbereitet…');
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-full bg-[#B86B4B] hover:bg-[#A25B3E] text-white text-xs font-medium transition-colors"
                >
                  <span>Einband wählen &amp; binden</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          )}

          {activeStage === 2 && (
            <>
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] tracking-[0.22em] uppercase text-[#8A837A]">
                    Schritt 03 · Ausgabe &amp; Einband
                  </span>
                  <span className="font-mono text-[10px] tracking-[0.14em] uppercase px-2 py-0.5 rounded-full bg-[#EFECE5] text-[#5C574F]">
                    {activeBinding.formatLabel}
                  </span>
                </div>
                <h2 className="font-serif text-2xl font-normal leading-tight text-[#23201D]">
                  {activeBinding.name}
                </h2>
                <p className="text-xs text-[#6E685F] leading-relaxed">
                  {activeBinding.subtitle}. Ziehe, wische oder klicke ein Buch auf dem Tisch, um die Ausgaben zu entdecken.
                </p>
              </div>

              {/* Compact Spread Count + Layout Glyphs */}
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-black/8">
                <div className="inline-flex items-center rounded-full bg-[#EFECE5] p-0.5">
                  <button
                    type="button"
                    onClick={() => updateTargetSpreads(bookConfig.targetSpreads - 2)}
                    className="w-7 h-7 rounded-full hover:bg-white flex items-center justify-center text-[#23201D]"
                    aria-label="Weniger Doppelseiten"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="px-2 font-mono text-[11px]">{bookConfig.targetSpreads} DS</span>
                  <button
                    type="button"
                    onClick={() => updateTargetSpreads(bookConfig.targetSpreads + 2)}
                    className="w-7 h-7 rounded-full hover:bg-white flex items-center justify-center text-[#23201D]"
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
                        className={`h-7 px-2 rounded-full border flex items-center justify-center transition-all ${
                          active
                            ? 'bg-[#23201D] text-[#FAF8F4] border-[#23201D]'
                            : 'bg-transparent text-[#A49D93] border-[#E0DBD1] hover:text-[#23201D]'
                        }`}
                      >
                        {renderLayoutGlyph(tpl.key)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                disabled={isClassifying || photos.length === 0}
                onClick={handleRunClassification}
                className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-full text-xs font-medium transition-colors shadow-xs disabled:opacity-35"
                style={{
                  backgroundColor: activeBinding.buttonBg || activeBinding.coverBg,
                  color: activeBinding.buttonText || '#FAF8F4',
                }}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>{compiledBook.spreads.length > 0 ? 'Buch neu binden' : 'Buch binden'}</span>
              </button>
            </>
          )}

          {activeStage === 3 && (
            <>
              <div className="space-y-1">
                <div className="font-mono text-[10px] tracking-[0.22em] uppercase text-[#8A837A]">
                  Schritt 04 · Fertige Ausgabe
                </div>
                <h2 className="font-serif text-2xl font-normal leading-tight text-[#23201D]">
                  {storyTitle || 'Ohne Titel'}
                </h2>
                <p className="text-xs text-[#6E685F] leading-relaxed">
                  {compiledBook.spreads.length} Doppelseiten · {compiledBook.stats.placed} kuratierte Tafeln. Klicke auf das Buch auf dem Tisch, um es im Vollbild zu öffnen, oder scrolle zurück.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => enterFullScreen(0)}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full text-xs font-medium shadow-xs transition-transform hover:-translate-y-0.5"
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
                  className="w-10 h-10 rounded-full bg-[#EFECE5] hover:bg-[#E5E0D6] text-[#23201D] flex items-center justify-center transition-colors"
                >
                  <Download className="w-4 h-4" />
                </button>
              </div>
            </>
          )}
          </>
        )}
      </aside>

      {/* Subtle Bottom-Right Gate Status Hint */}
      <div className="hidden md:block fixed bottom-6 right-6 z-30 font-mono text-[10px] text-[#23201D]/60 bg-[#FAF8F4]/75 backdrop-blur-md border border-black/8 px-3 py-1.5 rounded-full">
        {gateHint}
      </div>

      {/* Subtle Toast */}
      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 bg-[#23201D] text-[#FAF9F6] px-4 py-2 rounded-full shadow-lg text-xs flex items-center gap-2">
          {toast.type === 'error' ? (
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* ====================================================================
          ALL PRINTS CONTACT SHEET MODAL (FOR LARGE 100+ PHOTO SETS)
         ==================================================================== */}
      {printTrayOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-6">
          <div className="w-full max-w-4xl max-h-[85vh] bg-[#FAF8F4] rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E6E1D8] flex items-center justify-between">
              <div>
                <h3 className="font-serif text-lg">Alle losen Abzüge ({photos.length})</h3>
                <p className="text-xs text-[#8A847C]">Klicke auf einen Abzug, um die Bewertungen einzusehen.</p>
              </div>
              <button
                type="button"
                onClick={() => setPrintTrayOpen(false)}
                className="p-1.5 rounded-full hover:bg-[#EAE5DC]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">
              <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-3">
                {photos.slice(0, visiblePhotoCount).map((photo) => {
                  const isCulled =
                    photo.answers &&
                    (getNoulYesProb(photo.answers.is_unintentionally_blurry) >= bookConfig.cullThreshold ||
                      getNoulYesProb(photo.answers.has_eyes_closed_or_awkward) >= bookConfig.cullThreshold);
                  return (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => {
                        setPrintTrayOpen(false);
                        setInspectedPhotoId(photo.id);
                      }}
                      className={`bg-white p-1.5 pb-2.5 rounded-[3px] border border-[#E6E1D8] hover:border-[#B86B4B] transition-all text-left ${
                        isCulled ? 'opacity-40' : ''
                      }`}
                    >
                      <div className="relative aspect-square bg-[#EFECE5] overflow-hidden">
                        <img src={photo.dataUrl} alt={photo.name} loading="lazy" className="w-full h-full object-cover" />
                        {photo.status === 'done' && !isCulled && (
                          <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#4A6B5D] ring-2 ring-white" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
              {visiblePhotoCount < photos.length && (
                <div className="flex justify-center pt-5">
                  <button
                    type="button"
                    onClick={() => setVisiblePhotoCount((c) => c + 48)}
                    className="px-5 py-2 rounded-full bg-white border border-[#E5E0D6] hover:border-[#23201D] text-xs font-medium"
                  >
                    +{photos.length - visiblePhotoCount} weitere
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          CONTINUOUS 60FPS ORGANIC 3D BOOK OPEN / CLOSE CHOREOGRAPHY
          Book lifts off the 3/4 table in one fluid arc while blooming open from dead-center!
         ==================================================================== */}
      {(readerPhase === 'animating_open' || readerPhase === 'animating_close') &&
        bookTransitionGeom &&
        compiledBook.spreads.length > 0 && (() => {
          const { spreadW, spreadH, halfW, centerX, centerY } = bookTransitionGeom;
          const openingSpread = compiledBook.spreads[activeSpreadIdxSafe];
          const leftPageNum = activeSpreadIdxSafe * 2 + 1;
          const rightPageNum = activeSpreadIdxSafe * 2 + 2;

          return (
            <div className="fixed inset-0 z-50 pointer-events-none book-3d-stage overflow-hidden">
              {/* Warm Gallery Backdrop softly dimming the 3/4 coffee table */}
              <div
                ref={openBackdropRef}
                className="absolute inset-0 bg-[#181614] will-change-[opacity]"
                style={{ opacity: readerPhase === 'animating_close' ? 1 : 0 }}
              />

              {/* 3D Book Rig — centered at (centerX - halfW/2, centerY - spreadH/2) with initial pose locked 1:1 on frame 0 */}
              <div
                ref={openBookRigRef}
                className="absolute will-change-transform"
                style={{
                  left: `${centerX - halfW / 2}px`,
                  top: `${centerY - spreadH / 2}px`,
                  width: `${halfW}px`,
                  height: `${spreadH}px`,
                  transformOrigin: 'center center',
                  transformStyle: 'preserve-3d',
                  transform:
                    readerPhase === 'animating_close'
                      ? `translate3d(${(halfW / 2).toFixed(1)}px, 0px, 0px) rotateX(0deg) rotateY(0deg) rotateZ(0deg) scale(1, 1)`
                      : `translate3d(${(bookTransitionGeom.startCenterX - centerX).toFixed(1)}px, ${(bookTransitionGeom.startCenterY - centerY).toFixed(1)}px, 0px) rotateX(${bookTransitionGeom.startRotX.toFixed(2)}deg) rotateY(${bookTransitionGeom.startRotY.toFixed(2)}deg) rotateZ(${bookTransitionGeom.startRotZ.toFixed(2)}deg) scale(${(bookTransitionGeom.startW / halfW).toFixed(4)}, ${(bookTransitionGeom.startH / spreadH).toFixed(4)})`,
                }}
              >
                {/* RIGHT HALF BASE (Visible immediately underneath as the cloth cover blooms open!) */}
                <div
                  className="absolute inset-0 rounded-r-[8px] shadow-2xl overflow-hidden"
                  style={{
                    backgroundColor: activeBinding.coverBg,
                    padding: '10px 10px 10px 0px',
                  }}
                >
                  <div className="relative w-full h-full bg-[#FCFBF8] rounded-r-[3px] overflow-hidden border-y border-r border-[#DDD8CE]">
                    {openingSpread?.type === 'twoPageSpread' && openingSpread.photos[0] ? (
                      <div className="relative w-full h-full overflow-hidden">
                        <img
                          src={openingSpread.photos[0].dataUrl}
                          alt=""
                          className="absolute top-0 right-0 h-full max-w-none object-cover"
                          style={{
                            width: `${spreadW - 20}px`,
                            objectPosition: openingSpread.photos[0].meta.objectPosition || '50% 50%',
                          }}
                        />
                      </div>
                    ) : (
                      renderPageSlot(openingSpread?.right, rightPageNum)
                    )}
                    <div
                      className="pointer-events-none absolute inset-y-0 left-0 w-6"
                      style={{
                        background:
                          'linear-gradient(90deg, rgba(0,0,0,0.18) 0%, rgba(0,0,0,0.05) 45%, rgba(0,0,0,0) 100%)',
                      }}
                    />
                  </div>
                </div>

                {/* FRONT HARDCOVER LEAF (Hinges smoothly 0deg -> -180deg driven by continuous rAF!) */}
                <div
                  ref={openBookLeafRef}
                  className="book-3d-leaf absolute inset-0 will-change-transform"
                  style={{
                    transform: readerPhase === 'animating_close' ? 'rotateY(-180deg)' : 'rotateY(0deg)',
                  }}
                >
                  {/* Front Face: Woven Hardcover Cloth */}
                  <div className="book-3d-face absolute inset-0">
                    {renderEditorialHardcoverContent({ compact: true })}
                  </div>

                  {/* Back Face: Left Page of Opening Spread */}
                  <div
                    className="book-3d-face-back absolute inset-0 rounded-l-[8px] shadow-2xl overflow-hidden"
                    style={{
                      backgroundColor: activeBinding.coverBg,
                      padding: '10px 0px 10px 10px',
                    }}
                  >
                    <div className="relative w-full h-full bg-[#FCFBF8] rounded-l-[3px] overflow-hidden border-y border-l border-[#DDD8CE]">
                      {openingSpread?.type === 'twoPageSpread' && openingSpread.photos[0] ? (
                        <div className="relative w-full h-full overflow-hidden">
                          <img
                            src={openingSpread.photos[0].dataUrl}
                            alt=""
                            className="absolute top-0 left-0 h-full max-w-none object-cover"
                            style={{
                              width: `${spreadW - 20}px`,
                              objectPosition: openingSpread.photos[0].meta.objectPosition || '50% 50%',
                            }}
                          />
                        </div>
                      ) : (
                        renderPageSlot(openingSpread?.left, leftPageNum)
                      )}
                      <div
                        className="pointer-events-none absolute inset-y-0 right-0 w-6"
                        style={{
                          background:
                            'linear-gradient(270deg, rgba(0,0,0,0.18) 0%, rgba(0,0,0,0.05) 45%, rgba(0,0,0,0) 100%)',
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

      {/* ====================================================================
          FULL-SCREEN GALLERY BOOK READER (OPENED FROM THE COFFEE TABLE)
         ==================================================================== */}
      {isFullScreen && compiledBook.spreads.length > 0 && (
        <div className="fixed inset-0 z-50 bg-[#181614] text-[#FAF9F6] flex flex-col justify-between p-3 sm:p-5 overflow-hidden select-none">
          <div className="reader-chrome-in flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="font-serif text-base sm:text-lg truncate opacity-90">
                {storyTitle || 'Ohne Titel'}
              </span>
              <div className="flex items-center bg-white/10 p-0.5 rounded-full">
                <button
                  type="button"
                  onClick={() => setViewMode('spread')}
                  title="Doppelseiten"
                  className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                    viewMode === 'spread' ? 'bg-white text-[#181614]' : 'text-white/70 hover:text-white'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('flatplan')}
                  title="Seitenübersicht"
                  className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                    viewMode === 'flatplan' ? 'bg-white text-[#181614]' : 'text-white/70 hover:text-white'
                  }`}
                >
                  <Grid className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportJSON}
                title="JSON exportieren"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
              >
                <Download className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={exitFullScreen}
                aria-label="Buch schließen"
                title="Buch schließen"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
              >
                <Minimize2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {viewMode === 'spread' ? (
            <div className="flex-1 min-h-0 flex items-center justify-center my-2 relative">
              <button
                type="button"
                onClick={() => setCurrentSpreadIdx((i) => Math.max(-1, i - 1))}
                disabled={currentSpreadIdx <= -1}
                className="hidden md:flex absolute left-0 z-10 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-15 items-center justify-center transition-colors"
                aria-label="Vorherige"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <div
                className="w-full mx-auto flex items-center justify-center px-0 md:px-14"
                style={{
                  maxWidth: `min(calc(100vw - 24px), calc((100vh - 152px) * ${activeBinding.spreadRatio || 1.6} + 112px))`,
                }}
              >
                {currentSpreadIdx === -1 ? (
                  <div
                    className="w-full"
                    style={{
                      maxWidth: `min(calc(100vw - 120px), calc((100vh - 130px) * ${(activeBinding.closedW || 340) / (activeBinding.closedH || 425)}))`,
                      aspectRatio: `${activeBinding.closedW || 340} / ${activeBinding.closedH || 425}`,
                    }}
                  >
                    {renderEditorialHardcoverContent({ onOpen: () => setCurrentSpreadIdx(0) })}
                  </div>
                ) : (
                  renderSpreadCanvas(compiledBook.spreads[activeSpreadIdxSafe], activeSpreadIdxSafe)
                )}
              </div>

              <button
                type="button"
                onClick={() =>
                  setCurrentSpreadIdx((i) => Math.min(compiledBook.spreads.length - 1, i + 1))
                }
                disabled={currentSpreadIdx >= compiledBook.spreads.length - 1}
                className="hidden md:flex absolute right-0 z-10 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-15 items-center justify-center transition-colors"
                aria-label="Nächste"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto my-4 pr-1">
              <div className="max-w-6xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {compiledBook.spreads.map((sp, idx) => (
                  <div
                    key={idx}
                    onClick={() => {
                      setCurrentSpreadIdx(idx);
                      setViewMode('spread');
                    }}
                    className="cursor-pointer group bg-white/5 hover:bg-white/10 rounded-2xl border border-white/10 hover:border-white/30 p-3 transition-all"
                  >
                    <div className="p-1 rounded-[5px]" style={{ backgroundColor: activeBinding.coverBg }}>
                      <div className="aspect-[16/10] bg-[#FAF8F4] rounded-[2px] overflow-hidden flex">
                        {sp.type === 'twoPageSpread' && sp.photos[0] ? (
                          <img
                            src={sp.photos[0].dataUrl}
                            alt=""
                            className="w-full h-full object-cover"
                            style={{ objectPosition: sp.photos[0].meta.objectPosition || '50% 50%' }}
                          />
                        ) : (
                          <>
                            <div className="w-1/2 h-full p-1 border-r border-[#ECE8E0]">
                              {sp.left?.photos[0] && (
                                <img
                                  src={sp.left.photos[0].dataUrl}
                                  alt=""
                                  className="w-full h-full object-cover rounded-[1px]"
                                  style={{ objectPosition: sp.left.photos[0].meta.objectPosition || '50% 50%' }}
                                />
                              )}
                            </div>
                            <div className="w-1/2 h-full p-1">
                              {sp.right?.photos[0] && (
                                <img
                                  src={sp.right.photos[0].dataUrl}
                                  alt=""
                                  className="w-full h-full object-cover rounded-[1px]"
                                  style={{ objectPosition: sp.right.photos[0].meta.objectPosition || '50% 50%' }}
                                />
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between px-0.5 text-xs">
                      <span className="font-serif text-white/90">
                        {formatChapterLabel(sp.chapter)}
                      </span>
                      <span className="font-mono text-[11px] text-white/50">
                        {idx * 2 + 1}–{idx * 2 + 2}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Bottom Chapter Bookmark Ribbons & Folio Counter */}
          <div className="reader-chrome-in flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto max-w-full pb-0.5">
              <button
                type="button"
                onClick={() => {
                  setViewMode('spread');
                  setCurrentSpreadIdx(-1);
                }}
                className={`shrink-0 px-3 py-1 rounded-full text-xs transition-colors ${
                  currentSpreadIdx === -1 && viewMode === 'spread'
                    ? 'bg-white text-[#181614]'
                    : 'text-white/65 hover:text-white hover:bg-white/10'
                }`}
              >
                Einband
              </button>
              {compiledBook.chapterSummary.map((ch) => {
                const firstIdx = compiledBook.spreads.findIndex((s) => s.chapter === ch.key);
                const isCurrent =
                  viewMode === 'spread' &&
                  currentSpreadIdx >= 0 &&
                  compiledBook.spreads[currentSpreadIdx]?.chapter === ch.key;
                return (
                  <div
                    key={ch.key}
                    className={`shrink-0 inline-flex items-center rounded-full text-xs transition-all ${
                      isCurrent
                        ? 'bg-[#B86B4B] text-white pl-3 pr-1 py-0.5 gap-1.5'
                        : 'text-white/65 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setViewMode('spread');
                        if (firstIdx >= 0) setCurrentSpreadIdx(firstIdx);
                      }}
                      className={`capitalize ${isCurrent ? 'py-0.5' : 'px-3 py-1'}`}
                    >
                      {ch.label}
                    </button>
                    {isCurrent && (
                      <span className="inline-flex items-center gap-0.5 bg-black/20 rounded-full px-1 py-0.5">
                        <button
                          type="button"
                          disabled={ch.spreadsCount <= 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            adjustChapterSpreads(ch.key, -1);
                          }}
                          className="w-4 h-4 rounded-full hover:bg-white/20 disabled:opacity-30 flex items-center justify-center"
                        >
                          <Minus className="w-2.5 h-2.5" />
                        </button>
                        <span className="font-mono text-[10px] px-0.5">{ch.spreadsCount}</span>
                        <button
                          type="button"
                          disabled={ch.spreadsCount >= ch.totalPhotos}
                          onClick={(e) => {
                            e.stopPropagation();
                            adjustChapterSpreads(ch.key, 1);
                          }}
                          className="w-4 h-4 rounded-full hover:bg-white/20 disabled:opacity-30 flex items-center justify-center"
                        >
                          <Plus className="w-2.5 h-2.5" />
                        </button>
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex items-center gap-4 text-xs text-[#A8A29E] font-mono shrink-0">
              <button
                type="button"
                onClick={() => setCurrentSpreadIdx((i) => Math.max(-1, i - 1))}
                disabled={currentSpreadIdx <= -1}
                className="md:hidden p-2 rounded-full bg-white/10 disabled:opacity-20"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span>
                {currentSpreadIdx === -1
                  ? 'Einband'
                  : `${activeSpreadIdxSafe + 1} / ${compiledBook.spreads.length}`}
              </span>
              <button
                type="button"
                onClick={() =>
                  setCurrentSpreadIdx((i) => Math.min(compiledBook.spreads.length - 1, i + 1))
                }
                disabled={currentSpreadIdx >= compiledBook.spreads.length - 1}
                className="md:hidden p-2 rounded-full bg-white/10 disabled:opacity-20"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          OUT-OF-THE-WAY STUDIO / ADVANCED DRAWER (API, QUESTIONS, LOGS)
         ==================================================================== */}
      {studioOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-xs">
          <div className="w-full max-w-xl bg-white h-full shadow-2xl flex flex-col">
            {/* Drawer Header */}
            <div className="px-6 pt-5 pb-3 border-b border-[#E6E2DA] flex items-center justify-between">
              <div>
                <h3 className="font-serif text-xl font-medium">Studio &amp; Erweitert</h3>
                <p className="text-xs text-[#8A847C]">
                  Analyse-Engine, KI-Fragen, Kostenübersicht und Protokoll.
                </p>
              </div>
              <button onClick={() => setStudioOpen(false)} className="p-1.5 rounded-full hover:bg-[#F7F5F0]">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Tabs */}
            <div className="px-6 pt-3 border-b border-[#E6E2DA] flex items-center gap-4">
              {[
                { id: 'api', label: 'API & Kosten' },
                { id: 'schema', label: `Fragen (${Object.keys(activeQuestions).length})` },
                { id: 'logs', label: `Protokoll${debugLogs.length ? ` (${debugLogs.length})` : ''}` },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setStudioTab(t.id)}
                  className={`pb-2.5 text-xs font-medium border-b-2 transition-colors ${
                    studioTab === t.id
                      ? 'border-[#B86B4B] text-[#23201D]'
                      : 'border-transparent text-[#8A847C] hover:text-[#23201D]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {studioTab === 'api' && (
                <>
                  {/* Engine Selector */}
                  <div className="space-y-2">
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#8A847C]">
                      Klassifizierungs-Engine
                    </div>
                    {[
                      {
                        id: 'decisions',
                        title: 'Live Gemini Decisions API (gemini-decision-1)',
                        desc: 'Schnelle, kalibrierte Bewertung mit 0 Ausgabe-Tokens (~0,10 $ / 1 Mio. Eingabe-Tokens).',
                      },
                      {
                        id: 'gemini_vision',
                        title: 'Gemini Vision Fallback (gemini-3-flash-preview)',
                        desc: 'Strukturierte JSON-Ausgabe über generateContent.',
                      },
                      {
                        id: 'simulator',
                        title: 'Offline-Demo-Simulator',
                        desc: 'Sofortige lokale Bewertungen zum Testen von Layouts ohne API-Aufrufe.',
                      },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setEngineMode(opt.id)}
                        className={`w-full text-left p-3.5 rounded-2xl border transition-all ${
                          engineMode === opt.id
                            ? 'border-[#B86B4B] bg-[#B86B4B]/5'
                            : 'border-[#E6E2DA] bg-[#FAF9F6]'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span>{opt.title}</span>
                          {engineMode === opt.id && <Check className="w-4 h-4 text-[#B86B4B]" />}
                        </div>
                        <p className="text-[11px] text-[#6E6A63] mt-1">{opt.desc}</p>
                      </button>
                    ))}
                  </div>

                  {/* API Key + Test Connection */}
                  <div className="space-y-2.5">
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#8A847C]">
                      Google AI Studio API-Schlüssel
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="password"
                        value={apiKey}
                        onChange={(e) => setApiKey(e.target.value)}
                        placeholder="AIza..."
                        className="flex-1 min-w-0 rounded-xl border border-[#E6E2DA] bg-[#FAF9F6] px-3.5 py-2 text-sm font-mono focus:outline-none focus:border-[#B86B4B]"
                      />
                      <button
                        onClick={handleTestConnection}
                        disabled={testConnState.loading}
                        className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#23201D] text-white text-xs font-medium disabled:opacity-50"
                      >
                        {testConnState.loading ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Wifi className="w-3.5 h-3.5" />
                        )}
                        <span>Testen</span>
                      </button>
                    </div>
                    {testConnState.result && (
                      <div
                        className={`rounded-xl border p-3 text-xs space-y-1.5 ${
                          testConnState.result.ok
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                            : 'bg-red-50 border-red-200 text-red-950'
                        }`}
                      >
                        <div className="flex items-center justify-between font-medium">
                          <span>{testConnState.result.ok ? 'Verbunden' : 'Verbindung fehlgeschlagen'}</span>
                          <span className="font-mono text-[11px]">
                            HTTP {testConnState.result.status} • {testConnState.result.latencyMs}ms
                          </span>
                        </div>
                        {testConnState.result.hint && (
                          <p className="text-[11px]">{testConnState.result.hint}</p>
                        )}
                      </div>
                    )}
                    <label className="flex items-center gap-2 text-xs text-[#6E6A63] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={saveKeyToStorage}
                        onChange={(e) => setSaveKeyToStorage(e.target.checked)}
                        className="accent-[#B86B4B]"
                      />
                      <span>API-Schlüssel in diesem Browser merken</span>
                    </label>
                  </div>

                  {/* Cost & Token Burn */}
                  <div className="p-4 rounded-2xl bg-[#FAF9F6] border border-[#E6E2DA] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#8A847C] flex items-center gap-1">
                        <DollarSign className="w-3.5 h-3.5 text-[#4A6B5D]" />
                        <span>API-Kosten &amp; Verbrauch</span>
                      </span>
                      {sessionUsage.calls > 0 && (
                        <button
                          onClick={() =>
                            setSessionUsage({ calls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0, exactCalls: 0 })
                          }
                          className="text-[11px] text-[#6E6A63] hover:text-[#23201D]"
                        >
                          Zurücksetzen
                        </button>
                      )}
                    </div>
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs text-[#6E6A63]">Sitzungsverbrauch ({sessionUsage.calls} Live-Aufrufe)</span>
                      <span className="font-mono text-base font-semibold">{formatUsd(sessionUsage.costUsd)}</span>
                    </div>
                    <div className="text-[11px] text-[#8A847C]">
                      Geschätzter Durchlauf ({photos.length} Fotos):{' '}
                      <strong className="font-mono text-[#23201D]">
                        {formatUsd(estimatedBatchDecisions.totalCostUsd)}
                      </strong>{' '}
                      (~{estimatedBatchDecisions.totalTokens.toLocaleString('de-DE')} Eingabe-Tokens)
                    </div>
                  </div>

                  {/* Fine-Tune Culling & Rhythm */}
                  <div className="p-4 rounded-2xl bg-[#FAF9F6] border border-[#E6E2DA] space-y-4">
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#8A847C]">
                      Kuratierungs-Empfindlichkeit
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span>Grenzwert für Unschärfe / geschlossene Augen</span>
                        <span className="font-mono font-medium">{Math.round(bookConfig.cullThreshold * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0.5}
                        max={0.95}
                        step={0.02}
                        value={bookConfig.cullThreshold}
                        onChange={(e) =>
                          setBookConfig((c) => ({ ...c, cullThreshold: Number(e.target.value) }))
                        }
                        className="w-full accent-[#B86B4B]"
                      />
                    </div>
                    {/* 3-Level Temporal Continuity Adherence Scale (Strict / Balanced / Artistic) */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span>Zeitliche Kontinuität</span>
                        <span className="font-mono text-[10px] uppercase text-[#8A847C]">
                          {compiledBook.timelineSource && compiledBook.timelineSource !== 'none'
                            ? compiledBook.timelineSource
                            : 'auto'}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#EFECE5]">
                        {[
                          { id: 'strict', label: 'Streng' },
                          { id: 'balanced', label: 'Ausgewogen' },
                          { id: 'artistic', label: 'Künstlerisch' },
                        ].map((opt) => {
                          const currentMode =
                            bookConfig.temporalAdherence ||
                            (bookConfig.enforceTimeline === false ? 'artistic' : 'balanced');
                          const active = currentMode === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                setBookConfig((c) => ({
                                  ...c,
                                  temporalAdherence: opt.id,
                                  enforceTimeline: opt.id !== 'artistic',
                                }))
                              }
                              className={`py-1.5 rounded-lg text-[11px] font-medium transition-all ${
                                active
                                  ? 'bg-[#23201D] text-[#FAF8F4] shadow-xs'
                                  : 'text-[#6E685F] hover:text-[#23201D]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-[11px] text-[#7A746B] leading-snug">
                        {(bookConfig.temporalAdherence || 'balanced') === 'strict'
                          ? 'Keine Zeitsprünge – jede Doppelseite folgt streng chronologisch.'
                          : (bookConfig.temporalAdherence || 'balanced') === 'artistic'
                          ? 'Freie redaktionelle Reihenfolge – visuelle Stimmung & Harmonie stehen im Vordergrund (ideal für Instagram / Zines).'
                          : 'Hält Kapitel chronologisch und erlaubt lokale Paarungen innerhalb naher Momente.'}
                      </p>
                    </div>
                    <label className="flex items-center gap-2.5 text-xs text-[#23201D] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={bookConfig.enforceRhythm}
                        onChange={(e) =>
                          setBookConfig((c) => ({ ...c, enforceRhythm: e.target.checked }))
                        }
                        className="accent-[#B86B4B]"
                      />
                      <span>Visuellen Rhythmus wahren (lebhafte &amp; ruhige Seiten abwechseln)</span>
                    </label>
                    <label className="flex items-center gap-2.5 text-xs text-[#23201D] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showArtDirectorOverlay}
                        onChange={(e) => setShowArtDirectorOverlay(e.target.checked)}
                        className="accent-[#B86B4B]"
                      />
                      <span>Layout- &amp; Bewertungsnotizen auf Buchseiten anzeigen</span>
                    </label>
                  </div>
                </>
              )}

              {studioTab === 'schema' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    {[
                      { id: 'layer2', label: 'Ebene 2 (Geschichte)' },
                      { id: 'layer1', label: 'Ebene 1 (Visuell)' },
                      { id: 'payload', label: 'Roh-JSON' },
                    ].map((st) => (
                      <button
                        key={st.id}
                        onClick={() => setSchemaSubTab(st.id)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium ${
                          schemaSubTab === st.id
                            ? 'bg-[#23201D] text-white'
                            : 'bg-[#F7F5F0] text-[#6E6A63]'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>

                  {schemaSubTab === 'payload' ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-mono text-[#8A847C]">POST /v1beta/decisions</span>
                        <button
                          onClick={async () => {
                            const ok = await copyToClipboard(rawDecisionsPayload);
                            showToast(ok ? 'JSON-Payload kopiert.' : 'Kopieren vom Browser blockiert.', ok ? 'success' : 'error');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F7F5F0] text-xs font-medium"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Kopieren</span>
                        </button>
                      </div>
                      <pre className="bg-[#1C1917] text-[#E7E5E0] p-3.5 rounded-xl text-[10px] font-mono overflow-x-auto leading-relaxed">
                        {rawDecisionsPayload}
                      </pre>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-2.5">
                        {Object.entries(schemaSubTab === 'layer1' ? LAYER_1_QUESTIONS : layer2Questions).map(
                          ([key, q]) => {
                            const isDisabled = Boolean(disabledQuestions[key]);
                            return (
                              <div
                                key={key}
                                className={`p-3.5 rounded-xl border ${
                                  isDisabled ? 'opacity-50 border-[#E6E2DA]' : 'border-[#E6E2DA] bg-[#FAF9F6]'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <span className="font-mono text-xs font-semibold">{key}</span>
                                      <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-white border border-[#E6E2DA] text-[#6E6A63]">
                                        {q.type}
                                      </span>
                                    </div>
                                    <p className="text-xs text-[#57534E] mt-1">{q.instructions}</p>
                                  </div>
                                  <button
                                    onClick={() =>
                                      setDisabledQuestions((prev) => ({ ...prev, [key]: !prev[key] }))
                                    }
                                    className="text-[11px] px-2 py-0.5 rounded border border-[#E6E2DA] bg-white shrink-0"
                                  >
                                    {isDisabled ? 'Aus' : 'An'}
                                  </button>
                                </div>
                              </div>
                            );
                          }
                        )}
                      </div>

                      {schemaSubTab === 'layer2' && (
                        <div className="p-3.5 rounded-xl border border-[#E6E2DA] space-y-2">
                          <div className="text-xs font-medium">Eigene Ja/Nein-Prüfung hinzufügen</div>
                          <input
                            type="text"
                            value={newQuestionKey}
                            onChange={(e) => setNewQuestionKey(e.target.value)}
                            placeholder="snake_case_schluessel"
                            className="w-full rounded-lg border border-[#E6E2DA] px-3 py-1.5 text-xs font-mono"
                          />
                          <input
                            type="text"
                            value={newQuestionText}
                            onChange={(e) => setNewQuestionText(e.target.value)}
                            placeholder="Frage…"
                            className="w-full rounded-lg border border-[#E6E2DA] px-3 py-1.5 text-xs"
                          />
                          <button
                            onClick={handleAddCustomNoul}
                            disabled={!newQuestionKey.trim() || !newQuestionText.trim()}
                            className="px-3 py-1.5 rounded-lg bg-[#23201D] text-white text-xs disabled:opacity-40"
                          >
                            Prüfung hinzufügen
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {studioTab === 'logs' && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={async () => {
                        const ok = await copyToClipboard(JSON.stringify(debugLogs, null, 2));
                        showToast(ok ? 'Protokoll kopiert.' : 'Kopieren blockiert – Text manuell markieren.', ok ? 'success' : 'error');
                      }}
                      disabled={debugLogs.length === 0}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F7F5F0] disabled:opacity-40 text-xs font-medium"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Protokoll kopieren</span>
                    </button>
                    <button
                      onClick={() => {
                        setDebugLogs([]);
                        setExpandedLogIds({});
                      }}
                      disabled={debugLogs.length === 0}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E6E2DA] disabled:opacity-40 text-xs font-medium"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Leeren</span>
                    </button>
                  </div>

                  {debugLogs.length === 0 ? (
                    <div className="text-center py-12 text-xs text-[#8A847C]">Keine Fehler aufgezeichnet.</div>
                  ) : (
                    debugLogs.map((log) => {
                      const expanded = Boolean(expandedLogIds[log.id]);
                      return (
                        <div key={log.id} className="rounded-xl border border-[#E6E2DA] bg-[#FAF9F6] p-3 space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-red-700">
                              {log.status} • {log.filename}
                            </span>
                            <span className="font-mono text-[10px] text-[#8A847C]">{log.timestamp}</span>
                          </div>
                          <p className="text-xs text-[#57534E] break-words">{log.message}</p>
                          <button
                            onClick={() =>
                              setExpandedLogIds((prev) => ({ ...prev, [log.id]: !prev[log.id] }))
                            }
                            className="text-[11px] text-[#6E6A63] hover:text-[#23201D] inline-flex items-center gap-1"
                          >
                            {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                            <span>{expanded ? 'Rohdetails ausblenden' : 'Rohdetails anzeigen'}</span>
                          </button>
                          {expanded && (
                            <pre className="bg-[#1C1917] text-[#E7E5E0] p-2.5 rounded-lg text-[10px] font-mono overflow-x-auto max-h-44">
                              {log.rawBody || 'Kein Antwortinhalt'}
                            </pre>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          PER-PHOTO INSPECTOR DRAWER
         ==================================================================== */}
      {inspectedPhoto && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white h-full shadow-2xl p-6 flex flex-col overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E6E2DA] pb-4 mb-4">
              <div className="min-w-0">
                <h3 className="font-medium text-sm truncate">{inspectedPhoto.name}</h3>
                <p className="text-xs text-[#8A847C]">
                  {inspectedPhoto.width}×{inspectedPhoto.height} • {formatBytes(inspectedPhoto.resizedBytes)}
                  {inspectedPhoto.latencyMs ? ` • ${inspectedPhoto.latencyMs}ms` : ''}
                </p>
              </div>
              <button onClick={() => setInspectedPhotoId(null)} className="p-1.5 rounded-full hover:bg-[#F7F5F0]">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-2xl overflow-hidden bg-[#F7F5F0] mb-4 max-h-56 flex items-center justify-center">
              <img src={inspectedPhoto.dataUrl} alt={inspectedPhoto.name} className="max-h-56 w-auto object-contain" />
            </div>

            {!inspectedPhoto.answers ? (
              <div className="text-center py-8 text-xs text-[#8A847C]">
                {inspectedPhoto.error ? (
                  <span className="text-red-600">{inspectedPhoto.error}</span>
                ) : (
                  'Noch nicht analysiert.'
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                {Object.entries(inspectedPhoto.answers).map(([key, ans]) => {
                  const q = activeQuestions[key];
                  if (!q) return null;
                  return (
                    <div key={key} className="p-3 rounded-xl border border-[#E6E2DA] bg-[#FAF9F6] flex items-center justify-between text-xs">
                      <span className="text-[#6E6A63] capitalize">{key.replace(/_/g, ' ')}</span>
                      <span className="font-medium text-[#23201D]">
                        {q.type === 'choice' && getChoiceValue(ans).replace(/_/g, ' ')}
                        {q.type === 'noul' && `${Math.round(getNoulYesProb(ans) * 100)}%`}
                        {q.type === 'score' && `${getContinuousScore(ans).toFixed(2)} / 3`}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}