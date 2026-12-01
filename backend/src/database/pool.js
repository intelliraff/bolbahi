import pg from 'pg';
const { Pool } = pg;
export const pool = new Pool({ connectionString: process.env.DATABASE_URL, options: '-c timezone=Asia/Kolkata', max: 12, idleTimeoutMillis: 30000 });
pool.on('error', (error) => console.error('Unexpected PostgreSQL pool error:', error.message));
