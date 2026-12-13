import { afterAll, beforeAll, describe, expect, test } from "vitest";
import express from "express";
import adminDbStatusRoute from "../adminDbStatus.js";
import uploadRoute from "../upload.js";

describe("Admin diagnostics and storage status access", () => {
  let server;
  let baseUrl;

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use("/db", adminDbStatusRoute);
    app.use("/upload", uploadRoute);
    server = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  afterAll(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  test.each([
    ["GET", "/db/"],
    ["GET", "/db/indexes/orders"],
    ["POST", "/db/indexes/orders"],
    ["POST", "/db/test"],
    ["POST", "/db/clear-errors"],
    ["GET", "/upload/imagekit/status"],
    ["GET", "/upload/pcloud/status"],
    ["GET", "/upload/stats"]
  ])("requires verified admin authorization for %s %s", async (method, path) => {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: method === "POST" ? "{}" : undefined
    });
    expect(response.status).toBe(401);
    expect((await response.json()).message).toBe("Authentication required");
  });
});
