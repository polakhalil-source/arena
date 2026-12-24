import { ZodError } from 'zod';

/** By field, the first few mistakes: people fix them one at a time, and nobody gets megabytes back for a nonsense request. */
const mistakes = (error) => new ZodError(error.issues.slice(0, 20)).flatten().fieldErrors;

export function validate(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      return res.status(400).json({
        error: 'Validation failed',
        details: mistakes(result.error),
      });
    }
    req[source] = result.data;
    next();
  };
}

export function notFound(req, res) {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
}

const databaseIsDown = (err) => /^Mongo(ServerSelection|Network|NetworkTimeout|NotConnected)|^MongooseServerSelection/.test(err.name)
  || /buffering timed out/.test(err.message);

export function errorHandler(err, req, res, _next) {
  if (err instanceof ZodError) {
    return res.status(400).json({ error: 'Validation failed', details: mistakes(err) });
  }
  if (err.name === 'ValidationError') {
    return res.status(400).json({ error: 'Validation failed', details: err.errors });
  }
  if (err.code === 11000) {
    return res.status(409).json({ error: 'Duplicate value', keyValue: err.keyValue });
  }
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'That is too large to save' });
  if (err.status >= 400 && err.status < 500) return res.status(err.status).json({ error: err.message });
  console.error('[error]', err);
  if (databaseIsDown(err)) return res.status(503).json({ error: 'The database is not reachable right now. Please try again in a moment' });
  return res.status(500).json({ error: 'Something went wrong on our side. Please try again' });
}
