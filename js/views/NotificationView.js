/**
 * @file NotificationView.js
 * @module views/NotificationView
 * @description Pure View component responsible for rendering success/error toast
 * notifications and confirmation modals. Contains zero business logic or storage access.
 * Component I — View Layer (Owner: Alperen).
 */

export class NotificationView {
  /**
   * @param {HTMLElement} rootEl Root container element (#view-notifications).
   */
  constructor(rootEl) {
    this.root = rootEl;
    this.toastContainer = this.root.querySelector("#toast-container");
    this.modalEl = this.root.querySelector("#confirm-modal");
    this.modalMessageEl = this.root.querySelector("#confirm-message");
    this.confirmOkBtn = this.root.querySelector("#confirm-ok");
    this.confirmCancelBtn = this.root.querySelector("#confirm-cancel");

    /** @private @type {Function|null} */
    this._pendingConfirm = null;
    /** @private @type {Function} */
    this._onKeyDown = (event) => {
      if (event.key === "Escape" && this.modalEl && !this.modalEl.hidden) {
        this._closeModal();
      }
    };

    this._bindModalControls();
  }

  /**
   * Display a green success toast notification.
   * @param {string} message Human-readable confirmation message.
   * @param {number} [durationMs=3500] Auto-dismiss delay in milliseconds.
   */
  showSuccess(message, durationMs = 3500) {
    this._pushToast("success", "Success", message, durationMs);
  }

  /**
   * Display a red error toast notification.
   * @param {string} message Human-readable error message from Model/Controller.
   * @param {number} [durationMs=5000] Auto-dismiss delay in milliseconds.
   */
  showError(message, durationMs = 5000) {
    this._pushToast("error", "Error", message, durationMs);
  }

  /**
   * Render method compatible with "error:occurred" Observer subscriptions.
   * @param {{ message?: string } | string} payload Error payload or message string.
   */
  render(payload) {
    if (!payload) return;
    const message = typeof payload === "string" ? payload : payload.message;
    if (message) {
      this.showError(message);
    }
  }

  /**
   * Open the confirmation modal for destructive or overwrite operations.
   * @param {string} message Prompt shown to the user.
   * @param {Function} onConfirm Callback executed only when the user clicks Confirm.
   */
  confirmAction(message, onConfirm) {
    if (!this.modalEl || !this.modalMessageEl) {
      return;
    }

    this._pendingConfirm = typeof onConfirm === "function" ? onConfirm : null;
    this.modalMessageEl.textContent = String(message ?? "Confirm this action?");
    this.modalEl.hidden = false;
    this.root.ownerDocument.addEventListener("keydown", this._onKeyDown);
    this.confirmOkBtn?.focus();
  }

  /** @private */
  _bindModalControls() {
    this.confirmOkBtn?.addEventListener("click", () => {
      const callback = this._pendingConfirm;
      this._closeModal();
      callback?.();
    });

    this.confirmCancelBtn?.addEventListener("click", () => {
      this._closeModal();
    });

    this.modalEl?.addEventListener("click", (event) => {
      if (event.target === this.modalEl) {
        this._closeModal();
      }
    });
  }

  /** @private */
  _closeModal() {
    this._pendingConfirm = null;
    if (this.modalEl) {
      this.modalEl.hidden = true;
    }
    this.root.ownerDocument.removeEventListener("keydown", this._onKeyDown);
  }

  /** @private */
  _pushToast(variant, title, message, durationMs) {
    if (!this.toastContainer) return;

    const doc = this.root.ownerDocument;
    const toast = doc.createElement("div");
    toast.className = `toast toast-${variant}`;
    toast.setAttribute("role", variant === "error" ? "alert" : "status");

    const body = doc.createElement("div");
    body.className = "toast-body";

    const titleEl = doc.createElement("span");
    titleEl.className = "toast-title";
    titleEl.textContent = title;

    const msgEl = doc.createElement("span");
    msgEl.className = "toast-message";
    msgEl.textContent = String(message ?? "");

    body.append(titleEl, msgEl);

    const closeBtn = doc.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "toast-close";
    closeBtn.setAttribute("aria-label", "Dismiss notification");
    closeBtn.textContent = "\u00d7";

    const dismiss = () => {
      toast.remove();
    };
    closeBtn.addEventListener("click", dismiss);

    toast.append(body, closeBtn);
    this.toastContainer.appendChild(toast);

    if (durationMs > 0) {
      globalThis.setTimeout(dismiss, durationMs);
    }
  }
}
