"use client";

import { useEffect, useState } from "react";
import { Command } from "cmdk";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  Car,
  Clock3,
  Gauge,
  History,
  RefreshCw,
  Search,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";
import { dashboardHref, type DashboardTabId } from "@/lib/dashboard-url";

const sections = [
  { label: "Overview", value: "overview", icon: Gauge },
  { label: "Tracks", value: "tracks", icon: Trophy },
  { label: "Cars", value: "cars", icon: Car },
  { label: "Series", value: "series", icon: BarChart3 },
  { label: "Last sessions", value: "last-sessions", icon: Clock3 },
  { label: "Search & filters", value: "explorer", icon: Search },
];

const categories = ["Oval", "Sports Car", "Formula Car", "Dirt Oval", "Dirt Road"];

export default function DashboardCommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((current) => !current);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function run(command: () => void) {
    setOpen(false);
    command();
  }

  return (
    <Command.Dialog
      open={open}
      onOpenChange={setOpen}
      label="Dashboard command menu"
      className="fixed left-1/2 top-[18vh] z-50 w-[min(640px,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden rounded-2xl border border-white/10 bg-[#101010]/95 shadow-2xl shadow-black/60 backdrop-blur-xl"
      overlayClassName="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm"
    >
      <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
        <Search className="h-4 w-4 text-[#DF4601]" />
        <Command.Input
          placeholder="Jump to a view, filter, or action..."
          className="h-10 w-full bg-transparent text-sm text-white outline-none placeholder:text-[#6B7280]"
        />
        <kbd className="hidden rounded-md border border-white/10 bg-white/5 px-2 py-1 font-mono text-[11px] text-[#9CA3AF] sm:block">
          ESC
        </kbd>
      </div>

      <Command.List className="max-h-[420px] overflow-y-auto p-2">
        <Command.Empty className="px-3 py-8 text-center text-sm text-[#9CA3AF]">
          No dashboard command found.
        </Command.Empty>

        <Command.Group heading="Navigation" className="command-group">
          {sections.map(({ label, value, icon: Icon }) => (
            <Command.Item
              key={value}
              value={`Open ${label}`}
              onSelect={() => run(() => router.push(dashboardHref(value as DashboardTabId)))}
              className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-[#D1D5DB] outline-none aria-selected:bg-white/10 aria-selected:text-white"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5">
                <Icon className="h-4 w-4 text-[#DF4601]" />
              </span>
              <span>{label}</span>
            </Command.Item>
          ))}
        </Command.Group>

        <Command.Group heading="Race Filters">
          {categories.map((category) => (
            <Command.Item
              key={category}
              value={`Filter ${category}`}
              onSelect={() => run(() => router.push(dashboardHref("explorer", { categories: [category] })))}
              className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-[#D1D5DB] outline-none aria-selected:bg-white/10 aria-selected:text-white"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5">
                <History className="h-4 w-4 text-[#22C55E]" />
              </span>
              Search {category} races
            </Command.Item>
          ))}
        </Command.Group>

        <Command.Group heading="Actions">
          <Command.Item
            value="Refresh dashboard data"
            onSelect={() =>
              run(() => {
                router.refresh();
                toast.success("Refreshing dashboard data");
              })
            }
            className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-[#D1D5DB] outline-none aria-selected:bg-white/10 aria-selected:text-white"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5">
              <RefreshCw className="h-4 w-4 text-[#F59E0B]" />
            </span>
            Refresh dashboard data
          </Command.Item>
        </Command.Group>
      </Command.List>
    </Command.Dialog>
  );
}
