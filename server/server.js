// ============================================================
// server.js
// Express REST API for the Campus Event & Complaint Management System.
//
// Run with:  npm run devStart
// ============================================================

const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool, initDatabase } = require('./database');

const app = express();
const PORT = 5000;

// In a deployed app this would live in a .env file, not in the code.
const JWT_SECRET = 'campus_event_secret_key_change_me';

app.use(cors());
app.use(express.json());

// ============================================================
// MIDDLEWARE
// ============================================================

// Checks the token sent as: Authorization: Bearer <token>
function auth(req, res, next) {
  const header = req.headers.authorization;

  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Please log in.' });
  }

  try {
    req.user = jwt.verify(header.split(' ')[1], JWT_SECRET);
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Invalid or expired token.' });
  }
}

// Usage: requireRole('admin')   or   requireRole('admin', 'volunteer')
function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'You do not have permission for this.' });
    }
    next();
  };
}

// Wraps an async route so any thrown error goes to the error handler
// instead of crashing the server.
function run(handler) {
  return (req, res, next) => handler(req, res, next).catch(next);
}

// ============================================================
// AUTH ROUTES
// ============================================================

// POST /api/auth/register  -> always creates a participant
app.post('/api/auth/register', run(async (req, res) => {
  const { name, email, phone, password } = req.body;

  if (!name || !name.trim()) {
    return res.status(400).json({ success: false, message: 'Name is required.' });
  }
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
    return res.status(400).json({ success: false, message: 'A valid email is required.' });
  }
  if (!password || password.length < 6) {
    return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });
  }

  const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
  if (existing.length > 0) {
    return res.status(409).json({ success: false, message: 'This email is already registered.' });
  }

  const hash = await bcrypt.hash(password, 10);
  const [result] = await pool.query(
    'INSERT INTO users (name, email, password, phone, role) VALUES (?, ?, ?, ?, ?)',
    [name.trim(), email.trim(), hash, phone || null, 'participant']
  );

  const user = { id: result.insertId, name, email, role: 'participant' };
  const token = jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: '7d' });

  res.status(201).json({ success: true, message: 'Registration successful.', data: { token, user } });
}));

// POST /api/auth/login
app.post('/api/auth/login', run(async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ success: false, message: 'Email and password are required.' });
  }

  const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);

  // The same message is used for a wrong email and a wrong password,
  // so nobody can find out which emails exist.
  if (rows.length === 0) {
    return res.status(401).json({ success: false, message: 'Invalid email or password.' });
  }

  const user = rows[0];
  const ok = await bcrypt.compare(password, user.password);
  if (!ok) {
    return res.status(401).json({ success: false, message: 'Invalid email or password.' });
  }

  const token = jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: '7d' });

  res.json({
    success: true,
    message: 'Login successful.',
    data: {
      token,
      user: { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role }
    }
  });
}));

// GET /api/auth/me  -> used by React on page refresh
app.get('/api/auth/me', auth, run(async (req, res) => {
  const [rows] = await pool.query(
    'SELECT id, name, email, phone, role FROM users WHERE id = ?', [req.user.id]
  );
  if (rows.length === 0) {
    return res.status(404).json({ success: false, message: 'User not found.' });
  }
  res.json({ success: true, data: rows[0] });
}));

// PUT /api/auth/profile  -> update own name and phone
app.put('/api/auth/profile', auth, run(async (req, res) => {
  const { name, phone } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ success: false, message: 'Name is required.' });
  }
  await pool.query('UPDATE users SET name = ?, phone = ? WHERE id = ?',
    [name.trim(), phone || null, req.user.id]);

  const [rows] = await pool.query(
    'SELECT id, name, email, phone, role FROM users WHERE id = ?', [req.user.id]
  );
  res.json({ success: true, message: 'Profile updated.', data: rows[0] });
}));

// ============================================================
// EVENT ROUTES
// ============================================================

