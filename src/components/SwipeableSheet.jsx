import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/**
 * SwipeableSheet
 * Native-feeling iOS/Android bottom sheet:
 *  - Smooth slide-up entrance on mount (never conflicts with CSS keyframe fill-mode)
 *  - Non-passive native touchmove listener so 1:1 finger drag works smoothly on Android Chrome & iOS Safari
 *  - Drag UP to expand full-height (95dvh), drag DOWN to collapse or dismiss
 *  - Velocity flick detection, proportional backdrop fade, backdrop tap-to-close, Escape key
 */
export default function SwipeableSheet({
  onClose,
  children,
  zIndex = 250,
  maxWidth = 460,
  maxHeight = "88dvh",
  background = "#FFFCF3",
  borderRadius = "28px 28px 0 0",
  padding = "0 18px 26px",
  overlayBackground = "rgba(6, 24, 22, 0.58)",
  overlayPadding = 0,
  overlayStyle = {},
  sheetStyle = {},
  handleColor = "rgba(11, 70, 68, 0.24)",
  ariaLabel,
  disableBackdropClose = false,
}) {
  const [entered, setEntered] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [closing, setClosing] = useState(false);

  const scrollRef = useRef(null);
  const sheetRef = useRef(null);
  const stateRef = useRef({
    closing: false,
    expanded: false,
    dragY: 0,
  });
  stateRef.current.closing = closing;
  stateRef.current.expanded = expanded;
  stateRef.current.dragY = dragY;

  const dragRef = useRef({
    active: false,
    fromHandle: false,
    startX: 0,
    startY: 0,
    lastY: 0,
    lastTime: 0,
    velocity: 0,
    lockedAxis: null, // "y" | "x" | null
  });

  // Smooth slide-up entrance on mount + lock background scroll while open
  useEffect(() => {
    const id = requestAnimationFrame(() => setEntered(true));
    const prevOverflow = typeof document !== "undefined" ? document.body.style.overflow : "";
    if (typeof document !== "undefined") {
      document.body.style.overflow = "hidden";
    }
    return () => {
      cancelAnimationFrame(id);
      if (typeof document !== "undefined") {
        document.body.style.overflow = prevOverflow;
      }
    };
  }, []);

  const triggerClose = () => {
    if (stateRef.current.closing) return;
    setClosing(true);
    setIsDragging(false);
    const h = sheetRef.current?.offsetHeight || 520;
    setDragY(h + 48);
    setTimeout(() => {
      if (onClose) onClose();
    }, 220);
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" && !disableBackdropClose) triggerClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [disableBackdropClose]);

  const isInteractiveInput = (target) => {
    if (!target || !target.closest) return false;
    return Boolean(target.closest("input, textarea, select, [contenteditable='true']"));
  };

  const beginDrag = (clientX, clientY, fromHandle) => {
    if (stateRef.current.closing) return;
    const now = performance.now();
    dragRef.current = {
      active: true,
      fromHandle,
      startX: clientX,
      startY: clientY,
      lastY: clientY,
      lastTime: now,
      velocity: 0,
      lockedAxis: fromHandle ? "y" : null,
    };
    if (fromHandle) setIsDragging(true);
  };

  const moveDrag = (clientX, clientY, preventDefault) => {
    const st = dragRef.current;
    if (!st.active || stateRef.current.closing) return;

    const dx = clientX - st.startX;
    const dy = clientY - st.startY;

    if (!st.lockedAxis) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      const scrollEl = scrollRef.current;
      const atTop = !scrollEl || scrollEl.scrollTop <= 1;
      const atBottom =
        !scrollEl ||
        scrollEl.scrollTop + scrollEl.clientHeight >= scrollEl.scrollHeight - 2;

      const vertical = Math.abs(dy) > Math.abs(dx);
      // Allow dragging DOWN when at top, or dragging UP when not yet expanded & at top/bottom
      if (vertical && ((dy > 0 && atTop) || (dy < 0 && !stateRef.current.expanded && (atTop || atBottom)))) {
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
    if (preventDefault) preventDefault();

    const effectiveDy = clientY - st.startY;
    const now = performance.now();
    const dt = Math.max(1, now - st.lastTime);
    st.velocity = (clientY - st.lastY) / dt;
    st.lastY = clientY;
    st.lastTime = now;

    if (effectiveDy >= 0) {
      // Smooth 1:1 downward tracking
      setDragY(effectiveDy);
    } else {
      // Smooth upward pull (with gentle resistance once expanded)
      setDragY(stateRef.current.expanded ? effectiveDy * 0.16 : effectiveDy * 0.55);
    }
  };

  const endDrag = () => {
    const st = dragRef.current;
    if (!st.active) return;
    st.active = false;
    setIsDragging(false);

    if (st.lockedAxis !== "y") {
      setDragY(0);
      return;
    }

    const currentDragY = stateRef.current.dragY;
    const vel = st.velocity;

    // 1. Dragged or flicked UP -> Expand sheet taller
    if (currentDragY < -36 || vel < -0.45) {
      setExpanded(true);
      setDragY(0);
      return;
    }

    // 2. Dragged or flicked DOWN
    if (stateRef.current.expanded && currentDragY > 60 && currentDragY < 180 && vel < 0.75) {
      // Collapse from full-height back to normal resting height
      setExpanded(false);
      setDragY(0);
      return;
    }

    const shouldDismiss = currentDragY > 92 || (vel > 0.42 && currentDragY > 32);
    if (shouldDismiss) {
      triggerClose();
    } else {
      setDragY(0);
    }
  };

  // Attach native non-passive touch listeners so Android Chrome never steals the swipe!
  useEffect(() => {
    const node = sheetRef.current;
    if (!node) return;

    const handleTouchStart = (e) => {
      if (e.touches.length !== 1) return;
      const fromHandle = Boolean(e.target?.closest?.("[data-cq-sheet-handle='1']"));
      if (!fromHandle && isInteractiveInput(e.target)) return;
      const t = e.touches[0];
      beginDrag(t.clientX, t.clientY, fromHandle);
    };

    const handleTouchMove = (e) => {
      if (!dragRef.current.active || e.touches.length !== 1) return;
      const t = e.touches[0];
      moveDrag(t.clientX, t.clientY, () => {
        if (e.cancelable) e.preventDefault();
      });
    };

    const handleTouchEnd = () => endDrag();

    node.addEventListener("touchstart", handleTouchStart, { passive: true });
    node.addEventListener("touchmove", handleTouchMove, { passive: false });
    node.addEventListener("touchend", handleTouchEnd, { passive: true });
    node.addEventListener("touchcancel", handleTouchEnd, { passive: true });

    return () => {
      node.removeEventListener("touchstart", handleTouchStart);
      node.removeEventListener("touchmove", handleTouchMove);
      node.removeEventListener("touchend", handleTouchEnd);
      node.removeEventListener("touchcancel", handleTouchEnd);
    };
  }, []);

  // Desktop mouse drag on grab handle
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

  const backdropOpacity = !entered || closing
    ? 0
    : Math.max(0.15, Math.min(1, 1 - Math.max(0, dragY) / 340));

  const sheetTransform = !entered
    ? "translate3d(0, 100%, 0)"
    : `translate3d(0, ${dragY}px, 0)`;

  const sheetMarkup = (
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
        opacity: backdropOpacity,
        transition: isDragging ? "none" : "opacity 220ms ease",
        fontFamily: "'Onest', -apple-system, BlinkMacSystemFont, sans-serif",
        ...overlayStyle,
      }}
    >
      <div
        ref={sheetRef}
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth,
          maxHeight: expanded ? "96dvh" : maxHeight,
          minHeight: expanded ? "86dvh" : undefined,
          background,
          borderRadius,
          position: "relative",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          boxShadow: "0 -18px 48px rgba(6, 24, 22, 0.28)",
          transform: sheetTransform,
          transition: isDragging
            ? "none"
            : "transform 280ms cubic-bezier(0.22, 1, 0.36, 1), max-height 240ms ease, min-height 240ms ease",
          willChange: "transform",
          ...sheetStyle,
        }}
      >
        {/* Tactile Drag Handle (drag UP to expand, drag DOWN to dismiss) */}
        <div
          data-cq-sheet-handle="1"
          onMouseDown={onHandleMouseDown}
          aria-hidden="true"
          style={{
            flexShrink: 0,
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            padding: "12px 0 10px",
            cursor: isDragging ? "grabbing" : "grab",
            touchAction: "none",
            userSelect: "none",
          }}
        >
          <div
            style={{
              width: 44,
              height: 5,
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

  if (typeof document !== "undefined" && document.body) {
    return createPortal(sheetMarkup, document.body);
  }
  return sheetMarkup;
}
