const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/+$/, '');
const TOKEN_KEY = 'koogu_auth_token';

export function getAuthToken() {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setAuthToken(token) {
  if (typeof window === 'undefined') return;
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request(path, options = {}) {
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const token = getAuthToken();
  const res = await fetch(`${API_URL}${path}`, {
    credentials: 'include',
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const authApi = {
  register: (payload) =>
    request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload) =>
    request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  me: () => request('/api/auth/me'),
  updatePreferences: (payload) =>
    request('/api/auth/preferences', { method: 'PATCH', body: JSON.stringify(payload) }),
};

export const chatApi = {
  listConversations: () => request('/api/chat/conversations'),
  createConversation: (payload) =>
    request('/api/chat/conversations', { method: 'POST', body: JSON.stringify(payload) }),
  getConversation: (id) => request(`/api/chat/conversations/${id}`),
  updateConversation: (id, payload) =>
    request(`/api/chat/conversations/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteConversation: (id) =>
    request(`/api/chat/conversations/${id}`, { method: 'DELETE' }),
  sendMessage: (payload) =>
    request('/api/chat/messages', { method: 'POST', body: JSON.stringify(payload) }),
  translate: (payload) =>
    request('/api/chat/translate', { method: 'POST', body: JSON.stringify(payload) }),
  rateMessage: (id, payload) =>
    request(`/api/chat/messages/${id}/rating`, { method: 'PATCH', body: JSON.stringify(payload) }),
};

export const integrationApi = {
  listEvents: () => request('/api/integrations/events'),
  deleteEvent: (id) => request(`/api/integrations/events/${id}`, { method: 'DELETE' }),
  downloadIcs: async (id) => {
    const token = getAuthToken();
    const res = await fetch(`${API_URL}/api/integrations/events/${id}/ics`, {
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error('Could not download calendar file.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `event-${id}.ics`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
};

export const adminApi = {
  getAnalytics: () => request('/api/admin/analytics'),
};

export const documentApi = {
  list: () => request('/api/documents'),
  upload: (file) => {
    const form = new FormData();
    form.append('file', file);
    return request('/api/documents', { method: 'POST', body: form });
  },
  remove: (documentId) => request(`/api/documents/${documentId}`, { method: 'DELETE' }),
};

export { API_URL };
