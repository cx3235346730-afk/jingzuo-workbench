import { Sparkles } from "lucide-react";

export default function Loading() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f7f8fa] px-6 text-[#17191d] dark:bg-[#171717] dark:text-[#f3f3f3]">
      <div className="w-full max-w-sm text-center">
        <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#17191d] text-white shadow-lg dark:bg-white dark:text-[#171717]">
          <Sparkles className="h-5 w-5 animate-pulse" />
        </span>
        <p className="mt-5 text-sm font-semibold">正在打开内部工作台</p>
        <div className="mx-auto mt-4 h-1.5 max-w-44 overflow-hidden rounded-full bg-black/8 dark:bg-white/10">
          <span className="qyh-loading-bar block h-full w-2/5 rounded-full bg-[#3978f6]" />
        </div>
      </div>
    </main>
  );
}
