import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../components/AuthProvider';
import { documentApi, integrationApi } from '../services/api';
import { CATEGORIES, LANGUAGES, formatRelativeDate } from '../utils/format';

export default function SettingsPage() {
  const router = useRouter();
  const { user, loading, updatePreferences } = useAuth();
  const [botName, setBotName] = useState('Koogu');
  const [theme, setTheme] = useState('light');
  const [defaultCategory, setDefaultCategory] = useState('general');
  const [language, setLanguage] = useState('auto');
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [customInstructions, setCustomInstructions] = useState('');
  const [status, setStatus] = useState({ type: '', text: '' });
  const [saving, setSaving] = useState(false);

  const [documents, setDocuments] = useState([]);
  const [docStatus, setDocStatus] = useState({ type: '', text: '' });
  const [uploading, setUploading] = useState(false);

  const [events, setEvents] = useState([]);

  const loadWorkspaceData = useCallback(async () => {
    try {
      const [docRes, evRes] = await Promise.all([
        documentApi.list(),
        integrationApi.listEvents(),
      ]);
      setDocuments(docRes.documents || []);
      setEvents(evRes.events || []);
    } catch {
      // Ignore initial list failure if server is unreachable
    }
  }, []);

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
      return;
    }
    if (user?.preferences) {
      setBotName(user.preferences.botName || 'Koogu');
      setTheme(user.preferences.theme || 'light');
      setDefaultCategory(user.preferences.defaultCategory || 'general');
      setLanguage(user.preferences.language || 'auto');
      setAutoSpeak(Boolean(user.preferences.autoSpeak));
      setWebhookUrl(user.preferences.webhookUrl || '');
      setCustomInstructions(user.preferences.customInstructions || '');
    }
    if (user) {
      loadWorkspaceData();
    }
  }, [loading, user, router, loadWorkspaceData]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatus({ type: '', text: '' });
    setSaving(true);
    try {
      await updatePreferences({
        botName,
        theme,
        defaultCategory,
        language,
        autoSpeak,
        webhookUrl,
        customInstructions,
      });
      setStatus({ type: 'success', text: 'Preferences saved.' });
    } catch (err) {
      setStatus({ type: 'error', text: err.message || 'Failed to save preferences.' });
    } finally {
      setSaving(false);
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setDocStatus({ type: '', text: '' });
    setUploading(true);
    try {
      const data = await documentApi.upload(file);
      setDocuments((prev) => [data.document, ...prev]);
      setDocStatus({
        type: 'success',
        text: `Indexed "${data.document.fileName}" (${data.document.chunkCount} sections).`,
      });
    } catch (err) {
      setDocStatus({ type: 'error', text: err.message || 'Upload failed.' });
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteDocument = async (documentId) => {
    setDocStatus({ type: '', text: '' });
    try {
      await documentApi.remove(documentId);
      setDocuments((prev) => prev.filter((doc) => doc.documentId !== documentId));
    } catch (err) {
      setDocStatus({ type: 'error', text: err.message || 'Could not remove document.' });
    }
  };

  const handleDeleteEvent = async (id) => {
    try {
      await integrationApi.deleteEvent(id);
      setEvents((prev) => prev.filter((ev) => ev._id !== id));
    } catch {
      // Ignore delete error
    }
  };

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 text-sm text-zinc-500 dark:bg-zinc-950">
        Loading...
      </div>
    );
  }

  return (
    <>
      <Head>
        <title>Settings · {botName}</title>
      </Head>
      <main className="min-h-screen bg-zinc-50 px-4 py-8 dark:bg-zinc-950">
        <div className="mx-auto max-w-xl space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                Personalization, Knowledge &amp; Integrations
              </h1>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Configure Koogu’s voice, language, documents, and external scheduling.
              </p>
            </div>
            <Link
              href="/"
              className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Back to chat
            </Link>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            {status.text && (
              <div
                className={`mb-4 rounded-md border px-3 py-2 text-xs ${
                  status.type === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300'
                    : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300'
                }`}
              >
                {status.text}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Assistant name
                </label>
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={botName}
                  onChange={(e) => setBotName(e.target.value)}
                  className="mt-1.5 block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Theme
                </label>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {['light', 'dark'].map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setTheme(mode)}
                      className={`rounded-md border px-3 py-2 text-xs font-medium capitalize transition ${
                        theme === mode
                          ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                          : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Default tone
                  </label>
                  <select
                    value={defaultCategory}
                    onChange={(e) => setDefaultCategory(e.target.value)}
                    className="mt-1.5 block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  >
                    {CATEGORIES.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Preferred language
                  </label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="mt-1.5 block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  >
                    {LANGUAGES.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.id === 'auto' ? 'Auto-detect' : item.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-xs text-zinc-700 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={autoSpeak}
                  onChange={(e) => setAutoSpeak(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-300"
                />
                Automatically read new replies aloud (Voice output)
              </label>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Custom instructions
                  </label>
                  <span className="text-[11px] text-zinc-400">
                    {customInstructions.length}/1000
                  </span>
                </div>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={customInstructions}
                  onChange={(e) => setCustomInstructions(e.target.value)}
                  placeholder="Example: Explain concepts step-by-step with real-world examples. Keep answers concise."
                  className="mt-1.5 block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  External calendar webhook URL (optional)
                </label>
                <input
                  type="url"
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  placeholder="https://hook.example.com/... (receives JSON when Koogu schedules an event)"
                  className="mt-1.5 block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>

              <div className="border-t border-zinc-200 pt-4 dark:border-zinc-800">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
                >
                  {saving ? 'Saving...' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>

          <section
            id="knowledge"
            className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Knowledge Base (Documents)
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  Upload .pdf, .txt, or .md files (up to 5 MB). Relevant sections are retrieved automatically when you chat.
                </p>
              </div>
              <label className="shrink-0 cursor-pointer rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800">
                {uploading ? 'Indexing...' : 'Upload file'}
                <input
                  type="file"
                  accept=".pdf,.txt,.md"
                  disabled={uploading}
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            {docStatus.text && (
              <div
                className={`mt-4 rounded-md border px-3 py-2 text-xs ${
                  docStatus.type === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300'
                    : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300'
                }`}
              >
                {docStatus.text}
              </div>
            )}

            <div className="mt-4">
              {documents.length === 0 ? (
                <p className="text-xs text-zinc-400 dark:text-zinc-500">
                  No documents uploaded yet.
                </p>
              ) : (
                <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {documents.map((doc) => (
                    <li
                      key={doc.documentId}
                      className="flex items-center justify-between py-2.5 text-xs"
                    >
                      <div className="min-w-0 pr-3">
                        <p className="truncate font-medium text-zinc-800 dark:text-zinc-200">
                          {doc.fileName}
                        </p>
                        <p className="text-[11px] text-zinc-400 dark:text-zinc-500">
                          {doc.chunkCount} sections
                          {doc.createdAt ? ` · ${formatRelativeDate(doc.createdAt)}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteDocument(doc.documentId)}
                        className="rounded px-2 py-1 text-zinc-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Scheduled Events (Google Calendar Integration)
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              Ask Koogu in chat to schedule an event or reminder, then open it in Google Calendar or download the .ics file.
            </p>

            <div className="mt-4">
              {events.length === 0 ? (
                <p className="text-xs text-zinc-400 dark:text-zinc-500">
                  No scheduled events yet.
                </p>
              ) : (
                <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {events.map((ev) => (
                    <li
                      key={ev._id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-zinc-800 dark:text-zinc-200">
                          {ev.title}
                        </p>
                        <p className="text-[11px] text-zinc-400 dark:text-zinc-500">
                          {new Date(ev.startTime).toLocaleString()}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <a
                          href={ev.googleCalendarUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded border border-zinc-200 px-2 py-1 text-[11px] text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                        >
                          Google Calendar
                        </a>
                        <button
                          type="button"
                          onClick={() => integrationApi.downloadIcs(ev._id)}
                          className="rounded border border-zinc-200 px-2 py-1 text-[11px] text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                        >
                          .ics
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteEvent(ev._id)}
                          className="rounded px-2 py-1 text-[11px] text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                        >
                          Remove
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      </main>
    </>
  );
}
