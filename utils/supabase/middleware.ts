import {createServerClient} from "@supabase/ssr"
import {NextResponse, type NextRequest} from "next/server"
import {publicConfig} from "./config"

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({request})
  if (!request.cookies.getAll().some(c => /^sb-.*-auth-token(\.\d+)?$/.test(c.name))) return response
  const {url,key} = publicConfig()
  const supabase = createServerClient(url,key,{
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(values) {
        for (const {name,value} of values) request.cookies.set(name,value)
        response = NextResponse.next({request})
        for (const {name,value,options} of values) response.cookies.set(name,value,options)
        response.headers.set("Cache-Control","private, no-store")
      }
    }
  })
  await supabase.auth.getClaims()
  return response
}
