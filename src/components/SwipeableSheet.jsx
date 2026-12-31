import React, { useEffect, useRef, useState } from "react";

/**
 * SwipeableSheet
 * Native-feeling mobile bottom sheet with smooth 1:1 vertical finger tracking,
 * scroll-aware swipe-down-to-dismiss, velocity flick detection, proportional backdrop fade,
 * tactile grab handle, backdrop tap-to-close, and Escape key support.
 */
export default function SwipeableSheet({
  onClose,
  children,
  zIndex = 250,
  maxWidth = 460,
  maxHeight = "90dvh",
  background = "#FFFCF3",
  borderRadius = "28px 28px 0 0",
  padding = "0 18px 26px",
  overlayBackground = "rgba(6, 24, 22, 0.58)",
  overlayPadding = 0,
  overlayStyle = {},
  sheetStyle = {},
  sheetClassName = "",
  handleColor = "rgba(11, 70, 68, 0.22)",
  ariaLabel,
  disableBackdropClose = false,
}) {
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [closing, setClosing] = useState(false);

  const scrollRef = useRef(null);
  const sheetRef = useRef(null);
  const dragStateRef = useRef({
    active: false,
    fromHandle: false,
    startX: 0,
    startY: 0,
    lastY: 0,
    lastTime: 0,
    velocity: 0,
    lockedAxis: null, // "y" | "x" | null
  });

  const triggerClose = () => {
    if (closing) return;
    setClosing(true);
    setIsDragging(false);
    const h = sheetRef.current?.offsetHeight || 480;
    setDragY(h + 40);
    setTimeout(() => {
      if (onClose) onClose();
    }, 200);
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" && !disableBackdropClose) {
        triggerClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [disableBackdropClose]);

  const isInteractiveInput = (target) => {
    if (!target || !target.closest) return false;
    return Boolean(target.closest("input, textarea, select, [contenteditable='true']"));
  };

  const beginDrag = (clientX, clientY, fromHandle) => {
    if (closing) return;
    const now = performance.now();
    dragStateRef.current = {
      active: true,
      fromHandle,
      startX: clientX,
      startY: clientY,
      lastY: clientY,
      lastTime: now,
      velocity: 0,
      lockedAxis: fromHandle ? "y" : null,
    };
    if (fromHandle) {
      setIsDragging(true);
    }
  };

  const moveDrag = (clientX, clientY, preventDefault) => {
    const st = dragStateRef.current;
    if (!st.active || closing) return;

    const dx = clientX - st.startX;
    const dy = clientY - st.startY;

    if (!st.lockedAxis) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      const scrollEl = scrollRef.current;
      const atTop = !scrollEl || scrollEl.scrollTop <= 1;
      if (dy > 0 && Math.abs(dy) > Math.abs(dx) && atTop) {
        st.lockedAxis = "y";
        st.startY = clientY;
        st.lastY = clientY;
        st.lastTime = performance.now();
        setIsDragging(true);
      } else {
        st.lockedAxis = "x";
        st.active = false;
        return;
      }
    }

    if (st.lockedAxis !== "y") return;

    const effectiveDy = clientY - st.startY;
    if (effectiveDy > 0) {
      if (preventDefault) preventDefault();
      const now = performance.now();
      const dt = Math.max(1, now - st.lastTime);
      st.velocity = (clientY - st.lastY) / dt;
      st.lastY = clientY;
      st.lastTime = now;
      setDragY(effectiveDy);
    } else {
      // Subtle upward rubber-band when pulling past top
      setDragY(effectiveDy * 0.14);
    }
  };

  const endDrag = () => {
    const st = dragStateRef.current;
    if (!st.active) return;
    st.active = false;
    setIsDragging(false);

    if (st.lockedAxis !== "y") {
      setDragY(0);
      return;
    }

    const shouldDismiss =
      dragY > 96 || (st.velocity > 0.42 && dragY > 34);

    if (shouldDismiss) {
      triggerClose();
    } else {
      setDragY(0);
    }
  };

  // Touch handlers (anywhere on sheet)
  const onTouchStart = (e) => {
    if (e.touches.length !== 1) return;
    const fromHandle = Boolean(e.target?.closest?.("[data-cq-sheet-handle='1']"));
    if (!fromHandle && isInteractiveInput(e.target)) return;
    const t = e.touches[0];
    beginDrag(t.clientX, t.clientY, fromHandle);
  };

  const onTouchMove = (e) => {
    if (!dragStateRef.current.active || e.touches.length !== 1) return;
    const t = e.touches[0];
    moveDrag(t.clientX, t.clientY, () => {
      if (e.cancelable) e.preventDefault();
    });
  };

  const onTouchEnd = () => endDrag();

  // Mouse pointer drag on the grab handle (for desktop testing/users)
  const onHandleMouseDown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    beginDrag(e.clientX, e.clientY, true);

    const onMouseMove = (ev) => moveDrag(ev.clientX, ev.clientY);
    const onMouseUp = () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      endDrag();
    };
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  };

  const backdropProgress = closing
    ? 0
    : Math.max(0.15, Math.min(1, 1 - Math.max(0, dragY) / 340));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      onClick={() => {
        if (!disableBackdropClose) triggerClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex,
        background: overlayBackground,
        backdropFilter: "blur(6px)",
        WebkitBackdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
        padding: overlayPadding,
        opacity: backdropProgress,
        transition: isDragging ? "none" : "opacity 200ms ease",
        fontFamily: "'Onest', -apple-system, BlinkMacSystemFont, sans-serif",
        ...overlayStyle,
      }}
    >
      <div
        ref={sheetRef}
        className={sheetClassName}
        onClick={(e) => e.stopPropagation()}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        style={{
          width: "100%",
          maxWidth,
          maxHeight,
          background,
          borderRadius,
          position: "relative",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          boxShadow: "0 -18px 48px rgba(6, 24, 22, 0.28)",
          transform: `translate3d(0, ${dragY}px, 0)`,
          transition: isDragging
            ? "none"
            : closing
            ? "transform 200ms cubic-bezier(0.22, 1, 0.36, 1)"
            : "transform 260ms cubic-bezier(0.22, 1, 0.36, 1)",
          willChange: "transform",
          ...sheetStyle,
        }}
      >
        {/* Natural Swipe-Down Grab Handle */}
        <div
          data-cq-sheet-handle="1"
          onMouseDown={onHandleMouseDown}
          aria-hidden="true"
          style={{
            flexShrink: 0,
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            padding: "11px 0 8px",
            cursor: isDragging ? "grabbing" : "grab",
            touchAction: "none",
            userSelect: "none",
          }}
        >
          <div
            style={{
              width: 42,
              height: 4.5,
              borderRadius: 999,
              background: handleColor,
            }}
          />
        </div>

        {/* Scrollable Sheet Body */}
        <div
          ref={scrollRef}
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: "auto",
            WebkitOverflowScrolling: "touch",
            overscrollBehaviorY: "contain",
            padding,
            position: "relative",
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
