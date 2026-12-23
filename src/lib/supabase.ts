import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

/** 환경변수가 아직 없으면 null. createClient가 잘못된 주소에 예외를 던져 빌드까지 막는 것을 피한다. */
export const supabase =
  /^https?:\/\//.test(url) && anonKey ? createClient(url, anonKey, { auth: { persistSession: false } }) : null;
