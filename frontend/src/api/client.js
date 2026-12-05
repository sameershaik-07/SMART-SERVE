const BASE_URL = import.meta.env.VITE_API_URL || '/api';

// How long to wait for the backend before giving up. Render's free tier
// can take ~60s to wake a sleeping service, so this is deliberately generous.
// Without a timeout a dead backend leaves login/register spinning forever.
const REQUEST_TIMEOUT_MS = 90000;

export const apiFetch = async (endpoint, options = {}) => {
  const token = localStorage.getItem('token');

  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${BASE_URL}${endpoint}`, {
      ...options,
      headers,
      signal: controller.signal,
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      let rawMsg = data.message || data.error || `HTTP error ${response.status}`;
      if (typeof rawMsg === 'string' && (rawMsg.includes('invocation in') || rawMsg.includes('prisma.'))) {
        rawMsg = 'Database connection error. Please make sure the PostgreSQL database is running.';
      }
      const error = new Error(rawMsg);
      error.status = response.status;
      error.data = data;
      throw error;
    }

    return data;
  } catch (error) {
    console.error(`API Error on ${endpoint}:`, error);
    if (error?.name === 'AbortError') {
      const timeoutError = new Error(
        'The server is taking too long to respond. It may be waking up — please wait a few seconds and try again.'
      );
      timeoutError.status = 0;
      timeoutError.cause = error;
      throw timeoutError;
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
};
