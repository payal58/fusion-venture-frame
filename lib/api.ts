export function authHeaders(token: string | null): HeadersInit {
  if (token) return { Authorization: `Bearer ${token}` };
  return {};
}
