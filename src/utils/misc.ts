export interface FormatDateOptions {
  showTime?: boolean;
  locale?: string;
  timeZone?: string;
  intl?: Intl.DateTimeFormatOptions;
  format?: string;
}

const BLOCK_TAG = /^(?:address|article|aside|blockquote|br|caption|dd|details|div|dl|dt|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|li|main|nav|ol|p|pre|section|summary|table|tbody|td|tfoot|th|thead|tr|ul)$/i;

// comments, doctypes, whole script and style elements, then single tags; `>` inside a quoted attribute does not end a tag
const MARKUP = /<!--[\s\S]*?(?:-->|$)|<!doctype[^<>]*>|<(script|style)(?=[\s>])(?:[^<>"']|"[^"]*"|'[^']*')*>[\s\S]*?(?:<\/\1\s*>|$)|<\/?([a-z][\w-]*)(?=[\s/>])(?:[^<>"']|"[^"]*"|'[^']*')*>/gi;

const ENTITIES: Record<string, string> = {
  '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'",
  '&rsquo;': '’', '&lsquo;': '‘', '&rdquo;': '”', '&ldquo;': '“', '&ndash;': '–', '&mdash;': '—', '&hellip;': '…',
};

/**
 * Formats a date for display. Returns `''` when the date is invalid.
 *
 * Uses `format` if given, then `intl`, then a default style such as `Sep 12, 2025, 4:05 PM`.
 * `showTime: false` drops the time from the default style only.
 *
 * Supported `format` tokens:
 * YYYY, YY, MMMM, MMM, MM, M, DD, D, dddd, ddd, HH, H, hh, h, mm, m, ss, s, a
 *
 * Tokens are also replaced inside ordinary words, so `format` cannot contain text such as `at`.
 * With `format`, every locale uses the Gregorian calendar and the digits 0 to 9.
 *
 * @param input - `Date` object, ISO date string, or Unix timestamp in milliseconds.
 * A date-only string such as `'2025-09-12'` means midnight UTC, so pass `timeZone: 'UTC'` to keep the same day everywhere.
 * @param options - Locale defaults to `en-US`, and time zone defaults to the local one.
 *
 * @example
 * ```ts
 * formatDate('2025-09-12T20:05:00Z', { timeZone: 'America/New_York' });  // 'Sep 12, 2025, 4:05 PM'
 * formatDate('2025-09-12T20:10:00Z', { format: 'MMM D, YYYY, HH:mm', timeZone: 'UTC' });  // 'Sep 12, 2025, 20:10'
 * formatDate('2025-09-12', { format: 'dddd, MMMM D, YYYY', timeZone: 'UTC' });  // 'Friday, September 12, 2025'
 * formatDate('2025-09-12T20:05:00Z', { intl: { dateStyle: 'full', timeStyle: 'short' }, timeZone: 'America/New_York' });  // 'Friday, September 12, 2025 at 4:05 PM'
 * ```
 */
