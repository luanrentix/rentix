function isLocalApiUrl(value: string) {
  try {
    const url = new URL(value);
    return url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  } catch {
    return value.includes('localhost') || value.includes('127.0.0.1');
  }
}

function getApiBaseUrl() {
  const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL;
  const isBrowser = typeof window !== 'undefined';
  const productionApiUrl = 'https://api.contrx.com.br';

  if (isBrowser) {
    const currentHost = window.location.hostname;
    const currentProtocol = window.location.protocol;
    const isLocalhost = currentHost === 'localhost' || currentHost === '127.0.0.1';

    if (configuredApiUrl) {
      const cleanConfig = configuredApiUrl.replace(/\/$/, '');
      if (isLocalApiUrl(cleanConfig)) {
        try {
          const parsed = new URL(cleanConfig);
          const port = parsed.port ? `:${parsed.port}` : ':3001';
          return `${currentProtocol}//${currentHost}${port}`;
        } catch {
          return `${currentProtocol}//${currentHost}:3001`;
        }
      }
      return cleanConfig;
    }

    if (isLocalhost || currentHost.startsWith('192.168.') || currentHost.startsWith('10.')) {
      return `${currentProtocol}//${currentHost}:3001`;
    }
  }

  if (configuredApiUrl) {
    return configuredApiUrl.replace(/\/$/, '');
  }

  return productionApiUrl;
}

function getSameOriginApiBaseUrl() {
  if (typeof window === 'undefined') return null;

  const currentHost = window.location.hostname;
  const isLocalhost = currentHost === 'localhost' || currentHost === '127.0.0.1';
  if (isLocalhost || currentHost.startsWith('192.168.') || currentHost.startsWith('10.')) {
    return null;
  }

  return `${window.location.origin}/backend-api`;
}

type RequestOptions = RequestInit & {
  auth?: boolean;
  cacheTtlMs?: number;
  skipCache?: boolean;
  timeoutMs?: number;
  retryAttempts?: number;
};

type ApiCacheEntry = {
  data: any;
  timestamp: number;
  ttlMs: number;
};

const DEFAULT_CACHE_TTL_MS = 25_000; // 25 segundos de cache em memoria no cliente para dados de leitura
const apiGetCache = new Map<string, ApiCacheEntry>();
const inFlightRequests = new Map<string, Promise<any>>();

export function invalidateApiCache(pattern?: string | RegExp): void {
  if (!pattern) {
    apiGetCache.clear();
    return;
  }
  for (const key of Array.from(apiGetCache.keys())) {
    if (typeof pattern === 'string' ? key.includes(pattern) : pattern.test(key)) {
      apiGetCache.delete(key);
    }
  }
}

const LEGACY_STORAGE_PREFIX = ['ren', 'tix'].join('');
const SESSION_REPLACED_EVENT = 'contrx-session-replaced';
const SESSION_EXPIRED_NOTICE =
  'Sua sessao expirou ou nao e mais valida. Acesse novamente para continuar.';
const SESSION_REPLACED_NOTICE =
  'Sua sessão foi encerrada porque o limite de acessos foi atingido em outro dispositivo.';
const READ_RETRY_DELAY_MS = 600;
const READ_RETRY_ATTEMPTS = 5;
const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;

export class SessionReplacedError extends Error {
  constructor(message = SESSION_REPLACED_NOTICE) {
    super(message);
    this.name = 'SessionReplacedError';
  }
}

export function isSessionReplacedError(error: unknown) {
  return error instanceof SessionReplacedError;
}

function normalizeMessage(message: string) {
  return message
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function isSessionReplacedMessage(message: string) {
  const normalizedMessage = normalizeMessage(message);

  return (
    normalizedMessage.includes('outro dispositivo') ||
    normalizedMessage.includes('sessao encerrada') ||
    normalizedMessage.includes('session replaced')
  );
}

function dispatchSessionReplaced(message = SESSION_REPLACED_NOTICE) {
  if (typeof window === 'undefined') return;

  window.dispatchEvent(
    new CustomEvent(SESSION_REPLACED_EVENT, {
      detail: {
        message,
      },
    }),
  );
}

function delay(ms: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function fetchWithReadRetry(
  url: string,
  init: RequestInit,
  attempts = READ_RETRY_ATTEMPTS,
  timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
) {
  const method = String(init.method || 'GET').toUpperCase();
  const canRetry = method === 'GET' || method === 'HEAD';
  let lastError: unknown;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const controller = new AbortController();
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    const abortFromCaller = () => controller.abort();
    init.signal?.addEventListener('abort', abortFromCaller, { once: true });

    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } catch (error) {
      lastError = timedOut
        ? new Error('A requisição excedeu o tempo máximo de espera.')
        : error;

      if (!canRetry || attempt === attempts - 1) {
        throw lastError;
      }
    } finally {
      clearTimeout(timeout);
      init.signal?.removeEventListener('abort', abortFromCaller);
    }

    await delay(READ_RETRY_DELAY_MS);
  }

  throw lastError;
}

