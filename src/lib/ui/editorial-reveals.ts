/** One-time, progressive-enhancement reveals. Content is visible without JS. */
export function initEditorialReveals(root: HTMLElement) {
  const targets = [...root.querySelectorAll<HTMLElement>("[data-reveal]")];
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let observer: IntersectionObserver | undefined;
  const show = (element: HTMLElement) => {
    element.dataset.revealState = "shown";
    observer?.unobserve(element);
  };
  const setup = () => {
    observer?.disconnect();
    if (reducedMotion.matches || !("IntersectionObserver" in window)) {
      targets.forEach(show);
      return;
    }
    observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) show(entry.target as HTMLElement);
      });
    }, { rootMargin: "0px 0px -24px 0px", threshold: 0 });
    targets.forEach(element => {
      if (element.dataset.revealState === "shown") return;
      // Hash targets and already-visible content must not flash or be hidden.
      if (element.getBoundingClientRect().top < window.innerHeight - 24) show(element);
      else {
        element.dataset.revealState = "pending";
        observer?.observe(element);
      }
    });
  };
  const onFocus = (event: FocusEvent) => {
    if (!(event.target instanceof HTMLElement)) return;
    let element: HTMLElement | null = event.target;
    while (element && root.contains(element)) {
      if (element.dataset.revealState === "pending") show(element);
      element = element.parentElement;
    }
  };
  setup();
  root.addEventListener("focusin", onFocus);
  reducedMotion.addEventListener("change", setup);
  return () => {
    observer?.disconnect();
    root.removeEventListener("focusin", onFocus);
    reducedMotion.removeEventListener("change", setup);
    targets.forEach(element => { delete element.dataset.revealState; });
  };
}
