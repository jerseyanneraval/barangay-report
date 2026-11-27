# BarangayReport

Backend for the BarangayReport information system from Laboratory Activity 03, built for the ITEC 116 final project.

Residents submit non-emergency community issues without an account. The API returns a report code such as `BR-K7M2QX`. They use that code to track status. Barangay staff and administrators sign in with a JWT and review, verify, and update reports.

Student: Jersey Anne B. Raval, BSIT 4A

## Lab 3 features

| Lab 3 feature | How the API does it |
| --- | --- |
| Anonymous reporting | `POST /api/reports` does not ask for a name, account, or token |
| Issue category | `GET /api/categories` plus `categoryId` on the report |
| Details and location | `description` and `location` on the report |
| Photo attachment | Optional `photo` file on create, or `POST /api/reports/:id/attachments` |
| Unique report ID | `reportCode` generated for every report |
| Status tracking | `GET /api/reports/track/:reportCode` |
| Staff management | Protected report update, status change, and history |
| Summary and monitoring | `GET /api/reports/summary` grouped by status and category |

## Stack

NestJS, TypeORM, MySQL (XAMPP), JWT, bcrypt password hashing, class-validator, Postman.

## Run it locally

1. Start **MySQL** from the XAMPP Control Panel. This machine's MySQL is already running for the current session.
2. In this folder, install and start the API if it is not already running:

```bash
npm install
npm run start:dev
```

