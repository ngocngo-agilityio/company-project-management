import { useQuery } from "@tanstack/react-query";
import { ALL_PEOPLE_QUERY_KEY } from "../constants";
import { fetchAllPeople } from "./client";

/** Everyone, deactivated people included. Super Admin only: pass `enabled: false` for anyone else. */
export function useAllPeople(enabled = true) {
  return useQuery({ queryKey: ALL_PEOPLE_QUERY_KEY, queryFn: fetchAllPeople, enabled });
}
