// ============================================================
// database.js
// MySQL connection + automatic table creation + starter data.
//
// Running server.js will create the database and all tables for you,
// so there is no separate .sql file to import.
// ============================================================

const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

// --- Settings ---------------------------------------------------------
// These are the XAMPP defaults. In a real deployed app these values
// would come from a .env file instead of being written here.
const DB_CONFIG = {
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'campus_event_management'
};

// The pool keeps a few connections open and reuses them.
const pool = mysql.createPool({
  ...DB_CONFIG,
  waitForConnections: true,
  connectionLimit: 10
});

// --- Table definitions ------------------------------------------------
const TABLES = [
  `CREATE TABLE IF NOT EXISTS users (
     id         INT AUTO_INCREMENT PRIMARY KEY,
     name       VARCHAR(100) NOT NULL,
     email      VARCHAR(120) NOT NULL UNIQUE,
     password   VARCHAR(255) NOT NULL,
     phone      VARCHAR(20),
     role       ENUM('admin','participant','volunteer') NOT NULL DEFAULT 'participant',
     created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
   )`,

  `CREATE TABLE IF NOT EXISTS events (
     id          INT AUTO_INCREMENT PRIMARY KEY,
     title       VARCHAR(150) NOT NULL,
     description TEXT,
     category    ENUM('Seminar','Workshop','Sports','Cultural','Competition','Other')
                 NOT NULL DEFAULT 'Other',
     event_date  DATE NOT NULL,
     start_time  TIME,
     end_time    TIME,
     venue       VARCHAR(150),
     capacity    INT NOT NULL DEFAULT 0,
     created_by  INT,
     created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
     FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
   )`,

  // UNIQUE(event_id, user_id) is what stops the same person
  // registering for the same event twice.
  `CREATE TABLE IF NOT EXISTS registrations (
     id                INT AUTO_INCREMENT PRIMARY KEY,
     event_id          INT NOT NULL,
     user_id           INT NOT NULL,
     registration_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
     attendance_status ENUM('Not Marked','Present','Absent') NOT NULL DEFAULT 'Not Marked',
     UNIQUE KEY uq_event_user (event_id, user_id),
     FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
     FOREIGN KEY (user_id)  REFERENCES users(id)  ON DELETE CASCADE
   )`,

  `CREATE TABLE IF NOT EXISTS volunteer_assignments (
     id           INT AUTO_INCREMENT PRIMARY KEY,
     event_id     INT NOT NULL,
     volunteer_id INT NOT NULL,
     assigned_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
     UNIQUE KEY uq_event_volunteer (event_id, volunteer_id),
     FOREIGN KEY (event_id)     REFERENCES events(id) ON DELETE CASCADE,
     FOREIGN KEY (volunteer_id) REFERENCES users(id)  ON DELETE CASCADE
   )`,

  // event_id is SET NULL, not CASCADE: if an event is deleted we still
  // keep the complaint history.
  `CREATE TABLE IF NOT EXISTS complaints (
     id             INT AUTO_INCREMENT PRIMARY KEY,
     user_id        INT NOT NULL,
     event_id       INT,
     title          VARCHAR(150) NOT NULL,
     description    TEXT NOT NULL,
     status         ENUM('Pending','In Progress','Resolved','Rejected')
                    NOT NULL DEFAULT 'Pending',
     admin_response TEXT,
     created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
     FOREIGN KEY (user_id)  REFERENCES users(id)  ON DELETE CASCADE,
     FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE SET NULL
   )`,

  `CREATE TABLE IF NOT EXISTS notifications (
     id         INT AUTO_INCREMENT PRIMARY KEY,
     title      VARCHAR(150) NOT NULL,
     message    TEXT NOT NULL,
     event_id   INT,
     created_by INT,
     created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
     FOREIGN KEY (event_id)   REFERENCES events(id) ON DELETE CASCADE,
     FOREIGN KEY (created_by) REFERENCES users(id)  ON DELETE SET NULL
   )`
];

