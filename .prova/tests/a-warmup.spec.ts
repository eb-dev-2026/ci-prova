import { test, expect } from "@playwright/test";
import { newUser, createRoom, like } from "./helpers";

// Informational: how often does the host miss a join that comes right after the waiting screen?
test("gap after SUBSCRIBED (informational)", async ({ browser }) => {
  for (const delay of [0, 0, 0, 300, 300, 1000, 1000, 2000]) {
    const host = await newUser(browser);
    const logs: string[] = [];
    const t0 = Date.now();
    host.on("websocket", (ws) => {
      ws.on("framereceived", (f) => {
        const p = String(f.payload);
        if (p.includes("phx_reply") || p.includes("system") || p.includes("postgres_changes"))
          logs.push(`${Date.now() - t0}ms ${p.slice(0, 160)}`);
      });
    });
    const code = await createRoom(host);
    const tWait = Date.now() - t0;
    await host.waitForTimeout(delay);
    const guest = await newUser(browser);
    await guest.goto(`/room/${code}`);
    await expect(like(guest)).toBeVisible();
    const tJoin = Date.now() - t0;
    let ok = true;
    try {
      await expect(like(host)).toBeVisible({ timeout: 6000 });
    } catch {
      ok = false;
    }
    console.log(`delay=${delay} waiting@${tWait}ms guestIn@${tJoin}ms host ${ok ? "IN" : "STUCK"}`);
    if (delay === 0 || !ok) console.log(logs.join("\n"));
  }
});
