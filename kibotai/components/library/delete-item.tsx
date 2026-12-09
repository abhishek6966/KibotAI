"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function DeleteLibraryItem({ id }: { id: string }) {
  const router = useRouter();
  return (
    <Button variant="ghost" size="sm" onClick={async () => {
      if (!confirm("Remove this from the library?")) return;
      const response = await fetch(`/api/library/${id}`, { method: "DELETE" });
      if (!response.ok) return;
      router.refresh();
    }}>Remove</Button>
  );
}
