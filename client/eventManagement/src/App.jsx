// ============================================================
// App.jsx
// The whole React frontend: routing, login state, and every page.
//
// Everything is in one file so it is easy to read top to bottom.
// The order is: API helper -> login state -> shared bits -> pages -> routes.
// ============================================================

import { useState, useEffect, createContext, useContext } from 'react';
import {
  BrowserRouter, Routes, Route, Link, NavLink,
  useNavigate, useParams, Navigate
} from 'react-router-dom';
import axios from 'axios';
import './App.css';

// ============================================================
// 1. API HELPER
// ============================================================

const api = axios.create({ baseURL: 'http://localhost:5000/api' });

// Before every request, attach the saved token so the backend knows
// who we are. This is the Authorization: Bearer <token> header.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = 'Bearer ' + token;
  }
  return config;
});

// Pulls a readable message out of whatever the backend sent back.
function errorText(err) {
  return err.response?.data?.message || 'Could not reach the server.';
}

// ============================================================
// 2. LOGIN STATE (shared with every page through context)
// ============================================================

const AuthContext = createContext(null);
const useAuth = () => useContext(AuthContext);

function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // On page load or refresh, ask the backend who this token belongs to.
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      setLoading(false);
      return;
    }
    api.get('/auth/me')
      .then((res) => setUser(res.data.data))
      .catch(() => localStorage.removeItem('token'))
      .finally(() => setLoading(false));
  }, []);

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    localStorage.setItem('token', res.data.data.token);
    setUser(res.data.data.user);
    return res.data.data.user;
  };

  const register = async (form) => {
    const res = await api.post('/auth/register', form);
    localStorage.setItem('token', res.data.data.token);
    setUser(res.data.data.user);
    return res.data.data.user;
  };

  const logout = () => {
    localStorage.removeItem('token');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, setUser, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

// Wraps a page so only logged-in users (optionally only certain roles) see it.
function Protected({ children, roles }) {
  const { user, loading } = useAuth();

  if (loading) return <Loading />;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) {
    return (
      <div className="container py-5">
        <div className="alert alert-danger">
          You do not have permission to view this page.
        </div>
      </div>
    );
  }
  return children;
}

// ============================================================
// 3. SMALL SHARED COMPONENTS
// ============================================================

function Loading() {
  return (
    <div className="text-center py-5">
      <div className="spinner-border text-primary" role="status" />
    </div>
  );
}

function Alert({ message, type = 'danger', onClose }) {
  if (!message) return null;
  return (
    <div className={'alert alert-' + type + ' alert-dismissible'}>
      {message}
      {onClose && <button className="btn-close" onClick={onClose} />}
    </div>
  );
}

function StatCard({ label, value, color = 'primary' }) {
  return (
    <div className="col-6 col-lg-3 mb-3">
      <div className="card h-100 stat-card">
        <div className="card-body">
          <div className={'stat-value text-' + color}>{value}</div>
          <div className="stat-label">{label}</div>
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }) {
  const colors = {
    'Pending': 'warning',
    'In Progress': 'info',
    'Resolved': 'success',
    'Rejected': 'secondary',
    'Present': 'success',
    'Absent': 'danger',
    'Not Marked': 'secondary'
  };
  return <span className={'badge text-bg-' + (colors[status] || 'secondary')}>{status}</span>;
}

function EmptyState({ text }) {
  return <p className="text-muted py-4 text-center mb-0">{text}</p>;
}

function formatDate(value) {
  if (!value) return '';
  return new Date(value).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric'
  });
}

function formatTime(value) {
  if (!value) return '';
  return value.slice(0, 5);
}

// ============================================================
// 4. NAVBAR + SIDEBAR
// ============================================================

function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <nav className="navbar navbar-expand-lg navbar-dark app-navbar">
      <div className="container">
        <Link className="navbar-brand fw-bold" to="/">Campus Events</Link>

        <button className="navbar-toggler" data-bs-toggle="collapse" data-bs-target="#nav">
          <span className="navbar-toggler-icon" />
        </button>

        <div className="collapse navbar-collapse" id="nav">
          <ul className="navbar-nav me-auto">
            <li className="nav-item"><Link className="nav-link" to="/">Home</Link></li>
            <li className="nav-item"><Link className="nav-link" to="/events">Events</Link></li>
            {user && (
              <li className="nav-item"><Link className="nav-link" to="/dashboard">Dashboard</Link></li>
            )}
          </ul>

          <ul className="navbar-nav">
            {user ? (
              <>
                <li className="nav-item">
                  <Link className="nav-link" to="/notifications">Notifications</Link>
                </li>
                <li className="nav-item">
                  <Link className="nav-link" to="/profile">{user.name}</Link>
                </li>
                <li className="nav-item">
                  <button className="btn btn-sm btn-light ms-lg-2 mt-2 mt-lg-0" onClick={handleLogout}>
                    Log out
                  </button>
                </li>
              </>
            ) : (
              <>
                <li className="nav-item"><Link className="nav-link" to="/login">Login</Link></li>
                <li className="nav-item">
                  <Link className="btn btn-sm btn-light ms-lg-2 mt-2 mt-lg-0" to="/register">Register</Link>
                </li>
              </>
            )}
          </ul>
        </div>
      </div>
    </nav>
  );
}

// The sidebar links depend on the role, so each role sees only its own pages.
const SIDEBAR_LINKS = {
  admin: [
    { to: '/dashboard', label: 'Dashboard' },
    { to: '/admin/events', label: 'Events' },
    { to: '/admin/users', label: 'Users' },
    { to: '/admin/volunteers', label: 'Volunteers' },
    { to: '/admin/registrations', label: 'Registrations' },
    { to: '/admin/notifications', label: 'Notifications' },
    { to: '/admin/complaints', label: 'Complaints' }
  ],
  participant: [
    { to: '/dashboard', label: 'Dashboard' },
    { to: '/events', label: 'Browse Events' },
    { to: '/my-events', label: 'My Events' },
    { to: '/notifications', label: 'Notifications' },
    { to: '/complaints', label: 'My Complaints' },
    { to: '/profile', label: 'Profile' }
  ],
  volunteer: [
    { to: '/dashboard', label: 'Dashboard' },
    { to: '/volunteer/events', label: 'Assigned Events' },
    { to: '/notifications', label: 'Notifications' },
    { to: '/profile', label: 'Profile' }
  ]
};

