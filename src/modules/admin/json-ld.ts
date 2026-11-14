/** Parse optional custom schema from an editor: a JSON-LD object or array, with or without its <script> wrapper. */
export function parseJsonLd(raw: string): { ok: true; value: unknown } | { ok: false; error: string } {
  const text = raw.trim().replace(/^<script[^>]*>/i, "").replace(/<\/script>$/i, "").trim();
  if (!text) return { ok: true, value: null };
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, error: "This is not valid JSON. Check the commas, quotes and brackets." };
  }
  const items = Array.isArray(value) ? value : [value];
  if (!items.length || items.some((x) => !x || typeof x !== "object" || Array.isArray(x) || !("@type" in x))) {
    return { ok: false, error: "Each schema object needs an \"@type\", for example \"HowTo\"." };
  }
  return { ok: true, value };
}
