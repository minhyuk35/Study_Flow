"use client";

import { useEffect, useRef } from "react";

import { getYouTubeTargetForSound } from "@/constants/youtubePlaylists";
import { registerYouTubeAudioController } from "@/lib/youtube-audio-controller";
import { useStudyStore, type AmbientSound } from "@/store/studyStore";

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement,
        options: Record<string, unknown>
      ) => YouTubePlayer;
      PlayerState?: {
        ENDED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
    __studyFlowYouTubeReadyPromise?: Promise<typeof window.YT>;
  }
}

type YouTubePlayer = {
  destroy: () => void;
  loadPlaylist: (options: {
    listType: "playlist";
    list: string;
    index?: number;
  }) => void;
  loadVideoById: (videoId: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  nextVideo: () => void;
  setVolume: (volume: number) => void;
};

function loadYouTubeIframeApi() {
  if (typeof window === "undefined") {
    return Promise.resolve(undefined);
  }

  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }

  if (window.__studyFlowYouTubeReadyPromise) {
    return window.__studyFlowYouTubeReadyPromise;
  }

  window.__studyFlowYouTubeReadyPromise = new Promise((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]'
    );

    const handleReady = () => {
      if (window.YT) {
        resolve(window.YT);
      } else {
        reject(new Error("YouTube IFrame API를 불러오지 못했습니다."));
      }
    };

    window.onYouTubeIframeAPIReady = handleReady;

    if (existingScript) {
      return;
    }

    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    script.onerror = () => reject(new Error("YouTube IFrame API 스크립트 로드에 실패했습니다."));
    document.head.appendChild(script);
  });

  return window.__studyFlowYouTubeReadyPromise;
}

export function HiddenYouTubePlayer() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YouTubePlayer | null>(null);
  const isPlayerReadyRef = useRef(false);
  const currentTargetKeyRef = useRef<string | null>(null);
  const pendingSoundRef = useRef<AmbientSound | null>(null);
  const volumeRef = useRef(1);
  const sessionId = useStudyStore((state) => state.sessionId);
  const volume = useStudyStore((state) => state.volume);

  useEffect(() => {
    volumeRef.current = volume;
  }, [volume]);

  useEffect(() => {
    let cancelled = false;

    const initialize = async () => {
      const YT = await loadYouTubeIframeApi();

      if (cancelled || !YT?.Player || !hostRef.current || playerRef.current) {
        return;
      }

      playerRef.current = new YT.Player(hostRef.current, {
        width: "1",
        height: "1",
        playerVars: {
          autoplay: 0,
          controls: 0,
          disablekb: 1,
          fs: 0,
          loop: 1,
          modestbranding: 1,
          playsinline: 1,
          rel: 0,
        },
        events: {
          onReady: () => {
            if (!playerRef.current) {
              return;
            }

            isPlayerReadyRef.current = true;
            playerRef.current.setVolume(Math.round(volumeRef.current * 100));

            if (pendingSoundRef.current) {
              const nextSound = pendingSoundRef.current;
              pendingSoundRef.current = null;
              const target = getYouTubeTargetForSound(nextSound);

              if (!target) {
                return;
              }

              currentTargetKeyRef.current = `${target.kind}:${target.id}`;
              if (target.kind === "playlist") {
                playerRef.current.loadPlaylist({
                  listType: "playlist",
                  list: target.id,
                  index: 0,
                });
              } else {
                playerRef.current.loadVideoById(target.id);
                playerRef.current.playVideo();
              }
            }
          },
        },
      });
    };

    void initialize();

    const unregister = registerYouTubeAudioController({
      loadAndPlay: (sound) => {
        const target = getYouTubeTargetForSound(sound);
        const player = playerRef.current;

        if (sound === "none" || !target) {
          pendingSoundRef.current = null;
          currentTargetKeyRef.current = null;
          if (isPlayerReadyRef.current) {
            player?.stopVideo();
          }
          return;
        }

        if (!player || !isPlayerReadyRef.current) {
          pendingSoundRef.current = sound;
          return;
        }

        const nextTargetKey = `${target.kind}:${target.id}`;

        if (currentTargetKeyRef.current !== nextTargetKey) {
          currentTargetKeyRef.current = nextTargetKey;

          if (target.kind === "playlist") {
            player.loadPlaylist({
              listType: "playlist",
              list: target.id,
              index: 0,
            });
          } else {
            player.loadVideoById(target.id);
            player.playVideo();
          }

          return;
        }

        player.playVideo();
      },
      play: () => {
        if (!isPlayerReadyRef.current) {
          return;
        }
        playerRef.current?.playVideo();
      },
      pause: () => {
        if (!isPlayerReadyRef.current) {
          return;
        }
        playerRef.current?.pauseVideo();
      },
      stop: () => {
        if (!isPlayerReadyRef.current) {
          return;
        }
        playerRef.current?.stopVideo();
      },
      next: () => {
        if (!isPlayerReadyRef.current) {
          return;
        }
        playerRef.current?.nextVideo();
      },
      setVolume: (nextVolume) => {
        if (!isPlayerReadyRef.current) {
          return;
        }
        playerRef.current?.setVolume(Math.round(nextVolume * 100));
      },
    });

    return () => {
      cancelled = true;
      unregister();
      isPlayerReadyRef.current = false;
      playerRef.current?.destroy();
      playerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!playerRef.current || !isPlayerReadyRef.current) {
      return;
    }

    playerRef.current.setVolume(Math.round(volume * 100));
  }, [volume]);

  useEffect(() => {
    if (!sessionId) {
      pendingSoundRef.current = null;
      currentTargetKeyRef.current = null;
      if (isPlayerReadyRef.current) {
        playerRef.current?.stopVideo();
      }
    }
  }, [sessionId]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -left-[9999px] top-0 h-px w-px overflow-hidden opacity-0"
    >
      <div ref={hostRef} />
    </div>
  );
}