function DashboardLayout({ title, children }) {
  const { user } = useAuth();
  const links = SIDEBAR_LINKS[user.role] || [];

  return (
    <div className="container py-4">
      <div className="row">
        <aside className="col-lg-3 mb-4">
          <div className="list-group sidebar">
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end
                className={({ isActive }) =>
                  'list-group-item list-group-item-action' + (isActive ? ' active' : '')
                }
              >
                {link.label}
              </NavLink>
            ))}
          </div>
        </aside>

        <main className="col-lg-9">
          <h4 className="mb-4">{title}</h4>
          {children}
        </main>
      </div>
    </div>
  );
}

// ============================================================
// 5. PUBLIC PAGES
// ============================================================

function HomePage() {
  const { user } = useAuth();
  const [events, setEvents] = useState([]);

  useEffect(() => {
    api.get('/events').then((res) => setEvents(res.data.data.slice(0, 3))).catch(() => {});
  }, []);

  return (
    <>
      <header className="hero">
        <div className="container py-5">
          <div className="row align-items-center">
            <div className="col-lg-7">
              <h1 className="display-5 fw-bold mb-3">Everything happening on campus</h1>
              <p className="lead mb-4">
                Find seminars, workshops, sports and cultural nights. Register in a
                click, keep track of what you signed up for, and tell the organisers
                when something needs fixing.
              </p>
              <Link className="btn btn-light btn-lg me-2" to="/events">View events</Link>
              {!user && (
                <Link className="btn btn-outline-light btn-lg" to="/register">Create account</Link>
              )}
            </div>
          </div>
        </div>
      </header>

      <div className="container py-5">
        <h4 className="mb-4">Coming up</h4>
        <div className="row">
          {events.length === 0 && <EmptyState text="No events published yet." />}
          {events.map((event) => (
            <div className="col-md-4 mb-3" key={event.id}>
              <EventCard event={event} />
            </div>
          ))}
        </div>

        <hr className="my-5" />

        <div className="row text-center">
          <div className="col-md-4 mb-3">
            <h5>Register in seconds</h5>
            <p className="text-muted">
              Browse what is on, check the seats left, and sign up without paperwork.
            </p>
          </div>
          <div className="col-md-4 mb-3">
            <h5>Attendance that counts</h5>
            <p className="text-muted">
              Volunteers mark attendance on the day, so your record stays accurate.
            </p>
          </div>
          <div className="col-md-4 mb-3">
            <h5>Say what went wrong</h5>
            <p className="text-muted">
              Report a problem and follow its status until an organiser resolves it.
            </p>
          </div>
        </div>
      </div>

      <footer className="app-footer">
        <div className="container py-4 text-center">
          Campus Event &amp; Complaint Management System
        </div>
      </footer>
    </>
  );
}

function EventCard({ event }) {
  const seatsLeft = event.capacity - (event.registered_count || 0);

  return (
    <div className="card h-100">
      <div className="card-body">
        <span className="badge text-bg-light mb-2">{event.category}</span>
        <h5 className="card-title">{event.title}</h5>
        <p className="card-text text-muted small mb-1">
          {formatDate(event.event_date)}
          {event.start_time && ' at ' + formatTime(event.start_time)}
        </p>
        <p className="card-text text-muted small mb-1">{event.venue}</p>
        <p className="card-text small">
          {seatsLeft > 0
            ? seatsLeft + ' of ' + event.capacity + ' seats left'
            : 'Full'}
        </p>
      </div>
      <div className="card-footer bg-white border-0">
        <Link className="btn btn-sm btn-primary w-100" to={'/events/' + event.id}>
          View details
        </Link>
      </div>
    </div>
  );
}

