import { readSync, writeSync } from 'node:fs';
import { isErrnoException } from './guards.ts';

function sleep(ms: number): void {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function writeAll(fd: number, text: string): void {
    const data = Buffer.from(text);
    let offset = 0;
    while (offset < data.length) {
        try {
            offset += writeSync(fd, data, offset);
        } catch (e) {
            const code = isErrnoException(e) ? e.code : undefined;
            if (code === 'EAGAIN') {
                sleep(5);
                continue;
            }
            if (code === 'EPIPE') return;
            throw e;
        }
    }
}

/** Writes to standard output, in order with standard error. */
export function writeOut(text: string): void {
    writeAll(1, text);
}

/** Writes to standard error, in order with standard output. */
export function writeErr(text: string): void {
    writeAll(2, text);
}

export function readStdinChunk(): Buffer | null {
    const buffer = Buffer.alloc(4096);
    for (;;) {
        try {
            const n = readSync(0, buffer, 0, buffer.length, null);
            return n === 0 ? null : buffer.subarray(0, n);
        } catch (e) {
            const code = isErrnoException(e) ? e.code : undefined;
            if (code === 'EAGAIN') {
                sleep(10);
                continue;
            }
            if (code === 'EOF') return null;
            throw e;
        }
    }
}

/**
 * A line reader like `IFS= read -r`: it returns each line without its newline,
 * a last line that has no newline, then null at the end of input.
 */
export function createLineReader(
    readChunk: () => Buffer | null,
): () => string | null {
    let pending = Buffer.alloc(0);
    let ended = false;
    return () => {
        for (;;) {
            const newline = pending.indexOf(0x0a);
            if (newline !== -1) {
                const line = pending.subarray(0, newline).toString();
                pending = pending.subarray(newline + 1);
                return line;
            }
            if (ended) {
                if (pending.length === 0) return null;
                const line = pending.toString();
                pending = Buffer.alloc(0);
                return line;
            }
            const chunk = readChunk();
            if (chunk === null) ended = true;
            else pending = Buffer.concat([pending, chunk]);
        }
    };
}
