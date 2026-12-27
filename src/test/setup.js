// jsdom has no ResizeObserver; Radix primitives (Select inside dialogs)
// need it while they mount. A no-op stand-in is enough for the tests.
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

// jsdom does not implement scrolling; Framer Motion uses it while measuring
// keys on some transitions. A no-op keeps the test output clean.
if (typeof window !== 'undefined') {
  window.scrollTo = () => {}
  window.scrollBy = () => {}
}
