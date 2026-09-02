import { createSupabaseBrowserClient } from "./supabase/browser";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body) headers.set("content-type", "application/json");

  if (process.env.NEXT_PUBLIC_AUTH_MODE !== "development") {
    const supabase = createSupabaseBrowserClient();
    const { data } = (await supabase?.auth.getSession()) ?? { data: null };
    if (data?.session?.access_token) {
      headers.set("authorization", `Bearer ${data.session.access_token}`);
    }
  }

  const response = await fetch(`${API_URL}/v1${path}`, {
    ...options,
    headers,
  });
  if (!response.ok) {
    const error = (await response.json().catch(() => null)) as {
      message?: string;
      code?: string;
    } | null;
    throw new ApiError(
      error?.message ?? "요청을 처리하지 못했습니다.",
      response.status,
      error?.code,
    );
  }
  return response.json() as Promise<T>;
}

export async function displayApiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body) headers.set("content-type", "application/json");
  const response = await fetch(`${API_URL}/v1${path}`, {
    ...options,
    headers,
  });
  if (!response.ok) {
    const error = (await response.json().catch(() => null)) as {
      message?: string;
    } | null;
    throw new ApiError(
      error?.message ?? "디스플레이 연결이 만료되었습니다.",
      response.status,
    );
  }
  return response.json() as Promise<T>;
}
