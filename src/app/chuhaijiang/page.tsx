import { ChuhaijiangWorkbench } from "@/components/chuhaijiang/workbench";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isOfficeWebsiteHost } from "@/lib/chuhaijiang/office";

export const metadata = { title: "出海匠" };

export default async function ChuhaijiangPage() {
  if (isOfficeWebsiteHost((await headers()).get("host"))) redirect("/?view=chuhaijiang&workspace=1");
  return <main><ChuhaijiangWorkbench /></main>;
}
