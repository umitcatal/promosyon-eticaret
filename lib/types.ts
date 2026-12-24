export type Category = {
  id: number;
  parent_id: number | null;
  name: string;
  slug: string;
  image_url: string | null;
  sort_order: number;
  active: number;
  show_on_home: number;
  meta_title: string | null;
  meta_description: string | null;
};

export type ProductRow = {
  id: number;
  code: string;
  name: string;
  slug: string;
  description: string | null;
  tags: string | null;
  baski_fiyatlari: string | null;
  images: string;
  primary_image: string | null;
  category_id: number | null;
  is_featured: number;
  is_hidden: number;
  active: number;
  source: string;
  updated_at: string;
  meta_title: string | null;
  meta_description: string | null;
};

export type VariantRow = {
  id: number;
  product_id: number;
  attr_group: string | null;
  attr_name: string | null;
  images: string;
  price: number | null;
  net_price: number | null;
  discount: number | null;
  base_price: number | null;
  source_price: number | null;
  discount_rule_id: number | null;
  profit_rule_id: number | null;
  stock: number | null;
  price_updated_at: string | null;
  price_source: string | null;
  is_hidden: number;
  active: number;
  source: string;
  updated_at: string;
};

export type ProductListItem = ProductRow & {
  image: string | null;
  min_price: number | null;
  max_price: number | null;
  min_base_price: number | null;
  max_base_price: number | null;
  variant_count: number;
};

export type CategoryNode = Category & { children: CategoryNode[] };

export type Collection = {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  meta_title: string | null;
  meta_description: string | null;
  active: number;
  include_children: number;
  created_at: string;
  updated_at: string;
};

export type CollectionSummary = Collection & {
  manual_count: number;
  category_count: number;
};

export type CollectionProductOption = {
  id: number;
  code: string;
  name: string;
  slug: string;
};

export type CategoryOption = {
  id: number;
  name: string;
  parent_id: number | null;
  active: number;
  sort_order: number;
};

export type ProductOption = {
  id: number;
  code: string;
  name: string;
};

export type CategoryTreeItem = Category & {
  children: CategoryTreeItem[];
  product_count: number;
};

export type SliderEffect =
  | "zoom-in"
  | "zoom-out"
  | "pan-left"
  | "pan-right"
  | "diagonal-zoom"
  | "rotate-zoom"
  | "parallax"
  | "hover-zoom"
  | "none";

export type SliderOverlay = "none" | "vignette" | "gradient" | "grain";

export type SliderTransition = "slide" | "fade" | "wipe" | "zoom";

export type SliderSpeed = "slow" | "normal" | "fast";

export type SliderSettings = {
  transition: SliderTransition;
  speed: SliderSpeed;
};

export type SliderItem = {
  id: number;
  image_url: string;
  title: string | null;
  subtitle: string | null;
  link: string | null;
  effect: SliderEffect;
  overlay: SliderOverlay;
  sort_order: number;
  active: number;
};

export type ClientReference = {
  id: number;
  image_url: string;
  name: string | null;
  sort_order: number;
  active: number;
  created_at: string;
  updated_at: string;
};

export type Page = {
  id: number;
  slug: string;
  title: string;
  content: string;
  meta_title: string | null;
  meta_description: string | null;
  active: number;
  created_at: string;
  updated_at: string;
};

export type MenuItemType = "link" | "page" | "categories";

export type MenuItem = {
  id: number;
  label: string;
  type: MenuItemType;
  href: string | null;
  page_id: number | null;
  group_id: number | null;
  open_in_new_tab: number;
  sort_order: number;
  active: number;
};

export type MenuNavItem = {
  id: number;
  label: string;
  type: MenuItemType;
  href: string;
  open_in_new_tab: boolean;
};

export type FooterMenuGroup = {
  id: number;
  title: string;
  items: MenuNavItem[];
};

export type HomeWidgetType =
  | "slider"
  | "categories"
  | "featured_products"
  | "process"
  | "new_products"
  | "banner"
  | "collection"
  | "recently_viewed"
  | "references"
  | "seo_text";

export type HomeWidgetBannerLayout = 1 | 2 | 3;

export type HomeBannerAspect = "wide" | "standard" | "square";

export type HomeBannerWidth = "container" | "full";

export type HomeProcessStep = {
  title: string;
  description: string;
};

export type HomeSeoTextConfig = {
  content: string;
  collapsedByDefault: boolean;
  /** Collapsed viewport height in rem. */
  collapsedHeight: number;
};

export type CollectionSlideStep = "page" | "item";

export type CarouselStyleConfig = {
  perViewDesktop: 4 | 5 | 6;
  perViewMobile: 1 | 2 | 3;
  mobileLayout: "slider" | "grid";
  autoplay: boolean;
  autoplayInterval: number;
  slideStep: CollectionSlideStep;
};

export type CollectionWidgetConfig = CarouselStyleConfig & {
  collectionId: number;
};

export type HomeReferencesRows = 1 | 2 | 3 | 4;

export type HomeReferencesSpeed = "slow" | "normal" | "fast";

export type HomeReferencesConfig = {
  rows: HomeReferencesRows;
  speed: HomeReferencesSpeed;
};

export type HomeWidgetConfig = {
  steps?: HomeProcessStep[];
  seo?: HomeSeoTextConfig;
  collection?: CollectionWidgetConfig;
  recentlyViewed?: CarouselStyleConfig;
  references?: HomeReferencesConfig;
};

export type HomeWidgetBanner = {
  id: number;
  widget_id: number;
  image_url: string;
  alt_text: string | null;
  link: string | null;
  open_in_new_tab: number;
  sort_order: number;
  active: number;
};

export type HomeWidget = {
  id: number;
  type: HomeWidgetType;
  eyebrow: string | null;
  title: string | null;
  subtitle: string | null;
  link: string | null;
  link_label: string | null;
  banner_layout: HomeWidgetBannerLayout;
  aspect: HomeBannerAspect;
  banner_width: HomeBannerWidth;
  item_limit: number;
  config: HomeWidgetConfig;
  sort_order: number;
  active: number;
  created_at: string;
  updated_at: string;
};

export type HomeWidgetWithBanners = HomeWidget & {
  banners: HomeWidgetBanner[];
};

export type HomeWidgetRow = Omit<
  HomeWidget,
  "type" | "banner_layout" | "aspect" | "banner_width" | "config"
> & {
  type: string;
  banner_layout: number;
  aspect: string;
  banner_width: string;
  config: string;
};

export type SearchProductItem = {
  id: number;
  code: string;
  name: string;
  slug: string;
  image: string | null;
  min_price: number | null;
  max_price: number | null;
  min_base_price: number | null;
  max_base_price: number | null;
};

export type SearchCategoryItem = {
  id: number;
  name: string;
  slug: string;
  parent_name: string | null;
};

export type SearchTypeaheadResult = {
  query: string;
  products: SearchProductItem[];
  productTotal: number;
  categories: SearchCategoryItem[];
};
