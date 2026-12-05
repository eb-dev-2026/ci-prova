import { test, expect } from "@playwright/test";
import { sql, newUser, createRoom, like, userId, matchModal } from "./helpers";

const API = process.env.API_URL!;
const KEY = process.env.ANON_KEY!;
const call = (path: string, token = KEY, method = "GET", body?: any) =>
  fetch(`${API}/rest/v1/${path}`, {
    method,
    headers: { apikey: KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json", Prefer: "return=representation" },
    body: body ? JSON.stringify(body) : undefined,
  });
const rows = async (path: string, token = KEY) => (await (await call(path, token)).json()) as any[];
const token = (page: any) =>
  page.evaluate(() => {
    const k = Object.keys(localStorage).find((k) => k.endsWith("-auth-token"))!;
    return JSON.parse(localStorage.getItem(k)!).access_token as string;
  });

test("only the two members can read or change a room", async ({ browser }) => {
  const host = await newUser(browser);
  const code = await createRoom(host);
  await host.waitForTimeout(2000);
  const guest = await newUser(browser);
  await guest.goto(`/room/${code}`);
  await expect(like(guest)).toBeVisible();
  await expect(like(host)).toBeVisible(); // realtime UPDATE still reaches the host under RLS
  await like(guest).click();
  await host.waitForTimeout(1000);
  await like(host).click();
  await expect(matchModal(host)).toBeVisible();
  await expect(matchModal(guest)).toBeVisible(); // realtime INSERT still reaches the guest
  const room = sql(`select id from rooms where code = '${code}'`);
  const hostToken = await token(host);

  // a stranger opens the page for a full room
  const stranger = await newUser(browser);
  await stranger.goto(`/room/${code}`);
  await expect(stranger.getByText("Room not found or already full.")).toBeVisible();
  const strangerToken = await token(stranger);

  // not signed in
  expect(await rows("rooms?select=*")).toEqual([]);
  expect(await rows("swipes?select=*")).toEqual([]);
  expect(await rows("matches?select=*")).toEqual([]);
  // signed in, not a member
  expect(await rows(`rooms?code=eq.${code}`, strangerToken)).toEqual([]);
  expect(await rows(`matches?room_id=eq.${room}`, strangerToken)).toEqual([]);
  expect(await rows(`swipes?room_id=eq.${room}`, strangerToken)).toEqual([]);
  const ins = await call("swipes", strangerToken, "POST", { room_id: room, user_id: await userId(host), media_id: 5, media_type: "movie", direction: "like" });
  console.log("stranger insert swipe:", ins.status, await ins.text());
  expect(ins.ok).toBe(false);
  const insM = await call("matches", strangerToken, "POST", { room_id: room, user1_id: "x", user2_id: "y", media_id: 5, media_type: "movie" });
  expect(insM.ok).toBe(false);
  const upd = await call(`rooms?id=eq.${room}`, strangerToken, "PATCH", { guest_id: await userId(stranger) });
  console.log("stranger update room:", upd.status, await upd.text());
  expect(sql(`select guest_id from rooms where id = '${room}'`)).toBe(await userId(guest));
  const fake = await call("rooms", strangerToken, "POST", { code: "7002", host_id: await userId(host) });
  expect(fake.ok).toBe(false);
  // stranger swipes through the function: host likes the second card first, stranger must not match it
  await host.getByRole("button", { name: "Keep Swiping" }).click();
  await like(host).click();
  const before = sql(`select count(*) from swipes where room_id = '${room}'`);
  const second = sql(`select media_id from swipes where room_id = '${room}' order by created_at desc limit 1`);
  const sw = await call("rpc/swipe_and_match", strangerToken, "POST", { room_id: room, media_id: Number(second), media_type: "movie", direction: "like" });
  console.log("stranger swipe_and_match:", sw.status, await sw.text());
  expect(sql(`select count(*) from swipes where room_id = '${room}'`)).toBe(before);
  expect(sql(`select count(*) from matches where room_id = '${room}'`)).toBe("1");
  // members: see the room and the match, but not each other's swipes
  expect((await rows(`rooms?code=eq.${code}`, hostToken)).length).toBe(1);
  expect((await rows(`matches?room_id=eq.${room}`, hostToken)).length).toBe(1);
  expect(await rows(`swipes?room_id=eq.${room}`, hostToken)).toEqual([]);
  const hostUpd = await call(`rooms?id=eq.${room}`, hostToken, "PATCH", { guest_id: null, status: "waiting" });
  console.log("host direct update:", hostUpd.status, await hostUpd.text());
  expect(sql(`select guest_id from rooms where id = '${room}'`)).toBe(await userId(guest));
});
