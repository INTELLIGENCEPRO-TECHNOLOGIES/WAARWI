import { createContext, useContext } from 'react';

// Each mounted page sees only its own navigation requests.
export const ManagementNavigationContext = createContext(0);
export const useManagementNavigation = () => useContext(ManagementNavigationContext);
