export interface SubServiceData {
  id: string;
  title: string;
  tagline: string;
  image: string;
  iconName: string;
  description: string;
  features?: string[];
  longDescription?: string;
  benefits?: string[];
  process?: { title: string; desc: string }[];
}

export interface ServiceData {
  id: string;
  iconName: string;
  title: string;
  desc: string;
  benefit: string;
  example: string;
  image: string;
  details: {
    extendedDesc: string;
    features: string[];
    visualMetaphor: string;
  };
  subServices?: SubServiceData[];
}
