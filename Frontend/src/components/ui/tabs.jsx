import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";

import { cn } from "../../lib/utils";

function Tabs({ className, ...props }) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      className={cn("flex flex-col gap-2", className)}
      {...props}
    />
  );
}

function TabsList({ className, children, ...props }) {
  const listRef = React.useRef(null);
  const [indicatorStyle, setIndicatorStyle] = React.useState({
    left: 0,
    width: 0,
    opacity: 0,
  });

  const updateIndicator = React.useCallback(() => {
    const listEl = listRef.current;
    if (!listEl) return;

    const activeTrigger = listEl.querySelector(
      '[data-slot="tabs-trigger"][data-state="active"]',
    );

    if (activeTrigger) {
      setIndicatorStyle({
        left: activeTrigger.offsetLeft,
        width: activeTrigger.offsetWidth,
        opacity: 1,
      });
    } else {
      setIndicatorStyle((prev) => ({ ...prev, opacity: 0 }));
    }
  }, []);

  React.useEffect(() => {
    const listEl = listRef.current;
    if (!listEl) return;

    updateIndicator();

    // Watch active state attribute changes on triggers
    const mutationObserver = new MutationObserver(updateIndicator);
    mutationObserver.observe(listEl, {
      attributes: true,
      subtree: true,
      attributeFilter: ["data-state"],
      childList: true,
    });

    // Watch layout / font / container resizes
    const resizeObserver = new ResizeObserver(updateIndicator);
    resizeObserver.observe(listEl);

    window.addEventListener("resize", updateIndicator);

    return () => {
      mutationObserver.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener("resize", updateIndicator);
    };
  }, [updateIndicator, children]);

  return (
    <TabsPrimitive.List
      ref={listRef}
      data-slot="tabs-list"
      className={cn(
        "relative bg-muted text-muted-foreground inline-flex h-9 w-fit items-center justify-center rounded-lg p-[3px]",
        className,
      )}
      {...props}
    >
      {/* Sliding Active Pill */}
      <span
        aria-hidden="true"
        style={{
          transform: `translateX(${indicatorStyle.left}px)`,
          width: `${indicatorStyle.width}px`,
          opacity: indicatorStyle.opacity,
          transition:
            "transform 260ms cubic-bezier(0.22, 1, 0.36, 1), width 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 150ms ease",
        }}
        className="pointer-events-none absolute top-[3px] bottom-[3px] left-0 rounded-md bg-background dark:bg-input/30 dark:border dark:border-input shadow-sm"
      />
      {children}
    </TabsPrimitive.List>
  );
}

function TabsTrigger({ className, ...props }) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        "relative z-10 text-muted-foreground data-[state=active]:text-foreground focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:outline-ring inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center gap-1.5 rounded-md border border-transparent px-2.5 py-1 text-sm font-medium whitespace-nowrap transition-colors duration-200 focus-visible:ring-[3px] focus-visible:outline-1 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 cursor-pointer",
        className,
      )}
      {...props}
    />
  );
}

function TabsContent({ className, ...props }) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn(
        "flex-1 outline-none data-[state=active]:animate-in data-[state=active]:fade-in-0 data-[state=active]:duration-200",
        className,
      )}
      {...props}
    />
  );
}

export { Tabs, TabsList, TabsTrigger, TabsContent };
