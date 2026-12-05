"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import SwipeCard from "@/components/SwipeCard";
import TrailerModal from "@/components/TrailerModal";
import MatchModal from "@/components/MatchModal";
import { fetchDeck, fetchTrailerKey, type MediaItem } from "@/lib/tmdb";
import {
  getMatches,
  getOrCreateGuestId,
  getRoom,
  joinRoom,
  recordSwipe,
  subscribeToRoom,
} from "@/lib/room";
import { supabase } from "@/lib/supabase";
import { useI18n } from "@/lib/i18n";

export default function RoomPage() {
  const params = useParams<{ code: string }>();
  const code = params.code;
  const { t } = useI18n();

  const [room, setRoom] = useState<any>(null);
  const [userId, setUserId] = useState<string>("");
  const [deck, setDeck] = useState<MediaItem[]>([]);
  const [cursor, setCursor] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [trailerKey, setTrailerKey] = useState<string | null | undefined>(undefined);
  const [matchedItem, setMatchedItem] = useState<MediaItem | null>(null);
  const [waitingForGuest, setWaitingForGuest] = useState(false);

  const deckRef = useRef<MediaItem[]>([]);
  deckRef.current = deck;

  useEffect(() => {
    const id = getOrCreateGuestId();
    setUserId(id);

    async function load() {
      let data: any;
      try {
        const result = await joinRoom(code);
        data = result.room;
      } catch (e: any) {
        setError(e.message === "ROOM_FULL" ? t("errors.roomFull") : e.message === "ROOM_NOT_FOUND" ? t("errors.roomNotFound") : e.message ?? t("errors.roomNotFound"));
        setLoading(false);
        return;
      }
      setRoom(data);
      setWaitingForGuest(!data.guest_id && data.host_id === id);

      try {
        const items = await fetchDeck({
          mediaType: data.media_type,
          mode: data.discovery_mode,
          minScore: data.min_score,
        });
        setDeck(items);
      } catch (e: any) {
        setError(e.message ?? t("errors.contentFailed"));
      }
      setLoading(false);
    }

    load();
  }, [code]);

  useEffect(() => {
    if (!room?.id) return;

    const roomChannel = supabase
      .channel(`room-status-${room.id}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "rooms", filter: `id=eq.${room.id}` },
        (payload) => {
          setRoom(payload.new);
          setWaitingForGuest(!payload.new.guest_id && payload.new.host_id === userId);
        }
      )
      .subscribe(async (status) => {
        if (status !== "SUBSCRIBED") return;
        const fresh = await getRoom(room.id);
        if (!fresh) return;
        setRoom(fresh);
        setWaitingForGuest(!fresh.guest_id && fresh.host_id === userId)
      });

    const unsubscribe = subscribeToRoom(
      room.id,
      () => {},
      (payload) => showMatch(payload.new),
      syncMatches
    );

    return () => {
      supabase.removeChannel(roomChannel);
      unsubscribe();
    };
  }, [room?.id, userId]);

  function showMatch(match: { media_id: number; media_type: string }) {
    const key = `watchmatch-match-${room.id}-${match.media_type}-${match.media_id}`;
    const item = deckRef.current.find(
      (d) => d.id === match.media_id && d.media_type === match.media_type
    );
    if (!item || localStorage.getItem(key)) return false;
    localStorage.setItem(key, "shown");
    setMatchedItem(item);
    return true;
  }

  async function syncMatches() {
    const matches = await getMatches(room.id);
    matches.some(showMatch);
  }

  async function handleSwipe(item: MediaItem, direction: "like" | "pass") {
    setCursor((c) => c + 1);
    if (!room || !userId) return;

    try {
      const matched = await recordSwipe({
        roomId: room.id,
        userId,
        mediaId: item.id,
        mediaType: item.media_type,
        direction,
      });

      if (matched) showMatch({ media_id: item.id, media_type: item.media_type });
    } catch (e) {
      console.error(e);
    }
  }

  async function handleOpenTrailer(item: MediaItem) {
    setTrailerKey(null);
    const key = await fetchTrailerKey(item.media_type, item.id);
    setTrailerKey(key);
  }

  const shareUrl =
    typeof window !== "undefined" ? `${window.location.origin}/room/${code}` : "";
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
    shareUrl
  )}`;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-white/60">
        {t("room.loading")}
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-center">
        <p className="text-neon-red">{error}</p>
      </div>
    );
  }

  if (waitingForGuest) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-6 p-6 text-center">
        <p className="text-white/60">{t("room.waiting")}</p>
        <div className="text-5xl font-mono tracking-[0.3em] text-white font-bold">
          {code}
        </div>
        <img src={qrUrl} alt={t("room.qrAlt")} className="rounded-xl bg-white p-2" />
        <p className="text-white/40 text-sm max-w-xs">
          {t("room.shareHint")}
        </p>
      </div>
    );
  }

  const visibleCards = deck.slice(cursor, cursor + 3);
  const deckFinished = cursor >= deck.length;

  return (
    <main className="min-h-screen flex flex-col items-center px-4 py-6">
      <div className="w-full max-w-md flex justify-between items-center mb-4 text-white/50 text-sm">
        <span>{t("room.roomLabel", { code })}</span>
        <span>{room?.media_type === "movie" ? t("home.movie") : t("home.tv")}</span>
      </div>

      <div className="relative w-full max-w-md aspect-[2/3]">
        {deckFinished ? (
          <div className="w-full h-full flex flex-col items-center justify-center text-center gap-3 text-white/50">
            <p className="text-lg">{t("room.deckFinished")}</p>
            <p className="text-sm">{t("room.deckFinishedHint")}</p>
          </div>
        ) : (
          visibleCards
            .map((item, i) => (
              <SwipeCard
                key={item.id}
                item={item}
                stackPosition={i}
                onSwipe={(dir) => handleSwipe(item, dir)}
                onOpenTrailer={() => handleOpenTrailer(item)}
              />
            ))
            .reverse()
        )}
      </div>

      {trailerKey !== undefined && (
        <TrailerModal youtubeKey={trailerKey} onClose={() => setTrailerKey(undefined)} />
      )}

      {matchedItem && (
        <MatchModal
          item={matchedItem}
          onClose={() => { setMatchedItem(null); syncMatches(); }}
          onKeepSwiping={() => { setMatchedItem(null); syncMatches(); }}
        />
      )}
    </main>
  );
}
