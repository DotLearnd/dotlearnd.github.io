// Runs once before the suite: fixes the run id and makes a random password for each of the two
// test accounts. Nothing is created here; specs create accounts only after the account gate
// (see helpers.ts) says sign-up will not send email. Values go to the workers through env.
import { randomBytes } from 'node:crypto';

export default async function globalSetup() {
  process.env.E2E_RUN_ID ||= process.env.GITHUB_RUN_ID ? `${process.env.GITHUB_RUN_ID}-${process.env.GITHUB_RUN_ATTEMPT || '1'}` : String(Date.now());
  // 24 random characters plus a fixed tail so every password rule (digit, symbol, case) is met.
  process.env.E2E_PASSWORD_A ||= `${randomBytes(18).toString('base64url')}aA1!`;
  process.env.E2E_PASSWORD_B ||= `${randomBytes(18).toString('base64url')}bB2!`;
  console.log(`E2E run id: ${process.env.E2E_RUN_ID} (test accounts korkai-e2e-${process.env.E2E_RUN_ID}-a/b@example.com)`);
}
