import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { formatSeconds } from "./format";
import type { CatalogOccurrence, CatalogSong } from "./types";

/** Interface text keys, so the message follows the active language. */
type AudioError = "audioFetchFailed" | "playbackBlocked" | "playbackStartFailed" | "blobDecodeFailed" | "audioLoadFailed";

const markedSongId = "579";
const markedSongTitle = "genyou yakou";
const markedMomentLabel = "3:16.4";
// Other progressions can start at the same time, so the cue names its patterns.
const markedPatternIds = new Set(["iv-v-iii-vi", "iv-v-iii-substitution-vi"]);
// Firefox can reduce media timer precision to 100 ms. A programmatic seek may
// therefore be reported at a slightly different time than the value assigned.
const programmaticSeekToleranceSeconds = 0.125;

export function isPlaybackCue(song: CatalogSong, occurrence: CatalogOccurrence): boolean {
  const normalizedEnglishTitle = song.titles.en?.normalize("NFKC").trim().toLocaleLowerCase("en-US");
  const isMarkedSong = song.id === markedSongId || normalizedEnglishTitle === markedSongTitle;
  return isMarkedSong
    && formatSeconds(occurrence.exactStartSeconds) === markedMomentLabel
    && occurrence.patternIds.some((id) => markedPatternIds.has(id));
}

export function stopAudio(audio: HTMLAudioElement | null): void {
  if (!audio) return;
  audio.pause();
  try {
    audio.currentTime = 0;
  } catch {
    // An audio element can reject currentTime while it has no media resource.
  }
}

/** Report the position on every frame, and with media time updates in background tabs. */
export function monitorPlayback(audio: HTMLAudioElement, onPosition: (seconds: number) => void): () => void {
  let frameId = 0;
  const report = () => onPosition(audio.currentTime);
  const onFrame = () => {
    report();
    frameId = window.requestAnimationFrame(onFrame);
  };
  audio.addEventListener("timeupdate", report);
  onFrame();
  return () => {
    window.cancelAnimationFrame(frameId);
    audio.removeEventListener("timeupdate", report);
  };
}

