import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase/browser";

/** Values of platform_examples.platform (see sql/create_platform_examples.sql). */
export type ExampleGroup = "rimfire" | "handgun" | "shotgun" | "semiauto" | "pcc" | "bolt";

export interface PlatformExample {
  id: number;
  platform: ExampleGroup;
  name: string;
  tagline: string;
  why_good: string;
  good_to_know: string;
  legal_label: string | null;
  legal_note: string | null;
  gauges: number[] | null;
  search_term: string | null;
  image_url: string | null;
  image_credit: string | null;
}

/** Example models for every card. They're optional extras, so cards leave them out if this fails. */
export function usePlatformExamples() {
  return useQuery({
    queryKey: ["platform-examples"],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("platform_examples")
        .select(
          "id, platform, name, tagline, why_good, good_to_know, legal_label, legal_note, gauges, search_term, image_url, image_credit"
        )
        .eq("active", true)
        .order("sort_order")
        .order("name");
      if (error) throw error;
      return data as PlatformExample[];
    },
  });
}
