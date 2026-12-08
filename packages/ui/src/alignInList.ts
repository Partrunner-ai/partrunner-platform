import { useEffect, useLayoutEffect } from 'react';

export const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
// Keep one device-rounded pixel beyond the four-pixel ring when scrolling.
const FOCUS_CLEARANCE = 5;

/**
 * Scrolls a horizontal list just enough to bring one item fully into view. Shared by
 * `NavigationTabs` and `Tabs`, so both keep the current item visible on narrow screens.
 */
export function alignItemInList(list: HTMLElement, item: HTMLElement) {
  if (list.clientWidth === 0) return;

  const listBox = list.getBoundingClientRect();
  const itemBox = item.getBoundingClientRect();
  const visibleLeft = listBox.left + FOCUS_CLEARANCE;
  const visibleRight = listBox.right - FOCUS_CLEARANCE;
  let nextLeft: number | null = null;

  if (itemBox.left < visibleLeft) {
    nextLeft = list.scrollLeft - (visibleLeft - itemBox.left);
  } else if (itemBox.right > visibleRight) {
    nextLeft = list.scrollLeft + (itemBox.right - visibleRight);
  }
  if (nextLeft === null) return;

  const safeLeft = Math.max(0, nextLeft);
  if (typeof list.scrollTo === 'function') {
    list.scrollTo({ left: safeLeft, behavior: 'auto' });
  } else {
    list.scrollLeft = safeLeft;
  }
}
