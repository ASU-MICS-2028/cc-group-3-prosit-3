/** JSON requests to the API, turning every way they can fail into one message a resident understands. */

/** Statuses that mean the server read the request and said no to its content. */
const REPORT_REFUSED = [400, 413, 422];

export class ApiError extends Error {
  override name = 'ApiError';

  /**
   * @param status HTTP status, or undefined when there was no answer at all.
   * @param detail The server's own `{"error": "..."}` text, if it sent one.
   */
  constructor(
    message: string,
    readonly status?: number,
    readonly detail?: string,
  ) {
    super(message);
  }

  /**
   * True when trying again later might work. Only 400, 413 and 422 mean "this report itself is wrong";
   * a 401, 403, 404 or 408 can come from a proxy or a wrong API address, so those are tried again.
   */
  get retryable(): boolean {
    return this.status === undefined || !REPORT_REFUSED.includes(this.status);
  }
}

interface RequestOptions {
  timeoutMs: number;
  method?: 'GET' | 'POST';
  body?: unknown;
}

export async function requestJson(
  fetchFn: typeof fetch,
  url: string,
  { timeoutMs, method = 'GET', body }: RequestOptions,
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchFn(url, {
      method,
      signal: controller.signal,
      headers: body === undefined ? { Accept: 'application/json' } : jsonHeaders,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) {
      throw await errorFor(response);
    }
    return await response.json();
  } catch (error) {
    throw toApiError(error);
  } finally {
    clearTimeout(timer);
  }
}

export function getJson(fetchFn: typeof fetch, url: string, timeoutMs: number): Promise<unknown> {
  return requestJson(fetchFn, url, { timeoutMs });
}

const jsonHeaders = { Accept: 'application/json', 'Content-Type': 'application/json' };

async function errorFor(response: Response): Promise<ApiError> {
  const detail = await serverMessage(response);
  if (response.status === 503) {
    return new ApiError('The city server is up but its database is down.', 503, detail);
  }
  if (REPORT_REFUSED.includes(response.status)) {
    return new ApiError('The city server did not accept this.', response.status, detail);
  }
  return new ApiError(
    `The city server answered with an error (${response.status}).`,
    response.status,
    detail,
  );
}

/** The API answers errors as `{"error": "..."}`; anything else is ignored. */
async function serverMessage(response: Response): Promise<string | undefined> {
  try {
    const body: unknown = await response.json();
    if (typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string') {
      return body.error;
    }
  } catch {
    // Not JSON: no detail to show.
  }
  return undefined;
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof Error && error.name === 'AbortError') {
    return new ApiError('The city server took too long to answer.');
  }
  if (error instanceof TypeError) {
    return new ApiError("Can't reach the city server. Check your connection.");
  }
  if (error instanceof SyntaxError) {
    return new ApiError('The city server sent something that is not readable.');
  }
  return new ApiError('Something went wrong talking to the city server.');
}
