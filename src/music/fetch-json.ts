import { HttpError } from '../errors';

/** Asks a music service for JSON. `service` is the name used in messages and logs. */
export async function fetchJson(
  service: string,
  url: URL,
  init: RequestInit = {},
): Promise<unknown> {
  let status: number;
  let body: string;
  try {
    const response = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) });
    if (response.ok) return await response.json();
    status = response.status;
    body = await response.text();
  } catch (error) {
    // The path only: the rest of the address can hold an API key.
    console.error(`${service} did not answer (${url.pathname}):`, error);
    throw new HttpError(502, `${service} is not answering right now.`);
  }
  console.error(`${service} answered ${status} (${url.pathname}): ${body.slice(0, 300)}`);
  throw new ServiceError(service, status, body);
}

/** The service answered, but with a failure. The details are for callers that need the reason. */
export class ServiceError extends HttpError {
  constructor(
    service: string,
    readonly serviceStatus: number,
    readonly body: string,
  ) {
    super(502, `${service} is not working right now.`);
  }
}
