import { CompareView } from "@/components/chat/compare-view";

export default async function ComparePage({ searchParams }: { searchParams: Promise<{ prompt?: string }> }) {
  const { prompt = "" } = await searchParams;
  return <CompareView prompt={prompt} initial={[]} />;
}
