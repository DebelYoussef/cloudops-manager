declare const process: {
  env: {
    NEXT_PUBLIC_API_URL?: string;
  };
};

const API_URL =
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:3001/api/v1";

function getErrorMessage(body: string, fallback: string): string {
  if (!body) return fallback;

  try {
    const parsed: unknown = JSON.parse(body);

    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "message" in parsed
    ) {
      const message = parsed.message;
      if (typeof message === "string") return message;
      if (
        Array.isArray(message) &&
        message.every((item) => typeof item === "string")
      ) {
        return message.join(", ");
      }
    }
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
  }

  return body;
}

export async function apiFetch<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  let response: Response;

  try {
    response = await fetch(`${API_URL}${endpoint}`, {
      ...options,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
      },
    });
  } catch (error) {
    const details = error instanceof Error ? ` ${error.message}` : "";
    throw new Error(
      `Unable to reach the API at ${API_URL}.${details}`
    );
  }

  if (!response.ok) {
    throw new Error(
      `API request failed with status ${response.status}: ${getErrorMessage(
        await response.text(),
        response.statusText || "Request failed."
      )}`
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json();
}