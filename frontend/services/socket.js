import { io } from 'socket.io-client';
import { API_URL, getAuthToken } from './api';

let socketInstance = null;

export function getSocket() {
  if (typeof window === 'undefined') return null;
  const token = getAuthToken();
  if (!socketInstance) {
    socketInstance = io(API_URL, {
      withCredentials: true,
      autoConnect: false,
      auth: token ? { token } : undefined,
      transports: ['websocket', 'polling'],
    });
  } else if (token) {
    socketInstance.auth = { token };
  }
  return socketInstance;
}

export function disconnectSocket() {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
}
