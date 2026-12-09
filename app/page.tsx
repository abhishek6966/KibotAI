import { cookies } from "next/headers";
import { Landing } from "@/components/marketing/landing";
import { loadPublicModels } from "@/lib/catalog/public-models";

export const dynamic = "force-dynamic";

export default async function Page() {
  const models = await loadPublicModels();
  const desktop = process.env.KIBOTAI_DESKTOP === "1";
  const signedIn = Boolean((await cookies()).get("kibotai_session")?.value);
  const intoApp = desktop || signedIn;
  return <Landing models={models} loginHref={intoApp ? "/home" : "/login"} startHref={intoApp ? "/home" : "/signup"} />;
}
