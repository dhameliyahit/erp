import { create_app } from './app.js';
import { env } from './config/env.js';
import { pool } from './config/db.js';

const app = create_app();

async function start_server() {
  try {
    await pool.query('SELECT 1');
    app.listen(env.port, () => {
      console.log(`Rutvik ERP API listening on http://localhost:${env.port}`);
    });
  } catch (err) {
    console.error('Failed to connect to MySQL:', err.message);
    process.exit(1);
  }
}

start_server();
