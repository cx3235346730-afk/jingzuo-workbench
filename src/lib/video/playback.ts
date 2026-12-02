const generatedVideoSelector = "video[data-generated-video]";

/** Pause other creation players without resetting their position or touching ambient videos. */
export function pauseOtherGeneratedVideos(
  active: HTMLVideoElement | null = null,
  root = active?.ownerDocument ?? (typeof document !== "undefined" ? document : undefined),
) {
  root?.querySelectorAll<HTMLVideoElement>(generatedVideoSelector).forEach(video => {
    if (video !== active && !video.paused) video.pause();
  });
}
