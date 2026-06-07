import 'dotenv/config';
import { afterAll, beforeEach } from 'vitest';
import { pool } from '../src/db.js';

// fail loud if a test run would clobber a non-test database
const url = process.env['DATABASE_URL'] ?? '';
if (!/(_test|\/test)/.test(url)) {
  // eslint-disable-next-line no-console
  console.error(
    'Refusing to run integration tests against DATABASE_URL that does not look like a test DB:',
    url,
  );
  throw new Error('test_db_guard');
}

// tables to clear between tests, in FK-safe order
const TABLES = [
  'audit_log',
  'consents',
  'share_events',
  'shares',
  'check_ins',
  'menu_items',
  'venues',
  'current_locations',
  'push_tokens',
  'diet_profiles',
  'sessions',
  'users',
];

beforeEach(async () => {
  await pool.query(`TRUNCATE TABLE ${TABLES.join(', ')} RESTART IDENTITY CASCADE`);
});

afterAll(async () => {
  await pool.end();
});
