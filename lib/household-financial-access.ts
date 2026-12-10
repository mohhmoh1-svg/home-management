import "server-only";
import { readOAuthSession } from "./oauth-session";
import { createClient } from "./supabase-server";

export async function requireHouseholdFinancialAccess() {
  const session = await readOAuthSession();

  let user;
  let access;

  if (session) {
    user = session.user;
    access = session.access;
  } else {
    const supabase = await createClient();

    const auth = await supabase.auth.getUser();

    if (auth.error || !auth.data.user) {
      throw new Error("Financial authentication required");
    }

    user = auth.data.user;

    const result = await supabase.rpc(
      "get_my_system_access"
    );

    if (result.error) {
      throw new Error("Financial authorization failed");
    }

    access = result.data;
  }

  if (
    access?.success !== true ||
    access?.general_manager !== true ||
    access?.user_id !== user?.id
  ) {
    throw new Error("Household financial access denied");
  }

  const actorId = user.id;

  if (
    typeof actorId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(actorId)
  ) {
    throw new Error("Invalid financial actor identity");
  }

  return Object.freeze({
    actorId,
    role: "general_manager" as const,
    system: "household" as const,
  });
}
