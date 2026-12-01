import { MediaLibrary } from "@/components/admin/media-library";
import { serviceClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/modules/auth/guard";

export default async function MediaPage() {
  await requireAdmin("content");
  const { data } = await serviceClient().from("media_assets").select("id, url, alt, width, height, bytes, created_at").order("created_at", { ascending: false }).limit(200);
  return <MediaLibrary items={data ?? []} />;
}
