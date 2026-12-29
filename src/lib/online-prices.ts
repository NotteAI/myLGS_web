import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase/browser";

/** A row of online_prices (see sql/create_online_prices.sql). */
export interface OnlinePrice {
  id: number;
  /** platform_examples.id */
  example_id: number;
  retailer: string;
  price: number;
  url: string;
  /** YYYY-MM-DD */
  checked_on: string;
}

/** Recently checked retailer prices, cheapest first. The database leaves out old ones. */
export function useOnlinePrices(enabled: boolean) {
  return useQuery({
    queryKey: ["online-prices"],
    enabled,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("online_prices")
        .select("id, example_id, retailer, price, url, checked_on")
        .order("price")
        .order("retailer");
      if (error) throw error;
      return data as OnlinePrice[];
    },
  });
}
