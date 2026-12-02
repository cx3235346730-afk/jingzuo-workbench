import Link from "next/link";
import type { Metadata } from "next";
import { allowedMember, tkSession } from "@/server/lib/tk-video/auth";
import { signIn, signOut } from "./session-actions";
import { TkVideoDesk } from "@/components/tk-video-desk";
import { browserDeskEnabled } from "@/lib/tk-browser-session";

export const metadata: Metadata = {title:"Symphony 商家视频"};
export const dynamic = "force-dynamic";
export default async function SellerVideosPage({searchParams}:{searchParams: Promise<{login?:string}>}) {
  const browserDesk = browserDeskEnabled();
  const client = browserDesk ? null : await tkSession();
  const user = client ? (await client.auth.getUser()).data.user : null;
  const permitted = user && allowedMember(user.id);
  const scoped = Boolean(process.env.TK_SUPABASE_URL);
  const login = (await searchParams).login;
  return <main className="min-h-screen bg-background px-5 py-8 text-foreground sm:px-10">
    <div className="mx-auto max-w-6xl space-y-6">
      <Link href="/?view=home&workspace=1" className="text-sm text-muted-foreground hover:underline">← 返回内部工作台</Link>
      <h1 className="text-2xl font-semibold">Symphony 商家视频</h1>
      {browserDesk || permitted ? <TkVideoDesk/> : <div className="rounded-xl border border-border p-5 text-sm">
        {!client ? "此站尚未配置 Supabase 登录和任务数据库。" : user ? "此账户尚未获准使用商家视频工作台。" : scoped ?
          <form action={signIn} className="grid max-w-sm gap-4">
            <h2 className="font-semibold">登录商家视频工作台</h2>
            <label>邮箱<input className="mt-1 block w-full rounded-md border bg-background px-3 py-2" name="email" type="email" autoComplete="username" required/></label>
            <label>密码<input className="mt-1 block w-full rounded-md border bg-background px-3 py-2" name="password" type="password" autoComplete="current-password" required/></label>
            {login && <p role="alert">{login === "invalid" ? "邮箱或密码有误。" : "登录服务暂时不可用，请稍后再试。"}</p>}
            <button className="justify-self-start rounded-md border px-4 py-2" type="submit">登录</button>
          </form> :
          <Link href="/login?next=/workspace/tk-videos" className="underline">登录后查看我的商家视频任务</Link>}
      </div>}
      {scoped && user && <form action={signOut}><button className="text-sm text-muted-foreground underline">退出登录</button></form>}
    </div>
  </main>;
}
