/**
 * Jest config for Tabulate.
 *
 * The app is de-facto web-only — screens and components render raw DOM nodes
 * (<div>, <input>, <button>) alongside React Native primitives, and reach for
 * `document` / `window` directly. So tests run under `jest-expo/web`, which
 * aliases react-native -> react-native-web and uses a jsdom environment. That
 * is the same renderer the real app runs on, so what a test asserts is what a
 * user sees.
 */
module.exports = {
  preset: 'jest-expo/web',

  // TZ is pinned before any test environment boots — the date helpers build
  // local-noon Date objects, so an unpinned CI machine would silently shift days.
  globalSetup: '<rootDir>/tests/harness/global-setup.js',

  setupFilesAfterEnv: ['<rootDir>/tests/harness/setup.ts'],

  // All tests live outside app/ so expo-router never mistakes one for a route.
  roots: ['<rootDir>/tests/unit', '<rootDir>/src', '<rootDir>/tests/harness'],

  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^@app/(.*)$': '<rootDir>/app/$1',
    '^@harness/(.*)$': '<rootDir>/tests/harness/$1',
    '\\.(css)$': '<rootDir>/tests/harness/mocks/style-mock.js',
    '\\.(png|jpe?g|gif|webp|svg|ttf|otf|woff2?)$': '<rootDir>/tests/harness/mocks/file-mock.js',
  },

  // Anchored to <rootDir> on purpose: this project happens to live under a
  // directory named "scratch", so a bare '/scratch/' would ignore everything.
  testPathIgnorePatterns: [
    '/node_modules/',
    '<rootDir>/dist/',
    '<rootDir>/.expo/',
    '<rootDir>/scratch/',
  ],

  clearMocks: true,
  restoreMocks: true,

  // A screen test mounts a whole tab — month bar, sidebar, 19 category chips —
  // and then drives it through user-event, which costs 2-3s on its own. Jest's
  // 5s default leaves no headroom, so a busy worker turns a healthy test into a
  // timeout. 20s is still short enough to catch a genuine hang.
  testTimeout: 20000,

  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    'app/**/*.{ts,tsx}',
    '!src/**/*.d.ts',
    '!**/node_modules/**',
  ],
  coverageDirectory: '<rootDir>/coverage',
};
