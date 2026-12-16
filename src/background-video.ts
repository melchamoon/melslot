// Background clips own their element. Release its decoder before it leaves.
export function releaseVideo(video: HTMLVideoElement) {
  video.onplaying = video.onended = video.onerror = null;
  video.pause();
  video.removeAttribute("src");
  video.load();
  video.remove();
}
