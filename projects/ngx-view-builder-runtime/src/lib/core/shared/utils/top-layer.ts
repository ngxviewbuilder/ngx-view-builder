/**
 * Overlays are rendered where their owning component lives, so a host application only has
 * to put `position: relative; z-index: 0` on a layout wrapper (a very common thing to do)
 * for every overlay inside it to be capped at that wrapper's level - no matter how large
 * the overlay's own z-index is. App headers, sidebars and sticky table headers then paint
 * over dialogs that should cover them.
 *
 * The popover API promotes an element into the browser top layer, which sits above the
 * whole document and escapes every stacking context, so ordering no longer depends on what
 * the host app did to its wrappers. Elements promoted later paint above ones promoted
 * earlier, which is why {@link promoteToTopLayer} re-promotes an already promoted element:
 * a toast raised while a dialog is open must land above that dialog.
 *
 * `manual` popovers never light-dismiss, so clicks outside and Escape keep going through
 * the overlay's own handlers. Browsers without popover support silently fall back to the
 * z-index declared in CSS, which is the behaviour these overlays had before.
 */
export function promoteToTopLayer(element: HTMLElement | null | undefined): void {
  if (!element || typeof element.showPopover !== 'function') {
    return;
  }

  try {
    if (!element.hasAttribute('popover')) {
      element.setAttribute('popover', 'manual');
    }

    if (element.matches(':popover-open')) {
      element.hidePopover();
    }

    element.showPopover();
  } catch {
    // Detached or already-dismissed elements throw; the CSS fallback still applies.
  }
}

export function dismissFromTopLayer(element: HTMLElement | null | undefined): void {
  if (!element || typeof element.hidePopover !== 'function') {
    return;
  }

  try {
    if (element.matches(':popover-open')) {
      element.hidePopover();
    }
  } catch {
    // Nothing to dismiss.
  }
}
