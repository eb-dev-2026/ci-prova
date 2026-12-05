import { test, expect } from "@playwright/test";
import { execSync } from "node:child_process";
import { sql, newUser, createRoom, like, userId } from "./helpers";

test("race_test.sh passes", () => {
  const out = execSync("bash supabase/tests/race_test.sh 2>&1 || true", {
    env: { ...process.env, DATABASE_URL: process.env.DB_URL },
  }).toString();
  console.log(out);
  expect(out).toContain("All tests passed");
});

test("a third person sees room full", async ({ browser }) => {
  const host = await newUser(browser);
  const code = await createRoom(host);
  await host.waitForTimeout(2000);
  const guest = await newUser(browser);
  await guest.goto(`/room/${code}`);
  await expect(like(guest)).toBeVisible();
  await expect(like(host)).toBeVisible();
  const third = await newUser(browser);
  await third.goto(`/room/${code}`);
  await expect(third.getByText("Room not found or already full.")).toBeVisible();
  // host and guest can still reload
  await guest.reload();
  await expect(like(guest)).toBeVisible();
  await host.reload();
  await expect(like(host)).toBeVisible();
});

test("two people joining at once: exactly one gets in", async ({ browser }) => {
  for (let i = 0; i < 5; i++) {
    const host = await newUser(browser);
    const code = await createRoom(host);
    await host.waitForTimeout(2000);
    const a = await newUser(browser);
    const b = await newUser(browser);
    await Promise.all([a.goto(`/room/${code}`), b.goto(`/room/${code}`)]);
    const state = async (p: typeof a) => {
      await expect(like(p).or(p.getByText("Room not found or already full."))).toBeVisible();
      return (await like(p).isVisible()) ? "in" : "full";
    };
    const sa = await state(a);
    const sb = await state(b);
    const guest = sql(`select guest_id from rooms where code = '${code}'`);
    console.log(`round ${i}: a=${sa} b=${sb}`);
    expect([sa, sb].sort()).toEqual(["full", "in"]);
    expect(guest).toBe(await userId(sa === "in" ? a : b));
    await expect(like(host)).toBeVisible();
  }
});
