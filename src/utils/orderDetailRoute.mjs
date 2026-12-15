export function decodeOrderNumberParam(value) {
  if (typeof value !== "string") return "";

  // The App Router can expose the URL-encoded segment through useParams.
  // Detail API clients expect the original order number.
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
