import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import { useAuth } from '../components/AuthProvider';
import { adminApi } from '../services/api';
import { formatRelativeDate } from '../utils/format';

export default function AdminPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [analytics, setAnalytics] = useState(null);
  const [error, setError] = useState('');
  const [fetching, setFetching] = useState(true);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (user.role !== 'admin') {
      router.replace('/');
      return;
    }

    adminApi
      .getAnalytics()
      .then((data) => setAnalytics(data))
      .catch((err) => setError(err.message || 'Unable to load analytics.'))
      .finally(() => setFetching(false));
  }, [loading, user, router]);

  if (loading || !user || user.role !== 'admin') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 text-sm text-zinc-500 dark:bg-zinc-950">
        Loading...
      </div>
    );
  }

  const summary = analytics?.summary;

  return (
    <>
      <Head>
        <title>Admin Analytics · Koogu</title>
      </Head>
      <main className="min-h-screen bg-zinc-50 px-4 py-8 dark:bg-zinc-950">
        <div className="mx-auto max-w-4xl">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                Usage & Analytics
              </h1>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Overview of user activity, response latency, and message feedback.
              </p>
            </div>
            <Link
              href="/"
              className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Back to chat
            </Link>
          </div>

          {error && (
            <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
              {error}
            </div>
          )}

          {fetching ? (
            <p className="text-sm text-zinc-500">Loading metrics...</p>
          ) : summary ? (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                {[
                  { label: 'Total users', value: summary.totalUsers },
                  { label: 'Active (7d)', value: summary.activeUsers7d },
                  { label: 'Conversations', value: summary.totalConversations },
                  { label: 'Messages', value: summary.totalMessages },
                  { label: 'Avg latency', value: `${summary.avgResponseTimeMs} ms` },
                ].map((card) => (
                  <div
                    key={card.label}
                    className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
                  >
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">{card.label}</p>
                    <p className="mt-1 text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                      {card.value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                  <h2 className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    Response ratings
                  </h2>
                  <div className="mt-4 flex items-center gap-6 text-sm">
                    <div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">Helpful</p>
                      <p className="mt-0.5 text-lg font-semibold text-emerald-600 dark:text-emerald-400">
                        {summary.ratings.up}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">Needs work</p>
                      <p className="mt-0.5 text-lg font-semibold text-red-600 dark:text-red-400">
                        {summary.ratings.down}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                  <h2 className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    Conversations by tone
                  </h2>
                  <ul className="mt-3 space-y-2 text-xs">
                    {analytics.categories.length === 0 ? (
                      <li className="text-zinc-400">No conversations yet.</li>
                    ) : (
                      analytics.categories.map((item) => (
                        <li key={item.category} className="flex items-center justify-between">
                          <span className="capitalize text-zinc-700 dark:text-zinc-300">
                            {item.category}
                          </span>
                          <span className="font-medium text-zinc-900 dark:text-zinc-100">
                            {item.count}
                          </span>
                        </li>
                      ))
                    )}
                  </ul>
                </div>
              </div>

              <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                <h2 className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  Recent rated responses
                </h2>
                {analytics.recentFeedback.length === 0 ? (
                  <p className="mt-3 text-xs text-zinc-400">No ratings submitted yet.</p>
                ) : (
                  <div className="mt-3 divide-y divide-zinc-100 dark:divide-zinc-800">
                    {analytics.recentFeedback.map((item) => (
                      <div key={item.id} className="py-3 text-xs">
                        <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400">
                          <span>
                            <strong className="font-medium text-zinc-800 dark:text-zinc-200">
                              {item.userName}
                            </strong>{' '}
                            · {item.rating === 'up' ? 'Helpful' : 'Needs work'}
                          </span>
                          <span>{formatRelativeDate(item.updatedAt)}</span>
                        </div>
                        <p className="mt-1 text-zinc-700 dark:text-zinc-300">
                          {item.excerpt}
                          {item.excerpt.length >= 120 ? '...' : ''}
                        </p>
                        {item.feedbackNote && (
                          <p className="mt-1 italic text-zinc-500 dark:text-zinc-400">
                            Note: “{item.feedbackNote}”
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </main>
    </>
  );
}