3. Open [http://localhost:3000/api/health](http://localhost:3000/api/health). A working API returns:

```json
{ "status": "ok", "service": "barangay-report" }
```

The app creates the `barangay_report` database on startup, creates the tables, and seeds the admin account plus the four issue categories when those tables are empty.

Copy `.env.example` to `.env` if `.env` is missing. XAMPP's default MySQL user is `root` with a blank password. Change `DB_PASSWORD` if your MySQL root account has a password.

Local demo login, also stored in `.env`:

- Email: `admin@barangay.local`
- Password: `Admin@12345`

The password is hashed in MySQL. It is not stored as plain text.

## Request flow

A staff request moves through these layers:

1. **Postman** sends `Authorization: Bearer <token>` to a URL such as `PATCH /api/reports/1`.
2. **JwtAuthGuard** (`src/common/guards/jwt-auth.guard.ts`) rejects the call with `401` when the token is missing or invalid. Public routes are marked with `@Public()`.
3. **RolesGuard** returns `403` when a staff account calls an admin-only route.
4. **Controller** (`src/reports/reports.controller.ts`) reads the URL, query, and body.
5. **ValidationPipe** checks the DTO and returns `400` when the body is invalid.
6. **Service** (`src/reports/reports.service.ts`) applies the business rules and writes status history.
7. **TypeORM repository** reads and writes the MySQL tables described by the entity files.
8. The service returns a plain object, the controller sends it as JSON, and Postman shows the response.

## API

Base URL: `http://localhost:3000/api`

| Method | Path | Auth | Status |
| --- | --- | --- | --- |
| GET | `/health` | Public | 200 |
| POST | `/auth/login` | Public | 200 |
| GET | `/auth/me` | Token | 200 |
| POST | `/users` | Admin | 201 |
| GET | `/users` | Admin | 200 |
| GET | `/users/:id` | Admin | 200 |
| PATCH | `/users/:id` | Admin | 200 |
| DELETE | `/users/:id` | Admin | 204 |
| GET | `/categories` | Public | 200 |
| GET | `/categories/all` | Admin | 200 |
| GET | `/categories/:id` | Public | 200 |
| POST | `/categories` | Admin | 201 |
| PATCH | `/categories/:id` | Admin | 200 |
| DELETE | `/categories/:id` | Admin | 204 |
| POST | `/reports` | Public | 201 |
| GET | `/reports/track/:reportCode` | Public | 200 |
| GET | `/reports` | Token | 200 |
| GET | `/reports/summary` | Token | 200 |
| GET | `/reports/code/:reportCode` | Token | 200 |
| GET | `/reports/:id` | Token | 200 |
| PATCH | `/reports/:id` | Token | 200 |
| DELETE | `/reports/:id` | Admin | 204 |
| GET | `/reports/:id/history` | Token | 200 |
| POST | `/reports/:id/status` | Token | 200 |
| POST | `/reports/:id/attachments` | Token | 201 |
| GET | `/reports/:id/attachments` | Token | 200 |
| GET | `/attachments/:id` | Token | 200 |
| DELETE | `/attachments/:id` | Admin | 204 |

That is 28 endpoints. Missing or invalid tokens return `401`. A staff token on an admin route returns `403`. Unknown records return `404`. Duplicate emails or category names return `409`.

Status values: `submitted`, `under_review`, `verified`, `in_progress`, `resolved`, `rejected`.

## Postman setup

1. Install the Postman desktop app from [https://www.postman.com/downloads/](https://www.postman.com/downloads/). Create a free account if the installer asks. You do not need a team workspace.
2. Start MySQL and run `npm run start:dev`. Check `/api/health` in a browser before opening Postman.
3. In Postman, click **Import**.
4. Import both files:
   - `postman/BarangayReport.postman_collection.json`
   - `postman/BarangayReport.local.postman_environment.json`
5. At the top right, open the environment dropdown and choose **BarangayReport Local**. The collection has a copy of the same values, and the environment is what you show during the demo.
6. Open the collection **BarangayReport API**.
7. Open folder **1. Resident and staff demo**. Send the requests from **01** through **13**, in order. Click **Send** on each one. Do not skip ahead: **02** saves `categoryId`, **03** saves `reportCode`, **05** saves `token`, and **08** saves `reportId`.
8. After **05 Login**, open the response and confirm `accessToken` is present. The Tests script stores it. Later requests send `Authorization: Bearer {{token}}` from the collection authorization tab.
9. The body of a successful response is on the **Body** tab. The status code is on the right, for example `201 Created` or `200 OK`.
10. Folder **2. Photo upload** needs a real image. Open **14 Attach a photo**, go to **Body**, click the file field named `photo`, and choose a JPEG, PNG, or WEBP under 5 MB. Then send **14**, **15**, and **16**. The `url` in the response can be opened as `http://localhost:3000/uploads/<file name>`.
11. Folder **3. Admin records** creates a category and a staff user. Send those in order while the admin token is still saved.
12. Folder **4. Security checks** is the protected-route proof. **25** has Authorization set to **No Auth** and must return `401`. **26** logs in as the staff user. **27** must return `403`. **28** logs the admin back in.
13. Folder **5. Cleanup** deletes the photo, report, staff user, and extra category. Skip **29** if you did not upload a photo. An empty response with status `204` is a successful delete.

To see the saved values, click the collection, open **Variables**, and look at `token`, `reportCode`, and `reportId`.

You can also run folder 1 with the collection runner: hover the folder, click the arrow, and choose **Run**. Run folder 2 only after you have selected a photo, because the runner cannot pick a file for you.

## Database

Tables: `users`, `categories`, `reports`, `report_status_histories`, `attachments`.

- A category has many reports.
- A report has many photos and many status-history rows.
- A user may verify many reports and may record many status changes.
- Deleting a report deletes its photos and history. Deleting a user keeps the reports and clears the staff link.

phpMyAdmin: start **Apache** in the XAMPP Control Panel, then open [http://localhost/phpmyadmin](http://localhost/phpmyadmin). Choose the `barangay_report` database. After the Postman demo, `reports` and `report_status_histories` should match what Postman returned.

A starter export is in `database/barangay_report.sql`. It contains the admin hash and the four categories, not a plain-text password.

## Useful checks

```bash
npm test
npm run smoke
```

`npm run smoke` calls the live API on port 3000, so the server must already be running.
