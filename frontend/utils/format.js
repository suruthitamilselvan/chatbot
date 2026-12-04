export const CATEGORIES = [
  { id: 'general', label: 'General' },
  { id: 'casual', label: 'Casual' },
  { id: 'professional', label: 'Professional' },
  { id: 'creative', label: 'Creative' },
];

export const LANGUAGES = [
  { id: 'auto', label: 'Auto', speechLang: 'en-US' },
  { id: 'English', label: 'English', speechLang: 'en-US' },
  { id: 'Tamil', label: 'Tamil', speechLang: 'ta-IN' },
  { id: 'Hindi', label: 'Hindi', speechLang: 'hi-IN' },
  { id: 'Spanish', label: 'Spanish', speechLang: 'es-ES' },
  { id: 'French', label: 'French', speechLang: 'fr-FR' },
  { id: 'German', label: 'German', speechLang: 'de-DE' },
  { id: 'Arabic', label: 'Arabic', speechLang: 'ar-SA' },
  { id: 'Japanese', label: 'Japanese', speechLang: 'ja-JP' },
  { id: 'Chinese', label: 'Chinese', speechLang: 'zh-CN' },
];

export function getSpeechLang(languageId) {
  return LANGUAGES.find((l) => l.id === languageId)?.speechLang || 'en-US';
}

export function stripMarkdownForSpeech(text = '') {
  return text
    .replace(/```[\s\S]*?```/g, ' code snippet ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[#*_`~>$\\[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatShortTime(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatRelativeDate(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  const diffDays = Math.floor((Date.now() - date.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}
