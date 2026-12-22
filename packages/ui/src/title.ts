import { useEffect } from "react";

let siteTitle = "";
let pageTitle = "";

function applyTitle() {
  document.title = [pageTitle, siteTitle].filter(Boolean).join(" · ");
}

export function setSiteTitle(title: string) {
  siteTitle = title;
  applyTitle();
}

export function usePageTitle(title: unknown) {
  useEffect(() => {
    if (typeof title !== "string") return;
    pageTitle = title;
    applyTitle();
  }, [title]);
}
