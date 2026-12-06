import bcrypt from 'bcrypt';
import { env } from '../config/env';
import { connectDb, disconnectDb } from '../config/db';
import { User } from '../models/User';

/** Creates the single initial administrator from environment variables. Never hardcode credentials. */
async function main() {
  if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD || !env.ADMIN_SETUP_SECRET) {
    throw new Error('ADMIN_EMAIL, ADMIN_PASSWORD and ADMIN_SETUP_SECRET must be set');
  }
  if (env.ADMIN_PASSWORD.length < 12) throw new Error('ADMIN_PASSWORD must be at least 12 characters');
  await connectDb();
  if (await User.exists({ role: 'admin' })) { console.log('An administrator already exists. Nothing to do.'); return; }
  await User.create({
    fullName: 'Administrator', username: 'admin', email: env.ADMIN_EMAIL.toLowerCase(), mobile: '+630000000000',
    dateOfBirth: new Date('1990-01-01'), passwordHash: await bcrypt.hash(env.ADMIN_PASSWORD, 12),
    role: 'admin', verificationStatus: 'verified', acceptedTermsAt: new Date(),
  });
  console.log(`Administrator created for ${env.ADMIN_EMAIL}. Remove ADMIN_PASSWORD from your environment now.`);
}
main().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(disconnectDb);
