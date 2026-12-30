/** Display names for the category keys set by the scraper (ingest/src/tracker/domain/classification.py). Unknown keys show as-is. */
export const CATEGORY_LABELS: Record<string, string> = {
  apparel: "Apparel",
  shoes: "Shoes",
  accessories: "Accessories",
  beauty: "Beauty",
  home: "Home",
  kids: "Kids",
  gifts: "Gifts & flowers",
  travel: "Travel",
  food: "Food",
  entertainment: "Entertainment",
  pets: "Pets",
  electronics: "Electronics",
  health: "Health",
  auto: "Auto",
  services: "Services",
  new: "New arrivals",
};

export function categoryLabel(key: string): string {
  return CATEGORY_LABELS[key] ?? key;
}

