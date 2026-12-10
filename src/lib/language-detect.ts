/**
 * Fast client + server language detection across native Unicode scripts,
 * romanized Indian languages (Manglish, Hinglish, Tanglish, Kanglish, Telugish),
 * European languages, and language name aliases.
 */

/** Distinctive Marathi words used to separate Marathi from Hindi within the shared Devanagari script. */
const MARATHI_DEVANAGARI_PATTERN =
  /(?:आहे|आहेत|नाही|काय|कुठे|कसे|कसा|कशी|तुम्ही|तुमचे|माझ्या|माझे|मध्ये|येथे|सांगा|डोळे|डोळ्यांचे|औषध|उपचार|मिळेल|पाहिजे|होते|करतात|बद्दल)/;

const ENGLISH_STRONG_WORDS = new Set([
  "what",
  "where",
  "when",
  "which",
  "who",
  "whom",
  "whose",
  "how",
  "why",
  "is",
  "are",
  "was",
  "were",
  "will",
  "would",
  "could",
  "should",
  "can",
  "do",
  "does",
  "did",
  "have",
  "has",
  "the",
  "this",
  "that",
  "these",
  "those",
  "about",
  "tell",
  "explain",
  "please",
  "hello",
  "hi",
  "hey",
  "thanks",
  "thank",
  "your",
  "their",
  "from",
  "with",
  "for",
]);

const ROMANIZED_PATTERNS: Array<{
  lang: string;
  strong: RegExp;
  weak: RegExp;
}> = [
  {
    lang: "ml",
    strong:
      /\b(?:evide|evideya|evideyanu|evideyan|evde|evdeya|evdeyan|entha|enthanu|enthaan|enthu|enthokke|enthella|engane|enganeya|enganeyanu|enganeyaan|ethra|ethrayanu|eppo|eppozha|eppozhanu|eppozanu|aano|undo|ille|illa|enikku|ente|njan|njn|ningal|ningalkku|kittum|kittumo|venam|venda|parayoo|parayamo|kannu|kanninu|vedana|marunnu|chikitsa|asupathri|namaskaram|stalam|sthalam|cheyyan|cheyyam|cheyyunnathu|pattumo|pattuo|patto|aavum|aakum|ariyamo|ariyumo|ennanu|ullathu|pokan|varan|kollam|sughamanu|sukhamano|sukhano|evideyaa|enthaanu)\b/i,
    weak: /\b(?:aanu|mathi|thanne|pinne|koode|kurichu|patti|avide|ivide|valare|sheri)\b/i,
  },
  {
    lang: "hi",
    strong:
      /\b(?:kidhar|kahan|kahaan|kaha|kaise|kaisa|kaisi|kyu|kyun|kyon|kaun|kitna|kitne|kitni|milega|milegi|milta|milti|chahiye|chaiye|bataiye|bataye|batayiye|batao|bata|dikhao|mujhe|mera|meri|mere|aapka|aapki|aapke|humko|aankh|aankhon|aankho|dawai|dawa|dava|ilaaj|ilaj|nahi|nahin|namaste|jagah|sakta|sakti|samjhao|dekho)\b/i,
    weak: /\b(?:kya|kab|hai|hain|mein|karke|karna|hota|hoti|wala|wali|se|aur|ke|ka|ki|liye)\b/i,
  },
  {
    lang: "ta",
    strong:
      /\b(?:enge|enga|engay|engirukku|eppadi|epdi|ennathu|yaaru|evlo|eppothu|eppo|irukku|iruka|irukka|illai|enakku|ennoda|venum|sollunga|sollu|marundhu|sigichai|vaithiyam|vanakkam|kedaikkum|kidaikkum|kidaikuma|poganum|kannuku|valikkudhu|vali)\b/i,
    weak: /\b(?:enna|illa|nalla|konjam|romba|irundha|panradhu|pannalam)\b/i,
  },
  {
    lang: "kn",
    strong:
      /\b(?:ellide|hegide|yavaga|yavattu|estu|nanage|nanna|kannu|novu|aushadhi|chikithse|namaskara|sigutte|siguttade|heliri|heli|yaavudu|hegirutte)\b/i,
    weak: /\b(?:elli|hege|yaake|beku|beda|illa|ide|matte)\b/i,
  },
  {
    lang: "te",
    strong:
      /\b(?:ekkada|ekkadundi|enduku|eppudu|entha|naaku|kaavali|kavalenu|cheppandi|cheppu|kallu|noppi|mandu|vaidyam|namaskaram|dorukutundi|dorukuthundi|unnayi|ekkadiki)\b/i,
    weak: /\b(?:ela|undi|ledu|naa|chala|gurinchi)\b/i,
  },
  {
    lang: "es",
    strong:
      /[¿¡ñáéíóúü]|\b(?:dónde|donde|cómo|como|qué|cuál|cuándo|cuánto|hola|gracias|tratamiento|ojos|clínica|ubicado|puedo|tienen|necesito)\b/i,
    weak: /\b(?:para|por|con|los|las|una|uno|sobre|está|están)\b/i,
  },
  {
    lang: "fr",
    strong:
      /[àâçéèêëîïôùûüœ]|\b(?:où|comment|pourquoi|quand|bonjour|merci|yeux|traitement|pouvez|pouvez-vous|est-ce|clinique|soins|gouttes|adresse)\b/i,
    weak: /\b(?:les|des|une|pour|avec|dans|vous|nous|quels|quelles)\b/i,
  },
];