// GET /api/events?search=&category=   (public)
app.get('/api/events', run(async (req, res) => {
  const { search, category } = req.query;

  let sql = `SELECT e.*, COUNT(r.id) AS registered_count
             FROM events e
             LEFT JOIN registrations r ON r.event_id = e.id
             WHERE 1 = 1`;
  const values = [];

  // Values always go in as ? placeholders, never glued into the string.
  if (search) {
    sql += ' AND (e.title LIKE ? OR e.venue LIKE ?)';
    values.push('%' + search + '%', '%' + search + '%');
  }
  if (category) {
    sql += ' AND e.category = ?';
    values.push(category);
  }
  sql += ' GROUP BY e.id ORDER BY e.event_date ASC';

  const [rows] = await pool.query(sql, values);
  res.json({ success: true, data: rows });
}));

// GET /api/events/:id   (public)
app.get('/api/events/:id', run(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT e.*, (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) AS registered_count
     FROM events e WHERE e.id = ?`, [req.params.id]
  );
  if (rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Event not found.' });
  }
  res.json({ success: true, data: rows[0] });
}));

function validateEvent(body) {
  if (!body.title || !body.title.trim()) return 'Event title is required.';
  if (!body.event_date) return 'Event date is required.';
  if (!body.capacity || isNaN(body.capacity) || Number(body.capacity) <= 0) {
    return 'Capacity must be a positive number.';
  }
  return null;
}

// POST /api/events   (admin only)
app.post('/api/events', auth, requireRole('admin'), run(async (req, res) => {
  const error = validateEvent(req.body);
  if (error) return res.status(400).json({ success: false, message: error });

  const { title, description, category, event_date, start_time, end_time, venue, capacity } = req.body;

  const [result] = await pool.query(
    `INSERT INTO events (title, description, category, event_date, start_time, end_time, venue, capacity, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [title.trim(), description || null, category || 'Other', event_date,
     start_time || null, end_time || null, venue || null, Number(capacity), req.user.id]
  );

  res.status(201).json({ success: true, message: 'Event created.', data: { id: result.insertId } });
}));

// PUT /api/events/:id   (admin only)
app.put('/api/events/:id', auth, requireRole('admin'), run(async (req, res) => {
  const error = validateEvent(req.body);
  if (error) return res.status(400).json({ success: false, message: error });

  const { title, description, category, event_date, start_time, end_time, venue, capacity } = req.body;

  const [result] = await pool.query(
    `UPDATE events SET title = ?, description = ?, category = ?, event_date = ?,
            start_time = ?, end_time = ?, venue = ?, capacity = ?
     WHERE id = ?`,
    [title.trim(), description || null, category || 'Other', event_date,
     start_time || null, end_time || null, venue || null, Number(capacity), req.params.id]
  );

  if (result.affectedRows === 0) {
    return res.status(404).json({ success: false, message: 'Event not found.' });
  }
  res.json({ success: true, message: 'Event updated.' });
}));

// DELETE /api/events/:id   (admin only)
app.delete('/api/events/:id', auth, requireRole('admin'), run(async (req, res) => {
  const [result] = await pool.query('DELETE FROM events WHERE id = ?', [req.params.id]);
  if (result.affectedRows === 0) {
    return res.status(404).json({ success: false, message: 'Event not found.' });
  }
  res.json({ success: true, message: 'Event deleted.' });
}));

// ============================================================
// REGISTRATION ROUTES
// ============================================================

