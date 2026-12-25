export const DEFAULT_BACKEND_URL = "https://briefly-backend-lyart.vercel.app";

/** Summary styles. `only` limits a style to certain content kinds. */
export const STYLES = [
  { id: "concise", label: "Concise", hint: "One tight paragraph" },
  { id: "balanced", label: "Balanced", hint: "2–3 short paragraphs" },
  { id: "detailed", label: "Detailed", hint: "Sections with headers" },
  { id: "bullets", label: "Bullets", hint: "Structured notes" },
  { id: "chapters", label: "Chapters", hint: "Timestamped breakdown", only: ["youtube"] },
  { id: "takeaways", label: "Key takeaways", hint: "The 5–8 big ideas" },
  { id: "actions", label: "Action items", hint: "What to actually do" },
  { id: "eli5", label: "ELI5", hint: "Explain it simply" },
  { id: "proscons", label: "Pros & cons", hint: "Both sides + verdict" },
];

export const LANGUAGES = [
  { code: "auto", label: "Same as content" },
  { code: "en", label: "English" },
  { code: "hi", label: "Hindi" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
  { code: "de", label: "German" },
  { code: "pt", label: "Portuguese" },
  { code: "it", label: "Italian" },
  { code: "ja", label: "Japanese" },
  { code: "ko", label: "Korean" },
  { code: "zh", label: "Chinese" },
  { code: "ar", label: "Arabic" },
  { code: "ru", label: "Russian" },
  { code: "pa", label: "Punjabi" },
  { code: "bn", label: "Bengali" },
  { code: "ta", label: "Tamil" },
  { code: "ur", label: "Urdu" },
];

export const languageName = (code) => LANGUAGES.find((l) => l.code === code)?.label || code;

/** Languages Chrome's on-device model (Gemini Nano) can write in. */
export const ON_DEVICE_LANGUAGES = ["en", "es", "ja", "de", "fr"];

// Content size limits in characters (~4 chars per token).
export const LIMITS = {
  cloud: 450_000,
  groq: 20_000,
  pageChat: 120_000,
};

export const HISTORY_LIMIT = 150;
