export async function apiRequest(url, options = {}) {
  const { token, body, headers = {}, ...rest } = options;
  const requestHeaders = new Headers(headers);
  const config = {
    ...rest,
    headers: requestHeaders
  };

  if (token) {
    requestHeaders.set('Authorization', `Bearer ${token}`);
  }

  if (body instanceof FormData) {
    config.body = body;
  } else if (body !== undefined) {
    requestHeaders.set('Content-Type', 'application/json');
    config.body = JSON.stringify(body);
  }

  const response = await fetch(url, config);
  const isJson = response.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await response.json() : null;

  if (!response.ok) {
    throw new Error(data?.error || 'So‘rov bajarilmadi.');
  }

  return data;
}
