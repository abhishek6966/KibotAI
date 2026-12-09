import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";

export default async function ImagePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const item = await prisma.libraryItem.findFirst({ where: { userId: user.id, OR: [{ id }, { refId: id }] } });
  if (!item) notFound();
  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <Link href="/images" className="text-sm">Back</Link>
      <h1 className="mt-3 text-2xl font-medium">{item.title}</h1>
      <div className="group relative mt-4 overflow-hidden rounded-[24px] bg-sidebar">
        {item.preview ? (
          // User and sample media are served from our own routes.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.preview} alt={item.title} className="max-h-[70vh] w-full object-contain" />
        ) : null}
        <div className="absolute right-3 top-3 flex gap-2">
          <Link href={`/images/${item.id}/edit`} className="rounded-full bg-black/75 px-3 py-2 text-sm text-white">Edit</Link>
          {item.preview ? <a href={item.preview} download className="rounded-full bg-black/75 px-3 py-2 text-sm text-white">Download</a> : null}
        </div>
      </div>
    </div>
  );
}
