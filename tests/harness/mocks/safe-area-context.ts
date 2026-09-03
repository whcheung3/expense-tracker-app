/**
 * react-native-safe-area-context stand-in.
 *
 * The library ships a jest mock, but as a `export default {...}` object — so
 * handing it straight to jest.mock leaves every named import (`useSafeAreaInsets`)
 * undefined. This re-publishes it as named exports, which is how the screens
 * actually import it.
 */
const vendorMock = require('react-native-safe-area-context/jest/mock').default;

module.exports = {
  __esModule: true,
  ...vendorMock,
  default: vendorMock,
};