/** Load a song's recording and play it, or one moment of it. */
export function useAudioMoment(
  song: CatalogSong,
  audioRef: RefObject<HTMLAudioElement | null>,
  onAccentChange: (active: boolean) => void,
) {
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [source, setSource] = useState<string>();
  const [metadataReady, setMetadataReady] = useState(false);
  const [selectedOccurrenceId, setSelectedOccurrenceId] = useState<string | null>(null);
  const [playbackMode, setPlaybackMode] = useState<"idle" | "song" | "moment">("idle");
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackTime, setPlaybackTime] = useState(0);
  const [error, setError] = useState<AudioError | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const stopMonitorRef = useRef<(() => void) | null>(null);
  const programmaticSeekRef = useRef<number | null>(null);
  const playbackGenerationRef = useRef(0);
  // A new moment stops the current audio first, which can emit a native pause
  // event. Ignore that selection-related pause so the new monitor can start.
  const selectionPauseRef = useRef(false);

  const capturePlaybackTime = () => setPlaybackTime(audioRef.current?.currentTime ?? 0);

  /** Forget the current playback, including events and promises still pending from it. */
  const resetPlayback = useCallback(() => {
    playbackGenerationRef.current += 1;
    selectionPauseRef.current = false;
    programmaticSeekRef.current = null;
    stopMonitorRef.current?.();
    stopMonitorRef.current = null;
  }, []);

  const stopPlayback = useCallback(() => {
    resetPlayback();
    setIsPlaying(false);
    setPlaybackMode("idle");
    setSelectedOccurrenceId(null);
    onAccentChange(false);
  }, [onAccentChange, resetPlayback]);

  /** Follow ordinary playback, highlighting every moment it passes. */
  const followSong = (preserveAccent = false) => {
    resetPlayback();
    setPlaybackMode("song");
    setSelectedOccurrenceId(null);
    if (!preserveAccent) onAccentChange(false);
    if (audioRef.current) stopMonitorRef.current = monitorPlayback(audioRef.current, setPlaybackTime);
  };

  useEffect(() => {
    if (song.status !== "analyzed" || !song.audioUrl) return;
    const audio = audioRef.current;
    const controller = new AbortController();
    const load = async (url: string) => {
      const response = await fetch(url, {
        signal: controller.signal,
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      if (!response.ok) throw new Error(`The wiki returned HTTP ${response.status}.`);
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      objectUrlRef.current = URL.createObjectURL(blob);
      setSource(objectUrlRef.current);
      setLoadState("ready");
    };
    load(song.audioUrl).catch(() => {
      if (controller.signal.aborted || !song.audioUrl) return;
      setSource(song.audioUrl);
      setLoadState("ready");
      setError("audioFetchFailed");
    });

    return () => {
      controller.abort();
      stopPlayback();
      stopAudio(audio);
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    };
  }, [audioRef, song.audioUrl, song.status, stopPlayback]);

  // Another progression may not list the selected moment.
  useEffect(() => {
    if (!selectedOccurrenceId || song.occurrences.some(({ id }) => id === selectedOccurrenceId)) return;
    stopPlayback();
    stopAudio(audioRef.current);
  }, [audioRef, selectedOccurrenceId, song.occurrences, stopPlayback]);

  const selectOccurrence = (occurrence: CatalogOccurrence) => {
    const audio = audioRef.current;
    if (!audio || !metadataReady) return;
    resetPlayback();
    const generation = playbackGenerationRef.current;
    selectionPauseRef.current = true;
    // Rewinding before the new seek can queue a stale seeking event that
    // arrives after playback starts and looks like native user input.
    audio.pause();
    setSelectedOccurrenceId(occurrence.id);
    setPlaybackMode("moment");
    setError(null);
    onAccentChange(false);
    try {
      if (audio.currentTime === occurrence.playbackStartSeconds) {
        programmaticSeekRef.current = null;
      } else {
        programmaticSeekRef.current = occurrence.playbackStartSeconds;
        audio.currentTime = occurrence.playbackStartSeconds;
      }
      const started = audio.play();
      stopMonitorRef.current = monitorPlayback(audio, (seconds) => {
        setPlaybackTime(seconds);
        if (seconds < occurrence.exactEndSeconds) return;
        // The recording plays on, now highlighting every moment it passes.
        programmaticSeekRef.current = null;
        setSelectedOccurrenceId(null);
        setPlaybackMode("song");
      });
      started.then(undefined, () => {
        if (playbackGenerationRef.current !== generation) return;
        stopPlayback();
        setError("playbackBlocked");
      });
      setIsPlaying(true);
    } catch {
      stopPlayback();
      setError("playbackStartFailed");
    }
  };

  const handleAudioError = () => {
    stopPlayback();
    if (!objectUrlRef.current) {
      setLoadState("error");
      setError("audioLoadFailed");
      return;
    }
    URL.revokeObjectURL(objectUrlRef.current);
    objectUrlRef.current = null;
    setMetadataReady(false);
    setSource(song.audioUrl ?? undefined);
    setError("blobDecodeFailed");
  };

  return {
    loadState,
    metadataReady,
    selectedOccurrenceId,
    playbackMode,
    isPlaying,
    playbackTime,
    error,
    selectOccurrence,
    clearMomentSelection: () => {
      if (!selectedOccurrenceId) return;
      if (isPlaying) followSong(true);
      else stopPlayback();
    },
    audioProps: {
      src: source,
      onLoadedMetadata: () => {
        capturePlaybackTime();
        setMetadataReady(true);
      },
      onError: handleAudioError,
      onPlay: () => {
        capturePlaybackTime();
        if (selectionPauseRef.current) {
          selectionPauseRef.current = false;
          setPlaybackMode("moment");
        } else if (playbackMode !== "song") {
          followSong();
        }
        setIsPlaying(true);
      },
      onPause: () => {
        capturePlaybackTime();
        if (selectionPauseRef.current) {
          // Switching moments. The play event that follows clears this guard.
          setPlaybackMode("idle");
          setIsPlaying(false);
        } else {
          stopPlayback();
        }
      },
      onEnded: stopPlayback,
      onSeeking: () => {
        capturePlaybackTime();
        const audio = audioRef.current;
        const programmaticSeek = programmaticSeekRef.current;
        if (
          audio
          && programmaticSeek !== null
          && Math.abs(audio.currentTime - programmaticSeek) <= programmaticSeekToleranceSeconds
        ) {
          programmaticSeekRef.current = null;
          return;
        }
        if (selectionPauseRef.current) return;
        if (!audio || audio.paused) {
          stopPlayback();
        } else if (playbackMode !== "song") {
          // A native seek ends moment playback but keeps ordinary song playback live.
          followSong();
        } else {
          // Native seeking during song playback should not stop its frame monitor.
          setSelectedOccurrenceId(null);
          onAccentChange(false);
        }
      },
      onTimeUpdate: capturePlaybackTime,
    },
  };
}
