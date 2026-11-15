import { Landing } from "@/components/marketing/landing";
import { loadPublicModels } from "@/lib/catalog/public-models";

export const dynamic = "force-dynamic";

export default async function Page() {
  const models = await loadPublicModels();
  return <Landing models={models} />;
}
