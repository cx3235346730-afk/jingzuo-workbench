export function stripVideoProviderLinks(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripVideoProviderLinks);
  if (!value || typeof value !== "object") return value;

  return Object.fromEntries(
    Object.entries(value).flatMap(([key, item]) => (
      key === "libtvProjectUrl" ? [] : [[key, stripVideoProviderLinks(item)]]
    )),
  );
}
