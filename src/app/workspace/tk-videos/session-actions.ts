"use server";

import { redirect } from "next/navigation";
import { tkSession } from "@/server/lib/tk-video/auth";

const desk = "/workspace/tk-videos";

export async function signIn(form: FormData) {
  const client = process.env.TK_SUPABASE_URL && await tkSession();
  const email = form.get("email"), password = form.get("password");
  if (!client || typeof email !== "string" || typeof password !== "string" || email.length > 320 || password.length > 4096)
    redirect(desk+"?login=invalid");
  const {error} = await client.auth.signInWithPassword({email:email.trim(),password});
  if (error) redirect(desk+(error.status === 400 ? "?login=invalid" : "?login=unavailable"));
  redirect(desk);
}

export async function signOut() {
  if (process.env.TK_SUPABASE_URL) {
    const client = await tkSession();
    await client?.auth.signOut({scope:"local"});
  }
  redirect(desk);
}
