/**
 * Create or reset an admin account.
 *   npm run admin:create -- <email> <password> [name]
 * Emails listed in ADMIN_EMAILS become SUPERADMIN; all others are VOLUNTEER (check-in + view only).
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const [email, password, ...nameParts] = process.argv.slice(2);
if (!email || !password) {
  console.error("Usage: npm run admin:create -- <email> <password> [name]");
  process.exit(1);
}
if (password.length < 10) {
  console.error("Use a password of at least 10 characters.");
  process.exit(1);
}

const prisma = new PrismaClient();
const name = nameParts.join(" ") || email.split("@")[0]!;
const passwordHash = await bcrypt.hash(password, 12);
await prisma.adminUser.upsert({
  where: { email: email.toLowerCase() },
  update: { passwordHash, active: true, name },
  create: { email: email.toLowerCase(), name, passwordHash },
});
const isSuper = (process.env.ADMIN_EMAILS ?? "").toLowerCase().split(",").map((s) => s.trim()).includes(email.toLowerCase());
console.log(`Admin ${email} saved as ${isSuper ? "SUPERADMIN" : "VOLUNTEER"}.`);
await prisma.$disconnect();
