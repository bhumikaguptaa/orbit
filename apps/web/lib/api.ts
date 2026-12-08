// The demo backend (backend/main.py).
export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function api<T>(path: string, options: { body?: unknown; password?: string; post?: boolean } = {}): Promise<T> {
  const { body, password, post } = options;
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (password) headers["X-Host-Password"] = password;
  const res = await fetch(`${API_URL}${path}`, {
    method: post || body !== undefined ? "POST" : "GET",
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: "no-store",
  }).catch(() => {
    throw new ApiError("The demo server did not answer. Check that it is running.", 0);
  });
  if (!res.ok) {
    const detail = await res.json().then((j) => j.detail, () => undefined);
    throw new ApiError(typeof detail === "string" ? detail : "Something went wrong.", res.status);
  }
  return res.json() as Promise<T>;
}
