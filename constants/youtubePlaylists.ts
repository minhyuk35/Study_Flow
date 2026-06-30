import type { AmbientSound } from "@/store/studyStore";

type PlayableAmbientSound = Exclude<AmbientSound, "none">;
export type YouTubeSoundTarget =
  | { kind: "playlist"; id: string }
  | { kind: "video"; id: string };

export const YOUTUBE_PLAYLIST_SOURCES: Record<PlayableAmbientSound, string> = {
  rain: "https://www.youtube.com/watch?v=cLCXnvDplTo",
  lofi: "https://www.youtube.com/watch?v=jfKfPfyJRdk",
  waves: "https://www.youtube.com/watch?v=y-Ffxn75oNk",
  cafe: "https://youtube.com/playlist?list=PLqL4436lEjSupHOPb4B3lV4ZSxP7WXcVE&si=odFksjEGTxPwIfpe",
  fire: "https://www.youtube.com/watch?v=9tAB2vxxQPs",
};

function looksLikePlaylistId(value: string) {
  return /^(PL|RD|UL|UU|PU|OLAK5uy_)/.test(value);
}

export function extractYouTubeTarget(source: string): YouTubeSoundTarget | null {
  const normalized = source.trim();

  if (!normalized) {
    return null;
  }

  try {
    const url = new URL(normalized);

    const playlistId = url.searchParams.get("list");
    if (playlistId) {
      return { kind: "playlist", id: playlistId };
    }

    const videoId = url.searchParams.get("v");
    if (videoId) {
      return { kind: "video", id: videoId };
    }

    if (url.hostname === "youtu.be") {
      const shortVideoId = url.pathname.replace(/^\/+/, "");
      return shortVideoId ? { kind: "video", id: shortVideoId } : null;
    }

    const liveMatch = url.pathname.match(/\/live\/([^/?]+)/);
    if (liveMatch?.[1]) {
      return { kind: "video", id: liveMatch[1] };
    }

    return null;
  } catch {
    return looksLikePlaylistId(normalized)
      ? { kind: "playlist", id: normalized }
      : { kind: "video", id: normalized };
  }
}

export function getYouTubeTargetForSound(sound: AmbientSound) {
  if (sound === "none") {
    return null;
  }

  return extractYouTubeTarget(YOUTUBE_PLAYLIST_SOURCES[sound]);
}

export function getPlaylistIdForSound(sound: AmbientSound) {
  const target = getYouTubeTargetForSound(sound);

  return target?.kind === "playlist" ? target.id : null;
}
