/**
 * Create or reset an admin account in the active store.
 *   npm run admin:create -- <email> <password> [name]
 * Emails listed in ADMIN_EMAILS become SUPERADMIN; all others are VOLUNTEER (check-in + view only).
 */
import bcrypt from "bcryptjs";

try {
  process.loadEnvFile(".env");
} catch {
  /* use the real environment */
}

const [email, password, ...nameParts] = process.argv.slice(2);
if (!email || !password) {
  console.error("Usage: npm run admin:create -- <email> <password> [name]");
  process.exit(1);
}
if (password.length < 10) {
  console.error("Use a password of at least 10 characters.");
  process.exit(1);
}

const { store } = await import("../lib/data");
const address = email.toLowerCase();
await store().upsertAdmin({ email: address, name: nameParts.join(" ") || address.split("@")[0]!, passwordHash: await bcrypt.hash(password, 12) });
const isSuper = (process.env.ADMIN_EMAILS ?? "").toLowerCase().split(",").map((s) => s.trim()).includes(address);
console.log(`Admin ${address} saved as ${isSuper ? "SUPERADMIN" : "VOLUNTEER"} in the ${store().name} store.`);
process.exit(0);