// GET /api/registrations/my   (participant)
app.get('/api/registrations/my', auth, run(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT r.id, r.registration_date, r.attendance_status,
            e.id AS event_id, e.title, e.event_date, e.start_time, e.venue, e.category
     FROM registrations r
     JOIN events e ON e.id = r.event_id
     WHERE r.user_id = ?
     ORDER BY e.event_date ASC`, [req.user.id]
  );
  res.json({ success: true, data: rows });
}));

// GET /api/registrations/event/:eventId   (admin, or the assigned volunteer)
app.get('/api/registrations/event/:eventId', auth, requireRole('admin', 'volunteer'), run(async (req, res) => {
  // A volunteer may only see participants of events assigned to them.
  if (req.user.role === 'volunteer') {
    const [ok] = await pool.query(
      'SELECT id FROM volunteer_assignments WHERE event_id = ? AND volunteer_id = ?',
      [req.params.eventId, req.user.id]
    );
    if (ok.length === 0) {
      return res.status(403).json({ success: false, message: 'You are not assigned to this event.' });
    }
  }

  const [rows] = await pool.query(
    `SELECT r.id, r.attendance_status, u.id AS user_id, u.name, u.email, u.phone
     FROM registrations r
     JOIN users u ON u.id = r.user_id
     WHERE r.event_id = ?
     ORDER BY u.name ASC`, [req.params.eventId]
  );
  res.json({ success: true, data: rows });
}));

// GET /api/registrations?event_id=   (admin only)
app.get('/api/registrations', auth, requireRole('admin'), run(async (req, res) => {
  let sql = `SELECT r.id, r.registration_date, r.attendance_status,
                    u.name AS participant_name, u.email AS participant_email,
                    e.id AS event_id, e.title AS event_title, e.event_date
             FROM registrations r
             JOIN users u ON u.id = r.user_id
             JOIN events e ON e.id = r.event_id
             WHERE 1 = 1`;
  const values = [];

  if (req.query.event_id) {
    sql += ' AND r.event_id = ?';
    values.push(req.query.event_id);
  }
  sql += ' ORDER BY r.registration_date DESC';

  const [rows] = await pool.query(sql, values);
  res.json({ success: true, data: rows });
}));

// POST /api/registrations   (participant)
app.post('/api/registrations', auth, requireRole('participant'), run(async (req, res) => {
  const { event_id } = req.body;
  if (!event_id) {
    return res.status(400).json({ success: false, message: 'Event id is required.' });
  }

  const [events] = await pool.query('SELECT * FROM events WHERE id = ?', [event_id]);
  if (events.length === 0) {
    return res.status(404).json({ success: false, message: 'Event not found.' });
  }

  const [already] = await pool.query(
    'SELECT id FROM registrations WHERE event_id = ? AND user_id = ?', [event_id, req.user.id]
  );
  if (already.length > 0) {
    return res.status(409).json({ success: false, message: 'You are already registered for this event.' });
  }

  const [count] = await pool.query(
    'SELECT COUNT(*) AS total FROM registrations WHERE event_id = ?', [event_id]
  );
  if (count[0].total >= events[0].capacity) {
    return res.status(400).json({ success: false, message: 'This event is already full.' });
  }

  const [result] = await pool.query(
    'INSERT INTO registrations (event_id, user_id) VALUES (?, ?)', [event_id, req.user.id]
  );

  res.status(201).json({ success: true, message: 'Registered successfully.', data: { id: result.insertId } });
}));

// DELETE /api/registrations/:id   (cancel own registration)
app.delete('/api/registrations/:id', auth, run(async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM registrations WHERE id = ?', [req.params.id]);
  if (rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Registration not found.' });
  }
  if (req.user.role !== 'admin' && rows[0].user_id !== req.user.id) {
    return res.status(403).json({ success: false, message: 'You can only cancel your own registration.' });
  }

  await pool.query('DELETE FROM registrations WHERE id = ?', [req.params.id]);
  res.json({ success: true, message: 'Registration cancelled.' });
}));

// ============================================================
// ATTENDANCE
// ============================================================

// PUT /api/attendance/:registrationId   (assigned volunteer, or admin)
app.put('/api/attendance/:registrationId', auth, requireRole('volunteer', 'admin'), run(async (req, res) => {
  const { attendance_status } = req.body;
  const allowed = ['Not Marked', 'Present', 'Absent'];

  if (!allowed.includes(attendance_status)) {
    return res.status(400).json({ success: false, message: 'Attendance must be Present, Absent or Not Marked.' });
  }

  const [rows] = await pool.query('SELECT * FROM registrations WHERE id = ?', [req.params.registrationId]);
  if (rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Registration not found.' });
  }

  // The key rule: a volunteer can only mark attendance for their own events.
  if (req.user.role === 'volunteer') {
    const [ok] = await pool.query(
      'SELECT id FROM volunteer_assignments WHERE event_id = ? AND volunteer_id = ?',
      [rows[0].event_id, req.user.id]
    );
    if (ok.length === 0) {
      return res.status(403).json({ success: false, message: 'You are not assigned to this event.' });
    }
  }

  await pool.query('UPDATE registrations SET attendance_status = ? WHERE id = ?',
    [attendance_status, req.params.registrationId]);

  res.json({ success: true, message: 'Attendance updated.' });
}));

// ============================================================
// VOLUNTEER ROUTES
// ============================================================

// GET /api/volunteers/my-events   (volunteer)
app.get('/api/volunteers/my-events', auth, requireRole('volunteer'), run(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT e.id, e.title, e.category, e.event_date, e.start_time, e.venue, e.capacity,
            (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) AS participant_count
     FROM volunteer_assignments va
     JOIN events e ON e.id = va.event_id
     WHERE va.volunteer_id = ?
     ORDER BY e.event_date ASC`, [req.user.id]
  );
  res.json({ success: true, data: rows });
}));

