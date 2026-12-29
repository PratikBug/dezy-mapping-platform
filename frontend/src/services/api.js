export class Unauthorized extends Error {}

export async function request(path, token, body) {
  const res = await fetch(path, {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token) throw new Unauthorized();
  if (!res.ok) throw new Error(data.error || `request failed (${res.status})`);
  return data;
}
