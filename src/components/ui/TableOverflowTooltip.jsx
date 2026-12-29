"use client";

import { useEffect, useState } from "react";
import { Tooltip } from "antd";

const isClipped = (element) => {
  const style = getComputedStyle(element);
  if (style.textOverflow === "ellipsis" && element.scrollWidth > element.clientWidth) return true;
  return (
    style.webkitLineClamp !== "none" &&
    style.overflowY === "hidden" &&
    element.scrollHeight > element.clientHeight + 1
  );
};

/** The cut-off element of the table cell under `target`; one with its own `title` is left alone. */
const findClipped = (target) => {
  const cell = target instanceof Element ? target.closest(".ant-table-cell") : null;
  if (!cell) return null;
  for (let element = target; element && cell.contains(element); element = element.parentElement) {
    if (element.hasAttribute("title")) return null;
    if (isClipped(element)) return element;
  }
  return null;
};

/**
 * Shows the full text of table cells that do not fit. Mounted once for the whole dashboard, so
 * every table gets it: a cell only has to cut its text off (for example with `truncate`).
 */
export default function TableOverflowTooltip() {
  const [clipped, setClipped] = useState(null);

  useEffect(() => {
    let current = null;
    const hide = () => {
      if (!current) return;
      current = null;
      setClipped(null);
    };
    const show = (event) => {
      const element = findClipped(event.target);
      if (element === current) return;
      if (!element) {
        hide();
        return;
      }
      current = element;
      const { left, top, width, height } = element.getBoundingClientRect();
      setClipped({ text: element.innerText, rect: { left, top, width, height } });
    };
    document.addEventListener("mouseover", show);
    document.addEventListener("focusin", show);
    document.addEventListener("click", hide);
    // Scrolling moves the cell away from its tooltip.
    document.addEventListener("scroll", hide, true);
    return () => {
      document.removeEventListener("mouseover", show);
      document.removeEventListener("focusin", show);
      document.removeEventListener("click", hide);
      document.removeEventListener("scroll", hide, true);
    };
  }, []);

  if (!clipped) return null;
  return (
    <Tooltip open title={clipped.text} key={`${clipped.rect.left}:${clipped.rect.top}`}>
      <span
        aria-hidden
        style={{ position: "fixed", pointerEvents: "none", ...clipped.rect }}
      />
    </Tooltip>
  );
}
