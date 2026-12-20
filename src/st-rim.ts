// Keep the reflection on the stationary glass, independent of the moving art.
export function mountRim(layer: HTMLElement) {
  const rim = document.createElement("i");
  rim.className = "st-rim";
  rim.setAttribute("aria-hidden", "true");
  const mirror = document.createElement("span");
  rim.append(mirror);
  layer.append(rim);
  return () =>
    mirror.animate(
      [{ backgroundPosition: "150% 0" }, { backgroundPosition: "-50% 0" }],
      {
        id: "st-reflection",
        duration: 880,
        easing: "cubic-bezier(.22,.55,.34,1)",
      },
    );
}
