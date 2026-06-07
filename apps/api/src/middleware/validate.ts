import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny, z } from 'zod';

type Source = 'body' | 'query' | 'params';

export function validate<T extends ZodTypeAny>(schema: T, source: Source = 'body') {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      return res.status(400).json({
        error: 'validation_error',
        details: result.error.flatten(),
      });
    }
    // replace the raw input with the parsed (and coerced) value
    (req as unknown as Record<Source, z.infer<T>>)[source] = result.data;
    next();
  };
}
