// Calls the EquiHealth RAG backend (backend/). No secrets here: the Gemini key lives on the server only.
// Set EXPO_PUBLIC_API_URL in .env, e.g. http://192.168.1.23:8000 (a phone can't reach "localhost").
const API_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/+$/, '');
const TIMEOUT_MS = 30000;

export class AskError extends Error {
  constructor(code, message) {
    super(message || code);
    this.code = code; // 'not_configured' | 'network' | 'timeout' | 'server'
  }
}

export const isAskConfigured = () => !!API_URL;

// Returns { answer, sources, fallback, emergency }.
export async function askQuestion(question, conditions = null) {
  if (!API_URL) throw new AskError('not_configured');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res;
  try {
    res = await fetch(`${API_URL}/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, conditions: conditions?.length ? conditions : null }),
      signal: controller.signal
    });
  } catch (e) {
    throw new AskError(e?.name === 'AbortError' ? 'timeout' : 'network', e?.message);
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) throw new AskError('server', `Ask failed: ${res.status}`);
  const data = await res.json();
  return {
    answer: data.answer || '',
    sources: data.sources || [],
    fallback: !!data.fallback,
    emergency: !!data.emergency
  };
}
