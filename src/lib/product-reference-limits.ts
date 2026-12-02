/** User-confirmed composer limit; shared with the script API to prevent drift. */
export const PRODUCT_REFERENCE_MAX_COUNT = 20;
export const PRODUCT_REFERENCE_SOURCE_MAX_BYTES = 50 * 1024 * 1024;
export const PRODUCT_REFERENCE_MAX_BYTES = 3 * 1024 * 1024;
// Twenty prepared images consume at most 60 MiB, leaving room below this cap.
export const PRODUCT_REFERENCE_TOTAL_MAX_BYTES = 64 * 1024 * 1024;
export const PRODUCT_REFERENCE_REQUEST_MAX_BYTES = Math.ceil(PRODUCT_REFERENCE_TOTAL_MAX_BYTES * 4 / 3) + 100_000;
