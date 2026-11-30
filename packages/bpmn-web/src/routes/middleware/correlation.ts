import { correlationFrom, runWithCorrelation } from 'bpmn-server';

/*
 * Every request has a correlation id (docs/docs/api-v3.md, "Tracing a request"): the caller's `traceparent` (W3C) or
 * `X-Correlation-Id`, or one made here. It is answered as the `X-Correlation-Id` header, shown in an API v3 error, written in the
 * API_TRACE line, and sent on by what the request calls (connectors, and the engine when it is launched separately), so one
 * request is found across the application, this server and back. It decides nothing: not who may, not what is a duplicate.
 */
export function correlation() {
    return (req, res, next) => {
        const found = correlationFrom(req.headers);
        req.correlation = found;
        res.setHeader('X-Correlation-Id', found.id);
        // an API v3 error says which request it was, so a person reporting it can quote it
        if (String(req.originalUrl ?? req.url).startsWith('/api/v3')) {
            const json = res.json.bind(res);
            res.json = body => json(res.statusCode >= 400 && body?.error && typeof body.error === 'object' && !body.error.correlationId
                ? { ...body, error: { ...body.error, correlationId: found.id } } : body);
        }
        runWithCorrelation(found, next);
    };
}
