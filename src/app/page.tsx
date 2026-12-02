import { StudioWorkspace } from "@/components/studio-workspace";
import { headers } from "next/headers";
import { isOfficeWebsiteHost } from "@/lib/chuhaijiang/office";
import { CinematicHome } from "@/components/cinematic-home";

type HomeProps = { searchParams?: Promise<Record<string, string | string[] | undefined>> };
export default async function Home({ searchParams }: HomeProps) {
  const params = searchParams ? await searchParams : {};
  if (!params.newChat && !params.view) return <CinematicHome />;
  const initialView = params.newChat ? "chat" : typeof params.view === "string" ? params.view : "home";
  return <StudioWorkspace initialView={initialView} officeWebsite={isOfficeWebsiteHost((await headers()).get("host"))} />;
}
