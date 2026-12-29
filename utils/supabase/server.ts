import {createServerClient} from "@supabase/ssr"
import type {cookies} from "next/headers"
import {publicConfig} from "./config"

export function createClient(store: Awaited<ReturnType<typeof cookies>>) {
  const {url,key} = publicConfig()
  return createServerClient(url,key,{
    cookies: {
      getAll: () => store.getAll(),
      setAll(values) {
        try {
          for (const {name,value,options} of values) store.set(name,value,options)
        } catch {
          // Server components are read-only. Middleware persists refreshed cookies.
        }
      }
    }
  })
}
