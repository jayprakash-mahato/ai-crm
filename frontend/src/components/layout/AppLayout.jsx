import { useEffect, useState } from "react";
import { Outlet } from "react-router-dom";
import { TopNav } from "./TopNav";
import { Sidebar } from "./Sidebar";

export function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [blogEditorDirty, setBlogEditorDirty] = useState(false);

  useEffect(() => {
    const updateDirtyState = (event) => {
      setBlogEditorDirty(Boolean(event.detail?.dirty));
    };
    window.addEventListener("blog-editor-unsaved-change", updateDirtyState);
    return () =>
      window.removeEventListener("blog-editor-unsaved-change", updateDirtyState);
  }, []);

  const guardUnsavedNavigation = (event) => {
    if (
      !blogEditorDirty ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    const anchor = event.target.closest?.("a[href]");
    if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) {
      return;
    }
    const targetUrl = new URL(anchor.href, window.location.href);
    const currentUrl = new URL(window.location.href);
    if (
      targetUrl.origin === currentUrl.origin &&
      (targetUrl.pathname !== currentUrl.pathname ||
        targetUrl.search !== currentUrl.search)
    ) {
      if (!window.confirm("You have unsaved changes. Leave this editor?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
  };

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  return (
    <div
      className="flex h-dvh overflow-hidden bg-canvas"
      onClickCapture={guardUnsavedNavigation}
    >
      <div className="hidden h-full shrink-0 lg:block">
        <Sidebar className="w-64" />
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 h-full w-full cursor-default bg-ink/40 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
          />
          <div
            id="mobile-navigation"
            role="dialog"
            aria-modal="true"
            aria-label="Main navigation"
            className="absolute left-0 top-0 h-full animate-[slidein_.25s_ease]"
          >
            <Sidebar
              className="w-[min(18rem,calc(100vw-3rem))]"
              onNavigate={() => setMobileOpen(false)}
            />
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="border-b border-line bg-surface/90 px-4 py-3 backdrop-blur md:px-6 lg:px-8">
          <TopNav
            menuExpanded={mobileOpen}
            onMenuClick={() => setMobileOpen(true)}
          />
        </div>
        <main className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
          <div className="mx-auto max-w-360">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
