import { test, expect } from "@playwright/test";
import { sql, newUser, createRoom, like, userId, matchModal } from "./helpers";

const API = process.env.API_URL!;
const KEY = process.env.ANON_KEY!;
const rpc = (fn: string, body: any, token = KEY) =>
  fetch(`${API}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const signUp = async () => {
  const r = await fetch(`${API}/auth/v1/signup`, {
    method: "POST",
    headers: { apikey: KEY, "Content-Type": "application/json" },
    body: "{}",
  });
  const j = await r.json();
  return { token: j.access_token as string, id: j.user.id as string };
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

test("room ids come from signed-in anonymous users", async ({ browser }) => {
  const host = await newUser(browser);
  const code = await createRoom(host);
  await host.waitForTimeout(2000);
  const guest = await newUser(browser);
  await guest.goto(`/room/${code}`);
  await expect(like(guest)).toBeVisible();
  await expect(like(host)).toBeVisible();
  const [h, g] = sql(`select host_id || ' ' || guest_id from rooms where code = '${code}'`).split(" ");
  expect(h).toMatch(uuid);
  expect(g).toMatch(uuid);
  expect(h).toBe(await userId(host));
  expect(g).toBe(await userId(guest));
  expect(sql(`select count(*) from auth.users where is_anonymous and id::text in ('${h}', '${g}')`)).toBe("2");
  await like(guest).click();
  await host.waitForTimeout(1000);
  await like(host).click();
  await expect(matchModal(host)).toBeVisible();
  await expect(matchModal(guest)).toBeVisible();
  expect(sql(`select user1_id || ' ' || user2_id from matches m join rooms r on r.id = m.room_id where r.code = '${code}'`)).toBe(`${h} ${g}`);
  await guest.reload();
  await expect(like(guest)).toBeVisible();
  expect(await userId(guest)).toBe(g);
});

test("nobody can act as someone else through the API", async () => {
  const room = sql("insert into rooms (code, host_id) values ('7001', 'user-a') returning id");
  // old signatures: the caller chose the user id
  const r1 = await rpc("join_room", { code: "7001", user_id: "user-x" });
  const r2 = await rpc("swipe_and_match", { room_id: room, user_id: "user-a", media_id: 1, media_type: "movie", direction: "like" });
  console.log("old join_room:", r1.status, await r1.text());
  console.log("old swipe_and_match:", r2.status, await r2.text());
  expect(r1.ok).toBe(false);
  expect(r2.ok).toBe(false);
  // new signatures without signing in
  const r3 = await rpc("join_room", { code: "7001" });
  const r4 = await rpc("swipe_and_match", { room_id: room, media_id: 1, media_type: "movie", direction: "like" });
  console.log("anon join_room:", r3.status, await r3.text());
  console.log("anon swipe_and_match:", r4.status, await r4.text());
  expect(sql("select coalesce(guest_id, 'none') from rooms where code = '7001'")).toBe("none");
  expect(sql(`select count(*) from swipes where room_id = '${room}'`)).toBe("0");
  // signed in: the id comes from the token
  const u = await signUp();
  const r5 = await rpc("join_room", { code: "7001" }, u.token);
  expect(r5.ok).toBe(true);
  expect(sql("select guest_id from rooms where code = '7001'")).toBe(u.id);
  const r6 = await rpc("swipe_and_match", { room_id: room, media_id: 1, media_type: "movie", direction: "like" }, u.token);
  expect(r6.ok).toBe(true);
  expect(sql(`select user_id from swipes where room_id = '${room}'`)).toBe(u.id);
});
