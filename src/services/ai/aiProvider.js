/**
 * CineBook AI Provider Abstraction
 * Supports Groq, Google Gemini, and local Ollama using Node's native fetch.
 * Read-only helper: never mutates database state and never fabricates domain data.
 */

const DEFAULT_TIMEOUT_MS = Number(process.env.AI_TIMEOUT_MS) || 8000;

function isConfiguredKey(val) {
  return Boolean(val && String(val).trim() && !String(val).includes('your_'));
}

function getConfiguredProviders(preferredProvider) {
  const pref = (preferredProvider || process.env.AI_PROVIDER || 'groq').toLowerCase().trim();
  const all = ['groq', 'gemini', 'ollama'];
  const ordered = all.includes(pref) ? [pref, ...all.filter((p) => p !== pref)] : all;

  return ordered.filter((p) => {
    if (p === 'groq') return isConfiguredKey(process.env.GROQ_API_KEY);
    if (p === 'gemini') return isConfiguredKey(process.env.GEMINI_API_KEY);
    if (p === 'ollama') return Boolean(process.env.OLLAMA_BASE_URL && process.env.OLLAMA_BASE_URL.trim());
    return false;
  });
}

function sanitizePromptText(text) {
  return String(text || '')
    // Mask bearer tokens / JWT-like strings
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[REDACTED_TOKEN]')
    // Mask 13-19 digit card numbers
    .replace(/\b(?:\d[ -]*?){13,19}\b/g, '[REDACTED_CARD]')
    .trim();
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err.name === 'AbortError') {
      const timeoutErr = new Error(`AI provider request timed out after ${timeoutMs}ms`);
      timeoutErr.code = 'AI_TIMEOUT';
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function callGroq({ systemPrompt, userPrompt, timeoutMs, jsonMode }) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!isConfiguredKey(apiKey)) {
    const err = new Error('GROQ_API_KEY is not configured');
    err.code = 'AI_MISSING_KEY';
    throw err;
  }

  const model = process.env.GROQ_MODEL || 'llama-3.1-8b-instant';
  const body = {
    model,
    messages: [
      ...(systemPrompt ? [{ role: 'system', content: sanitizePromptText(systemPrompt) }] : []),
      { role: 'user', content: sanitizePromptText(userPrompt) },
    ],
    temperature: 0.2,
    ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
  };

  const res = await fetchWithTimeout(
    'https://api.groq.com/openai/v1/chat/completions',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
    },
    timeoutMs
  );

  if (!res.ok) {
    const err = new Error(`Groq HTTP ${res.status}`);
    err.status = res.status;
    err.code = res.status === 429 ? 'AI_QUOTA_EXCEEDED' : 'AI_PROVIDER_ERROR';
    throw err;
  }

  const json = await res.json();
  const text = json?.choices?.[0]?.message?.content || '';
  if (!text) throw new Error('Groq returned empty response');
  return { provider: 'groq', model, text };
}

async function callGemini({ systemPrompt, userPrompt, timeoutMs, jsonMode }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!isConfiguredKey(apiKey)) {
    const err = new Error('GEMINI_API_KEY is not configured');
    err.code = 'AI_MISSING_KEY';
    throw err;
  }

  const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const combined = systemPrompt
    ? `${sanitizePromptText(systemPrompt)}\n\nUser: ${sanitizePromptText(userPrompt)}`
    : sanitizePromptText(userPrompt);

  const body = {
    contents: [{ role: 'user', parts: [{ text: combined }] }],
    generationConfig: {
      temperature: 0.2,
      ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
    },
  };

  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
    timeoutMs
  );

  if (!res.ok) {
    const err = new Error(`Gemini HTTP ${res.status}`);
    err.status = res.status;
    err.code = res.status === 429 ? 'AI_QUOTA_EXCEEDED' : 'AI_PROVIDER_ERROR';
    throw err;
  }

  const json = await res.json();
  const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  if (!text) throw new Error('Gemini returned empty response');
  return { provider: 'gemini', model, text };
}

async function callOllama({ systemPrompt, userPrompt, timeoutMs, jsonMode }) {
  const baseUrl = (process.env.OLLAMA_BASE_URL || '').replace(/\/+$/, '');
  if (!baseUrl) {
    const err = new Error('OLLAMA_BASE_URL is not configured');
    err.code = 'AI_MISSING_KEY';
    throw err;
  }

  const model = process.env.OLLAMA_MODEL || 'llama3.2';
  const body = {
    model,
    stream: false,
    messages: [
      ...(systemPrompt ? [{ role: 'system', content: sanitizePromptText(systemPrompt) }] : []),
      { role: 'user', content: sanitizePromptText(userPrompt) },
    ],
    ...(jsonMode ? { format: 'json' } : {}),
  };

  const res = await fetchWithTimeout(
    `${baseUrl}/api/chat`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
    timeoutMs
  );

  if (!res.ok) {
    const err = new Error(`Ollama HTTP ${res.status}`);
    err.status = res.status;
    err.code = res.status === 429 ? 'AI_QUOTA_EXCEEDED' : 'AI_PROVIDER_ERROR';
    throw err;
  }

  const json = await res.json();
  const text = json?.message?.content || '';
  if (!text) throw new Error('Ollama returned empty response');
  return { provider: 'ollama', model, text };
}

const PROVIDER_CALLERS = {
  groq: callGroq,
  gemini: callGemini,
  ollama: callOllama,
};

/**
 * Generate an AI completion with ordered provider fallback and deterministic safety net.
 * Never claims an AI response was generated when deterministic fallback is used.
 */
async function generateWithFallback({
  systemPrompt = '',
  userPrompt = '',
  preferredProvider = null,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  jsonMode = false,
  fallbackFn = null,
}) {
  const providers = getConfiguredProviders(preferredProvider);
  const errors = [];

  for (const name of providers) {
    const caller = PROVIDER_CALLERS[name];
    if (!caller) continue;
    try {
      const result = await caller({ systemPrompt, userPrompt, timeoutMs, jsonMode });
      return {
        ok: true,
        aiGenerated: true,
        usedFallback: false,
        provider: result.provider,
        model: result.model,
        text: result.text,
        errors,
      };
    } catch (err) {
      errors.push({
        provider: name,
        code: err.code || 'AI_ERROR',
        status: err.status || null,
        message: err.message,
      });
    }
  }

  if (typeof fallbackFn === 'function') {
    const fallbackResult = await fallbackFn({ errors });
    return {
      ok: true,
      aiGenerated: false,
      usedFallback: true,
      provider: 'deterministic',
      model: null,
      text: fallbackResult?.text || '',
      data: fallbackResult?.data ?? null,
      errors,
    };
  }

  return {
    ok: false,
    aiGenerated: false,
    usedFallback: false,
    provider: null,
    model: null,
    text: '',
    data: null,
    errors,
  };
}

module.exports = {
  generateWithFallback,
  getConfiguredProviders,
  sanitizePromptText,
  callGroq,
  callGemini,
  callOllama,
};
