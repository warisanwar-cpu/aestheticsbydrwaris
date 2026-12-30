# Dr. Waris Anwar Aesthetics CRM

Patient management for clinic visits. WhatsApp chats and Google Calendar bookings arrive from n8n; staff track visits, notes and follow-ups here.

Built with Next.js, Postgres (Drizzle) and Tailwind. Times are always Pakistan time.

## Run locally

Needs Node 22 or newer.

```bash
npm install
cp .env.example .env     # then edit the values
npm run db:local         # keep open: local Postgres on port 5433
npm run db:migrate       # in a second terminal: tables and first admin
npm run dev              # http://localhost:3000
```

Checks: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`.
After editing `src/db/schema.ts`, run `npm run db:generate` and commit the new migration.

## Deploy on Railway

1. In the project that runs n8n: **Add > GitHub Repo** and choose this repository.
2. Set these variables on the new service:

   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | `postgresql://${{Postgres.PGUSER}}:${{Postgres.PGPASSWORD}}@${{Postgres.PGHOST}}:${{Postgres.PGPORT}}/waris_crm` |
   | `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | The first admin's login |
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

## How data is matched

- Patients are matched by phone number. A booking made with a different number from the WhatsApp one creates a second patient.
- Calendar titles are read as `Name | Phone | Treatment`. Events without a readable phone number still appear under Appointments, without a patient page.
- Each user sees which chats have messages they have not opened yet, and a popup when one arrives.
- "Waiting for reply" is set when the assistant promises a human will respond, or when a patient sends media.
- Changes in the CRM are not written back to Google Calendar.

## Clients, patients and records

- A WhatsApp message makes someone an **inquiry**. Real interest, judged by Gemini, or being added by staff makes them a **client**. A booked appointment that was not cancelled or missed makes them a **patient**. This changes by itself. Who actually came is on the Visits page.
- After the first visit, staff can add procedures with weekly or monthly sessions. Payments can be added at any time. New sessions must also be added to Google Calendar, because the WhatsApp assistant only sees the calendar.
- Admins and doctors write prescriptions on the client page, and everyone can print them with the clinic's branding. A new prescription takes its procedure from today's appointment (or else the last visit) and its next visit date from the next booking; both can be changed. Prescriptions are not sent to Gemini.
- **PDF or CSV** on a client page opens a branded page to print or save as PDF, or to download as CSV. Staff notes are left out unless chosen.

## Roles

Admins add users and choose their role on the Users page. Everyone changes their own name and password under My profile; admins also their sign-in email.

- Admin: everything, including Settings (clinic details, doctors, opening hours), including reports, the Payments page, deleting payments, users and Google data.
- Doctor: patients, appointments, prescriptions and reports. Doctors cannot read WhatsApp chats, their photos or the AI summary. They ask for a client's chat on the client page; staff or an admin share it (or stop sharing it) on the **Chat requests** page.
- Staff: patients, chats, appointments and confirmation calls. They read and print prescriptions. No reports.
