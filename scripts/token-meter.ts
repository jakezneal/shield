// Development helper for shield's own source; it is not installed.
//
//   node scripts/token-meter.ts [--markdown] <run folder> <session.jsonl> [<session.jsonl> ...]
//
// Reports what a run cost, by dispatch and role, how many plan words each
// dispatch read, and how many bytes of memory it read, from Claude Code session
// transcripts, with the scenario brief.md records. It prints numbers, role ids,
// model ids and scenario ids only. Exit codes: 0 report printed, 1 no dispatch
// names the run folder, 2 usage error or unrecognised format.
import { Die } from '../src/die.ts';
import { writeErr, writeOut } from '../src/io.ts';
import { measure, render } from './token-meter-lib.ts';

const USAGE =
    'usage: node scripts/token-meter.ts [--markdown] <run folder> <session.jsonl> [<session.jsonl> ...]';

function main(args: string[]): void {
    const paths = args.filter((a) => a !== '--markdown');
    if (paths.length < 2 || paths.some((a) => a.startsWith('-')))
        throw new Die(USAGE, 2);
    const [run, ...sessions] = paths;
    const report = measure(run!, sessions);
    for (const note of report.notes) writeErr(`${note}\n`);
    writeOut(render(report, paths.length !== args.length));
}

try {
    main(process.argv.slice(2));
} catch (e) {
    // an unexpected error's message or stack could quote a transcript or a path
    writeErr(`error: ${e instanceof Die ? e.message : 'unexpected failure'}\n`);
    process.exitCode = e instanceof Die ? e.code : 2;
}
