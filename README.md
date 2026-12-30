# Dr. Waris Anwar Aesthetics CRM

Client and patient management for the clinic. WhatsApp chats and calendar bookings arrive by themselves; the team tracks inquiries, appointments, visits, procedures, prescriptions and payments here.

Built with Next.js, Postgres (Drizzle) and Tailwind. Times are always Pakistan time.

## Run locally

Needs Node 22 or newer.

```bash
npm install
cp .env.example .env     # then fill in your own values
npm run db:local         # keep open: local Postgres, with the login from DATABASE_URL
npm run db:migrate       # in a second terminal: tables and first admin
npm run dev              # http://localhost:3000
```

Passwords, keys and ids belong only in `.env` (not in git) or in Railway's variables. Never put them in this file or in the code.

Checks: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`.
After editing `src/db/schema.ts`, run `npm run db:generate` and commit the new migration.

## Deploy on Railway

1. In the project that runs n8n: **Add > GitHub Repo** and choose this repository.
2. Set these variables on the new service:

   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | Connection string of the Postgres service, made from Railway's reference variables, with `waris_crm` as the database name |
   | `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | The first admin's login; used only while there is no admin |
   | `CRM_WEBHOOK_SECRET` | A long random value |
   | `GEMINI_API_KEY` | Optional: summaries and AI charts |

3. Deploy, then **Settings > Networking > Generate Domain**.

`npm start` runs `npm run db:migrate` first. It creates the `waris_crm` database if it is missing and refuses to run against n8n's own database.

## Connect Google (recommended)

The CRM can read what the WhatsApp workflow already saves, without changing n8n: chats from the Google Sheet, bookings from Google Calendar and photos from the Drive folder "Dr Waris Anwar Chat Images" (`GOOGLE_DRIVE_FOLDER` changes the name). Access is read-only and syncs every 5 seconds. Open pages update by themselves within a few seconds of a change.

1. In Google Cloud, open the OAuth client and add `https://your-crm-domain/api/google/callback` under **Authorized redirect URIs**.
2. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_SHEET_ID` and `GOOGLE_CALENDAR_ID`.
3. As admin, open `https://your-crm-domain/import` (not in the menu, because it is needed only once) and choose **Connect Google**.

If a source stops syncing for an hour, admins see a warning on the dashboard.

## Connect n8n (alternative)

This also brings WhatsApp names and voice notes, which the sheet does not have.

1. In n8n create a **Header Auth** credential. Name: `x-crm-secret`. Value: the same as `CRM_WEBHOOK_SECRET`.
2. Build files that contain your real ids (saved in `n8n/ready`, which is not in git):

   ```bash
   node scripts/n8n-build.mjs "path/to/My workflow.json" https://your-crm-domain
   ```

3. **Chats:** open the live WhatsApp workflow and paste the contents of `1-chat-nodes.json` onto the canvas. Select the Header Auth credential in both nodes, then connect:
   - `AI Agent` to `CRM Log Chat`
   - `Send Image Reply` to `CRM Log Media`
   - `Is Image?` **false** output to `CRM Log Media` (voice notes and documents)
4. **Bookings:** import `2-calendar-sync.json` as a new workflow, select credentials, activate it.
5. **Old data:** import `3-import-old-data.json`, select credentials, run it once. For chats only, you can instead upload the sheet as CSV on the CRM's `/import` page. Repeating either does not create duplicates.

If the CRM is down, WhatsApp replies continue.

## AI analysis

While the app runs, it sends chats that have been quiet for 2 minutes, bookings, and what staff enter (treatment, concern, notes, visits and procedures) to Gemini. It returns a summary, treatments, topics, interest level and stated details such as name, gender, age, city and concern. Clients are sorted by these results, and saving something about a client sorts them again within about a minute. Empty fields are filled from this; anything staff typed is kept. The CRM's own name, phone, medical history and payment fields are not sent, but anything written in a chat, booking or note is. Set `GEMINI_MODEL` to use another model.

## Pages

| Page | What it is for |
| --- | --- |
| Dashboard | Today's numbers and charts |
| Inbox | WhatsApp chats with an AI summary, live (staff and admins) |
| Pipeline | Everyone from the first message to the visit, by step |
| Appointments, Visits | Bookings, confirmation calls, and who came |
| Clients, Patients | Everyone, and those with an appointment |
| Chat requests | Doctors ask for a chat; staff or an admin share it |
| Reports | Charts and interested clients (doctors and admins) |
| Payments, Users, Settings | Admins only |

A client's page has tabs: **Overview** (details, notes, full history), **Prescriptions**, **Appointments**, **Treatment and payments** and **WhatsApp chat**. The buttons on top lead straight to a new prescription or appointment.

## How data is matched

- Patients are matched by phone number. A booking made with a different number from the WhatsApp one creates a second patient.
- Calendar titles are read as `Name | Phone | Treatment`. Events without a readable phone number still appear under Appointments, without a patient page.
- Each user sees which chats have messages they have not opened yet, and a popup when one arrives.
- "Waiting for reply" is set when the assistant promises a human will respond, or when a patient sends media.
- Changes in the CRM are not written back to Google Calendar.

## Clients, patients and records

- A WhatsApp message makes someone an **inquiry**. Real interest, judged by Gemini, or being added by staff makes them a **client**. A booked appointment that was not cancelled or missed makes them a **patient**. This changes by itself. Who actually came is on the Visits page.
- After the first visit, staff can add procedures with weekly or monthly sessions. Payments can be added at any time. New sessions must also be added to Google Calendar, because the WhatsApp assistant only sees the calendar.
- Admins and doctors write prescriptions on the client page. They stay in the client's record, and everyone can read them, print them or save them with **Export PDF**, with the clinic's logo. A new prescription takes its procedure from today's appointment (or else the last visit) its first visit date from the earliest booking and its next visits from the coming ones; all of these can be changed, and more next visits added. Medicines are optional, each with its own start date. Prescriptions are not sent to Gemini.
- **PDF or CSV** on a client page opens a branded page to print or save as PDF, or to download as CSV. Staff notes are left out unless chosen.

## Roles

Admins add users and choose their role on the Users page. Everyone changes their own name and password under My profile; admins also their sign-in email.

- Admin: everything, including reports, Settings (clinic details, doctors, opening hours), the Payments page, deleting payments, users and Google data.
- Doctor: patients, appointments, prescriptions and reports. Doctors cannot read WhatsApp chats, their photos or the AI summary. They ask for a client's chat on the client page; staff or an admin share it (or stop sharing it) on the **Chat requests** page.
- Staff: patients, chats, appointments and confirmation calls. They read and print prescriptions. No reports.
