import { useEffect, useRef, useState } from 'react';
import { CATEGORIES, LANGUAGES, getSpeechLang } from '../utils/format';

const MAX_IMAGES = 3;
const MAX_DIMENSION = 1280;

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });
}

async function prepareImageDataUrl(file) {
  const dataUrl = await readFileAsDataUrl(file);
  if (typeof window === 'undefined') return dataUrl;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
      if (scale === 1 && dataUrl.length < 400_000) {
        resolve(dataUrl);
        return;
      }

      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export default function ChatComposer({
  value,
  onChange,
  images = [],
  onImagesChange,
  mode = 'chat',
  onModeChange,
  onSubmit,
  category,
  onCategoryChange,
  language = 'auto',
  onLanguageChange,
  autoSpeak = false,
  onAutoSpeakChange,
  disabled,
  socketConnected,
}) {
  const textareaRef = useRef(null);
  const recognitionRef = useRef(null);
  const valueRef = useRef(value);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [listening, setListening] = useState(false);

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  useEffect(() => {
    const supported =
      typeof window !== 'undefined' &&
      Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
    setSpeechSupported(supported);
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const canSend = !disabled && (Boolean(value.trim()) || images.length > 0);

  const appendFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter((f) =>
      /^image\/(png|jpeg|jpg|webp|gif)$/i.test(f.type)
    );
    if (files.length === 0) return;

    const remaining = MAX_IMAGES - images.length;
    if (remaining <= 0) return;

    const converted = await Promise.all(
      files.slice(0, remaining).map((file) => prepareImageDataUrl(file))
    );
    onImagesChange?.([...images, ...converted]);
  };

  const handleInput = (e) => {
    onChange(e.target.value);
    const el = textareaRef.current;
    if (el) {
      el.style.height = 'auto';
      el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
    }
  };

  const handlePaste = async (e) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imageFiles = items
      .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
      .map((item) => item.getAsFile())
      .filter(Boolean);

    if (imageFiles.length > 0) {
      e.preventDefault();
      await appendFiles(imageFiles);
    }
  };

  const toggleVoiceInput = () => {
    if (!speechSupported || disabled) return;

    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.lang = getSpeechLang(language);
    recognition.interimResults = false;
    recognition.continuous = false;

    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((r) => r[0]?.transcript || '')
        .join(' ')
        .trim();
      if (transcript) {
        const current = valueRef.current;
        onChange(current ? `${current.trimEnd()} ${transcript}` : transcript);
      }
    };

    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);

    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (canSend) {
        onSubmit();
        if (textareaRef.current) {
          textareaRef.current.style.height = 'auto';
        }
      }
    }
  };

  return (
    <div className="border-t border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950">
      <div className="mx-auto max-w-3xl">
        <div className="rounded-xl border border-zinc-300 bg-white shadow-sm focus-within:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:focus-within:border-zinc-500">
          {images.length > 0 && (
            <div className="flex flex-wrap gap-2 border-b border-zinc-100 px-3 pt-3 pb-2 dark:border-zinc-800">
              {images.map((src, idx) => (
                <div key={idx} className="group relative">
                  <img
                    src={src}
                    alt={`Attachment ${idx + 1}`}
                    className="h-16 w-16 rounded-md border border-zinc-200 object-cover dark:border-zinc-700"
                  />
                  <button
                    type="button"
                    aria-label="Remove image"
                    onClick={() =>
                      onImagesChange?.(images.filter((_, i) => i !== idx))
                    }
                    className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-zinc-900 text-[11px] text-white shadow hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}

          <textarea
            ref={textareaRef}
            rows={1}
            value={value}
            onChange={handleInput}
            onPaste={handlePaste}
            onKeyDown={handleKeyDown}
            disabled={disabled}
            placeholder={
              mode === 'image'
                ? 'Describe the image you want to create...'
                : 'Message Koogu, paste a screenshot (Ctrl+V), or ask to schedule/search...'
            }
            className="block w-full resize-none bg-transparent px-3.5 pt-3 pb-2 text-sm text-zinc-900 placeholder-zinc-400 outline-none disabled:opacity-60 dark:text-zinc-100 dark:placeholder-zinc-500"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 px-3 py-2 dark:border-zinc-800">
            <div className="flex flex-wrap items-center gap-2">
              <label className="cursor-pointer rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-xs text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700">
                + Image
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  multiple
                  disabled={disabled || images.length >= MAX_IMAGES}
                  onChange={(e) => {
                    appendFiles(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={() => onModeChange?.(mode === 'image' ? 'chat' : 'image')}
                className={`rounded border px-2 py-0.5 text-xs transition ${
                  mode === 'image'
                    ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700'
                }`}
              >
                {mode === 'image' ? 'Image mode: On' : 'Create image'}
              </button>

              {speechSupported && (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={toggleVoiceInput}
                  className={`rounded border px-2 py-0.5 text-xs transition ${
                    listening
                      ? 'border-red-600 bg-red-600 text-white'
                      : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700'
                  }`}
                >
                  {listening ? 'Listening...' : 'Mic'}
                </button>
              )}

              <button
                type="button"
                onClick={() => onAutoSpeakChange?.(!autoSpeak)}
                className={`rounded border px-2 py-0.5 text-xs transition ${
                  autoSpeak
                    ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700'
                }`}
              >
                {autoSpeak ? 'Voice out: On' : 'Voice out'}
              </button>

              <select
                aria-label="Conversation tone"
                value={category}
                onChange={(e) => onCategoryChange(e.target.value)}
                className="rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-xs text-zinc-700 outline-none focus:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
              >
                {CATEGORIES.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Response language"
                value={language}
                onChange={(e) => onLanguageChange?.(e.target.value)}
                className="rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-xs text-zinc-700 outline-none focus:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
              >
                {LANGUAGES.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.id === 'auto' ? 'Lang: Auto' : item.label}
                  </option>
                ))}
              </select>

              <span className="hidden items-center gap-1.5 text-[11px] text-zinc-400 sm:inline-flex dark:text-zinc-500">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    socketConnected ? 'bg-emerald-500' : 'bg-zinc-400'
                  }`}
                />
                {socketConnected ? 'Live' : 'Standard'}
              </span>
            </div>

            <button
              type="button"
              disabled={!canSend}
              onClick={() => {
                onSubmit();
                if (textareaRef.current) {
                  textareaRef.current.style.height = 'auto';
                }
              }}
              className="rounded-lg bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              {disabled ? 'Sending...' : 'Send'}
            </button>
          </div>
        </div>
        <p className="mt-1.5 text-center text-[11px] text-zinc-400 dark:text-zinc-500">
          Enter to send · Shift+Enter new line · Ctrl+V paste image · Mic for voice input
        </p>
      </div>
    </div>
  );
}
