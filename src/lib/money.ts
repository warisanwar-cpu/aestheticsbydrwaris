export const pkr = (amount: number) => `PKR ${amount.toLocaleString("en")}`;

export const METHODS = {
  cash: "Cash",
  card: "Card",
  bank: "Bank transfer",
  wallet: "JazzCash or Easypaisa",
  other: "Other",
} as const;