// GET /api/volunteers   (admin only)
app.get('/api/volunteers', auth, requireRole('admin'), run(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT u.id, u.name, u.email, COUNT(va.id) AS assigned_count
     FROM users u
     LEFT JOIN volunteer_assignments va ON va.volunteer_id = u.id
     WHERE u.role = 'volunteer'
     GROUP BY u.id ORDER BY u.name`
  );
  res.json({ success: true, data: rows });
}));

// GET /api/volunteers/assignments   (admin only)
app.get('/api/volunteers/assignments', auth, requireRole('admin'), run(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT va.id, u.name AS volunteer_name, u.email AS volunteer_email,
            e.title AS event_title, e.event_date
     FROM volunteer_assignments va
     JOIN users u ON u.id = va.volunteer_id
     JOIN events e ON e.id = va.event_id
     ORDER BY e.event_date ASC`
  );
  res.json({ success: true, data: rows });
}));

// POST /api/volunteers/assign   (admin only)
app.post('/api/volunteers/assign', auth, requireRole('admin'), run(async (req, res) => {
  const { event_id, volunteer_id } = req.body;
  if (!event_id || !volunteer_id) {
    return res.status(400).json({ success: false, message: 'Select both an event and a volunteer.' });
  }

  const [users] = await pool.query(
    "SELECT id FROM users WHERE id = ? AND role = 'volunteer'", [volunteer_id]
  );
  if (users.length === 0) {
    return res.status(400).json({ success: false, message: 'That user is not a volunteer.' });
  }

  const [already] = await pool.query(
    'SELECT id FROM volunteer_assignments WHERE event_id = ? AND volunteer_id = ?',
    [event_id, volunteer_id]
  );
  if (already.length > 0) {
    return res.status(409).json({ success: false, message: 'Already assigned to this event.' });
  }

  const [result] = await pool.query(
    'INSERT INTO volunteer_assignments (event_id, volunteer_id) VALUES (?, ?)',
    [event_id, volunteer_id]
  );
  res.status(201).json({ success: true, message: 'Volunteer assigned.', data: { id: result.insertId } });
}));

