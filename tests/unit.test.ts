import assert from "node:assert/strict";
import { test } from "node:test";
import { parseEvent } from "../src/lib/calendar-event";
import { parseSheetTime, readChatSheet } from "../src/lib/chat-sheet";
import { CLINIC_DEFAULTS, closedReason, fromAway, nextOpenDay } from "../src/lib/clinic";
import { inquiryOf } from "../src/lib/ai-labels";
import { parseCsv, toCsv } from "../src/lib/csv";
import { formatPhone, normalizePhone } from "../src/lib/phone";
import { clinicDay, dayRange, isDay, parseClinicDateTime, sessionDates, shiftDay } from "../src/lib/time";
import { prescriptionDefaults, visitsOf } from "../src/lib/prescription";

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

test("clients from outside Lahore", () => {
  for (const city of ["Multan", "Dubai", "Karachi "]) assert.equal(fromAway(city), true, city);
  for (const city of ["Lahore", "lahore cantt", "DHA, LHR", "لاہور", "", " ", null]) assert.equal(fromAway(city), false, String(city));
});

test("opening hours", () => {
  const at = (value: string) => parseClinicDateTime(value)!;
  assert.match(closedReason(at("2027-01-03T15:00"), CLINIC_DEFAULTS)!, /closed on Sundays/);
  assert.match(closedReason(at("2027-01-04T10:59"), CLINIC_DEFAULTS)!, /11:00 am to 8:00 pm/);
  assert.match(closedReason(at("2027-01-04T20:00"), CLINIC_DEFAULTS)!, /11:00 am/);
  assert.equal(closedReason(at("2027-01-04T11:00"), CLINIC_DEFAULTS), null);
  // Sunday 1 am in Lahore is still Saturday in UTC.
  assert.match(closedReason(at("2027-01-03T01:00"), CLINIC_DEFAULTS)!, /Sundays/);
  assert.equal(nextOpenDay(at("2027-01-03T15:00"), CLINIC_DEFAULTS).getTime(), at("2027-01-04T15:00").getTime());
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

test("csv output is quoted and cannot run formulas", () => {
  const text = toCsv([["a,b", 'say "hi"', -5, null], ["=1+1", "line\nbreak", "نام", "ok"]]);
  assert.equal(text, "\uFEFF\"a,b\",\"say \"\"hi\"\"\",-5,\r\n'=1+1,\"line\nbreak\",نام,ok\r\n");
});

test("sessions repeat weekly or monthly at the same clinic time", () => {
  const list = (first: string, repeat: "2w" | "1m" | "3m", n: number) => sessionDates(new Date(first + "+05:00"), repeat, n).map((d) => new Date(d.getTime() + 5 * 3_600_000).toISOString().slice(0, 16));
  assert.deepEqual(list("2026-12-28T15:00", "2w", 3), ["2026-12-28T15:00", "2027-01-11T15:00", "2027-01-25T15:00"]);
  assert.deepEqual(list("2026-12-31T02:00", "1m", 4), ["2026-12-31T02:00", "2027-01-31T02:00", "2027-02-28T02:00", "2027-03-31T02:00"]);
  assert.deepEqual(list("2026-11-30T15:00", "3m", 2), ["2026-11-30T15:00", "2027-02-28T15:00"]);
});

test("an inquiry gets the group of the treatment wanted most", () => {
  assert.equal(inquiryOf(["Botox", "Hair PRP"]), "lifting");
  assert.equal(inquiryOf([]), null);
  assert.equal(inquiryOf(null), null);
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

test("a new prescription starts with the appointment's procedure and the next visit", () => {
  const now = new Date("2026-12-30T10:00:00+05:00");
  const visit = (day: string, status: "scheduled" | "arrived" | "visited" | "cancelled", treatment: string | null, treatmentDone: string | null = null) => ({ startsAt: new Date(`${day}T15:00:00+05:00`), status, treatment, treatmentDone });
  const prescriptionStart = (...args: Parameters<typeof prescriptionDefaults>) => {
    const { procedure, comingVisits } = prescriptionDefaults(...args);
    return { procedure, nextVisit: comingVisits[0]?.at ?? "" };
  };
  assert.deepEqual(prescriptionStart([], null, now), { procedure: "", nextVisit: "" });
  assert.deepEqual(prescriptionStart([visit("2026-12-01", "visited", "Botox"), visit("2026-12-30", "arrived", "Hair PRP"), visit("2027-01-30", "scheduled", "Hair PRP")], null, now), { procedure: "Hair PRP", nextVisit: "2027-01-30" });
  assert.deepEqual(prescriptionStart([visit("2026-12-20", "visited", "Botox", "Botox forehead"), visit("2027-01-02", "cancelled", "HIFU")], null, now), { procedure: "Botox forehead", nextVisit: "" });
  // A past booking that nobody marked, as most old ones are.
  assert.deepEqual(prescriptionStart([visit("2026-12-10", "scheduled", "Botox")], null, now), { procedure: "Botox", nextVisit: "" });
  assert.deepEqual(prescriptionStart([visit("2026-12-10", "scheduled", null)], "HIFU", now), { procedure: "HIFU", nextVisit: "" });
  // Only a coming booking: it gives the procedure, and is the first visit, not the next one.
  assert.deepEqual(prescriptionStart([visit("2027-01-05", "scheduled", "HIFU")], null, now), { procedure: "HIFU", nextVisit: "" });
  assert.equal(prescriptionDefaults([visit("2027-01-05", "scheduled", "HIFU")], null, now).firstVisit, "2027-01-05");
  assert.equal(prescriptionDefaults([visit("2026-11-01", "cancelled", null), visit("2026-12-20", "visited", null), visit("2027-01-05", "scheduled", null)], null, now).firstVisit, "2026-12-20");
  assert.deepEqual(prescriptionDefaults([visit("2027-02-05", "scheduled", "HIFU"), visit("2027-01-05", "scheduled", null)], null, now).comingVisits, [
    { at: "2027-02-05", treatment: "HIFU" },
  ]);
  // Saved before next visits were days, with a separate next visit.
  assert.deepEqual(visitsOf({ nextVisit: "2027-01-01", comingVisits: [{ at: "2027-02-05T10:00:00.000Z", treatment: "HIFU" }] }), [
    { at: "2027-01-01", treatment: null },
    { at: "2027-02-05", treatment: "HIFU" },
  ]);
});
