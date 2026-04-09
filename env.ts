import { config } from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "../../..");

config({ path: resolve(repoRoot, ".env") });
config({ path: resolve(__dirname, "../../.env") });
