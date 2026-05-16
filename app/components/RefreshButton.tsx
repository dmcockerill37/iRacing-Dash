"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";

export default function RefreshButton() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleRefresh() {
    startTransition(() => {
      router.refresh();
      toast.success("Refreshing iRacing data");
    });
  }

  return (
    <button
      type="button"
      onClick={handleRefresh}
      disabled={isPending}
      title="Refresh data"
      aria-busy={isPending}
      className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-full border border-white/15 bg-[#DF4601] px-4 py-2.5 text-white text-[13px] font-semibold shadow-2xl shadow-[#DF4601]/25 hover:bg-[#f05a13] active:scale-95 transition-all disabled:opacity-80 disabled:pointer-events-none max-[480px]:bottom-[max(1.25rem,env(safe-area-inset-bottom,0px))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0D0D0D]"
    >
      <RefreshCw className={`h-4 w-4 ${isPending ? "animate-spin" : ""}`} aria-hidden />
      {isPending ? "Refreshing…" : "Refresh"}
    </button>
  );
}