export function formatDate(input: Date | string | number, options: FormatDateOptions = { showTime: true }) {
  const {
    showTime = true,
    locale = 'en-US',
    timeZone,         // 'America/New_York'
    intl,             // overrides `showTime` if provided
    format,
  } = options;

  const date = new Date(input);
  if (Number.isNaN(date.getTime())) return '';

  // token-based formatting
  if (format) {
    // one calendar and digit set for every locale, so numeric parts can be parsed and padded
    const part = (type: Intl.DateTimeFormatPartTypes, opts: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat(locale, { timeZone, calendar: 'gregory', numberingSystem: 'latn', ...opts })
        .formatToParts(date)
        .find(p => p.type === type)?.value ?? '';

    const month = () => parseInt(part('month', { month: 'numeric' }), 10);
    const day = () => parseInt(part('day', { day: 'numeric' }), 10);
    const hour = () => parseInt(part('hour', { hour: 'numeric', hourCycle: 'h23' }), 10);
    const hour12 = () => hour() % 12 || 12;
    const minute = () => parseInt(part('minute', { minute: 'numeric' }), 10);
    const second = () => parseInt(part('second', { second: 'numeric' }), 10);

    // Intl ignores '2-digit' for a minute or second requested alone, so pad here
    const pad = (value: number) => String(value).padStart(2, '0');

    const tokens: Record<string, () => string> = {
      YYYY: () => part('year', { year: 'numeric' }),
      YY: () => part('year', { year: '2-digit' }),
      MMMM: () => part('month', { month: 'long' }),
      MMM: () => part('month', { month: 'short' }),
      MM: () => pad(month()),
      M: () => String(month()),
      DD: () => pad(day()),
      D: () => String(day()),
      dddd: () => part('weekday', { weekday: 'long' }),
      ddd: () => part('weekday', { weekday: 'short' }),
      HH: () => pad(hour()),
      H: () => String(hour()),
      hh: () => pad(hour12()),
      h: () => String(hour12()),
      mm: () => pad(minute()),
      m: () => String(minute()),
      ss: () => pad(second()),
      s: () => String(second()),
      a: () => part('dayPeriod', { hour: 'numeric', hour12: true }).toLowerCase(),
    };

    // longest first to avoid partial matches
    return format.replace(/YYYY|YY|MMMM|MMM|dddd|ddd|MM|M|DD|D|HH|H|hh|h|mm|m|ss|s|a/g, token => tokens[token]());
  }

  // Intl options path (explicit control)
  if (intl) {
    return new Intl.DateTimeFormat(locale, { timeZone, ...intl }).format(date);
  }

  // default behavior (backwards compatible)
  const base: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' };
  if (showTime) Object.assign(base, { hour: 'numeric', minute: 'numeric' });
  return new Intl.DateTimeFormat(locale, { timeZone, ...base }).format(date);
}


/**
 * Delays calls to `func` until `delay` milliseconds pass without a new call, then runs it once with the latest arguments.
 *
 * In React, keep the same debounced function between renders. A new one starts its own timer.
 *
 * @param func - Function to debounce. Its return value is discarded.
 * @param delay - Quiet period in milliseconds.
 *
 * @example
 * ```ts
 * const saveDraft = debounce((text: string) => localStorage.setItem('draft', text), 300);
 *
 * saveDraft('h');
 * saveDraft('hi');  // saves only 'hi', 300 ms after this call
 * ```
 */
export function debounce<T extends (...args: any[]) => any>
  (func: T, delay = 75):
  (...args: Parameters<T>) => void {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  return function (this: ThisParameterType<T>, ...args: Parameters<T>): void {
    if (timeoutId) clearTimeout(timeoutId);

    timeoutId = setTimeout(() => {
      func.apply(this, args);
    }, delay);
  };
}

/** Counts the words in text or HTML. A word is a whitespace-separated run with at least one letter or digit. */
export function countWords(text: string) {
  return splitWords(toPlainText(text)).length;
}

/**
 * Estimates the number of syllables in an English word. The minimum is 1.
 *
 * - Ignores punctuation around the word.
 * - Counts each run of one or two vowels as one syllable, so `beautiful` is 4 instead of 3.
 * - Ignores a leading `y` and the silent endings `e`, `es`, and `ed`, but keeps common spoken endings, as in `table`, `boxes`, and `wanted`.
 * - Misses some words, such as `created` (2 instead of 3) and `naked` (1 instead of 2).
 */
export function countSyllables(word: string) {
  const spoken = word
    .toLowerCase()
    .replace(/^[^a-z]+|[^a-z]+$/g, '')
    .replace(/^some(?!r|$)/, 'som')  // silent "e" in "something", but not in "somersault"
    .replace(/(?:(?<![dt])ed|(?<![cgsxz]|[cs]h|[^aeiouy]l)es|(?<![^aeiouy]l)e)$/, '')
    .replace(/^y/, '');

  return Math.max(1, spoken.match(/[aeiouy]{1,2}/g)?.length ?? 0);
}

/**
 * Counts the sentences, words, syllables, and characters that `scoreReadability` uses.
 *
 * Abbreviations such as `Dr.` end a sentence. Decimal points do not.
 *
 * @returns Counts for the whole text. These fields need explaining:
 * - `bigWords`: words with 3 or more syllables.
 * - `smallWords`: words with 1 or 2 syllables, including `tinyWords`.
 * - `tinyWords`: words with 1 syllable.
 * - `letters`: A to Z only.
 * - `characters`: A to Z and digits, without punctuation or spaces.
 */
export function countContent(content: string) {
  const text = toPlainText(content);
  const syllableCounts = splitWords(text).map(countSyllables);

  const words = syllableCounts.length;
  const bigWords = syllableCounts.filter(count => count >= 3).length;

  return {
    sentences: text.split(/[!?]|\.(?!\d)/).filter(hasLetterOrDigit).length,
    words,
    bigWords,
    smallWords: words - bigWords,
    tinyWords: syllableCounts.filter(count => count === 1).length,
    syllables: syllableCounts.reduce((sum, count) => sum + count, 0),
    letters: text.match(/[a-z]/gi)?.length ?? 0,
    characters: text.match(/[a-z0-9]/gi)?.length ?? 0,
  };
}

/**
 * Scores the readability of English text or HTML with several formulas.
 *
 * Linsear Write and FORCAST are defined for 100-word and 150-word samples. Here they use the whole text, scaled to match.
 *
 * @returns `null` when the text has no words. Otherwise estimated US school grade levels, except `fleschReadEase`, where a higher score means easier text:
 * - `fleschKincaidGrade`: Flesch-Kincaid Grade Level, for general text.
 * - `fleschReadEase`: Flesch Reading Ease, for general text.
 * - `gunningFog`: Gunning Fog Index, for business writing.
 * - `automatedRead`: Automated Readability Index, for technical writing.
 * - `linsearWrite`: Linsear Write, for technical writing.
 * - `forecastRead`: FORCAST, for technical manuals.
 * - `colemanLiau`: Coleman-Liau Index, for education. Uses letters instead of syllables.
 * - `smogIndex`: SMOG Index, for healthcare.
 * - `averageScore`: rounded average of every score except `fleschReadEase`.
 */
export function scoreReadability(content: string) {
  const { sentences, words, bigWords, tinyWords, syllables, letters, characters } = countContent(content);
  if (words === 0) return null;

  const wordsPerSentence = words / sentences;
  const syllablesPerWord = syllables / words;
  const linsearPoints = (words + 2 * bigWords) / sentences;  // 1 per word, 3 per big word

  const grades = {
    fleschKincaidGrade: round(0.39 * wordsPerSentence + 11.8 * syllablesPerWord - 15.59, 2),
    gunningFog: round(0.4 * (wordsPerSentence + 100 * (bigWords / words)), 1),
    automatedRead: round(4.71 * (characters / words) + 0.5 * wordsPerSentence - 21.43, 2),
    linsearWrite: round(linsearPoints > 20 ? linsearPoints / 2 : linsearPoints / 2 - 1, 2),
    forecastRead: round(20 - 15 * (tinyWords / words), 2),
    colemanLiau: round(0.0588 * (100 * letters / words) - 0.296 * (100 * sentences / words) - 15.8, 2),
    smogIndex: round(1.043 * Math.sqrt(bigWords * (30 / sentences)) + 3.1291, 2),
  };
  const scores = Object.values(grades);

  return {
    ...grades,
    fleschReadEase: round(206.835 - 1.015 * wordsPerSentence - 84.6 * syllablesPerWord, 0),
    averageScore: round(scores.reduce((sum, score) => sum + score, 0) / scores.length, 0),
  };
}

/**
 * Extracts the readable text from simple HTML.
 * Tags in `BLOCK_TAG` become spaces, so the words around them stay separate. Named entities missing from `ENTITIES` stay as they are.
 */
function toPlainText(html: string) {
  return html
    .replace(MARKUP, (_, _rawElement, tag = '') => BLOCK_TAG.test(tag) ? ' ' : '')
    .replace(/&(?:[a-z]+|#(\d+|x[\da-f]+));/gi, (entity, code?: string) => {
      if (!code) return ENTITIES[entity.toLowerCase()] ?? entity;
      const codePoint = Number(code.replace(/^x/i, '0x'));
      return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : entity;
    });
}

function splitWords(text: string) {
  return text.split(/\s+/).filter(hasLetterOrDigit);
}

function hasLetterOrDigit(text: string) {
  return /[\p{L}\p{N}]/u.test(text);
}

function round(value: number, digits: number) {
  return Number(value.toFixed(digits));
}
