import { notFound, permanentRedirect } from "next/navigation";

/** Posts used to live at /blog/<slug>. They're at /<slug> now, so old links and bookmarks move there. */
export default async function OldPostAddress({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug.toLowerCase();
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) notFound();
  permanentRedirect(`/${slug}`);
}