const LANGUAGE_NAME_ALIASES: Record<string, string> = {
  en: "en",
  english: "en",
  ml: "ml",
  malayalam: "ml",
  hi: "hi",
  hindi: "hi",
  ta: "ta",
  tamil: "ta",
  kn: "kn",
  kannada: "kn",
  te: "te",
  telugu: "te",
  mr: "mr",
  marathi: "mr",
  bn: "bn",
  bengali: "bn",
  gu: "gu",
  gujarati: "gu",
  ar: "ar",
  arabic: "ar",
  es: "es",
  spanish: "es",
  fr: "fr",
  french: "fr",
};

export function normalizeProviderLanguageName(
  rawLanguage?: string | null,
): string | null {
  if (!rawLanguage) return null;
  const cleaned = rawLanguage.trim().toLowerCase().replace(/[_-].*$/, "");
  return LANGUAGE_NAME_ALIASES[cleaned] ?? null;
}

/**
 * Detects language ID from Unicode script or high-signal romanized keywords
 * (Manglish, Hinglish, Tanglish, Kanglish, Telugish, Spanish, French, English).
 * Returns `null` when an ambiguous short Latin string needs server confirmation.
 */
export function detectLanguageFromText(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  if (/[\u0D00-\u0D7F]/.test(trimmed)) return "ml";
  if (/[\u0B80-\u0BFF]/.test(trimmed)) return "ta";
  if (/[\u0C80-\u0CFF]/.test(trimmed)) return "kn";
  if (/[\u0C00-\u0C7F]/.test(trimmed)) return "te";
  if (/[\u0980-\u09FF]/.test(trimmed)) return "bn";
  if (/[\u0A80-\u0AFF]/.test(trimmed)) return "gu";
  if (/[\u0600-\u06FF]/.test(trimmed)) return "ar";
  if (/[\u0900-\u097F]/.test(trimmed)) {
    return MARATHI_DEVANAGARI_PATTERN.test(trimmed) ? "mr" : "hi";
  }

  let bestLang: string | null = null;
  let bestScore = 0;

  for (const rule of ROMANIZED_PATTERNS) {
    const strongHits =
      trimmed.match(new RegExp(rule.strong.source, "gi"))?.length ?? 0;
    const weakHits =
      trimmed.match(new RegExp(rule.weak.source, "gi"))?.length ?? 0;
    const score = strongHits * 3 + weakHits;
    if (strongHits >= 1 && score > bestScore) {
      bestScore = score;
      bestLang = rule.lang;
    } else if (weakHits >= 2 && score > bestScore) {
      bestScore = score;
      bestLang = rule.lang;
    }
  }

  if (bestLang) {
    return bestLang;
  }

  const words = trimmed
    .toLowerCase()
    .replace(/[^a-z\s'-]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) return null;

  let englishHits = 0;
  for (const w of words) {
    if (ENGLISH_STRONG_WORDS.has(w)) {
      englishHits += 1;
    }
  }

  // Require clear English function/domain words so unknown Manglish/Hinglish
  // words aren't prematurely locked to "en" before server detection runs.
  if (englishHits >= 1) {
    return "en";
  }

  return null;
}

export function isRomanizedNonEnglishQuery(
  text: string,
  languageId?: string,
): boolean {
  if (!text.trim() || /[^\x00-\x7F]/.test(text)) return false;
  if (languageId && languageId !== "auto" && languageId !== "en") {
    return true;
  }
  const detected = detectLanguageFromText(text);
  return detected !== null && detected !== "en";
}
