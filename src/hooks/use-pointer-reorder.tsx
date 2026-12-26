"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { GripVertical } from "lucide-react";
import { reorderList } from "@/lib/reorder";

export interface PointerDragState {
  kind: string;
  id: string;
  /** parent row id, when rows are scoped to a parent (items, variants, plans) */
  parentId?: string;
  name: string;
}

export interface PointerOverState {
  id: string;
  before: boolean;
}

export type PointerDropHandler = (current: PointerDragState, drop: PointerOverState) => void;

/**
 * Pointer-based drag & drop (mouse + touch) for rows marked with
 * `data-row-kind`, `data-row-id` and optionally `data-row-parent`.
 * Handles are rendered by `gripProps`; `DragGhost` shows the floating label.
 */
export function usePointerReorder(onDrop: PointerDropHandler) {
  const [drag, setDrag] = useState<PointerDragState | null>(null);
  const [over, setOver] = useState<PointerOverState | null>(null);
  const [ghostPos, setGhostPos] = useState<{ x: number; y: number } | null>(null);

  const dragRef = useRef<PointerDragState | null>(null);
  const overRef = useRef<PointerOverState | null>(null);
  const onDropRef = useRef(onDrop);
  useEffect(() => {
    onDropRef.current = onDrop;
  }, [onDrop]);

  const setDragState = useCallback((value: PointerDragState | null) => {
    dragRef.current = value;
    setDrag(value);
  }, []);
  const setOverState = useCallback((value: PointerOverState | null) => {
    overRef.current = value;
    setOver(value);
  }, []);

  const findHoveredRow = useCallback((kind: string, x: number, y: number): HTMLElement | null => {
    const el = document.elementFromPoint(x, y);
    if (!(el instanceof Element)) return null;
    let cur: Element | null = el;
    while (cur instanceof Element) {
      if (cur.getAttribute("data-row-kind") === kind) return cur as HTMLElement;
      cur = cur.parentElement;
    }
    return null;
  }, []);

  const startDrag = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      const t = e.currentTarget;
      const kind = t.getAttribute("data-grip-kind");
      const id = t.getAttribute("data-grip-id") ?? "";
      if (!kind || !id) return;
      const parentId = t.getAttribute("data-grip-parent") ?? undefined;
      const name = t.getAttribute("data-grip-name") ?? "Item";
      try {
        t.setPointerCapture(e.pointerId);
      } catch {
        /* ignore capture errors */
      }
      setDragState({ kind, id, parentId, name });
      setOverState(null);
      setGhostPos({ x: e.clientX, y: e.clientY });
    },
    [setDragState, setOverState]
  );

  const moveDrag = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const current = dragRef.current;
      if (!current) return;
      setGhostPos({ x: e.clientX, y: e.clientY });
      const row = findHoveredRow(current.kind, e.clientX, e.clientY);
      if (!row) {
        setOverState(null);
        return;
      }
      const rowId = row.getAttribute("data-row-id") ?? "";
      const rowParent = row.getAttribute("data-row-parent") ?? undefined;
      if (!rowId || (current.parentId && rowParent !== current.parentId) || rowId === current.id) {
        setOverState(null);
        return;
      }
      const rect = row.getBoundingClientRect();
      const before = e.clientY < rect.top + rect.height / 2;
      setOverState({ id: rowId, before });
    },
    [findHoveredRow, setOverState]
  );

  const endDrag = useCallback(() => {
    const current = dragRef.current;
    const drop = overRef.current;
    setDragState(null);
    setOverState(null);
    setGhostPos(null);
    if (current && drop) onDropRef.current(current, drop);
  }, [setDragState, setOverState]);

  const cancelDrag = useCallback(() => {
    setDragState(null);
    setOverState(null);
    setGhostPos(null);
  }, [setDragState, setOverState]);

  const gripProps = useCallback(
    (kind: string, id: string, parentId?: string, name?: string) => ({
      className:
        "cursor-grab active:cursor-grabbing text-muted-foreground hover:text-primary-text transition-colors touch-none select-none",
      title: "Drag to reorder",
      "data-grip-kind": kind,
      "data-grip-id": id,
      ...(parentId ? { "data-grip-parent": parentId } : {}),
      ...(name ? { "data-grip-name": name } : {}),
      onPointerDown: startDrag,
      onPointerMove: moveDrag,
      onPointerUp: endDrag,
      onPointerCancel: cancelDrag,
      onDragStart: (e: React.DragEvent<HTMLElement>) => e.preventDefault(),
      onClick: (e: React.MouseEvent<HTMLElement>) => e.stopPropagation(),
    }),
    [startDrag, moveDrag, endDrag, cancelDrag]
  );

  return { drag, over, ghostPos, gripProps, cancelDrag };
}

export function DragGhost({
  drag,
  ghostPos,
}: {
  drag: PointerDragState | null;
  ghostPos: { x: number; y: number } | null;
}) {
  if (!drag || !ghostPos) return null;
  return (
    <div
      className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2 flex items-center gap-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium px-3 py-1.5 shadow-lg"
      style={{ left: ghostPos.x, top: ghostPos.y }}
    >
      <GripVertical className="w-3.5 h-3.5" />
      <span>{drag.name}</span>
    </div>
  );
}

export { reorderList };
