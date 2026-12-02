/** GET a JSON body, turning every way it can fail into one message a resident understands. */

export class ApiError extends Error {
  override name = 'ApiError';
}

export async function getJson(fetchFn: typeof fetch, url: string, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchFn(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (response.status === 503) {
      throw new ApiError('The city server is up but its database is down.');
    }
    if (!response.ok) {
      throw new ApiError(`The city server answered with an error (${response.status}).`);
    }
    return await response.json();
  } catch (error) {
    throw toApiError(error);
  } finally {
    clearTimeout(timer);
  }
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
  return new ApiError('Something went wrong loading readings.');
}