function EventsPage() {
  const [events, setEvents] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    api.get('/events', { params: { search, category } })
      .then((res) => setEvents(res.data.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  // Reload whenever the category filter changes.
  useEffect(() => { load(); }, [category]);

  return (
    <div className="container py-4">
      <h4 className="mb-4">Events</h4>

      <div className="row g-2 mb-4">
        <div className="col-md-6">
          <input
            className="form-control"
            placeholder="Search by title or venue"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
          />
        </div>
        <div className="col-md-4">
          <select className="form-select" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            <option>Seminar</option>
            <option>Workshop</option>
            <option>Sports</option>
            <option>Cultural</option>
            <option>Competition</option>
            <option>Other</option>
          </select>
        </div>
        <div className="col-md-2">
          <button className="btn btn-primary w-100" onClick={load}>Search</button>
        </div>
      </div>

      {loading ? <Loading /> : (
        <div className="row">
          {events.length === 0 && <EmptyState text="No events match your search." />}
          {events.map((event) => (
            <div className="col-md-4 mb-3" key={event.id}>
              <EventCard event={event} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function EventDetailsPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [event, setEvent] = useState(null);
  const [registered, setRegistered] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/events/' + id).then((res) => setEvent(res.data.data)).catch(() => {});

    // Check whether this participant already registered.
    if (user && user.role === 'participant') {
      api.get('/registrations/my')
        .then((res) => setRegistered(res.data.data.some((r) => String(r.event_id) === String(id))))
        .catch(() => {});
    }
  }, [id, user]);

  const handleRegister = async () => {
    setError(''); setMessage('');
    try {
      await api.post('/registrations', { event_id: Number(id) });
      setRegistered(true);
      setMessage('You are registered for this event.');
      const res = await api.get('/events/' + id);
      setEvent(res.data.data);
    } catch (err) {
      setError(errorText(err));
    }
  };

  if (!event) return <Loading />;

  const seatsLeft = event.capacity - event.registered_count;

  return (
    <div className="container py-4">
      <button className="btn btn-link px-0 mb-3" onClick={() => navigate(-1)}>Back</button>

      <div className="card">
        <div className="card-body">
          <span className="badge text-bg-light mb-2">{event.category}</span>
          <h3>{event.title}</h3>
          <p className="text-muted">{event.description}</p>

          <div className="row mt-4">
            <div className="col-sm-6 mb-2"><strong>Date:</strong> {formatDate(event.event_date)}</div>
            <div className="col-sm-6 mb-2">
              <strong>Time:</strong> {formatTime(event.start_time)} – {formatTime(event.end_time)}
            </div>
            <div className="col-sm-6 mb-2"><strong>Venue:</strong> {event.venue}</div>
            <div className="col-sm-6 mb-2"><strong>Capacity:</strong> {event.capacity}</div>
            <div className="col-sm-6 mb-2">
              <strong>Registered:</strong> {event.registered_count} ({seatsLeft} left)
            </div>
          </div>

          <hr />
          <Alert message={error} onClose={() => setError('')} />
          <Alert message={message} type="success" onClose={() => setMessage('')} />

          {!user && (
            <Link className="btn btn-primary" to="/login">Log in to register</Link>
          )}
          {user && user.role === 'participant' && (
            registered
              ? <button className="btn btn-success" disabled>Already registered</button>
              : seatsLeft <= 0
                ? <button className="btn btn-secondary" disabled>Event is full</button>
                : <button className="btn btn-primary" onClick={handleRegister}>Register now</button>
          )}
          {user && user.role !== 'participant' && (
            <p className="text-muted mb-0">Only participants can register for events.</p>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================
// 6. AUTH PAGES
// ============================================================

function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async () => {
    setError('');

    // Frontend validation. The backend checks again, because this
    // can be bypassed by calling the API directly.
    if (!form.email.trim()) return setError('Email is required.');
    if (!form.password) return setError('Password is required.');

    setBusy(true);
    try {
      await login(form.email, form.password);
      navigate('/dashboard');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container py-5">
      <div className="row justify-content-center">
        <div className="col-md-5">
          <div className="card">
            <div className="card-body p-4">
              <h4 className="mb-4">Log in</h4>
              <Alert message={error} onClose={() => setError('')} />

              <div className="mb-3">
                <label className="form-label">Email</label>
                <input
                  className="form-control"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>

              <div className="mb-3">
                <label className="form-label">Password</label>
                <input
                  type="password"
                  className="form-control"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
                />
              </div>

              <button className="btn btn-primary w-100" onClick={handleSubmit} disabled={busy}>
                {busy ? 'Logging in…' : 'Log in'}
              </button>

              <p className="mt-3 mb-0 text-center">
                No account? <Link to="/register">Register</Link>
              </p>

              <div className="demo-box mt-4">
                <div className="fw-semibold mb-1">Demo accounts</div>
                <div>admin@campus.edu</div>
                <div>nadia@campus.edu (volunteer)</div>
                <div>arif@campus.edu (participant)</div>
                <div className="mt-1">Password: password123</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async () => {
    setError('');

    if (!form.name.trim()) return setError('Name is required.');
    if (!/^\S+@\S+\.\S+$/.test(form.email)) return setError('Enter a valid email address.');
    if (form.password.length < 6) return setError('Password must be at least 6 characters.');
    if (form.password !== form.confirm) return setError('The two passwords do not match.');

    setBusy(true);
    try {
      await register({
        name: form.name, email: form.email, phone: form.phone, password: form.password
      });
      navigate('/dashboard');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container py-5">
      <div className="row justify-content-center">
        <div className="col-md-5">
          <div className="card">
            <div className="card-body p-4">
              <h4 className="mb-4">Create account</h4>
              <Alert message={error} onClose={() => setError('')} />

              {['name', 'email', 'phone'].map((field) => (
                <div className="mb-3" key={field}>
                  <label className="form-label text-capitalize">{field}</label>
                  <input
                    className="form-control"
                    value={form[field]}
                    onChange={(e) => setForm({ ...form, [field]: e.target.value })}
                  />
                </div>
              ))}

              <div className="mb-3">
                <label className="form-label">Password</label>
                <input
                  type="password"
                  className="form-control"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
              </div>

              <div className="mb-3">
                <label className="form-label">Confirm password</label>
                <input
                  type="password"
                  className="form-control"
                  value={form.confirm}
                  onChange={(e) => setForm({ ...form, confirm: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
                />
              </div>

              <button className="btn btn-primary w-100" onClick={handleSubmit} disabled={busy}>
                {busy ? 'Creating…' : 'Create account'}
              </button>

              <p className="mt-3 mb-0 text-center">
                Already registered? <Link to="/login">Log in</Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ProfilePage() {
  const { user, setUser } = useAuth();
  const [form, setForm] = useState({ name: user.name, phone: user.phone || '' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleSave = async () => {
    setError(''); setMessage('');
    if (!form.name.trim()) return setError('Name is required.');
    try {
      const res = await api.put('/auth/profile', form);
      setUser(res.data.data);
      setMessage('Profile updated.');
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <DashboardLayout title="Profile">
      <div className="card">
        <div className="card-body">
          <Alert message={error} onClose={() => setError('')} />
          <Alert message={message} type="success" onClose={() => setMessage('')} />

          <div className="mb-3">
            <label className="form-label">Name</label>
            <input
              className="form-control"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>

          <div className="mb-3">
            <label className="form-label">Phone</label>
            <input
              className="form-control"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </div>

          <div className="mb-3">
            <label className="form-label">Email</label>
            <input className="form-control" value={user.email} disabled />
          </div>

          <div className="mb-4">
            <label className="form-label">Role</label>
            <input className="form-control text-capitalize" value={user.role} disabled />
          </div>

          <button className="btn btn-primary" onClick={handleSave}>Save changes</button>
        </div>
      </div>
    </DashboardLayout>
  );
}

// ============================================================
// 7. DASHBOARD (one page, different content per role)
// ============================================================

function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);

  useEffect(() => {
    api.get('/dashboard').then((res) => setData(res.data.data)).catch(() => {});
  }, []);

  if (!data) return <DashboardLayout title="Dashboard"><Loading /></DashboardLayout>;

  const s = data.stats;

  return (
    <DashboardLayout title={'Welcome back, ' + user.name}>
      <div className="row">
        {user.role === 'admin' && (
          <>
            <StatCard label="Total users" value={s.totalUsers} />
            <StatCard label="Total events" value={s.totalEvents} color="success" />
            <StatCard label="Registrations" value={s.totalRegistrations} color="info" />
            <StatCard label="Pending complaints" value={s.pendingComplaints} color="warning" />
          </>
        )}
        {user.role === 'volunteer' && (
          <>
            <StatCard label="Assigned events" value={s.assignedEvents} />
            <StatCard label="Total participants" value={s.totalParticipants} color="info" />
          </>
        )}
        {user.role === 'participant' && (
          <>
            <StatCard label="Upcoming events" value={s.upcomingEvents} />
            <StatCard label="My registrations" value={s.myRegisteredEvents} color="success" />
            <StatCard label="Pending complaints" value={s.pendingComplaints} color="warning" />
            <StatCard label="Notifications" value={s.notifications} color="info" />
          </>
        )}
      </div>

      {data.recentEvents && (
        <div className="card mt-3">
          <div className="card-header bg-white fw-semibold">Recent events</div>
          <div className="table-responsive">
            <table className="table mb-0">
              <thead><tr><th>Title</th><th>Category</th><th>Date</th><th>Venue</th></tr></thead>
              <tbody>
                {data.recentEvents.map((e) => (
                  <tr key={e.id}>
                    <td><Link to={'/events/' + e.id}>{e.title}</Link></td>
                    <td>{e.category}</td>
                    <td>{formatDate(e.event_date)}</td>
                    <td>{e.venue}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {data.recentComplaints && (
        <div className="card mt-3">
          <div className="card-header bg-white fw-semibold">Recent complaints</div>
          <div className="table-responsive">
            <table className="table mb-0">
              <thead><tr><th>Title</th><th>From</th><th>Status</th></tr></thead>
              <tbody>
                {data.recentComplaints.map((c) => (
                  <tr key={c.id}>
                    <td>{c.title}</td>
                    <td>{c.user_name}</td>
                    <td><StatusBadge status={c.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {data.assignedEventsList && (
        <div className="card mt-3">
          <div className="card-header bg-white fw-semibold">Your assigned events</div>
          <div className="table-responsive">
            <table className="table mb-0">
              <thead><tr><th>Event</th><th>Date</th><th>Participants</th><th></th></tr></thead>
              <tbody>
                {data.assignedEventsList.map((e) => (
                  <tr key={e.id}>
                    <td>{e.title}</td>
                    <td>{formatDate(e.event_date)}</td>
                    <td>{e.participant_count}</td>
                    <td>
                      <Link className="btn btn-sm btn-outline-primary" to={'/volunteer/attendance/' + e.id}>
                        Attendance
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}

// ============================================================
// 8. PARTICIPANT PAGES
// ============================================================

function MyEventsPage() {
  const [rows, setRows] = useState([]);
  const [message, setMessage] = useState('');

  const load = () => api.get('/registrations/my').then((res) => setRows(res.data.data)).catch(() => {});
  useEffect(() => { load(); }, []);

  const cancel = async (id) => {
    if (!window.confirm('Cancel this registration?')) return;
    await api.delete('/registrations/' + id);
    setMessage('Registration cancelled.');
    load();
  };

  return (
    <DashboardLayout title="My events">
      <Alert message={message} type="success" onClose={() => setMessage('')} />
      <div className="card">
        <div className="table-responsive">
          <table className="table mb-0">
            <thead>
              <tr><th>Event</th><th>Date</th><th>Venue</th><th>Attendance</th><th></th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><Link to={'/events/' + r.event_id}>{r.title}</Link></td>
                  <td>{formatDate(r.event_date)}</td>
                  <td>{r.venue}</td>
                  <td><StatusBadge status={r.attendance_status} /></td>
                  <td>
                    <button className="btn btn-sm btn-outline-danger" onClick={() => cancel(r.id)}>
                      Cancel
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && <EmptyState text="You have not registered for any events yet." />}
      </div>
    </DashboardLayout>
  );
}

function ComplaintsPage() {
  const [rows, setRows] = useState([]);
  const [events, setEvents] = useState([]);
  const [form, setForm] = useState({ event_id: '', title: '', description: '' });
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = () => api.get('/complaints/my').then((res) => setRows(res.data.data)).catch(() => {});

  useEffect(() => {
    load();
    api.get('/events').then((res) => setEvents(res.data.data)).catch(() => {});
  }, []);

  const reset = () => {
    setForm({ event_id: '', title: '', description: '' });
    setEditingId(null);
  };

  const submit = async () => {
    setError(''); setMessage('');
    if (!form.title.trim()) return setError('Complaint title is required.');
    if (!form.description.trim()) return setError('Please describe the problem.');

    try {
      if (editingId) {
        await api.put('/complaints/' + editingId, form);
        setMessage('Complaint updated.');
      } else {
        await api.post('/complaints', { ...form, event_id: form.event_id || null });
        setMessage('Complaint submitted.');
      }
      reset();
      load();
    } catch (err) {
      setError(errorText(err));
    }
  };

  const startEdit = (c) => {
    setEditingId(c.id);
    setForm({ event_id: c.event_id || '', title: c.title, description: c.description });
  };

  const remove = async (id) => {
    if (!window.confirm('Delete this complaint?')) return;
    setError('');
    try {
      await api.delete('/complaints/' + id);
      setMessage('Complaint deleted.');
      load();
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <DashboardLayout title="Complaints and feedback">
      <div className="card mb-4">
        <div className="card-header bg-white fw-semibold">
          {editingId ? 'Edit complaint' : 'Submit a complaint'}
        </div>
        <div className="card-body">
          <Alert message={error} onClose={() => setError('')} />
          <Alert message={message} type="success" onClose={() => setMessage('')} />

          <div className="mb-3">
            <label className="form-label">Related event (optional)</label>
            <select
              className="form-select"
              value={form.event_id}
              onChange={(e) => setForm({ ...form, event_id: e.target.value })}
            >
              <option value="">Not about a specific event</option>
              {events.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
            </select>
          </div>

          <div className="mb-3">
            <label className="form-label">Title</label>
            <input
              className="form-control"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </div>

          <div className="mb-3">
            <label className="form-label">What happened?</label>
            <textarea
              className="form-control"
              rows="3"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>

          <button className="btn btn-primary me-2" onClick={submit}>
            {editingId ? 'Save changes' : 'Submit'}
          </button>
          {editingId && <button className="btn btn-outline-secondary" onClick={reset}>Cancel</button>}
        </div>
      </div>

      <div className="card">
        <div className="card-header bg-white fw-semibold">My complaints</div>
        <div className="table-responsive">
          <table className="table mb-0">
            <thead>
              <tr><th>Title</th><th>Event</th><th>Status</th><th>Response</th><th></th></tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id}>
                  <td>{c.title}</td>
                  <td>{c.event_title || '—'}</td>
                  <td><StatusBadge status={c.status} /></td>
                  <td className="small text-muted">{c.admin_response || 'No response yet'}</td>
                  <td className="text-nowrap">
                    {/* Editing is only possible while the complaint is Pending. */}
                    {c.status === 'Pending' && (
                      <>
                        <button className="btn btn-sm btn-outline-primary me-1" onClick={() => startEdit(c)}>
                          Edit
                        </button>
                        <button className="btn btn-sm btn-outline-danger" onClick={() => remove(c.id)}>
                          Delete
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && <EmptyState text="You have not submitted any complaints." />}
      </div>
    </DashboardLayout>
  );
}

function NotificationsPage() {
  const [rows, setRows] = useState([]);

  useEffect(() => {
    api.get('/notifications').then((res) => setRows(res.data.data)).catch(() => {});
  }, []);

  return (
    <DashboardLayout title="Notifications">
      {rows.length === 0 && <EmptyState text="No announcements yet." />}
      {rows.map((n) => (
        <div className="card mb-3" key={n.id}>
          <div className="card-body">
            <div className="d-flex justify-content-between">
              <h6 className="mb-1">{n.title}</h6>
              <small className="text-muted">{formatDate(n.created_at)}</small>
            </div>
            <p className="mb-1">{n.message}</p>
            {n.event_title && <small className="text-muted">About: {n.event_title}</small>}
          </div>
        </div>
      ))}
    </DashboardLayout>
  );
}

// ============================================================
// 9. VOLUNTEER PAGES
// ============================================================

function VolunteerEventsPage() {
  const [rows, setRows] = useState([]);

  useEffect(() => {
    api.get('/volunteers/my-events').then((res) => setRows(res.data.data)).catch(() => {});
  }, []);

  return (
    <DashboardLayout title="Assigned events">
      <div className="card">
        <div className="table-responsive">
          <table className="table mb-0">
            <thead>
              <tr><th>Event</th><th>Date</th><th>Venue</th><th>Participants</th><th></th></tr>
            </thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id}>
                  <td>{e.title}</td>
                  <td>{formatDate(e.event_date)}</td>
                  <td>{e.venue}</td>
                  <td>{e.participant_count}</td>
                  <td>
                    <Link className="btn btn-sm btn-primary" to={'/volunteer/attendance/' + e.id}>
                      Manage attendance
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && <EmptyState text="No events assigned to you yet." />}
      </div>
    </DashboardLayout>
  );
}

function AttendancePage() {
  const { eventId } = useParams();
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = () => {
    api.get('/registrations/event/' + eventId)
      .then((res) => setRows(res.data.data))
      .catch((err) => setError(errorText(err)));
  };

  useEffect(() => { load(); }, [eventId]);

  const mark = async (registrationId, status) => {
    setError(''); setMessage('');
    try {
      await api.put('/attendance/' + registrationId, { attendance_status: status });
      setMessage('Attendance saved.');
      load();
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <DashboardLayout title="Attendance">
      <Alert message={error} onClose={() => setError('')} />
      <Alert message={message} type="success" onClose={() => setMessage('')} />

      <div className="card">
        <div className="table-responsive">
          <table className="table mb-0 align-middle">
            <thead>
              <tr><th>Name</th><th>Email</th><th>Status</th><th>Mark as</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.name}</td>
                  <td className="small">{r.email}</td>
                  <td><StatusBadge status={r.attendance_status} /></td>
                  <td>
                    <div className="btn-group btn-group-sm">
                      <button className="btn btn-outline-success" onClick={() => mark(r.id, 'Present')}>
                        Present
                      </button>
                      <button className="btn btn-outline-danger" onClick={() => mark(r.id, 'Absent')}>
                        Absent
                      </button>
                      <button className="btn btn-outline-secondary" onClick={() => mark(r.id, 'Not Marked')}>
                        Clear
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && !error && <EmptyState text="Nobody has registered for this event yet." />}
      </div>
    </DashboardLayout>
  );
}

// ============================================================
// 10. ADMIN PAGES
// ============================================================

const BLANK_EVENT = {
  title: '', description: '', category: 'Seminar', event_date: '',
  start_time: '', end_time: '', venue: '', capacity: ''
};

function AdminEventsPage() {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(BLANK_EVENT);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = () => api.get('/events').then((res) => setRows(res.data.data)).catch(() => {});
  useEffect(() => { load(); }, []);

  const openCreate = () => {
    setForm(BLANK_EVENT); setEditingId(null); setShowForm(true); setError('');
  };

  const openEdit = (e) => {
    setForm({
      title: e.title, description: e.description || '', category: e.category,
      event_date: e.event_date ? e.event_date.slice(0, 10) : '',
      start_time: e.start_time || '', end_time: e.end_time || '',
      venue: e.venue || '', capacity: e.capacity
    });
    setEditingId(e.id); setShowForm(true); setError('');
  };

  const save = async () => {
    setError(''); setMessage('');
    if (!form.title.trim()) return setError('Event title is required.');
    if (!form.event_date) return setError('Event date is required.');
    if (!form.capacity || Number(form.capacity) <= 0) return setError('Capacity must be a positive number.');

    try {
      if (editingId) {
        await api.put('/events/' + editingId, form);
        setMessage('Event updated.');
      } else {
        await api.post('/events', form);
        setMessage('Event created.');
      }
      setShowForm(false);
      load();
    } catch (err) {
      setError(errorText(err));
    }
  };

  const remove = async (id) => {
    if (!window.confirm('Delete this event? Its registrations will be removed too.')) return;
    await api.delete('/events/' + id);
    setMessage('Event deleted.');
    load();
  };

  return (
    <DashboardLayout title="Manage events">
      <Alert message={message} type="success" onClose={() => setMessage('')} />

      <button className="btn btn-primary mb-3" onClick={openCreate}>Create event</button>

      {showForm && (
        <div className="card mb-4">
          <div className="card-header bg-white fw-semibold">
            {editingId ? 'Edit event' : 'New event'}
          </div>
          <div className="card-body">
            <Alert message={error} onClose={() => setError('')} />

            <div className="row">
              <div className="col-md-8 mb-3">
                <label className="form-label">Title</label>
                <input className="form-control" value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </div>
              <div className="col-md-4 mb-3">
                <label className="form-label">Category</label>
                <select className="form-select" value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  <option>Seminar</option><option>Workshop</option><option>Sports</option>
                  <option>Cultural</option><option>Competition</option><option>Other</option>
                </select>
              </div>
              <div className="col-12 mb-3">
                <label className="form-label">Description</label>
                <textarea className="form-control" rows="2" value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
              <div className="col-md-4 mb-3">
                <label className="form-label">Date</label>
                <input type="date" className="form-control" value={form.event_date}
                  onChange={(e) => setForm({ ...form, event_date: e.target.value })} />
              </div>
              <div className="col-md-4 mb-3">
                <label className="form-label">Start time</label>
                <input type="time" className="form-control" value={form.start_time}
                  onChange={(e) => setForm({ ...form, start_time: e.target.value })} />
              </div>
              <div className="col-md-4 mb-3">
                <label className="form-label">End time</label>
                <input type="time" className="form-control" value={form.end_time}
                  onChange={(e) => setForm({ ...form, end_time: e.target.value })} />
              </div>
              <div className="col-md-8 mb-3">
                <label className="form-label">Venue</label>
                <input className="form-control" value={form.venue}
                  onChange={(e) => setForm({ ...form, venue: e.target.value })} />
              </div>
              <div className="col-md-4 mb-3">
                <label className="form-label">Capacity</label>
                <input type="number" className="form-control" value={form.capacity}
                  onChange={(e) => setForm({ ...form, capacity: e.target.value })} />
              </div>
            </div>

            <button className="btn btn-primary me-2" onClick={save}>
              {editingId ? 'Save changes' : 'Create event'}
            </button>
            <button className="btn btn-outline-secondary" onClick={() => setShowForm(false)}>Cancel</button>
          </div>
        </div>
      )}

      <div className="card">
        <div className="table-responsive">
          <table className="table mb-0">
            <thead>
              <tr><th>Title</th><th>Category</th><th>Date</th><th>Registered</th><th></th></tr>
            </thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id}>
                  <td>{e.title}</td>
                  <td>{e.category}</td>
                  <td>{formatDate(e.event_date)}</td>
                  <td>{e.registered_count} / {e.capacity}</td>
                  <td className="text-nowrap">
                    <button className="btn btn-sm btn-outline-primary me-1" onClick={() => openEdit(e)}>
                      Edit
                    </button>
                    <button className="btn btn-sm btn-outline-danger" onClick={() => remove(e.id)}>
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && <EmptyState text="No events yet." />}
      </div>
    </DashboardLayout>
  );
}

function AdminUsersPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = () => {
    api.get('/users', { params: { search, role } })
      .then((res) => setRows(res.data.data)).catch(() => {});
  };

  useEffect(() => { load(); }, [role]);

  const remove = async (id) => {
    if (!window.confirm('Delete this user?')) return;
    setError('');
    try {
      await api.delete('/users/' + id);
      setMessage('User deleted.');
      load();
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <DashboardLayout title="Manage users">
      <Alert message={error} onClose={() => setError('')} />
      <Alert message={message} type="success" onClose={() => setMessage('')} />

      <div className="row g-2 mb-3">
        <div className="col-md-6">
          <input className="form-control" placeholder="Search name or email"
            value={search} onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()} />
        </div>
        <div className="col-md-4">
          <select className="form-select" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="">All roles</option>
            <option value="admin">Admin</option>
            <option value="volunteer">Volunteer</option>
            <option value="participant">Participant</option>
          </select>
        </div>
        <div className="col-md-2">
          <button className="btn btn-primary w-100" onClick={load}>Search</button>
        </div>
      </div>

      <div className="card">
        <div className="table-responsive">
          <table className="table mb-0">
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th></th></tr></thead>
            <tbody>
              {rows.map((u) => (
                <tr key={u.id}>
                  <td>{u.name}</td>
                  <td className="small">{u.email}</td>
                  <td><span className="badge text-bg-light text-capitalize">{u.role}</span></td>
                  <td>
                    {/* The logged-in admin cannot delete their own account. */}
                    {u.id !== user.id && (
                      <button className="btn btn-sm btn-outline-danger" onClick={() => remove(u.id)}>
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && <EmptyState text="No users match your search." />}
      </div>
    </DashboardLayout>
  );
}

function AdminVolunteersPage() {
  const [volunteers, setVolunteers] = useState([]);
  const [events, setEvents] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [form, setForm] = useState({ volunteer_id: '', event_id: '' });
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = () => {
    api.get('/volunteers').then((res) => setVolunteers(res.data.data)).catch(() => {});
    api.get('/volunteers/assignments').then((res) => setAssignments(res.data.data)).catch(() => {});
    api.get('/events').then((res) => setEvents(res.data.data)).catch(() => {});
  };

  useEffect(() => { load(); }, []);

  const assign = async () => {
    setError(''); setMessage('');
    if (!form.volunteer_id || !form.event_id) return setError('Select both a volunteer and an event.');
    try {
      await api.post('/volunteers/assign', form);
      setMessage('Volunteer assigned.');
      setForm({ volunteer_id: '', event_id: '' });
      load();
    } catch (err) {
      setError(errorText(err));
    }
  };

  const remove = async (id) => {
    await api.delete('/volunteers/assignment/' + id);
    setMessage('Assignment removed.');
    load();
  };

  return (
    <DashboardLayout title="Manage volunteers">
      <div className="card mb-4">
        <div className="card-header bg-white fw-semibold">Assign a volunteer to an event</div>
        <div className="card-body">
          <Alert message={error} onClose={() => setError('')} />
          <Alert message={message} type="success" onClose={() => setMessage('')} />

          <div className="row g-2">
            <div className="col-md-5">
              <select className="form-select" value={form.volunteer_id}
                onChange={(e) => setForm({ ...form, volunteer_id: e.target.value })}>
                <option value="">Choose volunteer</option>
                {volunteers.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
              </select>
            </div>
            <div className="col-md-5">
              <select className="form-select" value={form.event_id}
                onChange={(e) => setForm({ ...form, event_id: e.target.value })}>
                <option value="">Choose event</option>
                {events.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
              </select>
            </div>
            <div className="col-md-2">
              <button className="btn btn-primary w-100" onClick={assign}>Assign</button>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header bg-white fw-semibold">Current assignments</div>
        <div className="table-responsive">
          <table className="table mb-0">
            <thead><tr><th>Volunteer</th><th>Event</th><th>Date</th><th></th></tr></thead>
            <tbody>
              {assignments.map((a) => (
                <tr key={a.id}>
                  <td>{a.volunteer_name}</td>
                  <td>{a.event_title}</td>
                  <td>{formatDate(a.event_date)}</td>
                  <td>
                    <button className="btn btn-sm btn-outline-danger" onClick={() => remove(a.id)}>
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {assignments.length === 0 && <EmptyState text="No volunteers assigned yet." />}
      </div>
    </DashboardLayout>
  );
}

function AdminRegistrationsPage() {
  const [rows, setRows] = useState([]);
  const [events, setEvents] = useState([]);
  const [eventId, setEventId] = useState('');

  useEffect(() => {
    api.get('/events').then((res) => setEvents(res.data.data)).catch(() => {});
  }, []);

  useEffect(() => {
    api.get('/registrations', { params: { event_id: eventId } })
      .then((res) => setRows(res.data.data)).catch(() => {});
  }, [eventId]);

  return (
    <DashboardLayout title="Registrations">
      <div className="mb-3">
        <select className="form-select" value={eventId} onChange={(e) => setEventId(e.target.value)}>
          <option value="">All events</option>
          {events.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
        </select>
      </div>

      <div className="card">
        <div className="table-responsive">
          <table className="table mb-0">
            <thead>
              <tr><th>Participant</th><th>Event</th><th>Registered on</th><th>Attendance</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.participant_name}<div className="small text-muted">{r.participant_email}</div></td>
                  <td>{r.event_title}</td>
                  <td>{formatDate(r.registration_date)}</td>
                  <td><StatusBadge status={r.attendance_status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && <EmptyState text="No registrations to show." />}
      </div>
    </DashboardLayout>
  );
}

function AdminNotificationsPage() {
  const [rows, setRows] = useState([]);
  const [events, setEvents] = useState([]);
  const [form, setForm] = useState({ title: '', message: '', event_id: '' });
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = () => api.get('/notifications').then((res) => setRows(res.data.data)).catch(() => {});

  useEffect(() => {
    load();
    api.get('/events').then((res) => setEvents(res.data.data)).catch(() => {});
  }, []);

  const publish = async () => {
    setError(''); setMessage('');
    if (!form.title.trim()) return setError('Title is required.');
    if (!form.message.trim()) return setError('Message is required.');

    try {
      await api.post('/notifications', { ...form, event_id: form.event_id || null });
      setMessage('Notification published.');
      setForm({ title: '', message: '', event_id: '' });
      load();
    } catch (err) {
      setError(errorText(err));
    }
  };

  const remove = async (id) => {
    await api.delete('/notifications/' + id);
    setMessage('Notification deleted.');
    load();
  };

  return (
    <DashboardLayout title="Announcements">
      <div className="card mb-4">
        <div className="card-header bg-white fw-semibold">Publish an announcement</div>
        <div className="card-body">
          <Alert message={error} onClose={() => setError('')} />
          <Alert message={message} type="success" onClose={() => setMessage('')} />

          <div className="mb-3">
            <label className="form-label">Title</label>
            <input className="form-control" value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div className="mb-3">
            <label className="form-label">Message</label>
            <textarea className="form-control" rows="3" value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })} />
          </div>
          <div className="mb-3">
            <label className="form-label">Related event (optional)</label>
            <select className="form-select" value={form.event_id}
              onChange={(e) => setForm({ ...form, event_id: e.target.value })}>
              <option value="">No specific event</option>
              {events.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
            </select>
          </div>

          <button className="btn btn-primary" onClick={publish}>Publish</button>
        </div>
      </div>

      <div className="card">
        <div className="card-header bg-white fw-semibold">Published announcements</div>
        <div className="table-responsive">
          <table className="table mb-0">
            <thead><tr><th>Title</th><th>Event</th><th>Date</th><th></th></tr></thead>
            <tbody>
              {rows.map((n) => (
                <tr key={n.id}>
                  <td>{n.title}<div className="small text-muted">{n.message}</div></td>
                  <td>{n.event_title || '—'}</td>
                  <td>{formatDate(n.created_at)}</td>
                  <td>
                    <button className="btn btn-sm btn-outline-danger" onClick={() => remove(n.id)}>
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && <EmptyState text="Nothing published yet." />}
      </div>
    </DashboardLayout>
  );
}

function AdminComplaintsPage() {
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState(null);
  const [reply, setReply] = useState({ status: 'Pending', admin_response: '' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = () => {
    api.get('/complaints', { params: { search, status } })
      .then((res) => setRows(res.data.data)).catch(() => {});
  };

  useEffect(() => { load(); }, [status]);

  const open = (c) => {
    setSelected(c);
    setReply({ status: c.status, admin_response: c.admin_response || '' });
    setError('');
  };

  const save = async () => {
    setError(''); setMessage('');
    try {
      await api.put('/complaints/' + selected.id + '/status', reply);
      setMessage('Complaint updated.');
      setSelected(null);
      load();
    } catch (err) {
      setError(errorText(err));
    }
  };

  const remove = async (id) => {
    if (!window.confirm('Delete this complaint?')) return;
    await api.delete('/complaints/' + id);
    setMessage('Complaint deleted.');
    setSelected(null);
    load();
  };

  return (
    <DashboardLayout title="Complaints">
      <Alert message={message} type="success" onClose={() => setMessage('')} />

      <div className="row g-2 mb-3">
        <div className="col-md-6">
          <input className="form-control" placeholder="Search complaints"
            value={search} onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()} />
        </div>
        <div className="col-md-4">
          <select className="form-select" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            <option>Pending</option><option>In Progress</option>
            <option>Resolved</option><option>Rejected</option>
          </select>
        </div>
        <div className="col-md-2">
          <button className="btn btn-primary w-100" onClick={load}>Search</button>
        </div>
      </div>

      {selected && (
        <div className="card mb-4 border-primary">
          <div className="card-header bg-white fw-semibold">Respond to complaint</div>
          <div className="card-body">
            <Alert message={error} onClose={() => setError('')} />

            <h6>{selected.title}</h6>
            <p className="text-muted">{selected.description}</p>
            <p className="small text-muted">
              From {selected.user_name} · {selected.event_title || 'No event'}
            </p>

            <div className="mb-3">
              <label className="form-label">Status</label>
              <select className="form-select" value={reply.status}
                onChange={(e) => setReply({ ...reply, status: e.target.value })}>
                <option>Pending</option><option>In Progress</option>
                <option>Resolved</option><option>Rejected</option>
              </select>
            </div>

            <div className="mb-3">
              <label className="form-label">Response to the student</label>
              <textarea className="form-control" rows="3" value={reply.admin_response}
                onChange={(e) => setReply({ ...reply, admin_response: e.target.value })} />
            </div>

            <button className="btn btn-primary me-2" onClick={save}>Save</button>
            <button className="btn btn-outline-secondary me-2" onClick={() => setSelected(null)}>Close</button>
            <button className="btn btn-outline-danger" onClick={() => remove(selected.id)}>Delete</button>
          </div>
        </div>
      )}

      <div className="card">
        <div className="table-responsive">
          <table className="table mb-0">
            <thead><tr><th>Title</th><th>From</th><th>Event</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id}>
                  <td>{c.title}</td>
                  <td>{c.user_name}</td>
                  <td>{c.event_title || '—'}</td>
                  <td><StatusBadge status={c.status} /></td>
                  <td>
                    <button className="btn btn-sm btn-outline-primary" onClick={() => open(c)}>
                      Review
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && <EmptyState text="No complaints to show." />}
      </div>
    </DashboardLayout>
  );
}

// ============================================================
// 11. ROUTES
// ============================================================

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Navbar />
        <Routes>
          {/* Public */}
          <Route path="/" element={<HomePage />} />
          <Route path="/events" element={<EventsPage />} />
          <Route path="/events/:id" element={<EventDetailsPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* Any logged-in user */}
          <Route path="/dashboard" element={<Protected><DashboardPage /></Protected>} />
          <Route path="/notifications" element={<Protected><NotificationsPage /></Protected>} />
          <Route path="/profile" element={<Protected><ProfilePage /></Protected>} />

          {/* Participant only */}
          <Route path="/my-events" element={
            <Protected roles={['participant']}><MyEventsPage /></Protected>} />
          <Route path="/complaints" element={
            <Protected roles={['participant']}><ComplaintsPage /></Protected>} />

          {/* Volunteer only */}
          <Route path="/volunteer/events" element={
            <Protected roles={['volunteer']}><VolunteerEventsPage /></Protected>} />
          <Route path="/volunteer/attendance/:eventId" element={
            <Protected roles={['volunteer', 'admin']}><AttendancePage /></Protected>} />

          {/* Admin only */}
          <Route path="/admin/events" element={
            <Protected roles={['admin']}><AdminEventsPage /></Protected>} />
          <Route path="/admin/users" element={
            <Protected roles={['admin']}><AdminUsersPage /></Protected>} />
          <Route path="/admin/volunteers" element={
            <Protected roles={['admin']}><AdminVolunteersPage /></Protected>} />
          <Route path="/admin/registrations" element={
            <Protected roles={['admin']}><AdminRegistrationsPage /></Protected>} />
          <Route path="/admin/notifications" element={
            <Protected roles={['admin']}><AdminNotificationsPage /></Protected>} />
          <Route path="/admin/complaints" element={
            <Protected roles={['admin']}><AdminComplaintsPage /></Protected>} />

          {/* Anything else */}
          <Route path="*" element={
            <div className="container py-5 text-center">
              <h4>Page not found</h4>
              <Link className="btn btn-primary mt-3" to="/">Go home</Link>
            </div>
          } />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
