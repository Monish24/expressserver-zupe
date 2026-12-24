import type { ErrorRequestHandler } from 'express';

/** An error whose message is safe and useful to show to the person using Zupe. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

// Express recognises an error handler by its four parameters.
export const sendError: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  // express.json() throws these for broken or oversized bodies.
  if (error?.type === 'entity.parse.failed' || error?.type === 'entity.too.large') {
    res.status(error.status).json({ error: 'The request could not be read.' });
    return;
  }
  // A malformed %-sequence in the address.
  if (error instanceof URIError) {
    res.status(400).json({ error: 'The request could not be read.' });
    return;
  }
  console.error(error);
  res.status(500).json({ error: 'Something went wrong on the server.' });
};
