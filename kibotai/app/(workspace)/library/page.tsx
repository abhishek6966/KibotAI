import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { DeleteLibraryItem } from "@/components/library/delete-item";

export default async function LibraryPage() {
  const user = await requireUser();
  const items = await prisma.libraryItem.findMany({ where: { userId: user.id }, orderBy: { activityAt: "desc" } });
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-medium">Library</h1>
          <p className="text-muted">Everything this workspace has made.</p>
        </div>
        <Link href="/library/images" className="text-sm underline">Compare images</Link>
      </div>
      {items.length === 0 ? <p className="mt-8 text-sm text-muted">Nothing saved yet. A deck, site, image, or document will show up here.</p> : null}
      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {items.map((item) => (
          <article key={item.id} className="overflow-hidden rounded-[20px] border border-line bg-surface">
            <Link href={item.href}>
              {item.preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.preview} alt="" className="aspect-square w-full object-cover" />
              ) : <div className="flex aspect-square items-center justify-center bg-sidebar text-xs uppercase text-muted">{item.kind}</div>}
              <p className="truncate px-3 pt-3 text-sm">{item.title}</p>
            </Link>
            {item.sample ? <p className="px-3 pb-3 text-xs text-muted">Sample</p> : <div className="px-2 pb-2"><DeleteLibraryItem id={item.id} /></div>}
          </article>
        ))}
      </div>
    </div>
  );
}
