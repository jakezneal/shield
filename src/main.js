// Entry point for install.sh. It checks that Node can run TypeScript, then starts the installer.
import { dirname, resolve } from "node:path";

if (!process.features.typescript) {
  process.stderr.write("error: shield's installer needs Node.js 22.18 or later\n");
  process.exit(1);
}

// install.sh passes this file by its path through the shield folder, so the folder
// is named the way the user reached it, even when part of the path is a symlink.
const srcDir = dirname(dirname(resolve(process.argv[1])));
const { main } = await import("./install.ts");
process.exit(await main(process.argv.slice(2), srcDir));