// DELETE /api/volunteers/assignment/:id   (admin only)
app.delete('/api/volunteers/assignment/:id', auth, requireRole('admin'), run(async (req, res) => {
  const [result] = await pool.query('DELETE FROM volunteer_assignments WHERE id = ?', [req.params.id]);
  if (result.affectedRows === 0) {
    return res.status(404).json({ success: false, message: 'Assignment not found.' });
  }
  res.json({ success: true, message: 'Assignment removed.' });
}));

// ============================================================
// COMPLAINT ROUTES
// ============================================================

// GET /api/complaints/my   (participant)
app.get('/api/complaints/my', auth, run(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT c.*, e.title AS event_title
     FROM complaints c
     LEFT JOIN events e ON e.id = c.event_id
     WHERE c.user_id = ?
     ORDER BY c.created_at DESC`, [req.user.id]
  );
  res.json({ success: true, data: rows });
}));

// GET /api/complaints?search=&status=   (admin only)
app.get('/api/complaints', auth, requireRole('admin'), run(async (req, res) => {
  let sql = `SELECT c.*, e.title AS event_title, u.name AS user_name, u.email AS user_email
             FROM complaints c
             LEFT JOIN events e ON e.id = c.event_id
             JOIN users u ON u.id = c.user_id
             WHERE 1 = 1`;
  const values = [];

  if (req.query.search) {
    sql += ' AND (c.title LIKE ? OR u.name LIKE ?)';
    values.push('%' + req.query.search + '%', '%' + req.query.search + '%');
  }
  if (req.query.status) {
    sql += ' AND c.status = ?';
    values.push(req.query.status);
  }
  sql += ' ORDER BY c.created_at DESC';

  const [rows] = await pool.query(sql, values);
  res.json({ success: true, data: rows });
}));

// POST /api/complaints   (participant)
app.post('/api/complaints', auth, requireRole('participant'), run(async (req, res) => {
  const { event_id, title, description } = req.body;

  if (!title || !title.trim()) {
    return res.status(400).json({ success: false, message: 'Complaint title is required.' });
  }
  if (!description || !description.trim()) {
    return res.status(400).json({ success: false, message: 'Complaint description is required.' });
  }

  const [result] = await pool.query(
    'INSERT INTO complaints (user_id, event_id, title, description) VALUES (?, ?, ?, ?)',
    [req.user.id, event_id || null, title.trim(), description.trim()]
  );
  res.status(201).json({ success: true, message: 'Complaint submitted.', data: { id: result.insertId } });
}));

// PUT /api/complaints/:id   (participant edits own, only while Pending)
app.put('/api/complaints/:id', auth, run(async (req, res) => {
  const { title, description } = req.body;
  if (!title || !title.trim() || !description || !description.trim()) {
    return res.status(400).json({ success: false, message: 'Title and description are required.' });
  }

  const [rows] = await pool.query('SELECT * FROM complaints WHERE id = ?', [req.params.id]);
  if (rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Complaint not found.' });
  }
  if (rows[0].user_id !== req.user.id) {
    return res.status(403).json({ success: false, message: 'You can only edit your own complaint.' });
  }
  // Once an admin has started reviewing it, the participant cannot change it.
  if (rows[0].status !== 'Pending') {
    return res.status(400).json({
      success: false,
      message: 'This complaint can no longer be edited because it is ' + rows[0].status + '.'
    });
  }

  await pool.query('UPDATE complaints SET title = ?, description = ? WHERE id = ?',
    [title.trim(), description.trim(), req.params.id]);
  res.json({ success: true, message: 'Complaint updated.' });
}));

// PUT /api/complaints/:id/status   (admin only)
app.put('/api/complaints/:id/status', auth, requireRole('admin'), run(async (req, res) => {
  const { status, admin_response } = req.body;
  const allowed = ['Pending', 'In Progress', 'Resolved', 'Rejected'];

  if (!allowed.includes(status)) {
    return res.status(400).json({ success: false, message: 'Status must be one of: ' + allowed.join(', ') });
  }

  const [result] = await pool.query(
    'UPDATE complaints SET status = ?, admin_response = ? WHERE id = ?',
    [status, admin_response || null, req.params.id]
  );
  if (result.affectedRows === 0) {
    return res.status(404).json({ success: false, message: 'Complaint not found.' });
  }
  res.json({ success: true, message: 'Complaint status updated.' });
}));

// DELETE /api/complaints/:id
app.delete('/api/complaints/:id', auth, run(async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM complaints WHERE id = ?', [req.params.id]);
  if (rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Complaint not found.' });
  }

  if (req.user.role !== 'admin') {
    if (rows[0].user_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'You can only delete your own complaint.' });
    }
    if (rows[0].status !== 'Pending') {
      return res.status(400).json({
        success: false,
        message: 'This complaint can no longer be deleted because it is ' + rows[0].status + '.'
      });
    }
  }

  await pool.query('DELETE FROM complaints WHERE id = ?', [req.params.id]);
  res.json({ success: true, message: 'Complaint deleted.' });
}));

// ============================================================
// NOTIFICATION ROUTES
// ============================================================

// GET /api/notifications   (any logged-in user)
app.get('/api/notifications', auth, run(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT n.*, e.title AS event_title
     FROM notifications n
     LEFT JOIN events e ON e.id = n.event_id
     ORDER BY n.created_at DESC`
  );
  res.json({ success: true, data: rows });
}));

