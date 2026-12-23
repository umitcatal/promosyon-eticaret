import { SliderManager } from "@/components/admin/slider-manager";
import { SliderSettingsForm } from "@/components/admin/slider-settings-form";
import { db } from "@/lib/db";
import { readSliderSettings } from "@/lib/site-settings";
import { getAdminSiteId } from "@/lib/site-request";
import type { SliderItem } from "@/lib/types";

export const instant = false;

export const metadata = {
  title: "Slider",
};

export default async function AdminSliderPage() {
  const siteId = await getAdminSiteId();
  const slides = db
    .prepare(
      "SELECT id, image_url, title, subtitle, link, effect, overlay, sort_order, active FROM slider WHERE site_id = ? ORDER BY sort_order, id"
    )
    .all(siteId) as SliderItem[];
  const settings = readSliderSettings(siteId);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-zinc-900">Ana Sayfa Slider</h2>
        <p className="text-sm text-zinc-500">
          {slides.length} görsel • Görsel yoksa ana sayfada varsayılan kapak
          gösterilir
        </p>
      </div>

      <SliderSettingsForm settings={settings} />
      <SliderManager slides={slides} />
    </div>
  );
}
