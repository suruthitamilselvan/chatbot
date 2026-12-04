import { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeKatex from 'rehype-katex';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import { chatApi } from '../services/api';
import {
  LANGUAGES,
  formatShortTime,
  getSpeechLang,
  stripMarkdownForSpeech,
} from '../utils/format';

function normalizeContent(text) {
  return (text || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/\\\[([\s\S]*?)\\\]/g, (_, expr) => `\n$$\n${expr.trim()}\n$$\n`)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_, expr) => `$${expr.trim()}$`);
}

const markdownComponents = {
  p: ({ children }) => <p className="mb-2.5 last:mb-0 leading-relaxed">{children}</p>,
  h1: ({ children }) => (
    <h1 className="mb-2 mt-3 text-base font-semibold text-zinc-900 first:mt-0 dark:text-zinc-100">
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className="mb-1.5 mt-3 text-sm font-semibold text-zinc-900 first:mt-0 dark:text-zinc-100">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mb-1.5 mt-2.5 text-sm font-medium text-zinc-900 first:mt-0 dark:text-zinc-100">
      {children}
    </h3>
  ),
  ul: ({ children }) => <ul className="mb-2.5 list-disc space-y-1 pl-5 last:mb-0">{children}</ul>,
  ol: ({ children }) => (
    <ol className="mb-2.5 list-decimal space-y-1 pl-5 last:mb-0">{children}</ol>
  ),
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className="my-2.5 border-l-2 border-zinc-300 pl-3 text-zinc-600 dark:border-zinc-700 dark:text-zinc-400">
      {children}
    </blockquote>
  ),
  code: ({ inline, className, children }) => {
    if (inline || !className) {
      return (
        <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-xs text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
          {children}
        </code>
      );
    }
    return (
      <pre className="my-2.5 overflow-x-auto rounded-md border border-zinc-200 bg-zinc-100 p-3 font-mono text-xs leading-relaxed text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
        <code>{children}</code>
      </pre>
    );
  },
  table: ({ children }) => (
    <div className="my-2.5 overflow-x-auto">
      <table className="w-full border-collapse text-left text-xs">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border border-zinc-200 bg-zinc-100 px-2.5 py-1.5 font-medium dark:border-zinc-700 dark:bg-zinc-800">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border border-zinc-200 px-2.5 py-1.5 dark:border-zinc-800">{children}</td>
  ),
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium text-emerald-700 underline underline-offset-2 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300"
    >
      {children}
    </a>
  ),
  hr: () => <hr className="my-3 border-zinc-200 dark:border-zinc-800" />,
};

