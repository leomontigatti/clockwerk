import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

import { useSidebar } from "#/components/ui/sidebar.tsx";

/** Closes the phone's menu on every navigation: a link of its own, or the browser's Back. */
export function useMenuClosesOnNavigation() {
  const router = useRouter();
  const { setOpenMobile } = useSidebar();
  useEffect(
    () => router.subscribe("onBeforeNavigate", () => setOpenMobile(false)),
    [router, setOpenMobile],
  );
}
