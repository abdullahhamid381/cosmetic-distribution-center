import 'dotenv/config';
import dotenv from 'dotenv';
import pg from 'pg';
import { readFileSync } from 'node:fs';
dotenv.config({ path: '.env.local', override: true });
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL required in .env.local');
const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: true } });
try {
  await client.connect();
  await client.query('BEGIN');
  const dispatchOnly=process.argv.includes('--dispatch-dates-only');
  if(dispatchOnly){
    await client.query(readFileSync(new URL('../database/dispatch-dates.sql', import.meta.url), 'utf8'));
  }else{
  const fieldOnly=process.argv.includes('--field-sales-only');
  const partnersOnly=process.argv.includes('--partner-payouts-only');
  const paidReturnsOnly=process.argv.includes('--paid-invoice-returns-only');
  const shopRefundsOnly=process.argv.includes('--shop-refunds-only');
  if (!fieldOnly&&!partnersOnly&&!paidReturnsOnly&&!shopRefundsOnly) {
    await client.query(readFileSync(new URL('../database/schema.sql', import.meta.url), 'utf8'));
  }
  if(!partnersOnly&&!paidReturnsOnly&&!shopRefundsOnly)await client.query(readFileSync(new URL('../database/field-sales.sql', import.meta.url), 'utf8'));
  if(!fieldOnly&&!paidReturnsOnly&&!shopRefundsOnly)await client.query(readFileSync(new URL('../database/partner-payouts.sql', import.meta.url), 'utf8'));
  if(!fieldOnly&&!partnersOnly)await client.query(readFileSync(new URL('../database/paid-invoice-returns.sql', import.meta.url), 'utf8'));
  if(!fieldOnly&&!partnersOnly&&!paidReturnsOnly)await client.query(readFileSync(new URL('../database/shop-refunds.sql', import.meta.url), 'utf8'));
  if(!fieldOnly&&!partnersOnly&&!paidReturnsOnly&&!shopRefundsOnly)await client.query(readFileSync(new URL('../database/dispatch-dates.sql', import.meta.url), 'utf8'));
  }
  await client.query('COMMIT');
  console.log('Database schema created/updated successfully.');
} catch(e) {
  await client.query('ROLLBACK').catch(()=>{});
  console.error('Database migration failed:', e.message || e.code || 'Unknown database error');
  process.exitCode = 1;
} finally { await client.end().catch(()=>{}); }
