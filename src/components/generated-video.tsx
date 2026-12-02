"use client";

import { useEffect, useImperativeHandle, useRef, type ComponentPropsWithRef } from "react";
import { pauseOtherGeneratedVideos } from "@/lib/video/playback";

type GeneratedVideoProps = ComponentPropsWithRef<"video"> & {
  exclusivePreview?: boolean;
};

/** Native video controls with shared, single-video playback across all creation surfaces. */
export function GeneratedVideo({ ref, src, exclusivePreview = false, onPlay, onPlaying, onPointerDown, onFocus, ...props }: GeneratedVideoProps) {
  const playerRef = useRef<HTMLVideoElement>(null);
  useImperativeHandle(ref, () => playerRef.current!, []);

  useEffect(() => {
    const player = playerRef.current;
    if (exclusivePreview && player) pauseOtherGeneratedVideos(player);
    return () => { player?.pause(); };
  }, [src, exclusivePreview]);

  return <video {...props} ref={playerRef} src={src} data-generated-video="true"
    onPlay={event => {
      // A queued play event may arrive after this player was already paused by another one.
      if (!event.currentTarget.paused) pauseOtherGeneratedVideos(event.currentTarget);
      onPlay?.(event);
    }}
    onPlaying={event => {
      if (!event.currentTarget.paused) pauseOtherGeneratedVideos(event.currentTarget);
      onPlaying?.(event);
    }}
    onPointerDown={event => { pauseOtherGeneratedVideos(event.currentTarget); onPointerDown?.(event); }}
    onFocus={event => { pauseOtherGeneratedVideos(event.currentTarget); onFocus?.(event); }}
  />;
}
