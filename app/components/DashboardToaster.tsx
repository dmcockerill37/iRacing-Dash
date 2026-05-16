"use client";

import { Toaster } from "sonner";

export default function DashboardToaster() {
  return (
    <Toaster
      position="bottom-center"
      richColors
      toastOptions={{
        style: {
          background: "rgba(17, 17, 17, 0.96)",
          border: "1px solid rgba(255,255,255,0.12)",
          color: "#F5F5F5",
          boxShadow: "0 18px 70px rgba(0,0,0,0.45)",
        },
      }}
    />
  );
}
