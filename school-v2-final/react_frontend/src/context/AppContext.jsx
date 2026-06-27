// context/AppContext.jsx
import React, { useContext, createContext } from 'react';

export const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);

// Convenience hook — access license directly
// PRODUCTION POLICY (mirrors license.js): no demo mode. A named module or
// feature with an explicit true/false value from the license server is
// always respected; an unspecified one falls back to license.valid — there
// is no "allow everything" bypass for any case.
export function useLicense() {
  var ctx = useContext(AppCtx);
  var license = ctx && ctx.license;
  return {
    license,
    isModuleEnabled: function(mod) {
      if (license && license.modules && Object.prototype.hasOwnProperty.call(license.modules, mod)) {
        return license.modules[mod] === true;
      }
      return !!(license && license.valid);
    },
    isFeatureEnabled: function(feat) {
      if (license && license.features && Object.prototype.hasOwnProperty.call(license.features, feat)) {
        return license.features[feat] === true;
      }
      return !!(license && license.valid);
    },
  };
}
