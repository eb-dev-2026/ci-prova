import { test, expect } from "@playwright/test";
import { newUser, createRoom, like, cuttable } from "./helpers";

test("host leaves the waiting screen after missing the join update", async ({ browser }) => {
  const host = await newUser(browser);
  const net = await cuttable(host);
  const code = await createRoom(host);
  await host.waitForTimeout(1500);
  net.cut();
  const guest = await newUser(browser);
  await guest.goto(`/room/${code}`);
  await expect(like(guest)).toBeVisible();
  await host.waitForTimeout(3000);
  await expect(host.getByText("Waiting for your partner...")).toBeVisible();
  net.restore();
  await expect(like(host)).toBeVisible({ timeout: 30000 });
});
