import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { afterAll, describe, expect, it } from 'vitest';
import { env } from '../../../../test-support/env';
import { authClient, signInFresh } from '../../../../test-support/auth';

const sql = postgres(env.adminDbUrl, { max: 1, onnotice: () => {} });
afterAll(() => sql.end());

/** Signs in, then moves the session's start into the past, which no client can do. */
async function renewAfter(days: number) {
  const actor = await signInFresh(`timebox-${randomUUID()}@example.test`);
  await sql`update auth.sessions set created_at = now() - make_interval(days => ${days})
    where user_id = ${actor.userId}`;
  return authClient().refreshSession({ refresh_token: actor.refreshToken });
}

describe('a sign-in lasts a week (FR-51, ADR-0034)', () => {
  it('still renews 6 days after the code was entered', async () => {
    const { data, error } = await renewAfter(6);
    expect(error).toBeNull();
    expect(data.session?.access_token).toBeTruthy();
  });

  it('is refused 8 days after, even for a session that was in use', async () => {
    const { data, error } = await renewAfter(8);
    expect(error?.code).toBe('session_expired');
    expect(data.session).toBeNull();
  });
});