// POST /api/notifications   (admin only)
app.post('/api/notifications', auth, requireRole('admin'), run(async (req, res) => {
  const { title, message, event_id } = req.body;

  if (!title || !title.trim()) {
    return res.status(400).json({ success: false, message: 'Notification title is required.' });
  }
  if (!message || !message.trim()) {
    return res.status(400).json({ success: false, message: 'Notification message is required.' });
  }

  const [result] = await pool.query(
    'INSERT INTO notifications (title, message, event_id, created_by) VALUES (?, ?, ?, ?)',
    [title.trim(), message.trim(), event_id || null, req.user.id]
  );
  res.status(201).json({ success: true, message: 'Notification published.', data: { id: result.insertId } });
}));

// DELETE /api/notifications/:id   (admin only)
app.delete('/api/notifications/:id', auth, requireRole('admin'), run(async (req, res) => {
  const [result] = await pool.query('DELETE FROM notifications WHERE id = ?', [req.params.id]);
  if (result.affectedRows === 0) {
    return res.status(404).json({ success: false, message: 'Notification not found.' });
  }
  res.json({ success: true, message: 'Notification deleted.' });
}));

// ============================================================
// USER MANAGEMENT (admin only)
// ============================================================

// GET /api/users?search=&role=
app.get('/api/users', auth, requireRole('admin'), run(async (req, res) => {
  let sql = 'SELECT id, name, email, phone, role, created_at FROM users WHERE 1 = 1';
  const values = [];

  if (req.query.search) {
    sql += ' AND (name LIKE ? OR email LIKE ?)';
    values.push('%' + req.query.search + '%', '%' + req.query.search + '%');
  }
  if (req.query.role) {
    sql += ' AND role = ?';
    values.push(req.query.role);
  }
  sql += ' ORDER BY created_at DESC';

  const [rows] = await pool.query(sql, values);
  res.json({ success: true, data: rows });
}));

// DELETE /api/users/:id
app.delete('/api/users/:id', auth, requireRole('admin'), run(async (req, res) => {
  // Stop the admin deleting their own account by mistake.
  if (Number(req.params.id) === req.user.id) {
    return res.status(400).json({ success: false, message: 'You cannot delete your own account.' });
  }

  const [result] = await pool.query('DELETE FROM users WHERE id = ?', [req.params.id]);
  if (result.affectedRows === 0) {
    return res.status(404).json({ success: false, message: 'User not found.' });
  }
  res.json({ success: true, message: 'User deleted.' });
}));

// ============================================================
// DASHBOARD  -> every number is counted live from MySQL
// ============================================================

