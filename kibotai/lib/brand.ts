/** Rename the product here. Visible copy should read from this object. */
export const brand = {
  name: "KibotAI",
  routerName: "Northstar",
  routerTagline: "picks the best model for your task",
  mark: "K",
  madeWith: "Made with KibotAI",
} as const;

export type Brand = typeof brand;
