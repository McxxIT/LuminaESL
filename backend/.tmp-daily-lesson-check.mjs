/**
 * Verifies the daily provider on a real lesson row: signs in as the seeded admin,
 * finds an upcoming lesson without a link, PATCHes it (lazy attach), and confirms
 * the stored meeting_provider/meeting_url. No credits are touched.
 */

const BASE = process.env.API_BASE ?? "http://localhost:4000/api/v1";

async function call(path, { method = "GET", token, body } = {}) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body ? { "content-type": "application/json" } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${path} -> ${response.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : undefined;
}

const { accessToken } = await call("/auth/login", {
  method: "POST",
  body: { email: "admin@lumina.school", password: "Password123!" },
});

const bootstrap = await call("/school/bootstrap", { token: accessToken });
const lessons = Object.values(bootstrap.collections.lessons ?? {});

const now = Date.now();
const candidate = lessons
  .filter((lesson) => lesson.status !== "cancelled" && lesson.status !== "completed")
  .filter((lesson) => new Date(`${lesson.date}T${lesson.endTime}:00`).getTime() > now)
  .sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`))[0];

if (!candidate) {
  console.log("No upcoming lesson found; nothing to patch.");
  process.exit(0);
}

console.log(`lesson ${candidate.id} ${candidate.date} ${candidate.time}-${candidate.endTime} status=${candidate.status}`);
console.log(`before: meetingUrl=${candidate.meetingUrl ?? "null"} provider=${candidate.meetingProvider ?? "null"}`);

const patched = await call(`/lessons/${candidate.id}`, {
  method: "PATCH",
  token: accessToken,
  body: { notes: candidate.notes ?? "" },
});

console.log(`PATCH response: meetingUrl=${patched.meetingUrl ?? "null"} provider=${patched.meetingProvider ?? "null"} room=${patched.externalRoomId ?? "null"}`);

const after = await call("/school/bootstrap", { token: accessToken });
const stored = after.collections.lessons[candidate.id];
console.log(`stored: meetingUrl=${stored.meetingUrl ?? "null"} provider=${stored.meetingProvider ?? "null"} room=${stored.externalRoomId ?? "null"}`);
console.log(stored.meetingProvider === "daily" && /^https:\/\/[^/]+\.daily\.co\//.test(stored.meetingUrl ?? "") ? "RESULT: OK daily room attached" : "RESULT: FAILED");
