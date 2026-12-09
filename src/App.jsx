import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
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
    instructions: 'Does a primary human subject have eyes awkwardly mid-blink, an unflattering accidental expression, or an awkward crop?',
  },
  visual_composition_score: {
    type: 'score',
    instructions: 'Evaluate the overall photographic composition, framing, exposure, and visual polish.',
    criteria: [
      'Poor framing, bad exposure, or cluttered/accidental snapshot.',
      'Acceptable snapshot with decent clarity but ordinary composition.',
      'Strong, well-composed photograph with appealing light and clear subject.',
      'Editorial-grade hero photograph with exceptional light, framing, and visual impact.',
    ],
  },
};

// ============================================================================
// 2. LAYER 2 PRESETS (Story-Thread Specific Schemas)
// ============================================================================
const LAYER_2_PRESETS = {
  wedding: {
    id: 'wedding',
    name: 'Wedding Day',
    description: 'A full wedding day narrative from quiet morning prep to late-night celebration.',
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
    name: 'Random Week / Everyday Moments',
    description: 'An editorial slice-of-life zine of quiet routines, outings, food, and small details.',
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
    return 'Browser blocked the request or network failed (often CORS preflight on /v1beta/decisions from a sandboxed preview, or offline). Try Gemini Vision Fallback or verify network access.';
  }
  if (status === 401) {
    return 'Invalid or missing API key. Double-check your Google AI Studio key in Settings.';
  }
  if (status === 403) {
    return 'Permission denied (403). Your API key may lack access to gemini-decision-1, or billing / EEA region restrictions may apply to this Beta endpoint.';
  }
  if (status === 400) {
    if (bodyLower.includes('model') || bodyLower.includes('not found')) {
      return 'Bad Request (400): Model or endpoint parameter rejected. Confirm gemini-decision-1 is enabled for your project.';
    }
    return 'Schema or payload validation error (400). Inspect the raw response below for the exact rejected field.';
  }
  if (status === 404) {
    return 'Endpoint or model not found (404). The v1beta/decisions endpoint or gemini-decision-1 may not be available on this key.';
  }
  if (status === 429) {
    return 'Rate limit or quota exceeded (429). Wait a moment or check your Google AI Studio quota.';
  }
  return 'Unexpected API error. Inspect the raw response below for details.';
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
Given a user's story thread description, generate a tailored classification schema:
1. "chapters": 5 to 7 snake_case narrative chapter keys in STRICT chronological order matching the user's narrative arc, each with a concise, visually distinct 1-sentence description (focus on concrete visual cues like location, transit, indoor vs outdoor, crowd vs couple so similar scenes don't collide). (We will automatically append "other").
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
function applyMonotonicTemporalSmoothing(candidates, narrativeChapters) {
  const N = candidates.length;
  const K = narrativeChapters.length;
  if (N < 4 || K < 2) return candidates;

  const { sorted, source } = getChronologicalOrder(candidates);
  // Only smooth when we have a real timeline signal (EXIF timestamps or sequential camera filenames)
  if (source === 'none') return candidates;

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
    // Gentle chronological position prior so early frames don't jump to the finale on weak evidence
    const relPos = N > 1 ? photo._chronoIdx / (N - 1) : 0.5;
    const expectedPos = K > 1 ? chIdx / (K - 1) : 0.5;
    const posPenalty = -0.35 * Math.abs(relPos - expectedPos);
    return Math.log(Math.max(0.03, p)) + posPenalty;
  };

  sorted.forEach((p, idx) => {
    p._chronoIdx = idx;
  });

  // Base case
  for (let c = 0; c < K; c++) {
    dp[0][c] = getChapterEmission(sorted[0], c) - 0.15 * c;
    back[0][c] = c;
  }

  // Forward monotonic Viterbi pass (chapters only stay or advance forward in time)
  for (let i = 1; i < N; i++) {
    for (let c = 0; c < K; c++) {
      const emit = getChapterEmission(sorted[i], c);
      let bestScore = -Infinity;
      let bestPrev = 0;
      for (let prev = 0; prev <= c; prev++) {
        // Small penalty for switching chapters; slightly larger for skipping chapters
        const jump = c - prev;
        const transPenalty = jump === 0 ? 0 : jump === 1 ? -0.32 : -0.55 * jump;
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
      chapter: p.meta.chapter === 'other' && getChoiceConfidence(p.answers?.story_chapter) > 0.8 ? 'other' : assigned[idx],
      chronoRank: idx,
      timelineSource: source,
    },
  }));
}

