export const SEARCH_RANKING_CONFIG = Object.freeze({
  version: "2026.1",
  maxQueryLength: 100,
  autocompleteDelayMs: 150,
  autocompleteMinChars: 2,
  paidPlacementAllowed: false,
  factors: [
    {
      id: "text_match",
      order: 1,
      weightPercent: 45,
      title: "Text & Model Number Match",
      plainExplanation:
        "How closely the product matches the words you searched. Exact model numbers and SKUs match first, followed by the product title, brand, category, key features and specifications, and finally the full description.",
      fieldWeights: {
        exactModel: 120,
        title: 45,
        brand: 30,
        category: 24,
        keyFeaturesAndSpecs: 18,
        description: 8,
      },
    },
    {
      id: "query_entity_match",
      order: 2,
      weightPercent: 25,
      title: "Recognized Brand, Category & Specifications",
      plainExplanation:
        "When your search includes a known brand, product category, or technical rating (such as 16S, LiFePO4, 24V, or 2600 mAh / 2.6Ah), products matching those exact specifications rank higher without hiding other results.",
      weightPoints: 25,
    },
    {
      id: "stock_availability",
      order: 3,
      weightPercent: 15,
      title: "In-Stock Availability",
      plainExplanation:
        "Products currently in stock and ready to dispatch rank above out-of-stock listings so you find buyable items first.",
      weightPoints: 15,
    },
    {
      id: "listing_quality",
      order: 4,
      weightPercent: 10,
      title: "Listing Completeness & Verified Specs",
      plainExplanation:
        "Listings with verified technical specifications, high-resolution product photos, and complete specifications rank ahead of incomplete listings.",
      weightPoints: 10,
    },
    {
      id: "popularity_30d",
      order: 5,
      weightPercent: 5,
      title: "30-Day Shopper Interest",
      plainExplanation:
        "Aggregate anonymous product views and add-to-cart actions over the last 30 days help surface reliably useful items. No personal browsing profiles are used.",
      weightPoints: 5,
    },
  ],
});

export const SEARCH_STOP_WORDS = new Set([
  "price",
  "prices",
  "buy",
  "online",
  "best",
  "in",
  "india",
  "for",
  "with",
  "and",
  "the",
  "of",
  "rate",
  "cost",
]);
