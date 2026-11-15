import { WebsiteHome } from "@/components/studios/website-studio";

export default async function WebsitesPage({ searchParams }: { searchParams: Promise<{ prompt?: string }> }) {
  const { prompt } = await searchParams;
  return <WebsiteHome prompt={prompt} />;
}
