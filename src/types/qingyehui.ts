export type FeatureCard = {
  title: string;
  eyebrow: string;
  description: string;
  icon: "video" | "image" | "wand" | "sparkles";
};

export type FeedbackItem = {
  title: string;
  description: string;
  icon: string;
};

export type PricingPlan = {
  name: string;
  discount: string;
  audience: string;
  price: string;
  original: string;
  points: string;
  featured?: boolean;
};
