import { supabase } from "./supabase";
import type { DiscoveryMode, MediaType } from "./tmdb";

export function generateRoomCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export async function getUserId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session.user.id;
  const { data: signIn, error } = await supabase.auth.signInAnonymously();
  if (error || !signIn.user) throw error ?? new Error("SIGN_IN_FAILED");
  return signIn.user.id;
}

export interface CreateRoomParams {
  mediaType: MediaType;
  discoveryMode: DiscoveryMode;
  minScore: number;
}

export async function createRoom(params: CreateRoomParams) {
  const hostId = await getUserId();
  const code = generateRoomCode();
  const { data, error } = await supabase
    .from("rooms")
    .insert({
      code,
      host_id: hostId,
      media_type: params.mediaType,
      discovery_mode: params.discoveryMode,
      min_score: params.minScore,
      status: "waiting",
    })
    .select()
    .single();

  if (error) throw error;
  return { room: data, hostId };
}

export async function joinRoom(code: string) {
  const guestId = await getUserId();
  const { error: joinError } = await supabase.rpc("join_room", { code });
  if (joinError) throw joinError;

  const { data: room, error } = await supabase
    .from("rooms")
    .select("*")
    .eq("code", code)
    .single();

  if (error || !room) throw new Error("ROOM_NOT_FOUND");
  if (room.host_id !== guestId && room.guest_id !== guestId) throw new Error("ROOM_FULL");

  return { room, guestId };
}

export async function getRoom(id: string) {
  const { data } = await supabase.from("rooms").select("*").eq("id", id).single();
  return data;
}

export async function getMatches(roomId: string) {
  const { data } = await supabase.from("matches").select("*").eq("room_id", roomId);
  return data ?? [];
}

export async function recordSwipe(params: {
  roomId: string;
  mediaId: number;
  mediaType: MediaType;
  direction: "like" | "pass";
}) {
  const { data, error } = await supabase.rpc("swipe_and_match", {
    room_id: params.roomId,
    media_id: params.mediaId,
    media_type: params.mediaType,
    direction: params.direction,
  });
  if (error) throw error;
  return data as boolean;
}

export function subscribeToRoom(
  roomId: string,
  onSwipe: (payload: any) => void,
  onMatch: (payload: any) => void,
  onLive: () => void
) {
  const channel = supabase
    .channel(`room-${roomId}`)
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "swipes", filter: `room_id=eq.${roomId}` },
      onSwipe
    )
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "matches", filter: `room_id=eq.${roomId}` },
      onMatch
    )
    .subscribe((status) => {
      if (status === "SUBSCRIBED") onLive();
    });

  return () => {
    supabase.removeChannel(channel);
  };
}
