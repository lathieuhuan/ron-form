import {
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { DevToolsDockPosition } from "../../types";
import { DrawerContext, type DrawerContextType } from "./DevToolsDrawer.context";

const DEFAULT_BOTTOM_HEIGHT = 380;
const DEFAULT_RIGHT_WIDTH = 480;
const MIN_DRAWER_SIZE = 220;
const MAX_DRAWER_RATIO = 0.85;

function getDefaultSizeForDock(dockPos: DevToolsDockPosition): number {
  return dockPos === "bottom" ? DEFAULT_BOTTOM_HEIGHT : DEFAULT_RIGHT_WIDTH;
}

interface DevToolsDrawerProps {
  open: boolean;
  children: ReactNode;
  defaultDockPos: DevToolsDockPosition;
  defaultSize?: number;
}

export function DevToolsDrawer({
  open,
  children,
  defaultDockPos,
  defaultSize,
}: DevToolsDrawerProps) {
  const [dockPos, setDockPos] = useState<DevToolsDockPosition>(defaultDockPos);
  const [drawerSize, setDrawerSize] = useState<number>(
    defaultSize ?? getDefaultSizeForDock(dockPos),
  );
  const [isResizing, setIsResizing] = useState(false);
  const cleanupRef = useRef<(() => void) | null>(null);

  const drawerStyle =
    dockPos === "bottom" ? { height: `${drawerSize}px` } : { width: `${drawerSize}px` };

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, []);

  const contextValue = useMemo<DrawerContextType>(() => {
    return {
      dockPos,
      toggleDockPos: () => {
        setDockPos((prev) => {
          const next: DevToolsDockPosition = prev === "bottom" ? "right" : "bottom";
          setDrawerSize(getDefaultSizeForDock(next));
          return next;
        });
      },
    };
  }, [dockPos]);

  const handleResizeStart = (event: ReactMouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsResizing(true);

    const handleMove = (moveEvent: MouseEvent) => {
      if (dockPos === "bottom") {
        const maxH = Math.floor(window.innerHeight * MAX_DRAWER_RATIO);
        const nextSize = Math.min(
          maxH,
          Math.max(MIN_DRAWER_SIZE, window.innerHeight - moveEvent.clientY),
        );
        setDrawerSize(nextSize);
      } else {
        const maxW = Math.floor(window.innerWidth * MAX_DRAWER_RATIO);
        const nextSize = Math.min(
          maxW,
          Math.max(MIN_DRAWER_SIZE, window.innerWidth - moveEvent.clientX),
        );
        setDrawerSize(nextSize);
      }
    };

    const cleanup = () => {
      setIsResizing(false);
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", cleanup);
      cleanupRef.current = null;
    };

    cleanupRef.current?.();
    cleanupRef.current = cleanup;
    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", cleanup);
  };

  if (!open) {
    return null;
  }

  return (
    <DrawerContext.Provider value={contextValue}>
      <section
        className={`rfdt-drawer rfdt-drawer--${dockPos}`}
        style={drawerStyle}
        data-rfdt-drawer="true"
        data-dock-pos={dockPos}
        aria-label="Ron Form DevTools"
      >
        <div
          className={`rfdt-resize-handle rfdt-resize-handle--${dockPos} ${
            isResizing ? "rfdt-resize-handle--active" : ""
          }`}
          onMouseDown={handleResizeStart}
          aria-hidden="true"
        />

        {children}
      </section>
    </DrawerContext.Provider>
  );
}
