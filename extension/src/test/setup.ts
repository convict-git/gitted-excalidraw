import "@testing-library/jest-dom";
import { Buffer } from "buffer";
import { TextDecoder, TextEncoder } from "util";

Object.assign(globalThis, {
  Buffer,
  TextEncoder,
  TextDecoder,
  chrome: {
    runtime: {
      getURL: (path: string) => `chrome-extension://test/${path}`,
    },
    storage: {
      local: {
        get: jest.fn().mockResolvedValue({}),
        set: jest.fn().mockResolvedValue(undefined),
        remove: jest.fn().mockResolvedValue(undefined),
      },
    },
  },
});
