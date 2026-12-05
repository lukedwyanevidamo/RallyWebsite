
require("dotenv").config();
const mysql = require("mysql2/promise");

const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "rally",
  waitForConnections: true,
  connectionLimit: 10,

  // TiDB Cloud requires an encrypted connection; local MySQL doesn't need it
  ssl:
    process.env.DB_SSL === "true"
      ? { minVersion: "TLSv1.2", rejectUnauthorized: true }
      : undefined,

  // All JavaScript date conversions use Philippine time (UTC+8)
  timezone: "+08:00",
});

// Make MySQL/TiDB session time use Philippine time too
pool.pool.on("connection", (conn) => {
  conn.query("SET time_zone = '+08:00'");
});

module.exports = pool;
