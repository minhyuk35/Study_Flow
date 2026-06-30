import type { AmbientSound } from "@/store/studyStore";

type YouTubeAudioController = {
  loadAndPlay: (sound: AmbientSound) => void;
  play: () => void;
  pause: () => void;
  stop: () => void;
  next: () => void;
  setVolume: (volume: number) => void;
};

let controller: YouTubeAudioController | null = null;

export function registerYouTubeAudioController(nextController: YouTubeAudioController) {
  controller = nextController;

  return () => {
    if (controller === nextController) {
      controller = null;
    }
  };
}

export function playSelectedYouTubeSound(sound: AmbientSound) {
  controller?.loadAndPlay(sound);
}

export function playYouTubeAudio() {
  controller?.play();
}

export function pauseYouTubeAudio() {
  controller?.pause();
}

export function stopYouTubeAudio() {
  controller?.stop();
}

export function nextYouTubeAudioTrack() {
  controller?.next();
}

export function setYouTubeAudioVolume(volume: number) {
  controller?.setVolume(volume);
}
