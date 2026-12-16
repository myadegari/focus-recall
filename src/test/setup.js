// jsdom has no ResizeObserver; Radix primitives (Select inside dialogs)
// need it while they mount. A no-op stand-in is enough for the tests.
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}
