import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../components/AuthProvider';
import ChatComposer from '../components/ChatComposer';
import MessageBubble from '../components/MessageBubble';
import Sidebar from '../components/Sidebar';
import { chatApi } from '../services/api';
import { getSocket } from '../services/socket';
import { getSpeechLang, stripMarkdownForSpeech } from '../utils/format';

const STARTER_PROMPTS = [
  'Summarize the key differences between REST and WebSockets.',
  'What is the weather in Chennai right now?',
  'Schedule a 1-hour study session tomorrow at 6 PM.',
];

export default function ChatPage() {
  const router = useRouter();
  const { user, loading, logout } = useAuth();

  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [attachedImages, setAttachedImages] = useState([]);
  const [composerMode, setComposerMode] = useState('chat');
  const [category, setCategory] = useState('general');
  const [language, setLanguage] = useState('auto');
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [sending, setSending] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const [socketConnected, setSocketConnected] = useState(false);
  const [error, setError] = useState('');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const activeIdRef = useRef(activeId);
  const autoSpeakRef = useRef(autoSpeak);
  const languageRef = useRef(language);
  const bottomRef = useRef(null);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  useEffect(() => {
    autoSpeakRef.current = autoSpeak;
  }, [autoSpeak]);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (user?.preferences?.defaultCategory && !activeId) {
      setCategory(user.preferences.defaultCategory);
    }
    if (user?.preferences?.language) {
      setLanguage(user.preferences.language);
    }
    if (typeof user?.preferences?.autoSpeak === 'boolean') {
      setAutoSpeak(user.preferences.autoSpeak);
    }
  }, [user, activeId]);

  const speakText = useCallback((text) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(stripMarkdownForSpeech(text));
    utterance.lang = getSpeechLang(languageRef.current);
    window.speechSynthesis.speak(utterance);
  }, []);

  const loadConversations = useCallback(async () => {
    try {
      const data = await chatApi.listConversations();
      setConversations(data.conversations || []);
    } catch (err) {
      setError(err.message || 'Could not load conversations.');
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    loadConversations();
  }, [user, loadConversations]);

  const selectConversation = useCallback(async (id) => {
    setError('');
    setStreamingContent('');
    setActiveId(id);
    try {
      const data = await chatApi.getConversation(id);
      setMessages(data.messages || []);
      if (data.conversation?.category) {
        setCategory(data.conversation.category);
      }
    } catch (err) {
      setError(err.message || 'Failed to load conversation.');
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    const socket = getSocket();
    if (!socket) return;

    const handleConnect = () => setSocketConnected(true);
    const handleDisconnect = () => setSocketConnected(false);

    const handleTyping = (payload) => {
      if (!payload) return;
      if (payload.conversationId === activeIdRef.current || !payload.conversationId) {
        setIsTyping(Boolean(payload.isTyping));
      }
    };

    const handleDelta = (payload) => {
      if (!payload?.delta) return;
      if (payload.conversationId === activeIdRef.current || !payload.conversationId) {
        setStreamingContent((prev) => prev + payload.delta);
      }
    };

    const handleIncomingMessage = (payload) => {
      if (!payload?.conversation) return;
      const { conversation, userMessage, assistantMessage, clientTempId } = payload;

      setConversations((prev) => {
        const without = prev.filter((c) => c._id !== conversation._id);
        return [conversation, ...without];
      });

      if (activeIdRef.current === null || activeIdRef.current === conversation._id) {
        setActiveId(conversation._id);
        setMessages((prev) => {
          const filtered = clientTempId
            ? prev.filter((m) => m._id !== clientTempId)
            : prev;
          const existingIds = new Set(filtered.map((m) => m._id));
          const additions = [userMessage, assistantMessage].filter(
            (m) => m && !existingIds.has(m._id)
          );
          return [...filtered, ...additions];
        });
      }

      setStreamingContent('');
      setSending(false);
      setIsTyping(false);

      if (autoSpeakRef.current && assistantMessage?.content) {
        speakText(assistantMessage.content);
      }
    };

    const handleSocketError = (payload) => {
      setError(payload?.error || 'Failed to send message.');
      if (payload?.clientTempId) {
        setMessages((prev) => prev.filter((m) => m._id !== payload.clientTempId));
      }
      setStreamingContent('');
      setSending(false);
      setIsTyping(false);

      if (autoSpeakRef.current && assistantMessage?.content) {
        speakText(assistantMessage.content);
      }
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('chat:typing', handleTyping);
    socket.on('chat:delta', handleDelta);
    socket.on('chat:message', handleIncomingMessage);
    socket.on('chat:error', handleSocketError);

    if (!socket.connected) {
      socket.connect();
    } else {
      setSocketConnected(true);
    }

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('chat:typing', handleTyping);
      socket.off('chat:delta', handleDelta);
      socket.off('chat:message', handleIncomingMessage);
      socket.off('chat:error', handleSocketError);
    };
  }, [user]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping, streamingContent]);

  const handleNewChat = () => {
    setError('');
    setActiveId(null);
    setMessages([]);
    setAttachedImages([]);
    setStreamingContent('');
    setCategory(user?.preferences?.defaultCategory || 'general');
  };

  const handleRenameConversation = async (id, title) => {
    try {
      const data = await chatApi.updateConversation(id, { title });
      setConversations((prev) =>
        prev.map((c) => (c._id === id ? data.conversation : c))
      );
    } catch (err) {
      setError(err.message || 'Could not rename conversation.');
    }
  };

  const handleDeleteConversation = async (id) => {
    try {
      await chatApi.deleteConversation(id);
      setConversations((prev) => prev.filter((c) => c._id !== id));
      if (activeId === id) {
        handleNewChat();
      }
    } catch (err) {
      setError(err.message || 'Could not delete conversation.');
    }
  };

  const handleRateMessage = async (messageId, rating, feedbackNote) => {
    try {
      const data = await chatApi.rateMessage(messageId, { rating, feedbackNote });
      setMessages((prev) =>
        prev.map((m) => (m._id === messageId ? data.message : m))
      );
    } catch (err) {
      setError(err.message || 'Could not save feedback.');
    }
  };

  const sendText = async (textOverride) => {
    const text = (textOverride ?? input).trim();
    const imagesToSend = textOverride ? [] : attachedImages;
    if ((!text && imagesToSend.length === 0) || sending) return;

    setError('');
    if (!textOverride) {
      setInput('');
      setAttachedImages([]);
    }
    setSending(true);

    const tempId = `temp-${Date.now()}`;
    const optimisticMsg = {
      _id: tempId,
      role: 'user',
      content: text,
      images: imagesToSend,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticMsg]);

    const socket = getSocket();
    if (socket && socket.connected) {
      socket.emit('chat:send', {
        conversationId: activeId,
        content: text,
        images: imagesToSend,
        category,
        language,
        mode: textOverride ? 'chat' : composerMode,
        clientTempId: tempId,
      });
      return;
    }

    // Fallback to REST API when WebSocket is unavailable
    try {
      setIsTyping(true);
      const data = await chatApi.sendMessage({
        conversationId: activeId,
        content: text,
        images: imagesToSend,
        category,
        language,
        mode: textOverride ? 'chat' : composerMode,
      });
      setConversations((prev) => {
        const without = prev.filter((c) => c._id !== data.conversation._id);
        return [data.conversation, ...without];
      });
      setActiveId(data.conversation._id);
      setMessages((prev) => [
        ...prev.filter((m) => m._id !== tempId),
        data.userMessage,
        data.assistantMessage,
      ]);
    } catch (err) {
      setError(err.message || 'Failed to send message.');
      setMessages((prev) => prev.filter((m) => m._id !== tempId));
    } finally {
      setSending(false);
      setIsTyping(false);
    }
  };

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 text-sm text-zinc-500 dark:bg-zinc-950">
        Loading...
      </div>
    );
  }

  const botName = user.preferences?.botName || 'Koogu';
  const activeConversation = conversations.find((c) => c._id === activeId);

  return (
    <>
      <Head>
        <title>{activeConversation ? `${activeConversation.title} · ${botName}` : botName}</title>
      </Head>

      <div className="flex h-screen overflow-hidden bg-zinc-50 dark:bg-zinc-950">
        <Sidebar
          user={user}
          conversations={conversations}
          activeId={activeId}
          onSelect={selectConversation}
          onNewChat={handleNewChat}
          onRename={handleRenameConversation}
          onDelete={handleDeleteConversation}
          onLogout={async () => {
            await logout();
            router.push('/login');
          }}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center justify-between border-b border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                className="rounded-md border border-zinc-200 px-2 py-1 text-xs text-zinc-600 md:hidden dark:border-zinc-700 dark:text-zinc-300"
              >
                Menu
              </button>
              <h1 className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                {activeConversation?.title || 'New conversation'}
              </h1>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs capitalize text-zinc-400 dark:text-zinc-500">
                {category}
              </span>
              <Link
                href="/settings#knowledge"
                className="rounded-md border border-zinc-200 px-2.5 py-1 text-xs text-zinc-600 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Knowledge &amp; Settings
              </Link>
            </div>
          </header>

          {error && (
            <div className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="flex-1 overflow-y-auto px-4 py-6">
            {messages.length === 0 ? (
              <div className="mx-auto flex h-full max-w-xl flex-col items-center justify-center text-center">
                <h2 className="text-base font-medium text-zinc-900 dark:text-zinc-100">
                  How can {botName} help?
                </h2>
                <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                  Start a conversation below or pick an example prompt.
                </p>
                <div className="mt-5 flex w-full flex-col gap-2">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendText(prompt)}
                      className="rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 text-left text-xs text-zinc-700 transition hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:bg-zinc-800/70"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mx-auto max-w-3xl space-y-6">
                {messages.map((msg) => (
                  <MessageBubble
                    key={msg._id}
                    message={msg}
                    botName={botName}
                    language={language}
                    onRate={handleRateMessage}
                  />
                ))}

                {streamingContent ? (
                  <MessageBubble
                    message={{
                      _id: 'temp-stream',
                      role: 'assistant',
                      content: streamingContent,
                      createdAt: new Date().toISOString(),
                    }}
                    botName={botName}
                    language={language}
                    onRate={handleRateMessage}
                  />
                ) : (
                  isTyping && (
                    <div className="flex items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                      <div className="flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-white text-xs font-semibold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
                        {botName.charAt(0).toUpperCase()}
                      </div>
                      <span>{botName} is writing...</span>
                    </div>
                  )
                )}

                <div ref={bottomRef} />
              </div>
            )}
          </div>

          <ChatComposer
            value={input}
            onChange={setInput}
            images={attachedImages}
            onImagesChange={setAttachedImages}
            mode={composerMode}
            onModeChange={setComposerMode}
            onSubmit={() => sendText()}
            category={category}
            onCategoryChange={setCategory}
            language={language}
            onLanguageChange={setLanguage}
            autoSpeak={autoSpeak}
            onAutoSpeakChange={setAutoSpeak}
            disabled={sending}
            socketConnected={socketConnected}
          />
        </div>
      </div>
    </>
  );
}
