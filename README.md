# Nexora CRM

Internal CRM dashboard built with React, Vite, Tailwind CSS, Express, and MongoDB.
The internal blog management system is available only inside the authenticated CRM;
published posts do not have public blog pages or public URLs.

## Local setup

### Prerequisites

- Node.js and npm
- MongoDB running locally or a MongoDB connection string

### Backend

```powershell
cd backend
npm install
```

Create an untracked `backend/.env` file with:

```dotenv
PORT=8000
CLIENT_URL=http://localhost:5173
MONGO_URI=mongodb://127.0.0.1:27017/nexora_crm
JWT_SECRET=replace-with-at-least-32-random-bytes
REFRESH_TOKEN_SAME_SITE=strict
```

`MONGO_URI` and a `JWT_SECRET` of at least 32 bytes are required. Keep this file
private and never commit real credentials. Generate a unique JWT secret locally
with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
and replace the placeholder. Optional AI configuration uses `GEMINI_API_KEY`,
`GEMINI_MODEL`, and `GEMINI_FALLBACK_MODEL`. The example file uses a placeholder
for the Gemini key; revoke and rotate any real key that was previously stored
there or shared.

Create the initial Admin only for an empty database. Set
`BOOTSTRAP_ADMIN_NAME`, `BOOTSTRAP_ADMIN_EMAIL`, and
`BOOTSTRAP_ADMIN_PASSWORD` in the local backend environment; the password must
be 12–72 UTF-8 bytes. Then run:

```powershell
npm run bootstrap:admin
```

Remove the temporary bootstrap password after the command completes. The
bootstrap script refuses to run when any user already exists.

Start the backend:

```powershell
npm run dev
```

The backend starts the MongoDB-backed scheduled blog publisher after connecting
to MongoDB. It checks for due posts periodically and recovers overdue scheduled
posts after a server restart.

### Frontend

In a second terminal:

```powershell
cd frontend
npm install
```

The default API URL is `http://localhost:8000/api`. To override it, create
`frontend/.env.local`:

```dotenv
VITE_API_URL=http://localhost:8000/api
```

Start Vite:

```powershell
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`).

## Internal blog roles and workflow

- **Admin** is the existing `owner` role; it manages workspace posts,
  categories, tags, review, publishing, scheduling, archiving, and analytics.
- **Employee** is the existing `user` role; it sees its own posts and analytics,
  selects existing categories and tags, and submits posts for review.
- Employees may edit their own Draft or Rejected posts. A revision save returns a
  rejected post to Draft; the employee can then resubmit it.
- Publishing is internal to the CRM. There are no public post routes, public
  comments, public visitor analytics, or public SEO pages.
- Featured and inline images are URL-based; there is no image-upload API.
  Editor image URLs must use HTTP or HTTPS. Preview HTML is sanitized in the
  frontend with DOMPurify.

## Blog API

The API base path is `/api/blogs`. All endpoints require a valid authenticated
access token and workspace membership:

```http
Authorization: Bearer <access-token>
Content-Type: application/json
```

The API derives the workspace and author from the authenticated user; do not
send an `authorId` to assign a post to another user. `owner` is Admin and `user`
is Employee. Employees are scoped to their own posts; Admins are scoped to their
workspace.

### Posts

| Method | Path | Access | Description |
|---|---|---|---|
| GET | `/api/blogs` | Admin / Employee | Paginated posts; Employees receive only their own |
| POST | `/api/blogs` | Admin / Employee | Create a Draft; author is taken from the token |
| GET | `/api/blogs/:id` | Admin / owning Employee | Read a post |
| PATCH | `/api/blogs/:id` | Admin / owning Employee | Update editable post fields |
| DELETE | `/api/blogs/:id` | Admin / owning Employee | Delete; Employees cannot delete Published or Scheduled posts |
| GET | `/api/blogs/analytics` | Admin / Employee | Workspace analytics for Admin; own-post analytics for Employee |

`GET /api/blogs` accepts `page`, `limit`, `status`, `q`, `category`, `author`,
`sortBy`, and `sortOrder`. The `author` filter is honored for Admins only.

Create/update fields: `title`, optional `slug`, `description`, HTML `content`,
optional `featuredImage`, required workspace `category` ID, and optional `tags`
ID array. Content is limited to 200,000 characters; tags are limited to 50.

### Review and publishing workflow

| Method | Path | Access | Description |
|---|---|---|---|
| POST | `/api/blogs/:id/submit` | Owning author | Submit Draft or Rejected post for review |
| POST | `/api/blogs/:id/approve` | Admin | Approve a Pending Review post |
| POST | `/api/blogs/:id/reject` | Admin | Return a Pending Review post; body requires `{"reviewComment":"..."}` |
| POST | `/api/blogs/:id/publish` | Admin | Publish an Approved or Scheduled post inside the CRM |
| POST | `/api/blogs/:id/unpublish` | Admin | Return a Published post to Approved |
| POST | `/api/blogs/:id/schedule` | Admin | Schedule an Approved post; body requires a future ISO date in `scheduledAt` |
| POST | `/api/blogs/:id/cancel-schedule` | Admin | Cancel a Scheduled post and return it to Approved |
| POST | `/api/blogs/:id/archive` | Admin | Archive a post |
| POST | `/api/blogs/:id/restore` | Admin | Restore an Archived post as Draft |

Status changes are validated server-side and appended to `statusHistory`.
Scheduled posts are persisted in MongoDB; the backend publisher changes due
posts to Published atomically and records the transition. A response status of
`409` indicates a duplicate, a conflicting state transition, or a taxonomy
record that is still referenced.

Post statuses are `Draft`, `Pending Review`, `Approved`, `Published`,
`Rejected`, `Scheduled`, and `Archived`.

### Categories and tags

Employees may read the taxonomy lists for selecting values in the editor.
Management routes require Admin access.

| Method | Path | Access | Description |
|---|---|---|---|
| GET | `/api/blogs/categories` | Admin / Employee | List/search categories with usage and post counts |
| POST | `/api/blogs/categories` | Admin | Create a category |
| PATCH | `/api/blogs/categories/:id` | Admin | Edit a category |
| DELETE | `/api/blogs/categories/:id` | Admin | Delete only if no posts reference it |
| GET | `/api/blogs/tags` | Admin / Employee | List/search tags with usage and post counts |
| POST | `/api/blogs/tags` | Admin | Create a tag |
| PATCH | `/api/blogs/tags/:id` | Admin | Edit a tag |
| DELETE | `/api/blogs/tags/:id` | Admin | Delete only if no posts reference it |

List endpoints accept `page`, `limit`, `q` (name, slug, or description), and
`usage` (`all`, `used`, or `unused`). Names and slugs are unique within each
workspace and taxonomy type.

### Errors

Validation errors return `400`; missing/invalid authentication returns `401`;
insufficient role or workspace access returns `403`; missing or out-of-scope
posts return `404`; duplicate names/slugs, referenced taxonomy deletes, and
invalid status transitions return `409`.

## Checks

From `backend`:

```powershell
npm test
```

MongoDB integration tests are skipped unless `TEST_MONGO_URI` points to a
throwaway local database whose name ends in `_test`. The blog integration test
uses a separate database derived from that name and drops it; never point this
variable at a production or shared database.

From `frontend`:

```powershell
node --test test/*.test.js
npm run lint
npm run build
```

The frontend is JavaScript/JSX; it currently has no TypeScript source files or
TypeScript type-check script.
