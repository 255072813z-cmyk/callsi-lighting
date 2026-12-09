export type ImageFile = { w: number; h: number; path: string };

export type SeriesImage = {
  key: string;
  role: "product" | "detail" | "dimension-drawing" | "cct-swatch" | string;
  presentation: "cutout" | "studio-frame" | string;
  width: number;
  height: number;
  label: string | null;
  files: ImageFile[];
};

export type Spec = { key: string; label: string; value: string };

export type Variant = { id: string; model: string; specs: Record<string, string> };

export type Series = {
  id: string;
  brand: string;
  section: string;
  productType: "luminaire" | "power-supply" | "controller" | string;
  name: string;
  models: string[];
  description: string | null;
  features: string[];
  specs: Spec[];
  powerOptions: string[] | null;
  variants: Variant[];
  images: SeriesImage[];
  patent: { label: string; number: string } | null;
  catalogPage: { pageId: string; printed: string };
};

export type Category = { name: string; blurb: string | null; page: string };

export type Section = { slug: string; title: string; order: number; categories: Category[] };

/** Ready-to-render picture: URLs already resolved against the asset base. */
export type Pic = { src: string; srcSet: string; width: number; height: number; cutout: boolean; alt: string };

/** Compact series record for client components (filters, spec list). */
export type SeriesCard = {
  id: string;
  name: string;
  section: string;
  sectionTitle: string;
  category: string;
  productType: string;
  models: string[];
  ip: string | null;
  voltages: string[];
  controls: string[];
  powerRange: string | null;
  variants: { id: string; model: string; summary: string }[];
  powerOptions: string[] | null;
  pic: Pic | null;
  patent: boolean;
};