// --- Setup ------------------------------------------------------------
// Creates the database if needed, then every table, then starter data.
async function initDatabase() {
  // Connect without a database first, so we can create it.
  const setup = await mysql.createConnection({
    host: DB_CONFIG.host,
    user: DB_CONFIG.user,
    password: DB_CONFIG.password
  });
  await setup.query('CREATE DATABASE IF NOT EXISTS ' + DB_CONFIG.database);
  await setup.end();

  for (const sql of TABLES) {
    await pool.query(sql);
  }

  await seedStarterData();
  console.log('Database ready:', DB_CONFIG.database);
}

// Adds demo accounts and events only if the users table is empty,
// so restarting the server never duplicates data.
async function seedStarterData() {
  const [rows] = await pool.query('SELECT COUNT(*) AS total FROM users');
  if (rows[0].total > 0) return;

  const hash = await bcrypt.hash('password123', 10);

  await pool.query(
    `INSERT INTO users (name, email, password, phone, role) VALUES
      ('Admin User',     'admin@campus.edu',  ?, '01700000001', 'admin'),
      ('Selim Reza',   'selim@campus.edu',  ?, '01700000002', 'volunteer'),
      ('Ariyan Reza',   'ariyan@campus.edu', ?, '01700000003', 'volunteer'),
      ('Arif Chowdhury', 'arif@campus.edu',   ?, '01700000004', 'participant'),
      ('Sadia Islam',    'sadia@campus.edu',  ?, '01700000005', 'participant')`,
    [hash, hash, hash, hash, hash]
  );

  await pool.query(
    `INSERT INTO events (title, description, category, event_date, start_time, end_time, venue, capacity, created_by) VALUES
      ('Web Development Workshop', 'Hands-on HTML, CSS, JavaScript and React. Bring your laptop.',
       'Workshop', '2026-09-10', '10:00:00', '13:00:00', 'CSE Lab 3', 60, 1),
      ('Inter Department Football Tournament', 'Annual football tournament between departments.',
       'Sports', '2026-09-18', '15:00:00', '18:00:00', 'Central Playground', 200, 1),
      ('Career Development Seminar', 'Industry speakers on CVs, interviews and portfolios.',
       'Seminar', '2026-09-25', '11:00:00', '13:30:00', 'Main Auditorium', 150, 1),
      ('Cultural Night 2026', 'An evening of music, dance and drama.',
       'Cultural', '2026-10-05', '18:00:00', '22:00:00', 'Open Air Stage', 400, 1),
      ('Programming Contest', 'Five hours, ten problems, on-site judging.',
       'Competition', '2026-10-15', '09:00:00', '14:00:00', 'CSE Lab 1', 80, 1)`
  );

  // Selim handles events 1 and 3, Ariyan handles 2 and 5.
  await pool.query(
    `INSERT INTO volunteer_assignments (event_id, volunteer_id) VALUES
      (1, 2), (3, 2), (2, 3), (5, 3)`
  );

  await pool.query(
    `INSERT INTO registrations (event_id, user_id) VALUES
      (1, 4), (1, 5), (2, 4), (3, 5), (5, 4)`
  );

  await pool.query(
    `INSERT INTO complaints (user_id, event_id, title, description, status) VALUES
      (4, 1, 'Lab computers were slow', 'Several machines took a long time to open the editor.', 'Pending'),
      (5, 3, 'Seating was insufficient', 'Many students had to stand at the back.', 'In Progress')`
  );

  await pool.query(
    `INSERT INTO notifications (title, message, event_id, created_by) VALUES
      ('Registration open', 'Seats are limited for the Web Development Workshop.', 1, 1),
      ('Schedule published', 'Football group stage fixtures are now available.', 2, 1),
      ('Portal maintenance', 'The portal will be down Friday 1:00 AM to 3:00 AM.', NULL, 1)`
  );

  console.log('Starter data inserted. All demo accounts use password: password123');
}

module.exports = { pool, initDatabase };
