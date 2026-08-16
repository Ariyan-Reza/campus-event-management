# Campus Event & Complaint Management System

A role-based web application for managing campus events, participant registration, attendance and student complaints.

Built for **SE-322: Software Engineering Web Application Lab**, Department of Software Engineering, Daffodil International University.

---

## Overview

The system brings the whole lifecycle of a campus event into one place. Administrators publish events and announcements, students register for them, volunteers mark attendance on the day, and students report problems through a complaint module that administrators track through to resolution.

## Technology Stack

**Frontend** — React 19, React Router DOM, Axios, Bootstrap 5, Vite
**Backend** — Node.js, Express 5
**Database** — MySQL (XAMPP)
**Authentication** — JSON Web Token (JWT), bcryptjs

## User Roles

| Role | Can do |
|---|---|
| **Admin** | Manage events, users, volunteers and complaints; publish announcements; view all registrations |
| **Participant** | Browse and register for events, cancel registrations, submit and track complaints, edit profile |
| **Volunteer** | View assigned events, see participant lists, mark attendance |

## Features

- JWT authentication with bcrypt password hashing
- Role-based authorisation enforced on the **server**, not only in the interface
- Full CRUD for events, restricted to administrators
- Event registration with duplicate prevention and capacity limits
- Volunteer assignment, with attendance restricted to assigned events only
- Complaint system with four statuses and written admin responses
- Database-backed announcements visible to all logged-in users
- Dashboard statistics queried live from MySQL

## Requirements

- Node.js 18 or newer
- XAMPP (or any local MySQL server)

## Setup

**1. Start MySQL**

Open the XAMPP Control Panel and start **MySQL**. You do not need to create the database by hand — the server creates it, along with all tables and sample data, the first time it runs.

**2. Install dependencies**

```bash
cd server
npm install

cd ../client/eventManagement
npm install
```

**3. Run the backend** (terminal 1)

```bash
cd server
npm run devStart
```

Expected output:

```
Starter data inserted. All demo accounts use password: password123
Database ready: campus_event_management
Server running on http://localhost:5000
```

**4. Run the frontend** (terminal 2)

```bash
cd client/eventManagement
npm run dev
```

Open the URL Vite prints (usually `http://localhost:5173`).

## Demo Accounts

All demo accounts use the password `password123`. These are development credentials only.

| Role | Email |
|---|---|
| Admin | admin@campus.edu |
| Volunteer | nadia@campus.edu |
| Volunteer | tanvir@campus.edu |
| Participant | arif@campus.edu |
| Participant | sadia@campus.edu |

## Database Schema

Six tables with foreign key constraints:

- `users` — accounts and roles
- `events` — published campus events
- `registrations` — participant sign-ups, with a `UNIQUE (event_id, user_id)` key preventing duplicates
- `volunteer_assignments` — links volunteers to the events they manage
- `complaints` — student complaints with status and admin response
- `notifications` — announcements

Deleting an event cascades to its registrations, assignments and notifications, but complaints are preserved with a `NULL` event reference so the complaint history is not lost.

## API Endpoints

| Method | Endpoint | Access |
|---|---|---|
| POST | `/api/auth/register` | Public |
| POST | `/api/auth/login` | Public |
| GET | `/api/auth/me` | Logged in |
| GET | `/api/events` | Public |
| GET | `/api/events/:id` | Public |
| POST / PUT / DELETE | `/api/events` | Admin |
| POST | `/api/registrations` | Participant |
| GET | `/api/registrations/my` | Participant |
| DELETE | `/api/registrations/:id` | Owner or admin |
| GET | `/api/registrations/event/:eventId` | Admin or assigned volunteer |
| PUT | `/api/attendance/:registrationId` | Assigned volunteer or admin |
| GET | `/api/volunteers/my-events` | Volunteer |
| POST | `/api/volunteers/assign` | Admin |
| POST | `/api/complaints` | Participant |
| GET | `/api/complaints/my` | Participant |
| GET | `/api/complaints` | Admin |
| PUT | `/api/complaints/:id/status` | Admin |
| GET | `/api/notifications` | Logged in |
| POST / DELETE | `/api/notifications` | Admin |
| GET | `/api/dashboard` | Logged in (role-specific) |

## Project Structure

```
campus_event_management/
├── server/
│   ├── server.js        Express API — routes, middleware, validation
│   ├── database.js      MySQL pool, table creation, sample data
│   └── package.json
└── client/
    └── eventManagement/
        ├── src/
        │   ├── App.jsx  React app — routing, auth context, all pages
        │   ├── App.css  Styling on top of Bootstrap
        │   └── main.jsx
        └── package.json
```

## Note on Configuration

The JWT secret and database credentials are defined directly in the source for ease of setup in a lab environment. In a production deployment these belong in environment variables excluded from version control.
