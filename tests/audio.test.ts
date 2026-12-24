import { describe, expect, it, vi } from "vitest";
import { monitorPlayback, stopAudio } from "../src/audio";

describe("moment audio helpers", () => {
  it("stops and rewinds an existing audio element when switching selections", () => {
    const audio = { pause: vi.fn(), currentTime: 12 } as unknown as HTMLAudioElement;
    stopAudio(audio);
    expect(audio.pause).toHaveBeenCalledOnce();
    expect(audio.currentTime).toBe(0);
  });

  it("formats rounded moment boundaries without rolling 59.96 seconds into 60", async () => {
    const { formatSeconds } = await import("../src/format");
    expect(formatSeconds(59.96)).toBe("1:00.0");
    expect(formatSeconds(0)).toBe("0:00.0");
  });

  it("also reports from a media timeupdate when animation frames are unavailable", () => {
    vi.spyOn(window, "requestAnimationFrame").mockReturnValue(1);
    const audio = document.createElement("audio");
    const positionChanged = vi.fn();
    const cleanup = monitorPlayback(audio, positionChanged);

    audio.currentTime = 2;
    audio.dispatchEvent(new Event("timeupdate"));
    expect(positionChanged).toHaveBeenLastCalledWith(2);

    cleanup();
    audio.currentTime = 3;
    audio.dispatchEvent(new Event("timeupdate"));
    expect(positionChanged).toHaveBeenLastCalledWith(2);
  });

  it("reports frame-level playback positions for synchronized highlighting", () => {
    let frame: FrameRequestCallback | undefined;
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      frame = callback;
      return 1;
    });
    const audio = document.createElement("audio");
    audio.currentTime = 1;
    const positionChanged = vi.fn();
    const cleanup = monitorPlayback(audio, positionChanged);

    expect(positionChanged).toHaveBeenLastCalledWith(1);
    audio.currentTime = 1.25;
    frame?.(0);
    expect(positionChanged).toHaveBeenLastCalledWith(1.25);

    cleanup();
  });
});