function compilePhotoBook(photos, config, layer2Questions, chapterWeights = {}, chapterSpreadDeltas = {}) {
  const classified = photos.filter((p) => p.status === 'done' && p.answers);
  if (classified.length === 0) {
    return {
      spreads: [],
      culled: [],
      unused: [],
      chapterSummary: [],
      timelineSource: 'none',
      stats: { total: photos.length, kept: 0, culled: 0, placed: 0 },
    };
  }

  const chapterOrder = Object.keys(layer2Questions?.story_chapter?.criteria || { other: '' });
  const narrativeChapters = chapterOrder.filter((k) => k !== 'other');
  const layer2NoulKeys = Object.entries(layer2Questions || {})
    .filter(([k, q]) => q.type === 'noul' && k !== 'is_signature_favorite_moment')
    .map(([k]) => k);

  // 1. Score & Cull
  const culled = [];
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
            ? `Unintentional blur (${Math.round(blurProb * 100)}%)`
            : `Eyes closed / awkward (${Math.round(awkwardProb * 100)}%)`,
      });
    } else {
      candidates.push(enriched);
    }
  });

  // 1b. Temporal Timeline Ordering + Monotonic Viterbi Chapter Smoothing
  if (config.enforceTimeline !== false && candidates.length >= 4 && narrativeChapters.length >= 2) {
    candidates = applyMonotonicTemporalSmoothing(candidates, narrativeChapters);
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

  // Helper to build a single page (left or right) from a chapter pool
  const buildSinglePage = (ch, lastPageTemplate, lastPageEnergy, reserveOneForRight = false) => {
    const pool = remainingInChapter(ch);
    if (pool.length === 0) return null;

    // Favorite hero portraits ALWAYS get a dedicated full-page showcase
    if (pool[0]?.meta?.isFavoriteHero && config.templates.fullPage) {
      const chosen = pool[0];
      takePhoto(chosen, ch);
      return {
        template: 'fullPage',
        chapter: ch,
        photos: [chosen],
        energy: chosen.meta.energy,
        chronoRank: chosen.meta.chronoRank,
        placementReason: `Signature Moment Hero • Composition ${chosen.meta.compScore}/3 • Story ${chosen.meta.impScore}/3`,
      };
    }

    if (reserveOneForRight && pool.length <= 2 && config.templates.fullPage) {
      const chosen = pool[0];
      takePhoto(chosen, ch);
      return {
        template: 'fullPage',
        chapter: ch,
        photos: [chosen],
        energy: chosen.meta.energy,
        chronoRank: chosen.meta.chronoRank,
        placementReason: `Full Page Hero • Composition ${chosen.meta.compScore}/3 • Story ${chosen.meta.impScore}/3`,
      };
    }

    const allow4Up =
      config.templates.fourUp &&
      (!config.enforceRhythm || lastPageTemplate !== 'fourUp') &&
      pool.length >= (reserveOneForRight ? 5 : 4);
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
          placementReason: `4-Up Detail Grid • Cohesive ${chosen4[0].meta.lighting.replace(/_/g, ' ')} palette`,
        };
      }
    }

    if (allow2Up) {
      let bestPair = null;
      let bestPairScore = -1;
      for (let i = 0; i < Math.min(pool.length, 8); i++) {
        for (let j = i + 1; j < Math.min(pool.length, 10); j++) {
          const a = pool[i];
          const b = pool[j];
          const sameLight = a.meta.lighting === b.meta.lighting;
          const diffScale = a.meta.shotScale !== b.meta.shotScale;
          const sameOrient =
            (a.aspect === 'portrait' && b.aspect === 'portrait') ||
            (a.aspect !== 'portrait' && b.aspect !== 'portrait');
          if (sameLight && (diffScale || sameOrient)) {
            const pairScore = (sameOrient ? 3 : 0) + (diffScale ? 2 : 0) + (sameLight ? 1 : 0);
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
        pair.forEach((p) => takePhoto(p, ch));
        const layoutDir =
          pair[0].aspect === 'portrait' && pair[1].aspect === 'portrait' ? 'sideBySide' : 'stacked';
        return {
          template: 'twoUp',
          layoutDir,
          chapter: ch,
          photos: pair,
          energy: pair[0].meta.energy,
          chronoRank: pair[0].meta.chronoRank,
          placementReason: bestPair
            ? `2-Up ${layoutDir === 'sideBySide' ? 'Side-by-Side' : 'Stacked'} • Matching ${pair[0].meta.lighting.replace(/_/g, ' ')} light`
            : `2-Up ${layoutDir === 'sideBySide' ? 'Side-by-Side' : 'Stacked'} • Chapter continuity`,
        };
      }
    }

    if (allowFull || pool.length > 0) {
      let chosen = pool[0];
      if (config.enforceRhythm && lastPageEnergy === 'high_energy') {
        const calm = pool.find((p) => p.meta.energy === 'quiet_still' || p.meta.energy === 'posed_formal');
        if (calm) chosen = calm;
      }
      takePhoto(chosen, ch);
      return {
        template: 'fullPage',
        chapter: ch,
        photos: [chosen],
        energy: chosen.meta.energy,
        chronoRank: chosen.meta.chronoRank,
        placementReason: `Full Page Hero • Composition ${chosen.meta.compScore}/3 • Story ${chosen.meta.impScore}/3${
          config.enforceRhythm && lastPageEnergy === 'high_energy' && chosen.meta.energy === 'quiet_still'
            ? ' • Breathing room'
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

    // Anchor this chapter with a 2-Page Panoramic Spread (Favorite Moment Hero gets top priority!)
    if (config.templates.twoPageSpread && builtForChapter < budget) {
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
            ? `Signature Favorite Spread • ${Math.round(hero.meta.favoriteProb * 100)}% match • Composition ${hero.meta.compScore}/3`
            : `2-Page Panoramic Anchor • Gutter-safe (${hero.meta.subjectPos}) • Composition ${hero.meta.compScore}/3`,
        });
        builtForChapter += 1;
        chapterSpreadCount[ch] += 1;
        lastTemplate = 'twoPageSpread';
        lastEnergy = hero.meta.energy;
      }
    }

    while (builtForChapter < budget && remainingInChapter(ch).length > 0) {
      const hasMultipleLeft = remainingInChapter(ch).length >= 2;
      const left = buildSinglePage(ch, lastTemplate, lastEnergy, hasMultipleLeft);
      if (!left) break;
      lastTemplate = left.template;
      lastEnergy = left.energy;

      const right = buildSinglePage(ch, lastTemplate, lastEnergy, false);
      if (right) {
        lastTemplate = right.template;
        lastEnergy = right.energy;
      }

      // Order left & right chronologically inside the spread
      const orderedLeft = right && right.chronoRank < left.chronoRank ? right : left;
      const orderedRight = right && right.chronoRank < left.chronoRank ? left : right;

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

    // Sort spreads within this chapter chronologically so the story flows forward in time
    chapterSpreads.sort((a, b) => a.chronoRank - b.chronoRank);
    chapterSpreads.forEach((sp) => {
      spreads.push({ ...sp, index: spreads.length });
    });
  }

  const unused = candidates.filter((p) => !usedIds.has(p.id));
  const chapterSummary = activeChapters.map((ch) => ({
    key: ch,
    label: ch.replace(/_/g, ' '),
    totalPhotos: byChapter[ch].length,
    placedPhotos: chapterPlacedCount[ch] || 0,
    spreadsCount: chapterSpreadCount[ch] || 0,
    budget: chapterBudgets[ch] || 0,
  }));

  return {
    spreads,
    culled,
    unused,
    chapterSummary,
    timelineSource: detectedTimelineSource,
    stats: {
      total: photos.length,
      kept: candidates.length,
      culled: culled.length,
      placed: usedIds.size,
    },
  };
}

// ============================================================================
// 8. MAIN APPLICATION COMPONENT (CONTINUOUS 3-ACT 2.5D PARALLAX WORKBENCH)
// ============================================================================
// BOOKBINDING CLOTH PALETTES (Tactile Cover & Binding Swatches)
// ============================================================================
const BOOK_BINDINGS = [
  { id: 'cobalt', name: 'Cobalt', coverBg: '#1B3F8B', coverText: '#85C1F2', spine: '#132D66', trim: '#A8D4F8', muted: '#6FA8DC' },
  { id: 'linen', name: 'Linen', coverBg: '#E7E0D4', coverText: '#2A2622', spine: '#D1C7B6', trim: '#B86B4B', muted: '#7A7368' },
  { id: 'terracotta', name: 'Clay', coverBg: '#B4694D', coverText: '#FAF6F0', spine: '#95523A', trim: '#F4DFC8', muted: '#E8CFC2' },
  { id: 'sage', name: 'Sage', coverBg: '#4D6559', coverText: '#F6F4EF', spine: '#3B5046', trim: '#D8E4DD', muted: '#B8C9C0' },
  { id: 'charcoal', name: 'Ink', coverBg: '#262422', coverText: '#F4F0E8', spine: '#191716', trim: '#D9B487', muted: '#9E978E' },
  { id: 'sand', name: 'Oat', coverBg: '#CFC3B1', coverText: '#2A2622', spine: '#BAA991', trim: '#7A563E', muted: '#696054' },
];

// Organic loose-print scatter coordinates around the Act II studio desk
const LOOSE_PRINT_SLOTS = [
  { left: '3%', top: '6%', rot: -11, w: 176, aspect: '4/3', depth: 0.9 },
  { left: '19%', top: '3%', rot: 7, w: 158, aspect: '3/4', depth: 0.65 },
  { left: '72%', top: '4%', rot: -8, w: 172, aspect: '4/3', depth: 0.85 },
  { left: '84%', top: '12%', rot: 12, w: 164, aspect: '3/4', depth: 1.05 },
  { left: '2%', top: '38%', rot: 9, w: 168, aspect: '3/4', depth: 0.75 },
  { left: '86%', top: '44%', rot: -9, w: 174, aspect: '4/3', depth: 0.95 },
  { left: '4%', top: '71%', rot: -7, w: 184, aspect: '4/3', depth: 1.1 },
  { left: '22%', top: '78%', rot: 10, w: 162, aspect: '3/4', depth: 0.7 },
  { left: '66%', top: '79%', rot: -10, w: 178, aspect: '4/3', depth: 0.8 },
  { left: '82%', top: '72%', rot: 6, w: 166, aspect: '3/4', depth: 1.0 },
  { left: '41%', top: '2%', rot: -4, w: 156, aspect: '4/3', depth: 0.55 },
  { left: '48%', top: '82%', rot: 5, w: 168, aspect: '4/3', depth: 0.6 },
];

export default function App() {
  // Continuous 3-act spatial navigation ('unbound' | 'prototype' | 'table')
  const [activeAct, setActiveAct] = useState('unbound');
  const [bookBindingId, setBookBindingId] = useState('cobalt');
  const [printTrayOpen, setPrintTrayOpen] = useState(false);

  // Refs for zero-rerender 60fps CSS-variable parallax
  const rootRef = useRef(null);
  const actUnboundRef = useRef(null);
  const actPrototypeRef = useRef(null);
  const actTableRef = useRef(null);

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

  // Act I: Story & Schema State
  const [activePresetId, setActivePresetId] = useState('wedding');
  const [storyTitle, setStoryTitle] = useState(LAYER_2_PRESETS.wedding.name);
  const [storyPrompt, setStoryPrompt] = useState('');
  const [layer2Questions, setLayer2Questions] = useState(LAYER_2_PRESETS.wedding.questions);
  const [disabledQuestions, setDisabledQuestions] = useState({});
  const [schemaSubTab, setSchemaSubTab] = useState('layer2'); // 'layer1' | 'layer2' | 'payload'
  const [isGeneratingSchema, setIsGeneratingSchema] = useState(false);
  const [newQuestionKey, setNewQuestionKey] = useState('');
  const [newQuestionText, setNewQuestionText] = useState('');

  // Act II: Photos & Classification State
  const [photos, setPhotos] = useState([]);
  const [visiblePhotoCount, setVisiblePhotoCount] = useState(36);
  const [isClassifying, setIsClassifying] = useState(false);
  const [classifyProgress, setClassifyProgress] = useState({ done: 0, total: 0 });
  const [inspectedPhotoId, setInspectedPhotoId] = useState(null);
  const [isDragActive, setIsDragActive] = useState(false);
  const [sessionUsage, setSessionUsage] = useState({
    calls: 0,
    inputTokens: 0,
    outputTokens: 0,
    costUsd: 0,
    exactCalls: 0,
  });
  const fileInputRef = useRef(null);

  // Act II/III: Book Configuration & Reader State (-1 = Front Cover, 0..N-1 = Spreads)
  const [bookConfig, setBookConfig] = useState({
    targetSpreads: 20,
    cullThreshold: 0.72,
    enforceRhythm: true,
    enforceTimeline: true,
    templates: {
      twoPageSpread: true,
      fullPage: true,
      twoUp: true,
      fourUp: true,
    },
  });
  const [chapterWeights, setChapterWeights] = useState({});
  const [chapterSpreadDeltas, setChapterSpreadDeltas] = useState({});
  const [currentSpreadIdx, setCurrentSpreadIdx] = useState(0);
  const [viewMode, setViewMode] = useState('spread'); // 'spread' | 'flatplan'
  const [showArtDirectorOverlay, setShowArtDirectorOverlay] = useState(false);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const touchStartXRef = useRef(null);

  const activeBinding = useMemo(
    () => BOOK_BINDINGS.find((b) => b.id === bookBindingId) || BOOK_BINDINGS[0],
    [bookBindingId]
  );

  const scrollToAct = useCallback((actId) => {
    const map = {
      unbound: actUnboundRef.current,
      prototype: actPrototypeRef.current,
      table: actTableRef.current,
    };
    const el = map[actId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  // 60fps Scroll + Pointer 2.5D Parallax Engine (writes directly to CSS vars, zero React rerenders)
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    let rafId = null;
    let targetMx = 0;
    let targetMy = 0;
    let currentMx = 0;
    let currentMy = 0;
    let lastAct = 'unbound';

    const updateParallax = () => {
      const vh = window.innerHeight || 900;
      const calcP = (el) => {
        if (!el) return 0;
        const rect = el.getBoundingClientRect();
        const centerOffset = (rect.top + rect.height * 0.5 - vh * 0.5) / vh;
        return Math.max(-1.4, Math.min(1.4, centerOffset));
      };

      const p1 = calcP(actUnboundRef.current);
      const p2 = calcP(actPrototypeRef.current);
      const p3 = calcP(actTableRef.current);

      currentMx += (targetMx - currentMx) * 0.1;
      currentMy += (targetMy - currentMy) * 0.1;

      root.style.setProperty('--p1', p1.toFixed(4));
      root.style.setProperty('--p2', p2.toFixed(4));
      root.style.setProperty('--p3', p3.toFixed(4));
      root.style.setProperty('--mx', currentMx.toFixed(4));
      root.style.setProperty('--my', currentMy.toFixed(4));

      // Determine active act closest to viewport center
      const scores = [
        { id: 'unbound', d: Math.abs(p1) },
        { id: 'prototype', d: Math.abs(p2) },
        { id: 'table', d: Math.abs(p3) },
      ].sort((a, b) => a.d - b.d);

      if (scores[0].id !== lastAct) {
        lastAct = scores[0].id;
        setActiveAct(lastAct);
      }

      if (Math.abs(targetMx - currentMx) > 0.001 || Math.abs(targetMy - currentMy) > 0.001) {
        rafId = requestAnimationFrame(updateParallax);
      } else {
        rafId = null;
      }
    };

    const schedule = () => {
      if (!rafId) rafId = requestAnimationFrame(updateParallax);
    };

    const onPointerMove = (e) => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      targetMx = (e.clientX / w - 0.5) * 2;
      targetMy = (e.clientY / h - 0.5) * 2;
      schedule();
    };

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    schedule();

    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('pointermove', onPointerMove);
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

  // Deterministic book compilation — recalculates live whenever bookConfig, weights, or photos change
  const compiledBook = useMemo(
    () => compilePhotoBook(photos, bookConfig, layer2Questions, chapterWeights, chapterSpreadDeltas),
    [photos, bookConfig, layer2Questions, chapterWeights, chapterSpreadDeltas]
  );

  // Keep spread index in bounds (-1 for Cover, 0..N-1 for spreads)
  useEffect(() => {
    if (compiledBook.spreads.length > 0 && currentSpreadIdx >= compiledBook.spreads.length) {
      setCurrentSpreadIdx(compiledBook.spreads.length - 1);
    } else if (compiledBook.spreads.length === 0 && currentSpreadIdx !== 0) {
      setCurrentSpreadIdx(0);
    }
  }, [compiledBook.spreads.length, currentSpreadIdx]);

  // Keyboard navigation in Prototype & Full-Screen Reader
  useEffect(() => {
    if (compiledBook.spreads.length === 0 && !isFullScreen) return;
    const onKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowRight') {
        setCurrentSpreadIdx((i) => Math.min(Math.max(0, compiledBook.spreads.length - 1), i + 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentSpreadIdx((i) => Math.max(isFullScreen ? -1 : 0, i - 1));
      } else if (e.key === 'Escape' && isFullScreen) {
        setIsFullScreen(false);
        if (document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullScreen, compiledBook.spreads.length]);

  const enterFullScreen = (startIdx = 0) => {
    if (compiledBook.spreads.length === 0) {
      showToast('Drop prints & bind your book first.', 'info');
      scrollToAct('prototype');
      return;
    }
    setCurrentSpreadIdx(Math.max(-1, Math.min(compiledBook.spreads.length - 1, startIdx)));
    setViewMode('spread');
    setIsFullScreen(true);
    try {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } catch {
      // iPad Safari fallback uses fixed full-viewport overlay
    }
  };

  const exitFullScreen = () => {
    setIsFullScreen(false);
    try {
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    } catch {
      // ignore
    }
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
      setCurrentSpreadIdx((i) => Math.max(isFullScreen ? -1 : 0, i - 1));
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
      showToast('Describe your story first.', 'error');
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
      showToast(`Shaped "${generated.title}".`, 'success');
    } catch (err) {
      showToast(err.message || 'Could not shape chapters.', 'error');
      addDebugLog({
        filename: 'Pass 0 Story Generator',
        mode: 'Gemini LLM',
        status: err.status || 'Error',
        message: err.message || 'Schema generation failed',
        rawBody: err.rawBody || err.message || '',
      });
    } finally {
      setIsGeneratingSchema(false);
    }
  };

  const handleTestConnection = async () => {
    if (!apiKey.trim()) {
      showToast('Enter your Google AI Studio API key first.', 'error');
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
        showToast(`Decisions API connected (${latencyMs}ms).`, 'success');
      } else {
        const hint = getDiagnosticHint(response.status, rawText);
        setTestConnState({
          loading: false,
          result: { ok: false, status: response.status, latencyMs, rawBody: formattedBody, hint },
        });
        addDebugLog({
          filename: 'Connection Test',
          mode: 'Decisions API',
          status: response.status,
          message: `Test Connection failed (HTTP ${response.status})`,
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
    showToast(`Added custom check "${cleanKey}".`);
  };

  const handleFileUpload = async (fileList) => {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;
    showToast(`Scattering ${files.length} print${files.length > 1 ? 's' : ''} onto the desk...`);
    try {
      const batchSize = 12;
      const allProcessed = [];
      for (let i = 0; i < files.length; i += batchSize) {
        const chunk = files.slice(i, i + batchSize);
        const res = await Promise.all(chunk.map((f) => resizeImageFile(f, 768, 0.8)));
        allProcessed.push(...res);
      }
      setPhotos((prev) => [...prev, ...allProcessed]);
      showToast(`Added ${allProcessed.length} print${allProcessed.length > 1 ? 's' : ''}.`, 'success');
    } catch {
      showToast('Some photos could not be read.', 'error');
    }
  };

  const handleLoadSamples = () => {
    const samplePreset = activePresetId === 'everyday' ? 'everyday' : 'wedding';
    const samples = generateSamplePhotos(samplePreset);
    setPhotos(samples);
    showToast(`Scattered 16 sample prints on the desk.`, 'success');
  };

  const handleRunClassification = async ({ scrollToTableOnFinish = true } = {}) => {
    if (photos.length === 0) {
      showToast('Drop prints or load the sample set first.', 'error');
      return;
    }
    if (engineMode === 'decisions' && !apiKey.trim()) {
      showToast('Add your API key in Studio Settings to use Live Decisions API.', 'error');
      setStudioTab('api');
      setStudioOpen(true);
      return;
    }

    setIsClassifying(true);
    setClassifyProgress({ done: 0, total: photos.length });
    setPhotos((prev) => prev.map((p) => ({ ...p, status: 'queued', error: null })));

    const snapshot = [...photos];
    const concurrency = 4;
    let cursor = 0;
    let completed = 0;
    let successCount = 0;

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
            await new Promise((r) => setTimeout(r, 40 + Math.random() * 45));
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

    await Promise.all(Array.from({ length: Math.min(concurrency, snapshot.length) }, () => worker()));
    setIsClassifying(false);
    if (successCount > 0) {
      setCurrentSpreadIdx(0);
      setViewMode('spread');
      showToast('Book bound & ready on the table.', 'success');
      if (scrollToTableOnFinish) {
        setTimeout(() => scrollToAct('table'), 360);
      }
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
    showToast('Exported book layout JSON.', 'success');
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
      .map(([key, desc]) => ({ key, label: key.replace(/_/g, ' '), desc }));
  }, [layer2Questions]);

  // Select up to 12 evenly distributed photos for the loose background scatter in Act II
  const scatteredPrints = useMemo(() => {
    if (photos.length === 0) return [];
    const maxSlots = LOOSE_PRINT_SLOTS.length;
    if (photos.length <= maxSlots) return photos;
    const step = photos.length / maxSlots;
    return Array.from({ length: maxSlots }, (_, i) => photos[Math.floor(i * step)]);
  }, [photos]);

  const coverPhoto =
    compiledBook.spreads[0]?.photos?.[0] || compiledBook.spreads[0]?.left?.photos?.[0] || null;

  // ============================================================================
  // RENDER HELPERS FOR BOOK PAGES, SPREADS & COFFEE TABLE COVER
  // ============================================================================
  const renderPageSlot = (page, pageNum) => {
    if (!page) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center bg-[#FAF8F4] text-[#B5B0A8] p-6 select-none">
          <div className="w-8 h-px bg-[#DFDBD3] mb-3" />
          <span className="font-serif italic text-xs tracking-wide">Chapter Pause</span>
          <span className="text-[10px] mt-1 tracking-widest uppercase">{pageNum}</span>
        </div>
      );
    }

    const chapterLabel = page.chapter.replace(/_/g, ' ');

    return (
      <div className="relative w-full h-full bg-[#FCFBF8] flex flex-col justify-between p-4 sm:p-6 md:p-8 select-none">
        {/* Subtle Archival Paper Grain */}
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
            {page.template === 'fourUp' ? 'Details' : page.template === 'twoUp' ? 'Diptych' : 'Plate'}
          </span>
        </div>

        <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center">
          {page.template === 'fullPage' && page.photos[0] && (
            <div className="relative w-full h-full overflow-hidden rounded-[2px] bg-[#EFECE5]">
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
                    Comp {page.photos[0].meta.compScore}/3 • Story {page.photos[0].meta.impScore}/3 • Anchor{' '}
                    {page.photos[0].meta.objectPosition}
                  </div>
                </div>
              )}
            </div>
          )}

          {page.template === 'twoUp' && (
            <div
              className={`w-full h-full grid gap-2.5 sm:gap-3.5 ${
                page.layoutDir === 'sideBySide' ? 'grid-cols-2' : 'grid-rows-2'
              }`}
            >
              {page.photos.slice(0, 2).map((p) => (
                <div key={p.id} className="relative w-full h-full overflow-hidden rounded-[2px] bg-[#EFECE5]">
                  <img
                    src={p.dataUrl}
                    alt={p.name}
                    className="w-full h-full object-cover"
                    style={{ objectPosition: p.meta.objectPosition || '50% 50%' }}
                  />
                  {showArtDirectorOverlay && (
                    <div className="absolute bottom-1.5 left-1.5 right-1.5 bg-[#1C1917]/80 text-white text-[9px] px-2 py-1 rounded truncate">
                      {p.meta.shotScale.replace(/_/g, ' ')} • Anchor {p.meta.objectPosition}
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
        <span className="relative inline-flex w-6 h-4 rounded-[2px] border border-current overflow-hidden">
          <span className="w-full h-full bg-current opacity-30" />
          <span className="absolute inset-y-0 left-1/2 w-px bg-current opacity-60" />
        </span>
      );
    }
    if (key === 'fullPage') {
      return (
        <span className="inline-flex w-6 h-4 gap-[2px]">
          <span className="flex-1 rounded-[1.5px] border border-current bg-current/25" />
          <span className="flex-1 rounded-[1.5px] border border-current bg-current/25" />
        </span>
      );
    }
    if (key === 'twoUp') {
      return (
        <span className="inline-flex flex-col w-4 h-4 gap-[2px]">
          <span className="flex-1 rounded-[1px] border border-current bg-current/25" />
          <span className="flex-1 rounded-[1px] border border-current bg-current/25" />
        </span>
      );
    }
    return (
      <span className="grid grid-cols-2 grid-rows-2 w-4 h-4 gap-[2px]">
        <span className="rounded-[1px] border border-current bg-current/25" />
        <span className="rounded-[1px] border border-current bg-current/25" />
        <span className="rounded-[1px] border border-current bg-current/25" />
        <span className="rounded-[1px] border border-current bg-current/25" />
      </span>
    );
  };

  // Tactile Editorial Coffee-Table Hardcover Book (used in Act III & Full-Screen Cover)
  const renderEditorialHardcover = ({
    onOpen = null,
    darkBackdrop = false,
    angled = false,
  } = {}) => {
    const isBound = compiledBook.spreads.length > 0;
    const words = (storyTitle || 'Untitled').trim().split(/\s+/);
    const topLine = words.length > 1 ? words.slice(0, Math.ceil(words.length / 2)).join(' ') : words[0];
    const bottomLine = words.length > 1 ? words.slice(Math.ceil(words.length / 2)).join(' ') : '';

    return (
      <div
        onClick={onOpen || undefined}
        onTouchStart={onOpen ? handleTouchStart : undefined}
        onTouchEnd={onOpen ? handleTouchEnd : undefined}
        className={`relative mx-auto w-full max-w-[330px] sm:max-w-[390px] aspect-[4/5] select-none transition-all duration-500 ease-out ${
          onOpen ? 'cursor-pointer group' : ''
        } ${
          angled
            ? '-rotate-[5deg] hover:-rotate-[1.5deg] hover:-translate-y-1.5 hover:scale-[1.015]'
            : 'hover:-translate-y-0.5'
        }`}
      >
        {/* Physical Stacked White Page Block (Right & Bottom Thickness) */}
        <div
          className="absolute top-[7px] bottom-[5px] -right-[11px] w-[13px] rounded-r-[3px] border-y border-r border-[#CFC9BE]"
          style={{
            background:
              'repeating-linear-gradient(90deg, #FBF9F5 0px, #FBF9F5 1.5px, #E4DFD5 1.5px, #E4DFD5 3px)',
            boxShadow: '6px 10px 18px rgba(24,18,12,0.22)',
          }}
        />
        <div
          className="absolute left-[10px] right-[-8px] -bottom-[9px] h-[10px] rounded-b-[3px] border-x border-b border-[#CFC9BE]"
          style={{
            background:
              'repeating-linear-gradient(180deg, #F6F3EC 0px, #F6F3EC 1.5px, #DFDAD0 1.5px, #DFDAD0 3px)',
          }}
        />

        {/* Hardcover Cloth Board */}
        <div
          className="relative w-full h-full rounded-r-[7px] rounded-l-[3px] overflow-hidden flex flex-col justify-between p-7 sm:p-9 transition-colors duration-300"
          style={{
            backgroundColor: activeBinding.coverBg,
            color: activeBinding.coverText,
            boxShadow: darkBackdrop
              ? '0 34px 75px -16px rgba(0,0,0,0.75), inset 0 1px 0 rgba(255,255,255,0.22)'
              : '22px 32px 58px -14px rgba(36,26,16,0.48), 6px 10px 20px -6px rgba(36,26,16,0.25), inset 0 1px 0 rgba(255,255,255,0.24)',
          }}
        >
          {/* Real Macro Woven Bookcloth Overlay (NB3 Asset) */}
          <div
            className="pointer-events-none absolute inset-0 opacity-40 mix-blend-overlay"
            style={{
              backgroundImage: 'url(/atelier/book-cloth-texture.webp)',
              backgroundSize: '260px 260px',
            }}
          />

          {/* Diagonal Golden-Hour Studio Light Sheen */}
          <div
            className="pointer-events-none absolute inset-0 opacity-35"
            style={{
              background:
                'linear-gradient(132deg, rgba(255,244,222,0.28) 0%, rgba(255,244,222,0.06) 36%, rgba(0,0,0,0) 58%, rgba(0,0,0,0.18) 100%)',
            }}
          />

          {/* Left Spine Binding Groove & Hinge */}
          <div
            className="pointer-events-none absolute inset-y-0 left-0 w-8"
            style={{
              background: `linear-gradient(90deg, ${activeBinding.spine} 0%, ${activeBinding.spine}D8 62%, rgba(0,0,0,0.28) 80%, rgba(255,255,255,0.22) 88%, transparent 100%)`,
            }}
          />

          {/* Editorial Cover Typography Layout (Reference 3 inspired) */}
          <div className="relative z-10 flex-1 ml-4 flex flex-col justify-between py-2">
            {/* Top Editorial Meta */}
            <div className="flex items-center justify-between text-[10px] tracking-[0.26em] uppercase opacity-75 font-mono">
              <span>{new Date().getFullYear()}</span>
              <span>
                {isBound
                  ? `${compiledBook.spreads.length} Spreads`
                  : `${storyChaptersList.length} Chapters`}
              </span>
            </div>

            {/* Bold Editorial Display Title + Optional Tip-In Window */}
            <div className="my-auto py-4 space-y-5">
              <div className="space-y-1">
                <h2 className="font-serif uppercase text-4xl sm:text-5xl font-normal tracking-[0.04em] leading-[0.95] break-words">
                  {topLine}
                </h2>
                {bottomLine && (
                  <div className="flex items-baseline justify-between gap-3 pt-1">
                    <span className="font-serif uppercase text-4xl sm:text-5xl font-normal tracking-[0.04em] leading-[0.95] break-words">
                      {bottomLine}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-4 pt-2">
                <div className="text-[10px] tracking-[0.2em] uppercase opacity-75 leading-relaxed max-w-[140px]">
                  <div>{storyChaptersList.slice(0, 2).map((c) => c.label).join(' · ')}</div>
                  {isBound && (
                    <div className="opacity-70 mt-0.5">
                      {compiledBook.stats.placedPhotos} Curated Plates
                    </div>
                  )}
                </div>

                {coverPhoto && (
                  <div className="w-20 h-24 sm:w-24 sm:h-28 rounded-[2px] overflow-hidden shadow-md ring-1 ring-black/20 shrink-0">
                    <img
                      src={coverPhoto.dataUrl}
                      alt=""
                      className="w-full h-full object-cover"
                      style={{ objectPosition: coverPhoto.meta?.objectPosition || '50% 50%' }}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Interactive Open Cue */}
            <div className="flex items-center justify-between pt-3 border-t border-current/20">
              <span className="text-[10px] tracking-[0.26em] uppercase opacity-65">Folio Edition</span>
              {onOpen && (
                <span className="inline-flex items-center gap-1.5 text-[11px] tracking-[0.22em] uppercase font-medium opacity-85 group-hover:opacity-100 transition-all">
                  <span>{isBound ? 'Open Book' : 'Bind Prints'}</span>
                  <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderSpreadCanvas = (spread, idx, { interactive = true, prototypeStyle = false } = {}) => {
    if (!spread) return null;
    const leftPageNum = idx * 2 + 1;
    const rightPageNum = idx * 2 + 2;
    const total = Math.max(1, compiledBook.spreads.length);
    const leftStackPx = prototypeStyle ? 2 : Math.max(3, Math.round(((idx + 1) / total) * 11));
    const rightStackPx = prototypeStyle ? 2 : Math.max(3, Math.round(((total - idx) / total) * 11));

    return (
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className={`relative w-full transition-colors duration-300 ${
          prototypeStyle
            ? 'p-0 rounded-[4px]'
            : 'p-[7px] sm:p-[10px] rounded-[8px] shadow-2xl'
        }`}
        style={{
          backgroundColor: prototypeStyle ? 'transparent' : activeBinding.coverBg,
          boxShadow: prototypeStyle
            ? '0 32px 64px -18px rgba(28,24,20,0.34), 0 8px 20px -8px rgba(28,24,20,0.18)'
            : undefined,
        }}
      >
        {/* Dynamic Left & Right Stacked Page Edges in Finished Book Mode */}
        {!prototypeStyle && (
          <>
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
          </>
        )}

        <div className="relative w-full aspect-[16/10] bg-[#FCFBF8] rounded-[3px] overflow-hidden flex border border-[#DDD8CE]">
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
                      Panoramic • {spread.chapter.replace(/_/g, ' ')}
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

          {/* Subtle Saddle-Stitch Marks in Prototype Mode */}
          {prototypeStyle && (
            <div className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 flex flex-col justify-evenly py-8 z-20">
              {[0, 1, 2].map((s) => (
                <span key={s} className="w-[2px] h-5 rounded-full bg-[#B7AFA3]/75 shadow-xs" />
              ))}
            </div>
          )}

          {/* Direct Click-to-Turn Left / Right Zones */}
          {interactive && (
            <>
              <button
                type="button"
                onClick={() => setCurrentSpreadIdx((i) => Math.max(isFullScreen ? -1 : 0, i - 1))}
                disabled={idx <= (isFullScreen ? -1 : 0)}
                aria-label="Previous spread"
                className="absolute inset-y-0 left-0 w-1/4 z-10 cursor-w-resize disabled:cursor-default focus:outline-none"
              />
              <button
                type="button"
                onClick={() =>
                  setCurrentSpreadIdx((i) => Math.min(compiledBook.spreads.length - 1, i + 1))
                }
                disabled={idx >= compiledBook.spreads.length - 1}
                aria-label="Next spread"
                className="absolute inset-y-0 right-0 w-1/4 z-10 cursor-e-resize disabled:cursor-default focus:outline-none"
              />
            </>
          )}
        </div>
      </div>
    );
  };

  // ============================================================================
  // MAIN RENDER — CONTINUOUS 3-ACT 2.5D PARALLAX BOOKBINDING JOURNEY
  // ============================================================================
  const activeSpreadIdxSafe = Math.max(0, Math.min(Math.max(0, compiledBook.spreads.length - 1), currentSpreadIdx));

  return (
    <div
      ref={rootRef}
      className="relative min-h-screen text-[#23201D] overflow-x-clip"
      style={{
        '--p1': '0',
        '--p2': '1',
        '--p3': '1',
        '--mx': '0',
        '--my': '0',
      }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&family=Playfair+Display:ital,wght@0,400;0,500;0,600;1,400&display=swap');
        body { font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif; }
        .font-serif { font-family: 'Playfair Display', Georgia, serif; }
        .font-mono { font-family: 'JetBrains Mono', ui-monospace, monospace; }
      `}</style>

      {/* Hidden File Input Shared Across Workbench */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => handleFileUpload(e.target.files)}
      />

      {/* Floating Minimal Thread Header (Always Accessible, Never Blocks the Table) */}
      <header className="fixed top-4 inset-x-0 z-40 pointer-events-none px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
          {/* Brand Pill */}
          <button
            type="button"
            onClick={() => scrollToAct('unbound')}
            className="pointer-events-auto inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FAF8F4]/85 backdrop-blur-md border border-black/10 shadow-xs hover:bg-white transition-colors"
          >
            <span
              className="w-3.5 h-3.5 rounded-full ring-1 ring-black/15 transition-colors"
              style={{ backgroundColor: activeBinding.coverBg }}
            />
            <span className="font-serif text-sm font-medium tracking-tight text-[#23201D]">Folio</span>
          </button>

          {/* Continuous 3-Act Spatial Progress Thread */}
          <nav className="pointer-events-auto flex items-center gap-1 bg-[#FAF8F4]/85 backdrop-blur-md border border-black/10 shadow-xs rounded-full px-1.5 py-1">
            {[
              { id: 'unbound', label: 'Unbound' },
              { id: 'prototype', label: 'Prints', count: photos.length || null },
              { id: 'table', label: 'Table', count: compiledBook.spreads.length || null },
            ].map((item, i) => {
              const active = activeAct === item.id;
              return (
                <React.Fragment key={item.id}>
                  {i > 0 && <span className="hidden sm:block w-3 border-t border-dashed border-[#C7C0B5]" />}
                  <button
                    type="button"
                    onClick={() => scrollToAct(item.id)}
                    className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-all ${
                      active
                        ? 'bg-[#23201D] text-[#FAF8F4]'
                        : 'text-[#6E685F] hover:text-[#23201D]'
                    }`}
                  >
                    <span>{item.label}</span>
                    {item.count ? (
                      <span className={`text-[10px] font-mono ${active ? 'opacity-70' : 'text-[#9E978D]'}`}>
                        {item.count}
                      </span>
                    ) : null}
                  </button>
                </React.Fragment>
              );
            })}
          </nav>

          {/* Unobtrusive Studio Settings Icon */}
          <button
            type="button"
            onClick={() => setStudioOpen(true)}
            className="pointer-events-auto relative w-9 h-9 rounded-full bg-[#FAF8F4]/85 backdrop-blur-md hover:bg-white border border-black/10 shadow-xs flex items-center justify-center text-[#44403C] transition-colors shrink-0"
            aria-label="Studio settings"
            title="Studio & API Settings"
          >
            <Sliders className="w-4 h-4" />
            {debugLogs.length > 0 && (
              <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-red-600 text-white text-[9px] flex items-center justify-center font-semibold">
                {debugLogs.length}
              </span>
            )}
          </button>
        </div>
      </header>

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
          ACT I: UNBOUND PAGES ON RAW CONCRETE & MATTE PLASTER (REFERENCE 1)
         ==================================================================== */}
      <section
        id="act-unbound"
        ref={actUnboundRef}
        className="relative min-h-screen w-full flex flex-col items-center justify-center pt-20 pb-14 px-4 sm:px-6 overflow-hidden"
      >
        {/* Background Depth Plane: Raw Concrete & Gessoed Plaster Board */}
        <div
          className="parallax-layer pointer-events-none absolute -inset-12 bg-cover bg-center will-change-transform"
          style={{
            backgroundImage: 'url(/atelier/concrete-plaster-bg.webp)',
            transform: 'translate3d(calc(var(--mx) * -6px), calc(var(--p1) * -44px + var(--my) * -6px), 0) scale(1.06)',
          }}
        />

        {/* Soft Bottom Bridge Into Act II's Matte White Studio Table */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-32 z-10"
          style={{
            background: 'linear-gradient(to bottom, rgba(242,241,236,0) 0%, rgba(242,241,236,0.92) 100%)',
          }}
        />

        {/* Foreground Plane: Unbound Ribbed Cotton Sheet With Punched Holes & Loose Cotton Thread */}
        <div
          className="parallax-layer relative z-20 w-full mx-auto will-change-transform"
          style={{
            maxWidth: 'min(520px, max(340px, calc((100vh - 116px) * 0.78)))',
            transform: 'translate3d(calc(var(--mx) * 8px), calc(var(--p1) * 18px + var(--my) * 6px), 0)',
          }}
        >
          <div
            className="relative w-full aspect-[630/807] select-none"
            style={{
              filter: 'drop-shadow(12px 24px 32px rgba(25,24,22,0.22))',
            }}
          >
            {/* Native RGBA Ribbed Cotton Paper & Loose Cotton Binding Thread */}
            <img
              src="/atelier/ribbed-paper-binding.webp"
              alt="Unbound ribbed cotton paper with loose cotton thread"
              className="pointer-events-none absolute inset-0 w-full h-full object-contain"
            />

            {/* Live Editorial Colophon / Instruction Sheet Printed Directly on the Ribbed Paper */}
            <div className="relative z-10 h-full flex flex-col justify-between pl-[21%] pr-[10%] pt-[9%] pb-[10%]">
              {/* Top Quiet Typewriter Heading */}
              <div className="text-center space-y-2">
                <div className="font-mono text-[10px] tracking-[0.24em] uppercase text-[#7B766E]">
                  &ldquo;Instruction&rdquo;
                </div>
                <input
                  type="text"
                  value={storyTitle}
                  onChange={(e) => setStoryTitle(e.target.value)}
                  aria-label="Book title"
                  placeholder="Untitled Story"
                  className="w-full bg-transparent text-center font-serif text-2xl sm:text-3xl text-[#23201D] tracking-tight focus:outline-none border-b border-transparent focus:border-[#23201D]/25 pb-1 transition-colors"
                />
              </div>

              {/* Middle: Story Presets, Custom Story Line & Chapter Emphasis Colophon */}
              <div className="space-y-4 my-auto py-3">
                {/* Quiet Preset Selector */}
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  {Object.values(LAYER_2_PRESETS).map((preset) => {
                    const active = activePresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectPreset(preset.id)}
                        className={`px-3 py-1 rounded-full text-[11px] font-mono tracking-wide transition-all border ${
                          active
                            ? 'bg-[#23201D] text-[#FAF8F4] border-[#23201D]'
                            : 'bg-white/50 text-[#5C574F] border-[#D6D0C5] hover:border-[#23201D]'
                        }`}
                      >
                        {preset.id === 'everyday' ? 'Everyday Week' : preset.name}
                      </button>
                    );
                  })}
                </div>

                {/* Custom Story Prompt Line */}
                <div className="flex items-center gap-1.5 border-b border-[#CFC9BE] focus-within:border-[#23201D] transition-colors pb-1">
                  <input
                    type="text"
                    value={storyPrompt}
                    onChange={(e) => setStoryPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && storyPrompt.trim()) {
                        handleGenerateLayer2();
                      }
                    }}
                    placeholder="Or describe any story thread..."
                    className="flex-1 min-w-0 bg-transparent text-xs text-[#23201D] placeholder:text-[#9A9389] focus:outline-none py-1"
                  />
                  <button
                    type="button"
                    onClick={handleGenerateLayer2}
                    disabled={isGeneratingSchema || !storyPrompt.trim()}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#23201D] hover:bg-[#3A3530] disabled:opacity-25 text-[#FAF8F4] text-[10px] font-mono uppercase tracking-wider transition-colors"
                  >
                    {isGeneratingSchema ? (
                      <RefreshCw className="w-3 h-3 animate-spin" />
                    ) : (
                      <Sparkles className="w-3 h-3" />
                    )}
                    <span>Shape</span>
                  </button>
                </div>

                {/* Printed Chapter Colophon (tap any line to adjust emphasis) */}
                <div className="space-y-1 pt-1">
                  {storyChaptersList.map((ch, idx) => {
                    const level = chapterWeights[ch.key] ?? 2;
                    return (
                      <button
                        key={ch.key}
                        type="button"
                        onClick={() => cycleChapterWeight(ch.key)}
                        title={level === 3 ? 'Featured' : level === 1 ? 'Brief' : 'Balanced'}
                        className="w-full flex items-center justify-between py-1 border-b border-dashed border-[#DCD6CA] last:border-b-0 text-xs group"
                      >
                        <span className="flex items-baseline gap-2.5 min-w-0">
                          <span className="font-mono text-[10px] text-[#9E978D]">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span
                            className={`font-serif capitalize truncate transition-colors ${
                              level === 3
                                ? 'text-[#B86B4B] font-medium'
                                : level === 1
                                ? 'text-[#9E978D]'
                                : 'text-[#2C2824]'
                            }`}
                          >
                            {ch.label}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1 shrink-0 pl-2">
                          {[1, 2, 3].map((dot) => (
                            <span
                              key={dot}
                              className={`w-1.5 h-1.5 rounded-full transition-colors ${
                                dot <= level
                                  ? level === 3
                                    ? 'bg-[#B86B4B]'
                                    : 'bg-[#6E685F]'
                                  : 'bg-[#DDD7CC]'
                              }`}
                            />
                          ))}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Bottom: Cloth Swatch Chips + Scroll Forward Cue */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#DCD6CA]">
                  <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#8A847C]">
                    Cloth · {activeBinding.name}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {BOOK_BINDINGS.map((b) => {
                      const selected = b.id === bookBindingId;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => setBookBindingId(b.id)}
                          aria-label={b.name}
                          title={b.name}
                          className={`w-5 h-5 rounded-full transition-all ${
                            selected
                              ? 'ring-2 ring-offset-2 ring-offset-[#F4F1EA] ring-[#23201D] scale-110'
                              : 'opacity-80 hover:opacity-100 hover:scale-105'
                          }`}
                          style={{ backgroundColor: b.coverBg, border: '1px solid rgba(0,0,0,0.14)' }}
                        />
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => scrollToAct('prototype')}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-full bg-[#23201D] hover:bg-[#3A3530] text-[#FAF8F4] text-xs font-medium tracking-wide transition-colors"
                >
                  <span>Lay Out Loose Prints</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          ACT II: WORKING PROTOTYPE OVER LOOSE SINGLE PRINTS (REFERENCE 2)
         ==================================================================== */}
      <section
        id="act-prototype"
        ref={actPrototypeRef}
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
        className="relative min-h-[110vh] w-full flex flex-col items-center justify-center py-28 px-4 sm:px-6 overflow-hidden"
      >
        {/* Background Depth Plane: Clean Matte White Daylight Studio Desk */}
        <div
          className="parallax-layer pointer-events-none absolute -inset-12 bg-cover bg-center will-change-transform"
          style={{
            backgroundImage: 'url(/atelier/studio-table-surface.webp)',
            transform: 'translate3d(calc(var(--mx) * -4px), calc(var(--p2) * -32px + var(--my) * -4px), 0) scale(1.05)',
          }}
        />

        {/* Mid-Background Depth Plane: Scattered Loose Single Matte Photo Prints */}
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
          {photos.length === 0
            ? LOOSE_PRINT_SLOTS.slice(0, 8).map((slot, i) => (
                <div
                  key={`empty-${i}`}
                  className="parallax-layer hidden md:block absolute bg-white p-2 pb-4 rounded-[2px] border border-[#E5E1D8] will-change-transform"
                  style={{
                    left: slot.left,
                    top: slot.top,
                    width: `${slot.w}px`,
                    boxShadow: '0 14px 28px -10px rgba(30,27,24,0.16)',
                    transform: `translate3d(calc(var(--mx) * ${Math.round(slot.depth * 14)}px), calc(var(--p2) * ${Math.round(
                      slot.depth * -65
                    )}px + var(--my) * ${Math.round(slot.depth * 10)}px), 0) rotate(${slot.rot}deg)`,
                  }}
                >
                  <div
                    className="w-full bg-[#ECE9E2]/80 rounded-[1px]"
                    style={{ aspectRatio: slot.aspect }}
                  />
                </div>
              ))
            : scatteredPrints.map((photo, i) => {
                const slot = LOOSE_PRINT_SLOTS[i % LOOSE_PRINT_SLOTS.length];
                const isCulled =
                  photo.answers &&
                  (getNoulYesProb(photo.answers.is_unintentionally_blurry) >= bookConfig.cullThreshold ||
                    getNoulYesProb(photo.answers.has_eyes_closed_or_awkward) >= bookConfig.cullThreshold);
                return (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => setInspectedPhotoId(photo.id)}
                    title={photo.name}
                    className={`parallax-layer pointer-events-auto hidden md:block absolute bg-white p-1.5 pb-3 rounded-[2px] border border-[#E4E0D7] hover:border-[#23201D] hover:z-30 transition-opacity will-change-transform ${
                      isCulled ? 'opacity-35' : 'opacity-95 hover:opacity-100'
                    }`}
                    style={{
                      left: slot.left,
                      top: slot.top,
                      width: `${slot.w}px`,
                      boxShadow: '0 16px 32px -10px rgba(24,22,20,0.26)',
                      transform: `translate3d(calc(var(--mx) * ${Math.round(slot.depth * 16)}px), calc(var(--p2) * ${Math.round(
                        slot.depth * -72
                      )}px + var(--my) * ${Math.round(slot.depth * 12)}px), 0) rotate(${slot.rot}deg)`,
                    }}
                  >
                    <div
                      className="relative w-full overflow-hidden bg-[#ECE9E2] rounded-[1px]"
                      style={{ aspectRatio: slot.aspect }}
                    >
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
                        <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#4A6B5D] ring-2 ring-white" />
                      )}
                    </div>
                  </button>
                );
              })}
        </div>

        {/* Soft Bottom Bridge Into Act III's Warm Sunlit Coffee Table */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-32 z-10"
          style={{
            background: 'linear-gradient(to bottom, rgba(203,191,173,0) 0%, rgba(186,171,150,0.65) 100%)',
          }}
        />

        {/* Foreground Plane: Floating Open Saddle-Stitched Paper Prototype */}
        <div
          className="parallax-layer relative z-20 w-full max-w-4xl mx-auto space-y-5 will-change-transform"
          style={{
            transform: 'translate3d(calc(var(--mx) * -6px), calc(var(--p2) * 20px + var(--my) * -5px), 0)',
          }}
        >
          {/* Quiet Workbench Bar Floating Above Prototype */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 bg-white/85 backdrop-blur-md border border-black/10 rounded-full px-3 sm:px-4 py-2 shadow-xs">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#23201D] hover:bg-[#3A3530] text-white text-xs font-medium transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Prints</span>
              </button>

              {photos.length === 0 ? (
                <button
                  type="button"
                  onClick={handleLoadSamples}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#F5F2EC] hover:bg-[#EAE5DC] text-[#23201D] text-xs font-medium transition-colors"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-[#B86B4B]" />
                  <span>Use Samples</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setPrintTrayOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F5F2EC] hover:bg-[#EAE5DC] text-[#23201D] text-xs font-medium transition-colors"
                  >
                    <Layers className="w-3.5 h-3.5 text-[#6E685F]" />
                    <span>All Prints ({photos.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPhotos([]);
                      setVisiblePhotoCount(36);
                    }}
                    aria-label="Clear prints"
                    title="Clear prints"
                    className="w-8 h-8 rounded-full hover:bg-red-50 hover:text-red-600 flex items-center justify-center text-[#7A746B] transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>

            {/* Bind / Re-Bind Action + Spread Stepper Once Bound */}
            <div className="flex items-center gap-2">
              {compiledBook.spreads.length > 0 && (
                <div className="hidden sm:inline-flex items-center rounded-full bg-[#F5F2EC] p-0.5">
                  <button
                    type="button"
                    onClick={() => updateTargetSpreads(bookConfig.targetSpreads - 2)}
                    className="w-6 h-6 rounded-full hover:bg-white flex items-center justify-center text-[#23201D]"
                    aria-label="Fewer spreads"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="px-2 font-mono text-[11px] text-[#23201D]">
                    {bookConfig.targetSpreads} sp
                  </span>
                  <button
                    type="button"
                    onClick={() => updateTargetSpreads(bookConfig.targetSpreads + 2)}
                    className="w-6 h-6 rounded-full hover:bg-white flex items-center justify-center text-[#23201D]"
                    aria-label="More spreads"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => handleRunClassification({ scrollToTableOnFinish: true })}
                disabled={isClassifying || photos.length === 0}
                className="inline-flex items-center gap-2 px-4 sm:px-5 py-1.5 rounded-full bg-[#B86B4B] hover:bg-[#A25B3E] disabled:opacity-35 text-white text-xs font-medium transition-colors shadow-xs"
              >
                {isClassifying ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>
                      {classifyProgress.done} / {classifyProgress.total}
                    </span>
                  </>
                ) : (
                  <>
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>{compiledBook.spreads.length > 0 ? 'Re-Bind Book' : 'Bind Book'}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Binding Thread Progress Line */}
          {isClassifying && (
            <div className="w-full h-1 bg-black/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#B86B4B] transition-all duration-300"
                style={{
                  width: `${classifyProgress.total ? (classifyProgress.done / classifyProgress.total) * 100 : 0}%`,
                }}
              />
            </div>
          )}

          {/* Open Prototype Sheet (Before Binding: Tactile Drop Surface | After Binding: Live Working Spread) */}
          {compiledBook.spreads.length === 0 ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              className={`relative w-full aspect-[16/10] bg-[#FCFBF8] rounded-[4px] border transition-all cursor-pointer overflow-hidden flex ${
                isDragActive ? 'border-[#B86B4B] scale-[1.01]' : 'border-[#DDD8CE]'
              }`}
              style={{
                boxShadow: '0 32px 64px -18px rgba(28,24,20,0.3), 0 8px 20px -8px rgba(28,24,20,0.14)',
              }}
            >
              {/* Archival Paper Grain */}
              <div
                className="pointer-events-none absolute inset-0 opacity-40 mix-blend-multiply"
                style={{
                  backgroundImage: 'url(/atelier/paper-grain-tile.webp)',
                  backgroundSize: '360px 360px',
                }}
              />

              {/* Center Crease & Saddle Stitch */}
              <div
                className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-10 z-10"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.06) 45%, rgba(0,0,0,0.16) 50%, rgba(0,0,0,0.06) 55%, rgba(0,0,0,0) 100%)',
                }}
              />
              <div className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 flex flex-col justify-evenly py-10 z-20">
                {[0, 1, 2].map((s) => (
                  <span key={s} className="w-[2px] h-5 rounded-full bg-[#B7AFA3]/80" />
                ))}
              </div>

              {/* Left Prototype Page */}
              <div className="relative z-10 w-1/2 h-full p-6 sm:p-10 flex flex-col justify-between">
                <div className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#8A847C]">
                  02 · Working Prototype
                </div>
                <div className="space-y-2.5 max-w-xs">
                  <div className="w-11 h-11 rounded-full bg-[#F5F2EC] flex items-center justify-center mb-3">
                    <Upload className="w-4 h-4 text-[#B86B4B]" />
                  </div>
                  <h3 className="font-serif text-xl sm:text-2xl text-[#23201D] leading-snug">
                    {photos.length === 0
                      ? 'Drop loose photos onto the desk'
                      : `${photos.length} prints scattered on the desk`}
                  </h3>
                  <p className="text-xs text-[#7A746B] leading-relaxed">
                    {photos.length === 0
                      ? 'Click anywhere on this prototype or drag a folder of photos. We will scatter them around the table and bind the best moments.'
                      : 'Click Bind Book above to score, sequence chronologically, and stitch your working spreads.'}
                  </p>
                </div>
                <div className="font-serif italic text-xs text-[#9E978D]">{storyTitle || 'Untitled'}</div>
              </div>

              {/* Right Prototype Page */}
              <div className="relative z-10 w-1/2 h-full p-6 sm:p-10 flex flex-col items-center justify-center">
                {photos.length > 0 ? (
                  <div className="w-full max-w-[230px] aspect-[4/5] p-2 bg-white border border-[#23201D]/15 shadow-xs">
                    <img
                      src={photos[0].dataUrl}
                      alt={photos[0].name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="w-full max-w-[220px] aspect-[4/5] border border-dashed border-[#CFC8BC] flex flex-col items-center justify-center text-center p-5 space-y-2">
                    <span className="font-serif italic text-sm text-[#8A847C]">Plate 01</span>
                    <span className="font-mono text-[10px] text-[#ABA499] uppercase tracking-widest">
                      Awaiting Prints
                    </span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="relative">
                {renderSpreadCanvas(compiledBook.spreads[activeSpreadIdxSafe], activeSpreadIdxSafe, {
                  interactive: true,
                  prototypeStyle: true,
                })}
              </div>

              {/* Prototype Controls: Chapter Ribbons, Layout Toggles & Scroll to Table */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white/85 backdrop-blur-md border border-black/10 rounded-full px-3.5 py-2 shadow-xs">
                <div className="flex items-center gap-1.5 overflow-x-auto max-w-full">
                  {compiledBook.chapterSummary.map((ch) => {
                    const firstIdx = compiledBook.spreads.findIndex((s) => s.chapter === ch.key);
                    const isCurrent = compiledBook.spreads[activeSpreadIdxSafe]?.chapter === ch.key;
                    return (
                      <div
                        key={ch.key}
                        className={`shrink-0 inline-flex items-center rounded-full text-xs transition-all ${
                          isCurrent
                            ? 'bg-[#B86B4B] text-white pl-3 pr-1 py-0.5 gap-1.5'
                            : 'text-[#6E685F] hover:text-[#23201D] hover:bg-[#EFECE5]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => firstIdx >= 0 && setCurrentSpreadIdx(firstIdx)}
                          className={`capitalize ${isCurrent ? 'py-0.5' : 'px-2.5 py-1'}`}
                        >
                          {ch.label}
                        </button>
                        {isCurrent && (
                          <span className="inline-flex items-center gap-0.5 bg-black/15 rounded-full px-1 py-0.5">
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

                <div className="flex items-center gap-1.5">
                  {[
                    { key: 'twoPageSpread', label: 'Panoramic' },
                    { key: 'fullPage', label: 'Full Page' },
                    { key: 'twoUp', label: 'Diptych' },
                    { key: 'fourUp', label: '4-Grid' },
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
                            : 'bg-transparent text-[#A49D93] border-[#E6E1D8] hover:text-[#23201D]'
                        }`}
                      >
                        {renderLayoutGlyph(tpl.key)}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => scrollToAct('table')}
                    className="ml-1 inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#23201D] text-white text-xs font-medium"
                  >
                    <span>See on Table</span>
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ====================================================================
          ACT III: FINISHED EDITORIAL COFFEE TABLE BOOK IN GOLDEN SUNLIGHT (REF 3)
         ==================================================================== */}
      <section
        id="act-table"
        ref={actTableRef}
        className="relative min-h-screen w-full flex flex-col items-center justify-center py-28 px-4 sm:px-6 overflow-hidden"
      >
        {/* Background Depth Plane: Sunlit Taupe Stone Architectural Coffee Table */}
        <div
          className="parallax-layer pointer-events-none absolute -inset-12 bg-cover bg-center will-change-transform"
          style={{
            backgroundImage: 'url(/atelier/coffee-table-bg.webp)',
            transform: 'translate3d(calc(var(--mx) * -6px), calc(var(--p3) * -42px + var(--my) * -6px), 0) scale(1.06)',
          }}
        />

        {/* Upper-Left Parallax Prop: Honed Travertine Tray + Ceramic Sage Vessel (Native RGBA) */}
        <div
          className="parallax-layer pointer-events-none absolute top-14 -left-10 sm:top-16 sm:left-6 md:left-14 z-10 w-44 sm:w-60 md:w-68 will-change-transform"
          style={{
            transform: 'translate3d(calc(var(--mx) * 14px), calc(var(--p3) * -78px + var(--my) * 10px), 0) rotate(-6deg)',
            filter: 'drop-shadow(18px 24px 26px rgba(34,24,14,0.38))',
          }}
        >
          <img
            src="/atelier/travertine-tray-prop.webp"
            alt=""
            className="w-full h-auto select-none"
          />
        </div>

        {/* Upper-Right Parallax Prop: Frosted Lit Glass Candle on Raw Cork (Native RGBA + Warm Glow) */}
        <div
          className="parallax-layer pointer-events-none absolute top-10 -right-8 sm:top-14 sm:right-10 md:right-20 z-10 w-36 sm:w-48 md:w-56 will-change-transform"
          style={{
            transform: 'translate3d(calc(var(--mx) * 18px), calc(var(--p3) * -58px + var(--my) * 14px), 0)',
          }}
        >
          <div
            className="candle-glow absolute inset-0 rounded-full blur-2xl"
            style={{
              background:
                'radial-gradient(circle, rgba(255,214,138,0.52) 0%, rgba(255,184,92,0.18) 45%, rgba(255,184,92,0) 75%)',
            }}
          />
          <img
            src="/atelier/frosted-candle-prop.webp"
            alt=""
            className="relative w-full h-auto select-none"
            style={{
              filter: 'drop-shadow(16px 22px 24px rgba(34,24,14,0.36))',
            }}
          />
        </div>

        {/* Centerpiece Plane: The Finished Editorial Hardcover Book Resting on the Table */}
        <div
          className="parallax-layer relative z-20 w-full max-w-lg mx-auto flex flex-col items-center space-y-8 will-change-transform"
          style={{
            transform: 'translate3d(calc(var(--mx) * -10px), calc(var(--p3) * 24px + var(--my) * -8px), 0)',
          }}
        >
          {renderEditorialHardcover({
            angled: true,
            onOpen: () => enterFullScreen(0),
          })}

          {/* Quiet Floating Action Pill Below Resting Book */}
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {compiledBook.spreads.length > 0 ? (
              <>
                <button
                  type="button"
                  onClick={() => enterFullScreen(0)}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#23201D] hover:bg-[#3A3530] text-[#FAF8F4] text-sm font-medium shadow-lg transition-all hover:-translate-y-0.5"
                >
                  <Maximize2 className="w-4 h-4" />
                  <span>Open Book Full Screen</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportJSON}
                  className="inline-flex items-center gap-1.5 px-4 py-3 rounded-full bg-[#FAF8F4]/85 backdrop-blur-md hover:bg-white border border-black/10 text-[#23201D] text-xs font-medium shadow-xs transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export JSON</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => scrollToAct('prototype')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#23201D]/90 hover:bg-[#23201D] text-[#FAF8F4] text-sm font-medium shadow-lg transition-all"
              >
                <ChevronUp className="w-4 h-4" />
                <span>Add &amp; Bind Prints Above to Open</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* ====================================================================
          ALL PRINTS CONTACT SHEET MODAL (FOR LARGE 100+ PHOTO SETS)
         ==================================================================== */}
      {printTrayOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-6">
          <div className="w-full max-w-4xl max-h-[85vh] bg-[#FAF8F4] rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E6E1D8] flex items-center justify-between">
              <div>
                <h3 className="font-serif text-lg">All Loose Prints ({photos.length})</h3>
                <p className="text-xs text-[#8A847C]">Click any print to inspect its classification scores.</p>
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
                    +{photos.length - visiblePhotoCount} more
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          FULL-SCREEN GALLERY BOOK READER (OPENED FROM THE COFFEE TABLE)
         ==================================================================== */}
      {isFullScreen && compiledBook.spreads.length > 0 && (
        <div className="fixed inset-0 z-50 bg-[#181614] text-[#FAF9F6] flex flex-col justify-between p-4 sm:p-8 select-none">
          {/* Top Reader Bar */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="font-serif text-base sm:text-lg truncate opacity-90">
                {storyTitle || 'Untitled'}
              </span>
              <div className="flex items-center bg-white/10 p-0.5 rounded-full">
                <button
                  type="button"
                  onClick={() => setViewMode('spread')}
                  title="Book spreads"
                  className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                    viewMode === 'spread' ? 'bg-white text-[#181614]' : 'text-white/70 hover:text-white'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('flatplan')}
                  title="Flatplan overview"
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
                title="Export JSON"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
              >
                <Download className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={exitFullScreen}
                aria-label="Close book"
                title="Close book"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
              >
                <Minimize2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Center Book Spread OR Flatplan Overview */}
          {viewMode === 'spread' ? (
            <div className="flex-1 min-h-0 flex items-center justify-center my-4 relative">
              <button
                type="button"
                onClick={() => setCurrentSpreadIdx((i) => Math.max(-1, i - 1))}
                disabled={currentSpreadIdx <= -1}
                className="hidden md:flex absolute left-0 z-10 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-15 items-center justify-center transition-colors"
                aria-label="Previous"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <div
                className="w-full mx-auto flex items-center justify-center px-0 md:px-14"
                style={{ maxWidth: 'min(72rem, calc((100vh - 175px) * 1.6))' }}
              >
                {currentSpreadIdx === -1
                  ? renderEditorialHardcover({
                      darkBackdrop: true,
                      onOpen: () => setCurrentSpreadIdx(0),
                    })
                  : renderSpreadCanvas(compiledBook.spreads[activeSpreadIdxSafe], activeSpreadIdxSafe)}
              </div>

              <button
                type="button"
                onClick={() =>
                  setCurrentSpreadIdx((i) => Math.min(compiledBook.spreads.length - 1, i + 1))
                }
                disabled={currentSpreadIdx >= compiledBook.spreads.length - 1}
                className="hidden md:flex absolute right-0 z-10 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-15 items-center justify-center transition-colors"
                aria-label="Next"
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
                      <span className="font-serif capitalize text-white/90">
                        {sp.chapter.replace(/_/g, ' ')}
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
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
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
                Cover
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
                  ? 'Cover'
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
                <h3 className="font-serif text-xl font-medium">Studio &amp; Advanced</h3>
                <p className="text-xs text-[#8A847C]">
                  Engine setup, AI classification questions, cost tracker, and logs.
                </p>
              </div>
              <button onClick={() => setStudioOpen(false)} className="p-1.5 rounded-full hover:bg-[#F7F5F0]">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Tabs */}
            <div className="px-6 pt-3 border-b border-[#E6E2DA] flex items-center gap-4">
              {[
                { id: 'api', label: 'API & Cost' },
                { id: 'schema', label: `Questions (${Object.keys(activeQuestions).length})` },
                { id: 'logs', label: `Logs${debugLogs.length ? ` (${debugLogs.length})` : ''}` },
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
                      Classification Engine
                    </div>
                    {[
                      {
                        id: 'decisions',
                        title: 'Live Gemini Decisions API (gemini-decision-1)',
                        desc: 'Fast, calibrated scoring with 0 output tokens (~$0.10 / 1M input tokens).',
                      },
                      {
                        id: 'gemini_vision',
                        title: 'Gemini Vision Fallback (gemini-3-flash-preview)',
                        desc: 'Structured JSON output via generateContent.',
                      },
                      {
                        id: 'simulator',
                        title: 'Offline Demo Simulator',
                        desc: 'Instant local scores for testing layouts without API calls.',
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
                      Google AI Studio API Key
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
                        <span>Test</span>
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
                          <span>{testConnState.result.ok ? 'Connected' : 'Connection Failed'}</span>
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
                      <span>Remember API key in this browser</span>
                    </label>
                  </div>

                  {/* Cost & Token Burn */}
                  <div className="p-4 rounded-2xl bg-[#FAF9F6] border border-[#E6E2DA] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#8A847C] flex items-center gap-1">
                        <DollarSign className="w-3.5 h-3.5 text-[#4A6B5D]" />
                        <span>API Cost &amp; Burn</span>
                      </span>
                      {sessionUsage.calls > 0 && (
                        <button
                          onClick={() =>
                            setSessionUsage({ calls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0, exactCalls: 0 })
                          }
                          className="text-[11px] text-[#6E6A63] hover:text-[#23201D]"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs text-[#6E6A63]">Session burn ({sessionUsage.calls} live calls)</span>
                      <span className="font-mono text-base font-semibold">{formatUsd(sessionUsage.costUsd)}</span>
                    </div>
                    <div className="text-[11px] text-[#8A847C]">
                      Estimated batch ({photos.length} photos):{' '}
                      <strong className="font-mono text-[#23201D]">
                        {formatUsd(estimatedBatchDecisions.totalCostUsd)}
                      </strong>{' '}
                      (~{estimatedBatchDecisions.totalTokens.toLocaleString()} input tokens)
                    </div>
                  </div>

                  {/* Fine-Tune Culling & Rhythm */}
                  <div className="p-4 rounded-2xl bg-[#FAF9F6] border border-[#E6E2DA] space-y-4">
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#8A847C]">
                      Curation Sensitivity
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span>Blur / Eyes-Closed Culling Threshold</span>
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
                    <label className="flex items-center gap-2.5 text-xs text-[#23201D] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={bookConfig.enforceTimeline !== false}
                        onChange={(e) =>
                          setBookConfig((c) => ({ ...c, enforceTimeline: e.target.checked }))
                        }
                        className="accent-[#B86B4B]"
                      />
                      <span>
                        Chronological timeline smoothing (EXIF / filename sequence
                        {compiledBook.timelineSource && compiledBook.timelineSource !== 'none'
                          ? ` • ${compiledBook.timelineSource}`
                          : ''}
                        )
                      </span>
                    </label>
                    <label className="flex items-center gap-2.5 text-xs text-[#23201D] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={bookConfig.enforceRhythm}
                        onChange={(e) =>
                          setBookConfig((c) => ({ ...c, enforceRhythm: e.target.checked }))
                        }
                        className="accent-[#B86B4B]"
                      />
                      <span>Enforce visual rhythm (alternate busy &amp; quiet pages)</span>
                    </label>
                    <label className="flex items-center gap-2.5 text-xs text-[#23201D] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showArtDirectorOverlay}
                        onChange={(e) => setShowArtDirectorOverlay(e.target.checked)}
                        className="accent-[#B86B4B]"
                      />
                      <span>Show layout &amp; scoring notes on book pages</span>
                    </label>
                  </div>
                </>
              )}

              {studioTab === 'schema' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    {[
                      { id: 'layer2', label: 'Layer 2 (Story)' },
                      { id: 'layer1', label: 'Layer 1 (Visual)' },
                      { id: 'payload', label: 'Raw JSON' },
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
                            showToast(ok ? 'Copied JSON payload.' : 'Copy blocked by browser.', ok ? 'success' : 'error');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F7F5F0] text-xs font-medium"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Copy</span>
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
                                    {isDisabled ? 'Off' : 'On'}
                                  </button>
                                </div>
                              </div>
                            );
                          }
                        )}
                      </div>

                      {schemaSubTab === 'layer2' && (
                        <div className="p-3.5 rounded-xl border border-[#E6E2DA] space-y-2">
                          <div className="text-xs font-medium">Add custom Yes/No check</div>
                          <input
                            type="text"
                            value={newQuestionKey}
                            onChange={(e) => setNewQuestionKey(e.target.value)}
                            placeholder="snake_case_key"
                            className="w-full rounded-lg border border-[#E6E2DA] px-3 py-1.5 text-xs font-mono"
                          />
                          <input
                            type="text"
                            value={newQuestionText}
                            onChange={(e) => setNewQuestionText(e.target.value)}
                            placeholder="Question..."
                            className="w-full rounded-lg border border-[#E6E2DA] px-3 py-1.5 text-xs"
                          />
                          <button
                            onClick={handleAddCustomNoul}
                            disabled={!newQuestionKey.trim() || !newQuestionText.trim()}
                            className="px-3 py-1.5 rounded-lg bg-[#23201D] text-white text-xs disabled:opacity-40"
                          >
                            Add Check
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
                        showToast(ok ? 'Copied logs.' : 'Copy blocked — select text manually.', ok ? 'success' : 'error');
                      }}
                      disabled={debugLogs.length === 0}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F7F5F0] disabled:opacity-40 text-xs font-medium"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Logs</span>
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
                      <span>Clear</span>
                    </button>
                  </div>

                  {debugLogs.length === 0 ? (
                    <div className="text-center py-12 text-xs text-[#8A847C]">No errors recorded.</div>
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
                            <span>{expanded ? 'Hide raw details' : 'Show raw details'}</span>
                          </button>
                          {expanded && (
                            <pre className="bg-[#1C1917] text-[#E7E5E0] p-2.5 rounded-lg text-[10px] font-mono overflow-x-auto max-h-44">
                              {log.rawBody || 'No response body'}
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
                  'Not analyzed yet.'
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