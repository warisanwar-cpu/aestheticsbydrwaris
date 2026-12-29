import assert from "node:assert/strict";
import { test } from "node:test";
import { parseEvent } from "../src/lib/calendar-event";
import { parseSheetTime, readChatSheet } from "../src/lib/chat-sheet";
import { parseCsv } from "../src/lib/csv";
import { formatPhone, normalizePhone } from "../src/lib/phone";
import { clinicDay, dayRange, isDay, parseClinicDateTime, shiftDay } from "../src/lib/time";

test("phone formats all map to WhatsApp's form", () => {
  for (const raw of ["03001234567", "0300-1234567", "+92 300 1234567", "923001234567", "00923001234567", "3001234567", "+92 0300 1234567"]) {
    assert.equal(normalizePhone(raw), "923001234567", raw);
  }
  for (const raw of ["", "12345", "Hair PRP", "0300123456"]) assert.equal(normalizePhone(raw), null, raw);
  assert.equal(normalizePhone("447911123456"), null);
  assert.equal(normalizePhone("447911123456", true), "447911123456");
  assert.equal(normalizePhone(formatPhone("447911123456")), "447911123456");
  assert.equal(formatPhone("923001234567"), "0300-1234567");
});

test("calendar event titles", () => {
  assert.deepEqual(parseEvent("Ali Khan | 03001234567 | Hair PRP", "Ali Khan | 03001234567 | Hair PRP | Notes: crown, male"), {
    name: "Ali Khan", phone: "923001234567", treatment: "Hair PRP", notes: "crown, male",
  });
  assert.deepEqual(parseEvent("Ali Khan | 03001234567 | Free Consultation | Notes: Hair loss: All; Gender: Male", ""), {
    name: "Ali Khan", phone: "923001234567", treatment: "Free Consultation", notes: "Hair loss: All; Gender: Male",
  });
  assert.equal(parseEvent("Sara 0300 1234567 botox", "").phone, "923001234567");
  assert.deepEqual(parseEvent("Staff meeting", ""), { name: "Staff meeting", phone: null, treatment: null, notes: null });
});

test("clinic days use Pakistan time", () => {
  assert.equal(clinicDay(new Date("2026-12-29T20:00:00Z")), "2026-12-30");
  assert.equal(dayRange("2026-12-30").start.toISOString(), "2026-12-29T19:00:00.000Z");
  assert.equal(shiftDay("2026-12-31", 1), "2027-01-01");
  assert.equal(parseClinicDateTime("2026-12-30T15:00")?.toISOString(), "2026-12-30T10:00:00.000Z");
  assert.equal(parseClinicDateTime("nope"), null);
  assert.equal(isDay("2026-13-01"), false);
});

test("csv with quotes, commas and line breaks", () => {
  assert.deepEqual(parseCsv('\uFEFFa,b\r\n"x, ""y""\nz",2\r\n\r\n'), [["a", "b"], ['x, "y"\nz', "2"]]);
});

test("chat history sheet", () => {
  const head = "Conversation Id,Customer Message,Ai Replies,Time Stamp,Status,Intent,Appointment Date\n";
  const result = readChatSheet(
    head +
      '923001234567,"Hair PRP, price?",Costs vary,2026-11-01T12:00:00.000+05:00,replied,general inquiry,\n' +
      "9.23001E+11,hi,hello,2026-11-01T12:00:00.000+05:00,replied,x,\n" +
      "923001234567,no time,hello,,replied,x,\n",
  );
  assert.ok("chats" in result);
  assert.equal(result.skipped, 2);
  assert.deepEqual(result.chats, [{
    phone: "923001234567", text: "Hair PRP, price?", reply: "Costs vary", type: "text",
    sentAt: new Date("2026-11-01T07:00:00Z"), externalId: "sheet-923001234567-2026-11-01T12:00:00.000+05:00",
  }]);
  assert.ok("error" in readChatSheet("a,b\n1,2"));
  assert.equal(parseSheetTime("2026-11-01 12:00:00")?.toISOString(), "2026-11-01T07:00:00.000Z");
  assert.equal(parseSheetTime("11/1/2026 12:00:00")?.toISOString(), "2026-11-01T07:00:00.000Z");
});
