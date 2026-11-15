import { z } from "zod";
import { rowsToXlsx, type SheetCell } from "@/lib/sheets/xlsx";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { auditSkills, skillsForRequest } from "@/lib/skills/apply";

const schema = z.object({
  rows: z.array(z.array(z.union([z.string(), z.number()]))).min(1).max(200),
});

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const body = schema.parse(await request.json());
    const routed = skillsForRequest(request, "sheets", JSON.stringify(body.rows[0] ?? []));
    void auditSkills(user.id, "sheets", routed.skills.map((skill) => skill.id));
    const bytes = await rowsToXlsx(body.rows as SheetCell[][]);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": "attachment; filename=kibotai.xlsx",
        "x-kibotai-skills": JSON.stringify(routed.chips),
      },
    });
  } catch (error) {
    return fail(error);
  }
}
