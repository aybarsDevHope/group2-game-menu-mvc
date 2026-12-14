/**
 * @file EventEmitter.js
 * @module core/EventEmitter
 * @description Decoupled Observer / Pub-Sub event bus with a bounded ring buffer
 * for live MVC architectural trace logging (VIEW -> CONTROLLER -> MODEL -> VIEW).
 * Strictly DOM-independent (Model / Core layer — Aybars).
 */

const DEFAULT_MAX_TRACE_SIZE = 30;
const VALID_TRACE_LAYERS = new Set(["VIEW", "CONTROLLER", "MODEL", "ERROR"]);

export class EventEmitter {
  /**
   * @param {object} [options]
   * @param {number} [options.maxTraceSize=30] Maximum trace entries kept in the ring buffer.
   */
  constructor({ maxTraceSize = DEFAULT_MAX_TRACE_SIZE } = {}) {
    if (!Number.isInteger(maxTraceSize) || maxTraceSize < 1) {
      throw new RangeError("maxTraceSize must be a positive integer.");
    }

    /** @type {Map<string, Set<Function>>} */
    this.listeners = new Map();

    /** @type {number} */
    this.maxTraceSize = maxTraceSize;

    /** @type {Array<Readonly<{id: number, timestamp: string, layer: string, message: string, meta: any}>>} */
    this.traceBuffer = [];

    /** @private @type {number} */
    this._traceSeq = 0;
  }

  /**
   * Subscribe a callback to an event channel.
   * @param {string} event Non-empty event name (e.g. "state:changed").
   * @param {Function} listener Callback invoked when the event is emitted.
   * @returns {Function} Unsubscribe helper function.
   */
  on(event, listener) {
    if (typeof event !== "string" || event.trim().length === 0) {
      throw new TypeError("Event name must be a non-empty string.");
    }
    if (typeof listener !== "function") {
      throw new TypeError("Event listener must be a function.");
    }

    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(listener);

    return () => this.off(event, listener);
  }

  /**
   * Subscribe a callback that fires at most once for an event channel.
   * @param {string} event Non-empty event name.
   * @param {Function} listener Callback invoked once.
   * @returns {Function} Unsubscribe helper function.
   */
  once(event, listener) {
    if (typeof listener !== "function") {
      throw new TypeError("Event listener must be a function.");
    }

    const wrapper = (payload) => {
      this.off(event, wrapper);
      listener(payload);
    };

    return this.on(event, wrapper);
  }

  /**
   * Unsubscribe a previously registered callback from an event channel.
   * @param {string} event Event name.
   * @param {Function} listener Listener reference to remove.
   */
  off(event, listener) {
    const channel = this.listeners.get(event);
    if (!channel) {
      return;
    }

    channel.delete(listener);
    if (channel.size === 0) {
      this.listeners.delete(event);
    }
  }

  /**
   * Notify all subscribers currently listening to an event channel.
   * Iterates over a snapshot so listeners may safely unsubscribe during emit.
   * @param {string} event Event name.
   * @param {*} [payload] Event data payload.
   * @returns {number} Number of notified listeners.
   */
  emit(event, payload) {
    const channel = this.listeners.get(event);
    if (!channel || channel.size === 0) {
      return 0;
    }

    const subscribers = [...channel];
    for (const listener of subscribers) {
      listener(payload);
    }
    return subscribers.length;
  }

  /**
   * Record an architectural trace entry into the ring buffer and publish "mvc:trace".
   * @param {"VIEW"|"CONTROLLER"|"MODEL"|"ERROR"} layer Architectural layer tag.
   * @param {string} message Human-readable description of the step.
   * @param {*} [meta=null] Optional structured metadata.
   * @returns {Readonly<{id: number, timestamp: string, layer: string, message: string, meta: any}>}
   */
  trace(layer, message, meta = null) {
    const normalizedLayer = String(layer || "").toUpperCase();
    const safeLayer = VALID_TRACE_LAYERS.has(normalizedLayer)
      ? normalizedLayer
      : "MODEL";

    const entry = Object.freeze({
      id: ++this._traceSeq,
      timestamp: new Date().toISOString(),
      layer: safeLayer,
      message: String(message ?? ""),
      meta: meta ?? null,
    });

    this.traceBuffer.push(entry);
    if (this.traceBuffer.length > this.maxTraceSize) {
      this.traceBuffer.shift();
    }

    this.emit("mvc:trace", entry);
    return entry;
  }

  /**
   * Return a shallow read-only copy of the current trace ring buffer.
   * @returns {Array<Readonly<{id: number, timestamp: string, layer: string, message: string, meta: any}>>}
   */
  getTraceHistory() {
    return [...this.traceBuffer];
  }

  /**
   * Clear the trace ring buffer and notify subscribers via "mvc:trace:cleared".
   */
  clearTrace() {
    this.traceBuffer.length = 0;
    this.emit("mvc:trace:cleared", { clearedAt: new Date().toISOString() });
  }

  /**
   * Count active listeners for a given event name.
   * @param {string} event Event name.
   * @returns {number}
   */
  listenerCount(event) {
    const channel = this.listeners.get(event);
    return channel ? channel.size : 0;
  }

  /**
   * Remove all listeners for a specific event, or all events when omitted.
   * @param {string} [event] Optional event name.
   */
  clearListeners(event) {
    if (typeof event === "string") {
      this.listeners.delete(event);
      return;
    }
    this.listeners.clear();
  }
}
