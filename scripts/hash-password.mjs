// Prints an ADMIN_PASSWORD_HASH value for production, so the plain password never has to be stored on the host.
// Usage: npm run admin:hash   (type the new password when asked; run it on your own computer)
import { randomBytes, scryptSync } from "node:crypto";
import { createInterface } from "node:readline/promises";

const rl = createInterface({ input: process.stdin, output: process.stdout });
const password = await rl.question("New admin password (at least 14 characters): ");
rl.close();

if (password.length < 14) {
  console.error("Use at least 14 characters.");
  process.exit(1);
}

// Format read by src/modules/auth/credentials.ts: "scrypt:<salt>:<hash>" in base64url (":" because .env expands "$").
const salt = randomBytes(16);
const hash = scryptSync(password, salt, 32);
console.log(`\nADMIN_PASSWORD_HASH=scrypt:${salt.toString("base64url")}:${hash.toString("base64url")}`);