export default function MessageBubble({ message, botName, language = 'auto', onRate }) {
  const isUser = message.role === 'user';
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [ttsSupported, setTtsSupported] = useState(false);
  const [showTranslate, setShowTranslate] = useState(false);
  const [targetLang, setTargetLang] = useState('Tamil');
  const [translating, setTranslating] = useState(false);
  const [translatedText, setTranslatedText] = useState('');
  const [translateError, setTranslateError] = useState('');
  const [showNote, setShowNote] = useState(false);
  const [note, setNote] = useState(message.feedbackNote || '');
  const [savingNote, setSavingNote] = useState(false);

  useEffect(() => {
    setTtsSupported(typeof window !== 'undefined' && 'speechSynthesis' in window);
  }, []);

  const handleListen = () => {
    if (!ttsSupported) return;
    const synth = window.speechSynthesis;
    if (speaking) {
      synth.cancel();
      setSpeaking(false);
      return;
    }

    synth.cancel();
    const spokenSource = translatedText || message.content;
    const utterance = new SpeechSynthesisUtterance(stripMarkdownForSpeech(spokenSource));
    utterance.lang = getSpeechLang(translatedText ? targetLang : language);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    synth.speak(utterance);
  };

  const handleTranslate = async (e) => {
    e.preventDefault();
    setTranslateError('');
    setTranslating(true);
    try {
      const data = await chatApi.translate({
        text: message.content,
        targetLanguage: targetLang,
      });
      setTranslatedText(data.translatedText);
      setShowTranslate(false);
    } catch (err) {
      setTranslateError(err.message || 'Translation failed.');
    } finally {
      setTranslating(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable in insecure contexts
    }
  };

  const handleRating = async (nextRating) => {
    const toggled = message.rating === nextRating ? null : nextRating;
    await onRate(message._id, toggled, note);
    if (toggled === 'down') {
      setShowNote(true);
    }
  };

  const handleSaveNote = async (e) => {
    e.preventDefault();
    setSavingNote(true);
    try {
      await onRate(message._id, message.rating, note);
      setShowNote(false);
    } finally {
      setSavingNote(false);
    }
  };

  if (isUser) {
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%] rounded-2xl rounded-br-sm bg-zinc-200/80 px-4 py-2.5 text-sm leading-relaxed text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100">
          {Array.isArray(message.images) && message.images.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {message.images.map((src, idx) => (
                <img
                  key={idx}
                  src={src}
                  alt={`Uploaded image ${idx + 1}`}
                  className="max-h-60 rounded-lg border border-zinc-300 object-contain dark:border-zinc-700"
                />
              ))}
            </div>
          )}
          {message.content && <p className="whitespace-pre-wrap">{message.content}</p>}
          <p className="mt-1 text-right text-[11px] text-zinc-500 dark:text-zinc-400">
            {formatShortTime(message.createdAt)}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-3">
      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-zinc-200 bg-white text-xs font-semibold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
        {(botName || 'K').charAt(0).toUpperCase()}
      </div>

      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <span className="font-medium text-zinc-800 dark:text-zinc-200">
            {botName || 'Koogu'}
          </span>
          <span>{formatShortTime(message.createdAt)}</span>
          {typeof message.responseTimeMs === 'number' && (
            <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
              {message.responseTimeMs}ms
            </span>
          )}
        </div>

        {Array.isArray(message.images) && message.images.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-3">
            {message.images.map((src, idx) => (
              <div key={idx} className="space-y-1">
                <img
                  src={src}
                  alt={`Generated image ${idx + 1}`}
                  className="max-h-80 rounded-lg border border-zinc-200 object-contain dark:border-zinc-700"
                />
                <a
                  href={src}
                  download={`koogu-image-${idx + 1}.png`}
                  className="inline-block text-[11px] text-zinc-500 underline-offset-2 hover:text-zinc-900 hover:underline dark:text-zinc-400 dark:hover:text-zinc-200"
                >
                  Download image
                </a>
              </div>
            ))}
          </div>
        )}

        <div className="text-sm text-zinc-800 dark:text-zinc-200">
          <ReactMarkdown
            remarkPlugins={[remarkGfm, remarkMath]}
            rehypePlugins={[rehypeKatex]}
            components={markdownComponents}
          >
            {normalizeContent(translatedText || message.content)}
          </ReactMarkdown>
        </div>

        {!message._id?.startsWith('temp-') && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <button
              type="button"
              onClick={handleCopy}
              className="rounded px-1.5 py-0.5 transition hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              {copied ? 'Copied' : 'Copy'}
            </button>

            {ttsSupported && (
              <button
                type="button"
                onClick={handleListen}
                className="rounded px-1.5 py-0.5 transition hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              >
                {speaking ? 'Stop' : 'Listen'}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (translatedText) {
                  setTranslatedText('');
                } else {
                  setShowTranslate((prev) => !prev);
                }
              }}
              className="rounded px-1.5 py-0.5 transition hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              {translatedText ? 'Show original' : 'Translate'}
            </button>

            <button
              type="button"
              onClick={() => handleRating('up')}
              className={`rounded px-1.5 py-0.5 transition ${
                message.rating === 'up'
                  ? 'bg-emerald-50 font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              Helpful
            </button>

            <button
              type="button"
              onClick={() => handleRating('down')}
              className={`rounded px-1.5 py-0.5 transition ${
                message.rating === 'down'
                  ? 'bg-red-50 font-medium text-red-700 dark:bg-red-950/60 dark:text-red-300'
                  : 'hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              Needs work
            </button>

            {message.rating && (
              <button
                type="button"
                onClick={() => setShowNote((prev) => !prev)}
                className="rounded px-1.5 py-0.5 text-[11px] hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                {showNote ? 'Hide note' : message.feedbackNote ? 'Edit note' : 'Add note'}
              </button>
            )}
          </div>
        )}

        {showTranslate && (
          <form onSubmit={handleTranslate} className="mt-2 flex flex-wrap items-center gap-2">
            <select
              value={targetLang}
              onChange={(e) => setTargetLang(e.target.value)}
              className="rounded-md border border-zinc-300 bg-white px-2 py-1 text-xs text-zinc-800 outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            >
              {LANGUAGES.filter((l) => l.id !== 'auto').map((lang) => (
                <option key={lang.id} value={lang.id}>
                  {lang.label}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={translating}
              className="rounded-md bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
            >
              {translating ? 'Translating...' : 'Apply'}
            </button>
            {translateError && (
              <span className="text-xs text-red-600 dark:text-red-400">{translateError}</span>
            )}
          </form>
        )}

        {showNote && (
          <form onSubmit={handleSaveNote} className="mt-2 flex max-w-md items-center gap-2">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional feedback on this response..."
              maxLength={500}
              className="flex-1 rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-xs text-zinc-900 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
            <button
              type="submit"
              disabled={savingNote}
              className="rounded-md bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              {savingNote ? 'Saving...' : 'Save'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
