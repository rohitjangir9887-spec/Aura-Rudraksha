import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createApp } from "../../app.js";

describe("Aura AI server app startup & memory route", () => {
  let server;
  let baseUrl;

  beforeAll(async () => {
    process.env.DISABLE_MEMORY_MONGO = "true";
    const app = createApp();
    server = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  afterAll(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  test("rejects unscoped unauthenticated DELETE /api/aura-ai/memory with 400", async () => {
    const res = await fetch(`${baseUrl}/api/aura-ai/memory`, {
      method: "DELETE"
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.success).toBe(false);
  });

  test("saves and clears guest-scoped notes/memory cleanly via DELETE /api/aura-ai/memory", async () => {
    const guestId = `guest_mem_test_${Date.now()}`;

    const saveRes = await fetch(`${baseUrl}/api/aura-ai/notes`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-guest-session-id": guestId
      },
      body: JSON.stringify({ key: "test_pref", value: "5 Mukhi Nepal" })
    });
    expect(saveRes.status).toBe(200);

    const listBefore = await (
      await fetch(`${baseUrl}/api/aura-ai/notes`, {
        headers: { "x-guest-session-id": guestId }
      })
    ).json();
    expect(Array.isArray(listBefore.notes)).toBe(true);
    expect(listBefore.notes.length).toBe(1);

    const clearRes = await fetch(`${baseUrl}/api/aura-ai/memory`, {
      method: "DELETE",
      headers: { "x-guest-session-id": guestId }
    });
    expect(clearRes.status).toBe(200);
    const clearBody = await clearRes.json();
    expect(clearBody.success).toBe(true);
    expect(clearBody.cleared).toBe(true);

    const listAfter = await (
      await fetch(`${baseUrl}/api/aura-ai/notes`, {
        headers: { "x-guest-session-id": guestId }
      })
    ).json();
    expect(listAfter.notes.length).toBe(0);
  });

  test("removed voice-summary endpoint returns 404 JSON", async () => {
    const res = await fetch(`${baseUrl}/api/aura-ai/conversations/conv_123/voice-summary`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({})
    });
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.success).toBe(false);
  });
});
