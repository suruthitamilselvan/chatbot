import Link from 'next/link';
import { useState } from 'react';
import { formatRelativeDate } from '../utils/format';

export default function Sidebar({
  user,
  conversations,
  activeId,
  onSelect,
  onNewChat,
  onRename,
  onDelete,
  onLogout,
  mobileOpen,
  onCloseMobile,
}) {
  const [editingId, setEditingId] = useState(null);
  const [draftTitle, setDraftTitle] = useState('');

  const startRename = (conv, e) => {
    e.stopPropagation();
    setEditingId(conv._id);
    setDraftTitle(conv.title);
  };

  const commitRename = async (id) => {
    const trimmed = draftTitle.trim();
    setEditingId(null);
    if (trimmed) {
      await onRename(id, trimmed);
    }
  };

  const content = (
    <div className="flex h-full w-64 flex-col border-r border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3.5 dark:border-zinc-800">
        <span className="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
          {user?.preferences?.botName || 'Koogu'}
        </span>
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile?.();
          }}
          className="rounded-md border border-zinc-300 px-2.5 py-1 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          + New chat
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-2">
        {conversations.length === 0 ? (
          <p className="px-2 py-6 text-center text-xs text-zinc-400 dark:text-zinc-500">
            No conversations yet.
          </p>
        ) : (
          <ul className="space-y-0.5">
            {conversations.map((conv) => {
              const isActive = conv._id === activeId;
              const isEditing = editingId === conv._id;

              return (
                <li key={conv._id}>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      if (!isEditing) {
                        onSelect(conv._id);
                        onCloseMobile?.();
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !isEditing) {
                        onSelect(conv._id);
                        onCloseMobile?.();
                      }
                    }}
                    className={`group flex items-center justify-between rounded-md px-2.5 py-2 text-sm transition ${
                      isActive
                        ? 'bg-zinc-100 font-medium text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100'
                        : 'text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/60 dark:hover:text-zinc-200'
                    }`}
                  >
                    <div className="min-w-0 flex-1 pr-2">
                      {isEditing ? (
                        <input
                          type="text"
                          value={draftTitle}
                          autoFocus
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          onBlur={() => commitRename(conv._id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitRename(conv._id);
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          className="w-full rounded border border-zinc-300 bg-white px-1.5 py-0.5 text-xs text-zinc-900 outline-none focus:border-zinc-500 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
                        />
                      ) : (
                        <>
                          <p className="truncate text-[13px] leading-snug">{conv.title}</p>
                          <p className="mt-0.5 text-[11px] text-zinc-400 dark:text-zinc-500">
                            {conv.category} · {formatRelativeDate(conv.lastMessageAt)}
                          </p>
                        </>
                      )}
                    </div>

                    {!isEditing && (
                      <div className="flex shrink-0 items-center gap-1 opacity-0 transition group-hover:opacity-100">
                        <button
                          type="button"
                          title="Rename"
                          onClick={(e) => startRename(conv, e)}
                          className="rounded p-1 text-xs text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700 dark:hover:bg-zinc-700 dark:hover:text-zinc-200"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          title="Delete"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDelete(conv._id);
                          }}
                          className="rounded p-1 text-xs text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                        >
                          Del
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="border-t border-zinc-200 p-3 dark:border-zinc-800">
        <div className="mb-2.5 px-1">
          <p className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">
            {user?.name}
          </p>
          <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
            {user?.email}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <Link
            href="/settings"
            className="rounded-md border border-zinc-200 px-2.5 py-1 text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Settings
          </Link>
          {user?.role === 'admin' && (
            <Link
              href="/admin"
              className="rounded-md border border-zinc-200 px-2.5 py-1 text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Admin
            </Link>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="ml-auto rounded-md px-2 py-1 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            Sign out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden h-full md:block">{content}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full">{content}</aside>
        </div>
      )}
    </>
  );
}