async function executeApiFetch<TResponse>(
  endpoint: string,
  options: RequestOptions = {},
  token: string | null,
): Promise<TResponse> {
  const apiBaseUrl = getApiBaseUrl();

  if (!apiBaseUrl) {
    throw new Error(
      'Backend nao configurado. Configure NEXT_PUBLIC_API_URL com a URL publica da API do Contrx.',
    );
  }

  const { timeoutMs, retryAttempts, ...fetchOptions } = options;
  const headers = new Headers(fetchOptions.headers);

  // Não sobrescrever Content-Type se for FormData
  if (!(fetchOptions.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  } else {
    // Para FormData, o navegador precisa definir o Content-Type automaticamente com o boundary correto.
    headers.delete('Content-Type');
  }

  if (options.auth !== false && token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let response: Response;

  const requestInit = {
    ...fetchOptions,
    headers,
    credentials: 'include' as const,
  };
  const attempts = retryAttempts ?? READ_RETRY_ATTEMPTS;
  const requestTimeoutMs = timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;

  try {
    response = await fetchWithReadRetry(
      `${apiBaseUrl}${endpoint}`,
      requestInit,
      attempts,
      requestTimeoutMs,
    );
  } catch (error) {
    const sameOriginApiBaseUrl = getSameOriginApiBaseUrl();
    if (!sameOriginApiBaseUrl) {
      throw new Error(
        `Nao foi possivel conectar a API em ${apiBaseUrl}. Verifique se o backend esta online e acessivel.`,
        { cause: error },
      );
    }

    try {
      response = await fetchWithReadRetry(
        `${sameOriginApiBaseUrl}${endpoint}`,
        requestInit,
        attempts,
        requestTimeoutMs,
      );
    } catch (proxyError) {
      throw new Error(
        `Nao foi possivel conectar a API em ${apiBaseUrl}. Verifique se o backend esta online e acessivel.`,
        { cause: proxyError },
      );
    }
  }

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    const errorMessage =
      errorBody?.message || `Request failed with status ${response.status}`;

    if (response.status === 401 && options.auth !== false) {
      const sessionMessage = errorBody?.code === 'NEW_LOGIN' || (!errorBody?.code && isSessionReplacedMessage(String(errorMessage)))
        ? SESSION_REPLACED_NOTICE
        : SESSION_EXPIRED_NOTICE;

      // Respostas pendentes continuam sendo erros de sessão após o logout.
      // Apenas a sessão que originou a requisição pode ser encerrada.
      dispatchSessionReplaced(sessionMessage);
      throw new SessionReplacedError(sessionMessage);
    }

    if (response.status >= 500 && !endpoint.includes('/admin/errors')) {
      import('./system-logs.service').then(({ reportSystemErrorLog }) => {
        reportSystemErrorLog({
          level: 'CRITICAL',
          module: endpoint.split('/')[1]?.toUpperCase() || 'API',
          message: String(errorMessage),
          httpMethod: options.method || 'GET',
          endpoint,
        }).catch(() => null);
      }).catch(() => null);
    }

    throw new Error(errorMessage);
  }

  if (response.status === 204) {
    return undefined as unknown as TResponse;
  }

  const text = await response.text();
  if (!text || !text.trim()) {
    return undefined as unknown as TResponse;
  }

  try {
    return JSON.parse(text) as TResponse;
  } catch {
    return text as unknown as TResponse;
  }
}

export async function apiFetch<TResponse>(
  endpoint: string,
  options: RequestOptions = {},
): Promise<TResponse> {
  const method = String(options.method || 'GET').toUpperCase();
  const isGet = method === 'GET' || method === 'HEAD';
  const token = null;

  // Cache em memória para requisições GET
  if (isGet && !options.skipCache && options.cacheTtlMs !== 0) {
    const cacheKey = `${token || 'anon'}:${endpoint}`;
    const cached = apiGetCache.get(cacheKey);
    const now = Date.now();

    if (cached && now - cached.timestamp < cached.ttlMs) {
      try {
        return JSON.parse(JSON.stringify(cached.data)) as TResponse;
      } catch {
        return cached.data as TResponse;
      }
    }

    // Deduplicação de requisições em andamento idênticas
    if (inFlightRequests.has(cacheKey)) {
      return inFlightRequests.get(cacheKey) as Promise<TResponse>;
    }

    const fetchPromise = (async () => {
      try {
        const result = await executeApiFetch<TResponse>(endpoint, options, token);
        if (result !== undefined) {
          const ttl = typeof options.cacheTtlMs === 'number' ? options.cacheTtlMs : DEFAULT_CACHE_TTL_MS;
          if (ttl > 0) {
            apiGetCache.set(cacheKey, {
              data: result,
              timestamp: Date.now(),
              ttlMs: ttl,
            });
          }
        }
        return result;
      } finally {
        inFlightRequests.delete(cacheKey);
      }
    })();

    inFlightRequests.set(cacheKey, fetchPromise);
    return fetchPromise;
  }

  // Execução de mutações ou requisições sem cache
  const result = await executeApiFetch<TResponse>(endpoint, options, token);

  // Invalidação automática do cache para mutações que alteram dados
  if (!isGet) {
    invalidateApiCache();
  }

  return result;
}

export function getMediaUrl(urlInput: any): string {
  if (!urlInput) return '';
  let url =
    typeof urlInput === 'string'
      ? urlInput
      : urlInput.url || urlInput.filePath || urlInput.path || urlInput.fileUrl || urlInput.photo || urlInput.src || urlInput.file || '';

  if (!url || typeof url !== 'string') return '';

  url = url.trim().replace(/\\/g, '/');

  if (url.startsWith('"') && url.endsWith('"')) {
    url = url.slice(1, -1);
  }

  let finalUrl = '';

  if (
    url.startsWith('http://') ||
    url.startsWith('https://') ||
    url.startsWith('data:') ||
    url.startsWith('blob:')
  ) {
    finalUrl = url;
  } else {
    if (url.includes('/uploads/')) {
      const uploadsIndex = url.indexOf('/uploads/');
      url = url.substring(uploadsIndex);
    }
    const baseUrl = getApiBaseUrl();
    const path = url.startsWith('/') ? url : `/${url}`;
    finalUrl = `${baseUrl}${path}`;
  }

  if (
    typeof window !== 'undefined' &&
    window.location.protocol === 'https:' &&
    finalUrl.startsWith('http://')
  ) {
    finalUrl = finalUrl.replace('http://', 'https://');
  }

  return finalUrl;
}

export async function checkApiHealth(): Promise<boolean> {
  try {
    const baseUrl = getApiBaseUrl();
    const res = await fetch(baseUrl, { method: 'GET', cache: 'no-store' });
    return res.ok;
  } catch {
    return false;
  }
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const mimeMatch = parts[0].match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
  const binaryString = atob(parts[1] || '');
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export function openMediaInNewTab(url: string, title?: string): void {
  if (typeof window === 'undefined' || !url) return;

  if (url.startsWith('data:')) {
    try {
      const blob = dataUrlToBlob(url);
      const blobUrl = URL.createObjectURL(blob);
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
      // Revogar URL após 1 minuto para liberar memória
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
      return;
    } catch (e) {
      console.error('Falha ao abrir data URL:', e);
    }
  }

  window.open(url, '_blank', 'noopener,noreferrer');
}

export function downloadMediaFile(url: string, filename = 'arquivo'): void {
  if (typeof window === 'undefined' || !url) return;

  let targetUrl = url;
  let revokeNeeded = false;

  if (url.startsWith('data:')) {
    try {
      const blob = dataUrlToBlob(url);
      targetUrl = URL.createObjectURL(blob);
      revokeNeeded = true;
    } catch (e) {
      console.error('Falha ao converter data URL para download:', e);
    }
  }

  const a = document.createElement('a');
  a.href = targetUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  if (revokeNeeded) {
    setTimeout(() => URL.revokeObjectURL(targetUrl), 15000);
  }
}

export { getApiBaseUrl };

export const api = {
  get: async <T = any>(endpoint: string, options: any = {}) => {
    const data = await apiFetch<T>(endpoint, { method: 'GET', ...options });
    return { data };
  },
  post: async <T = any>(endpoint: string, data?: any, options: any = {}) => {
    const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;
    const reqOptions: any = { 
      method: 'POST', 
      headers: options.headers || {},
      body: isFormData ? data : (data !== undefined ? JSON.stringify(data) : undefined),
      ...options
    };
    const responseData = await apiFetch<T>(endpoint, reqOptions);
    return { data: responseData };
  },
  put: async <T = any>(endpoint: string, data?: any, options: any = {}) => {
    const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;
    const reqOptions: any = { 
      method: 'PUT', 
      headers: options.headers || {},
      body: isFormData ? data : (data !== undefined ? JSON.stringify(data) : undefined),
      ...options
    };
    const responseData = await apiFetch<T>(endpoint, reqOptions);
    return { data: responseData };
  },
  patch: async <T = any>(endpoint: string, data?: any, options: any = {}) => {
    const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;
    const reqOptions: any = { 
      method: 'PATCH', 
      headers: options.headers || {},
      body: isFormData ? data : (data !== undefined ? JSON.stringify(data) : undefined),
      ...options
    };
    const responseData = await apiFetch<T>(endpoint, reqOptions);
    return { data: responseData };
  },
  delete: async <T = any>(endpoint: string, options: any = {}) => {
    const reqOptions: any = {
      method: 'DELETE',
      headers: options.headers || {},
      ...options
    };
    const responseData = await apiFetch<T>(endpoint, reqOptions);
    return { data: responseData };
  }
};
