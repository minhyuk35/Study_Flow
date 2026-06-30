"use client";

import { useEffect } from "react";

import { useStudyStore } from "@/store/studyStore";

function playDing() {
  if (typeof window === "undefined") {
    return;
  }

  const audio = new Audio("/audio/alram.mp3");
  audio.preload = "auto";

  void audio.play().catch(() => {
    // 브라우저 자동 재생 제한이 걸리면 조용히 무시합니다.
  });
}

export function StudySessionRuntime() {
  const syncTimers = useStudyStore((state) => state.syncTimers);
  const syncTrainingWeek = useStudyStore((state) => state.syncTrainingWeek);
  const lastAlert = useStudyStore((state) => state.lastAlert);
  const clearAlert = useStudyStore((state) => state.clearAlert);

  useEffect(() => {
    syncTrainingWeek();
    syncTimers();

    const timerId = window.setInterval(() => {
      syncTrainingWeek();
      syncTimers();
    }, 1000);

    return () => window.clearInterval(timerId);
  }, [syncTimers, syncTrainingWeek]);

  useEffect(() => {
    if (!lastAlert) {
      return;
    }

    playDing();
    window.alert(lastAlert);
    clearAlert();
  }, [clearAlert, lastAlert]);

  return null;
}
