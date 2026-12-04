export function isErrnoException(e: unknown): e is NodeJS.ErrnoException {
    return e instanceof Error;
}

// lists count, so that a path can index into one
export function isObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}
