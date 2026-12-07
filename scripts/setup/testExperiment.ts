import Mocha from "mocha";
import { resolve } from "node:path";

// ts-node supplies the existing CommonJS loader; avoid Node 24's native ESM-first .ts import.
const mocha = new Mocha({ timeout: 10_000 });
mocha.addFile(resolve("test/integration/experimentResults.test.ts"));
mocha.run((failures) => {
  process.exitCode = failures ? 1 : 0;
});
