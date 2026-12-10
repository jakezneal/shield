import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';

const { version } = z
    .object({ version: z.string().min(1) })
    .parse(
        JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')),
    );

writeFileSync(join(process.cwd(), 'VERSION'), `${version}\n`);
