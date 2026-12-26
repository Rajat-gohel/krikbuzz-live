import { Pool } from "pg";
import fs from "fs";
import path from "path";
import bcrypt from "bcrypt";

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL || "postgres://krik:krikpassword@localhost:5432/krikbuzz",
});

export async function initDb() {
  const schemaPath = path.join(__dirname, "schema.sql");
  const sql = fs.readFileSync(schemaPath, "utf8");
  await pool.query(sql);

  await pool.query(
    `INSERT INTO matches (id, title, status, current_innings, current_over, last_seq, simulation_enabled)
     VALUES ('demo', 'India vs Australia — Live T20 Demo', 'live', 1, 0, 0, TRUE)
     ON CONFLICT (id) DO NOTHING`
  );

  const adminEmail = (process.env.ADMIN_EMAIL || "admin@krikbuzz.live").toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || "Admin@1234";
  const existing = await pool.query("SELECT id FROM users WHERE email = $1", [adminEmail]);
  if (existing.rowCount === 0) {
    const hash = await bcrypt.hash(adminPassword, 10);
    await pool.query(
      "INSERT INTO users (email, password_hash, name, role) VALUES ($1, $2, $3, 'admin') ON CONFLICT (email) DO NOTHING",
      [adminEmail, hash, "Match Admin"]
    );
  }
}
