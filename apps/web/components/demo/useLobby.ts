"use client";
import { useQuery } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
import type { LobbyView } from "@/lib/lobby";

/** The lobby, asked for every two seconds. */
export function useLobby(slug: string, sessionId?: string) {
  return useQuery<LobbyView, ApiError>({
    queryKey: ["lobby", slug, sessionId],
    queryFn: () => api(`/lobbies/${encodeURIComponent(slug)}${sessionId ? `?session_id=${sessionId}` : ""}`),
    refetchInterval: 2000,
    retry: false,
  });
}