app.get('/api/dashboard', auth, run(async (req, res) => {
  if (req.user.role === 'admin') {
    const [[users]] = await pool.query('SELECT COUNT(*) AS total FROM users');
    const [[events]] = await pool.query('SELECT COUNT(*) AS total FROM events');
    const [[regs]] = await pool.query('SELECT COUNT(*) AS total FROM registrations');
    const [[pending]] = await pool.query("SELECT COUNT(*) AS total FROM complaints WHERE status = 'Pending'");
    const [recentEvents] = await pool.query(
      'SELECT id, title, category, event_date, venue FROM events ORDER BY created_at DESC LIMIT 5'
    );
    const [recentComplaints] = await pool.query(
      `SELECT c.id, c.title, c.status, u.name AS user_name
       FROM complaints c JOIN users u ON u.id = c.user_id
       ORDER BY c.created_at DESC LIMIT 5`
    );

    return res.json({
      success: true,
      data: {
        stats: {
          totalUsers: users.total,
          totalEvents: events.total,
          totalRegistrations: regs.total,
          pendingComplaints: pending.total
        },
        recentEvents,
        recentComplaints
      }
    });
  }

  if (req.user.role === 'volunteer') {
    const [[assigned]] = await pool.query(
      'SELECT COUNT(*) AS total FROM volunteer_assignments WHERE volunteer_id = ?', [req.user.id]
    );
    const [[participants]] = await pool.query(
      `SELECT COUNT(r.id) AS total
       FROM volunteer_assignments va
       JOIN registrations r ON r.event_id = va.event_id
       WHERE va.volunteer_id = ?`, [req.user.id]
    );
    const [assignedEvents] = await pool.query(
      `SELECT e.id, e.title, e.event_date, e.venue,
              (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) AS participant_count
       FROM volunteer_assignments va
       JOIN events e ON e.id = va.event_id
       WHERE va.volunteer_id = ?
       ORDER BY e.event_date ASC`, [req.user.id]
    );

    return res.json({
      success: true,
      data: {
        stats: {
          assignedEvents: assigned.total,
          totalParticipants: participants.total
        },
        assignedEventsList: assignedEvents
      }
    });
  }

  // participant
  const [[upcoming]] = await pool.query('SELECT COUNT(*) AS total FROM events WHERE event_date >= CURDATE()');
  const [[mine]] = await pool.query('SELECT COUNT(*) AS total FROM registrations WHERE user_id = ?', [req.user.id]);
  const [[pending]] = await pool.query(
    "SELECT COUNT(*) AS total FROM complaints WHERE user_id = ? AND status = 'Pending'", [req.user.id]
  );
  const [[notifs]] = await pool.query('SELECT COUNT(*) AS total FROM notifications');
  const [recentEvents] = await pool.query(
    `SELECT id, title, category, event_date, venue FROM events
     WHERE event_date >= CURDATE() ORDER BY event_date ASC LIMIT 5`
  );

  res.json({
    success: true,
    data: {
      stats: {
        upcomingEvents: upcoming.total,
        myRegisteredEvents: mine.total,
        pendingComplaints: pending.total,
        notifications: notifs.total
      },
      recentEvents
    }
  });
}));

// ============================================================
// ERROR HANDLING  (must be last)
// ============================================================

app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'Campus Event API is running.' });
});

// Any /api route that does not exist.
app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Route not found: ' + req.originalUrl });
});

// Any error thrown inside a route lands here.
app.use((err, req, res, next) => {
  console.error('Server error:', err.message);
  res.status(500).json({ success: false, message: 'Something went wrong on the server.' });
});

// ============================================================
// START
// ============================================================

initDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log('Server running on http://localhost:' + PORT);
    });
  })
  .catch((err) => {
    console.error('Could not start. Is XAMPP MySQL running?');
    console.error('Reason:', err.message);
    process.exit(1);
  });
