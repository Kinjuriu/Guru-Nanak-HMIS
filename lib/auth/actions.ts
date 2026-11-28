"use server";

import { redirect } from "next/navigation";
import { isAuthApiError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { homeForRole } from "./roles";
import { fetchStaffProfile } from "./session";

export type SignInState = { error: "invalid" | "noAccess" | "unexpected" } | undefined;

export async function signIn(_previous: SignInState, formData: FormData): Promise<SignInState> {
  const email = formData.get("email");
  const password = formData.get("password");
  if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
    return { error: "invalid" };
  }

  let destination: string;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      return { error: isAuthApiError(error) && error.code === "invalid_credentials" ? "invalid" : "unexpected" };
    }
    const profile = await fetchStaffProfile(supabase, data.user.id);
    if (!profile) {
      await supabase.auth.signOut();
      return { error: "noAccess" };
    }
    destination = homeForRole(profile.role);
  } catch (error) {
    console.error("Sign-in failed:", error instanceof Error ? error.message : "unknown error");
    return { error: "unexpected" };
  }
  redirect(destination);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
