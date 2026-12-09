import React from 'react';

// Fixture availability for the fixture a selection is linked to.
// Player and reserve dropdowns read it to mark NA / preferred positions.
const FixtureAvailabilityContext = React.createContext(null);

export function FixtureAvailabilityProvider({ children, statusByEmail, preferredByEmail }) {
  const value = React.useMemo(
    () => ({ statusByEmail: statusByEmail || new Map(), preferredByEmail: preferredByEmail || new Map() }),
    [statusByEmail, preferredByEmail]
  );
  return (
    <FixtureAvailabilityContext.Provider value={value}>{children}</FixtureAvailabilityContext.Provider>
  );
}

export function useFixtureAvailability() {
  return React.useContext(FixtureAvailabilityContext);
}