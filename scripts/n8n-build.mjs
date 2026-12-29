// Writes n8n files to n8n/. With an exported WhatsApp workflow as argument, also
// writes copies with its real calendar and sheet ids to n8n/ready (not in git).
//   node scripts/n8n-build.mjs "path/to/My workflow.json" https://crm.example.com
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const FIXED_REPLY = "Thank you. Our team will get in touch with you shortly.";

function build(dir, { calendarId, sheetId, crmUrl }) {
  const crm = (name, position, path, fields, extra = {}) => ({
    id: name.toLowerCase().replace(/\W+/g, "-"),
    name,
    type: "n8n-nodes-base.httpRequest",
    typeVersion: 4.2,
    position,
    parameters: {
      method: "POST",
      url: `${crmUrl}/api/webhooks/${path}`,
      authentication: "genericCredentialType",
      genericAuthType: "httpHeaderAuth",
      sendBody: true,
      specifyBody: "json",
      jsonBody: `={{ JSON.stringify({ ${fields} }) }}`,
      options: { timeout: 10000, ...extra },
    },
    // A CRM outage must never stop WhatsApp replies.
    onError: "continueRegularOutput",
  });
  const calendar = { __rl: true, mode: "id", value: calendarId };
  const link = (node) => ({ main: [[{ node, type: "main", index: 0 }]] });
  const save = (file, data) => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(`${dir}/${file}`, `${JSON.stringify(data, null, 2)}\n`);
  };

  const trigger = "$('WhatsApp Trigger').item.json";
  const message = `${trigger}.messages?.[0]`;
  const common = `waId: ${trigger}.contacts?.[0]?.wa_id, name: ${trigger}.contacts?.[0]?.profile?.name, messageId: ${message}?.id, timestamp: ${message}?.timestamp, type: ${message}?.type`;
  save("1-chat-nodes.json", {
    nodes: [
      crm("CRM Log Chat", [0, 0], "chat", `${common}, text: ${message}?.text?.body, reply: $('AI Agent').item.json.output`),
      crm("CRM Log Media", [0, 200], "chat", `${common}, text: ${message}?.type === 'image' ? '[Image received]' + (${message}.image?.caption ? ' Caption: ' + ${message}.image.caption : '') : '', reply: ${message}?.type === 'image' ? '${FIXED_REPLY}' : ''`),
    ],
    connections: {},
  });

  const events = { Created: "eventCreated", Updated: "eventUpdated", Cancelled: "eventCancelled" };
  save("2-calendar-sync.json", {
    name: "CRM - Calendar Sync",
    nodes: [
      ...Object.entries(events).map(([label, triggerOn], i) => ({
        id: triggerOn,
        name: `Booking ${label}`,
        type: "n8n-nodes-base.googleCalendarTrigger",
        typeVersion: 1,
        position: [0, i * 200],
        parameters: { pollTimes: { item: [{ mode: "everyMinute" }] }, calendarId: calendar, triggerOn, options: {} },
      })),
      crm("Send Booking to CRM", [300, 200], "calendar", "event: $json"),
    ],
    connections: Object.fromEntries(Object.keys(events).map((label) => [`Booking ${label}`, link("Send Booking to CRM")])),
    settings: { executionOrder: "v1" },
  });

  const slow = { batching: { batch: { batchSize: 10, batchInterval: 300 } } };
  save("3-import-old-data.json", {
    name: "CRM - Import Old Data (run once)",
    nodes: [
      { id: "start", name: "Start", type: "n8n-nodes-base.manualTrigger", typeVersion: 1, position: [0, 100], parameters: {} },
      {
        id: "events", name: "Read Calendar", type: "n8n-nodes-base.googleCalendar", typeVersion: 1.3, position: [250, 0],
        parameters: { operation: "getAll", calendar, returnAll: true, timeMin: "={{ $now.minus({ days: 90 }) }}", timeMax: "={{ $now.plus({ days: 365 }) }}", options: {} },
      },
      {
        id: "sheet", name: "Read Chat Sheet", type: "n8n-nodes-base.googleSheets", typeVersion: 4.7, position: [250, 200],
        parameters: { documentId: { __rl: true, mode: "id", value: sheetId }, sheetName: { __rl: true, mode: "list", value: "gid=0", cachedResultName: "Sheet1" }, options: {} },
      },
      crm("Import Bookings", [500, 0], "calendar", "event: $json", slow),
      crm("Import Chats", [500, 200], "chat", "imported: true, waId: $json['Conversation Id'], messageId: 'sheet-' + $json['Conversation Id'] + '-' + $json['Time Stamp'], timestamp: $json['Time Stamp'], type: $json['Intent'] === 'image' ? 'image' : 'text', text: $json['Customer Message'], reply: $json['Ai Replies']", slow),
    ],
    connections: {
      Start: { main: [[{ node: "Read Calendar", type: "main", index: 0 }, { node: "Read Chat Sheet", type: "main", index: 0 }]] },
      "Read Calendar": link("Import Bookings"),
      "Read Chat Sheet": link("Import Chats"),
    },
    settings: { executionOrder: "v1" },
  });
}

build("n8n", { calendarId: "YOUR_CALENDAR_ID", sheetId: "YOUR_SHEET_ID", crmUrl: "https://YOUR-CRM-DOMAIN" });

const [workflowPath, crmUrl = "https://YOUR-CRM-DOMAIN"] = process.argv.slice(2);
if (workflowPath) {
  const { nodes } = JSON.parse(readFileSync(workflowPath, "utf8"));
  const parameters = (name) => nodes.find((node) => node.name === name).parameters;
  build("n8n/ready", {
    calendarId: parameters("Create Appointment").calendar.value,
    sheetId: parameters("Append row in sheet").documentId.value,
    crmUrl: crmUrl.replace(/\/$/, ""),
  });
}
